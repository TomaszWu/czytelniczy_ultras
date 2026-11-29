/** Skanowanie eksportu i budowa propozycji importu. Nie zapisuje żadnych treści. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { sha256 } from '../core/images.ts';
import { slugify } from '../core/slug.ts';
import { writeAtomic, type Entry, type Store } from '../core/store.ts';
import type { AiClassifier } from './ai.ts';
import { lookAt } from './classify.ts';
import { extract, splitCaption } from './extract.ts';
import { readPosts, type RawPost } from './parse.ts';
import { openSource, type Source } from './source.ts';
import type { ImportPlan, ImportState, MediaKind, PlanGroup, PlanMedia, PlanPost } from './types.ts';

/** Progi „podobieństwa do strony z tekstem” (0–1), dobrane na rzeczywistym eksporcie. */
const TEXT_LIKE = 0.6;
const PAGE_LIKE = 0.25;

export const planFile = (store: Store) => path.join(store.ws.dirs.import, 'plan.json');
export const stateFile = (store: Store) => path.join(store.ws.dirs.import, 'state.json');

const readJsonFile = async <T>(file: string, fallback: T): Promise<T> => {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return fallback;
    throw new Error(`Uszkodzony plik ${path.basename(file)}: ${(error as Error).message}`);
  }
};

export const loadState = (store: Store) => readJsonFile<ImportState>(stateFile(store), { posts: {}, media: {} });
export const loadPlan = (store: Store) => readJsonFile<ImportPlan | null>(planFile(store), null);
export const savePlan = (store: Store, plan: ImportPlan) => writeAtomic(planFile(store), JSON.stringify(plan, null, 2));

export const bookKey = (title: string, authors: string[]) =>
  title ? `${slugify(title)}|${slugify(authors[0] ?? '')}` : '';

interface Proposal {
  post: PlanPost;
  meta: ReturnType<typeof extract>;
  flags: string[];
}

async function propose(raw: RawPost, source: Source, state: ImportState, ai?: AiClassifier): Promise<Proposal> {
  const flags: string[] = [];
  const meta = extract(raw.caption);
  const media: PlanMedia[] = [];
  const looks: number[] = [];
  const images: { index: number; data: Buffer }[] = [];
  let importedAs: string | undefined = state.posts[raw.id]?.slug;

  for (const [index, item] of raw.media.entries()) {
    const entry: PlanMedia = { key: `${raw.id}-${index}`, name: item.name, sha: '', kind: 'skip', page: '' };
    media.push(entry);
    looks.push(0);
    if (item.video) {
      entry.name = null;
      flags.push('Post zawiera film — pominięto (strona obsługuje tylko zdjęcia).');
      continue;
    }
    if (!item.name) {
      flags.push('Brakuje pliku zdjęcia w eksporcie.');
      continue;
    }
    try {
      const data = await source.read(item.name);
      entry.sha = sha256(data);
      looks[index] = (await lookAt(data)).score;
      images.push({ index, data });
      entry.kind = 'extra';
    } catch {
      flags.push('Nie udało się odczytać jednego ze zdjęć.');
    }
  }
  // Ten sam post z innego eksportu może mieć inny identyfikator — porównujemy też zawartość zdjęć.
  const known = media.filter((m) => m.sha && state.media[m.sha]);
  if (!importedAs && known.length && known.length === media.filter((m) => m.sha).length) {
    importedAs = state.posts[state.media[known[0]!.sha]!]?.slug;
  }

  const usable = media.filter((m) => m.kind !== 'skip');
  let pages = meta.pages;
  let aiDone = false;

  if (ai && usable.length && !importedAs) {
    try {
      const result = await ai.classify(raw.caption, images);
      for (const photo of result.photos) {
        const target = media[photo.index];
        if (!target || target.kind === 'skip') continue;
        target.kind = photo.kind === 'error' ? 'error' : photo.kind === 'other' ? 'skip' : 'extra';
        target.page = photo.page ?? '';
      }
      if (result.coverIndex !== null && media[result.coverIndex]?.kind === 'extra') media[result.coverIndex]!.kind = 'cover';
      meta.title ||= result.title ?? '';
      if (!meta.authors.length && result.author) meta.authors = [result.author];
      meta.publisher ||= result.publisher ?? '';
      flags.push('Klasyfikacja i część danych pochodzi z analizy AI — sprawdź je.');
      aiDone = true;
    } catch (error) {
      flags.push(`Analiza AI nie powiodła się (${(error as Error).message}) — użyto reguł lokalnych.`);
    }
  }

  if (!aiDone && usable.length) {
    // Reguła z rzeczywistych eksportów: karuzela zaczyna się od okładki, dalej są zdjęcia stron z błędami.
    // Wyjątek: pojedyncze zdjęcie strony w poście o błędzie.
    const score = (m: PlanMedia) => looks[media.indexOf(m)]!;
    const errorOnly = usable.length === 1 && meta.mentionsErrors && score(usable[0]!) > TEXT_LIKE;
    if (!errorOnly) {
      usable[0]!.kind = 'cover';
      if (score(usable[0]!) > TEXT_LIKE) flags.push('Pierwsze zdjęcie wygląda na stronę z tekstem, a uznano je za okładkę — sprawdź.');
    }
    for (const item of usable.slice(errorOnly ? 0 : 1)) item.kind = errorOnly || score(item) >= PAGE_LIKE ? 'error' : 'extra';
    flags.push('Rodzaj zdjęć (okładka / błąd) przypisany automatycznie — sprawdź.');
  }

  const parts = splitCaption(raw.caption);
  const errors = media.filter((m) => m.kind === 'error');
  if (parts.errors.length) {
    // Opis wylicza błędy („str. 31 - …”): łączymy je kolejno ze zdjęciami błędów.
    errors.forEach((m, i) => (m.page ||= parts.errors[i]?.page ?? ''));
    if (parts.errors.length !== errors.length) {
      flags.push(`Opis wymienia ${parts.errors.length} błędów, a zdjęć błędów jest ${errors.length} — sprawdź przypisanie.`);
    } else if (errors.length > 1) flags.push('Błędy z opisu połączone ze zdjęciami według kolejności — sprawdź.');
  } else if (errors.length && pages.length === errors.length) {
    errors.forEach((m, i) => (m.page ||= pages[i]!));
    if (errors.length > 1) flags.push('Numery stron przypisane do zdjęć według kolejności — sprawdź.');
  } else if (pages.length && errors.length) flags.push(`W opisie są numery stron (${pages.join(', ')}) — przypisz je ręcznie.`);
  if (parts.handles.length) flags.push(`Oznaczone konta w opisie: ${parts.handles.join(', ')} (np. wydawnictwo) — uzupełnij dane wydania.`);

  const role = errors.length && !media.some((m) => m.kind === 'cover') && !parts.errors.length ? 'errata' : 'review';
  return {
    post: {
      id: raw.id, timestamp: raw.timestamp, caption: raw.caption, role, media, imported: importedAs,
      errors: parts.errors, review: parts.review, tags: parts.tags,
    },
    meta,
    flags,
  };
}

export function buildGroups(proposals: Proposal[], existing: Entry[]): PlanGroup[] {
  const byKey = new Map<string, PlanGroup>();
  const groups: PlanGroup[] = [];
  for (const { post, meta, flags } of proposals) {
    const key = bookKey(meta.title, meta.authors);
    let group = key ? byKey.get(key) : undefined;
    if (!group) {
      group = {
        id: `g_${post.id.slice(3)}`,
        approved: false,
        target: '',
        appendText: false,
        title: meta.title,
        authors: meta.authors,
        publisher: meta.publisher,
        translators: meta.translators,
        isbn: meta.isbn,
        year: meta.year,
        posts: [],
        flags: [],
      };
      groups.push(group);
      if (key) byKey.set(key, group);
    } else {
      group.publisher ||= meta.publisher;
      group.isbn ||= meta.isbn;
      group.year ||= meta.year;
      if (!group.translators.length) group.translators = meta.translators;
      group.flags.push('Połączono kilka postów o tej samej książce — sprawdź, czy to jedno wydanie.');
    }
    group.posts.push(post);
    group.flags.push(...flags);
  }

  for (const group of groups) {
    if (!group.title) group.flags.push('Nie rozpoznano tytułu — uzupełnij.');
    else group.flags.push('Tytuł i autor odczytane z opisu — potwierdź.');
    if (!group.authors.length) group.flags.push('Nie rozpoznano autora — uzupełnij.');
    const match = existing.find(
      (e) =>
        e.data.sources.some((s) => group.posts.some((p) => p.id === s.id)) ||
        (group.title && bookKey(e.data.title, e.data.authors) === bookKey(group.title, group.authors)),
    );
    if (match) {
      group.target = match.slug;
      group.flags.push(
        match.status === 'draft'
          ? `Istnieje już szkic „${match.slug}” — nowe materiały zostaną do niego dodane.`
          : `Istnieje już wpis „${match.slug}” (${match.status === 'published' ? 'opublikowany' : 'w archiwum'}). Aby coś do niego dodać, najpierw cofnij go do szkicu.`,
      );
    }
    group.flags = [...new Set(group.flags)];
  }
  return groups;
}

export interface ScanOptions {
  ai?: AiClassifier;
  onProgress?: (done: number, total: number) => void;
}

export async function scan(store: Store, paths: string[], options: ScanOptions = {}): Promise<ImportPlan> {
  const source = await openSource(paths);
  try {
    const { posts, files, warnings } = await readPosts(source);
    const state = await loadState(store);
    const { entries } = await store.list();
    // Posty obecne w istniejących wpisach (np. po utracie state.json) też uznajemy za zaimportowane.
    for (const entry of entries) {
      for (const s of entry.data.sources) state.posts[s.id] ??= { slug: entry.slug, importedAt: '' };
    }
    const proposals: Proposal[] = [];
    let skipped = 0;
    for (const [i, raw] of posts.entries()) {
      if (state.posts[raw.id]) skipped++;
      else {
        const proposal = await propose(raw, source, state, options.ai);
        if (proposal.post.imported) skipped++;
        else proposals.push(proposal);
      }
      options.onProgress?.(i + 1, posts.length);
    }
    let groups = buildGroups(proposals, entries);

    // Zachowujemy ręczne poprawki z poprzedniego skanowania.
    const previous = await loadPlan(store).catch(() => null);
    const edited = (previous?.groups ?? []).filter((g) => g.edited);
    if (edited.length) {
      const fresh = new Map(proposals.map((p) => [p.post.id, p.post]));
      const kept = edited
        .map((g) => ({ ...g, posts: g.posts.filter((p) => fresh.has(p.id)) }))
        .filter((g) => g.posts.length);
      const used = new Set(kept.flatMap((g) => g.posts.map((p) => p.id)));
      groups = [...kept, ...groups.map((g) => ({ ...g, posts: g.posts.filter((p) => !used.has(p.id)) })).filter((g) => g.posts.length)];
    }
    groups.sort((a, b) => b.posts[0]!.timestamp.localeCompare(a.posts[0]!.timestamp));

    return {
      createdAt: new Date().toISOString(),
      sources: paths.map((p) => path.resolve(p)),
      files,
      warnings: [...new Set(warnings)],
      usedAi: Boolean(options.ai),
      groups,
      alreadyImported: skipped,
    };
  } finally {
    source.close();
  }
}

export const MEDIA_KINDS: MediaKind[] = ['cover', 'extra', 'error', 'skip'];
