/** Zapis zatwierdzonych pozycji jako szkiców. Nigdy nie publikuje i nie nadpisuje ręcznych zmian. */
import path from 'node:path';
import { newId } from '../core/ids.ts';
import { isValidIsbn } from '../core/isbn.ts';
import type { Book } from '../core/schema.ts';
import { today, writeAtomic, type Store } from '../core/store.ts';
import { captionToMarkdown } from './extract.ts';
import { loadState, stateFile } from './plan.ts';
import { openSource } from './source.ts';
import type { ImportPlan, ImportState, PlanGroup, PlanPost } from './types.ts';

export interface ApplyResult {
  group: string;
  title: string;
  action: 'utworzono' | 'uzupełniono' | 'pominięto';
  slug?: string;
  posts: number;
  photos: number;
  errors: number;
  notes: string[];
}

const SEPARATOR = '\n\n* * *\n\n';

export async function applyPlan(
  store: Store,
  plan: ImportPlan,
  { groupIds, dryRun = false }: { groupIds?: string[]; dryRun?: boolean } = {},
): Promise<{ results: ApplyResult[]; reportFile?: string }> {
  const selected = plan.groups.filter((g) => (groupIds ? groupIds.includes(g.id) : g.approved));
  const source = await openSource(plan.sources);
  const state = await loadState(store);
  const results: ApplyResult[] = [];
  try {
    for (const group of selected) {
      try {
        results.push(await applyGroup(group, dryRun, state));
      } catch (error) {
        results.push({
          group: group.id, title: group.title, action: 'pominięto', posts: 0, photos: 0, errors: 0,
          notes: [`Błąd: ${(error as Error).message}`],
        });
      }
    }
  } finally {
    source.close();
  }
  if (dryRun) return { results };
  const reportFile = path.join(store.ws.dirs.import, `raport-${new Date().toISOString().replace(/[:.]/g, '-')}.md`);
  await writeAtomic(reportFile, report(plan, selected, results));
  return { results, reportFile };

  async function applyGroup(group: PlanGroup, dry: boolean, current: ImportState): Promise<ApplyResult> {
    const notes: string[] = [];
    const posts = group.posts
      .filter((p) => p.role !== 'skip' && !current.posts[p.id])
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const result: ApplyResult = {
      group: group.id, title: group.title || '(bez tytułu)', action: 'pominięto', posts: posts.length, photos: 0, errors: 0, notes,
    };
    if (!posts.length) {
      notes.push('Wszystkie posty z tej pozycji są już zaimportowane lub oznaczone do pominięcia.');
      return result;
    }
    let entry = group.target ? await store.get(group.target) : null;
    if (entry && entry.status !== 'draft') {
      notes.push(`Wpis „${entry.slug}” nie jest szkicem — import go nie zmienia. Cofnij go do szkicu i powtórz.`);
      return result;
    }
    const media = posts.flatMap((p) => p.media.filter((m) => m.kind !== 'skip' && m.name).map((m) => ({ ...m, post: p })));
    result.photos = media.filter((m) => m.kind !== 'error').length;
    result.errors = media.filter((m) => m.kind === 'error').length;
    result.action = entry ? 'uzupełniono' : 'utworzono';
    result.slug = entry?.slug;
    if (dry) return result;

    const first = posts[0]!;
    const created = !entry;
    if (!entry) {
      entry = await store.create({
        title: group.title.trim(),
        authors: group.authors,
        publishedAt: today(new Date(first.timestamp)),
        createdAt: first.timestamp,
        editions: [
          {
            id: 'w1',
            publisher: group.publisher || undefined,
            translators: group.translators,
            isbn: group.isbn && isValidIsbn(group.isbn) ? group.isbn : undefined,
            year: Number(group.year) || undefined,
            pages: undefined,
            errataStatus: 'unknown',
          },
        ],
      });
      result.slug = entry.slug;
    }

    const book: Book = structuredClone(entry.data);
    const edition = book.editions[0]?.id ?? 'w1';
    if (!book.editions.length) book.editions.push({ id: edition, translators: [], errataStatus: 'unknown' });
    const known = new Set([...book.photos, ...book.errors.flatMap((e) => e.photos)].map((p) => p.file));
    const covers: Book['photos'] = [];
    const extras: Book['photos'] = [];
    const commented = new Set<string>();

    // Błędy wyliczone w opisie łączymy kolejno ze zdjęciami błędów z tego samego posta.
    const listed = new Map(posts.map((p) => [p.id, [...(p.role === 'review' ? (p.errors ?? []) : [])]]));
    for (const item of media) {
      const added = await store.addPhoto(entry.slug, await source.read(item.name!), item.kind === 'error' ? 'error' : 'cover');
      if (known.has(added.file)) {
        notes.push('Pominięto zdjęcie, które już jest we wpisie.');
        continue;
      }
      known.add(added.file);
      const photo = { file: added.file, alt: '', fit: 'auto' as const };
      if (item.kind === 'cover') covers.push(photo);
      else if (item.kind === 'extra') extras.push(photo);
      else {
        const post = item.post;
        const line = listed.get(post.id)?.shift();
        // Opis posta o błędach (bez listy stron) trafia jako komentarz do pierwszego błędu z tego posta.
        const comment = line?.comment || (post.role === 'errata' && !commented.has(post.id) ? post.caption.trim() || undefined : undefined);
        commented.add(post.id);
        book.errors.push({
          id: newId('e'), edition, photos: [photo], page: item.page || line?.page || undefined, category: undefined,
          wrong: undefined, correct: undefined, comment, addedAt: today(new Date(post.timestamp)),
        });
      }
    }
    // Błędy opisane bez zdjęcia też trafiają do wpisu — tekst autora nie może zginąć.
    for (const post of posts) {
      for (const line of listed.get(post.id) ?? []) {
        book.errors.push({
          id: newId('e'), edition, photos: [], page: line.page || undefined, category: undefined,
          wrong: undefined, correct: undefined, comment: line.comment || `Błąd na stronie ${line.page}`, addedAt: today(new Date(post.timestamp)),
        });
      }
    }
    // Istniejąca fotografia główna zostaje na swoim miejscu.
    book.photos = book.photos.length ? [...book.photos, ...covers, ...extras] : [...covers, ...extras];
    if (book.errors.length) for (const e of book.editions) if (e.id === edition) e.errataStatus = 'unknown';

    const text = (p: PlanPost) => (p.role === 'review' ? captionToMarkdown(p.review ?? p.caption) : '');
    const incoming = posts.map(text).filter(Boolean).join(SEPARATOR);
    let body = entry.body;
    if (incoming) {
      if (!body.trim()) body = incoming;
      else if (group.appendText) body = `${body.trimEnd()}${SEPARATOR}${incoming}`;
      else notes.push('Szkic ma już recenzję — opisy nowych postów nie zostały dopisane (są w raporcie).');
    }
    // Posty o błędach bez zdjęć błędów nie mogą zgubić tekstu.
    for (const p of posts) {
      if (p.role === 'errata' && !commented.has(p.id) && p.caption.trim()) notes.push(`Opis posta ${p.id} nie trafił do wpisu (brak zdjęcia błędu) — jest w raporcie.`);
    }

    book.tags = mergeTags(book.tags, posts.flatMap((p) => p.tags ?? []));
    book.sources = [...book.sources, ...posts.map((p) => ({ platform: 'instagram' as const, id: p.id, timestamp: p.timestamp }))];
    book.needsReview = [...new Set([...book.needsReview, ...group.flags, created ? 'Wpis z importu Instagrama' : 'Dodano materiały z Instagrama'])];
    await store.save(entry.slug, book, body, (await store.get(entry.slug)).revision);

    for (const p of posts) {
      current.posts[p.id] = { slug: entry.slug, importedAt: new Date().toISOString() };
      for (const m of p.media) if (m.sha) current.media[m.sha] = p.id;
    }
    // Stan zapisujemy po każdej pozycji, żeby przerwany import dało się bezpiecznie powtórzyć.
    await writeAtomic(stateFile(store), JSON.stringify(current, null, 2));
    return result;
  }
}

/** Dokleja nowe tagi, pomijając te, które już są (bez względu na wielkość liter). */
export function mergeTags(current: string[], incoming: string[]): string[] {
  const seen = new Set(current.map((t) => t.toLowerCase()));
  const out = [...current];
  for (const tag of incoming) if (!seen.has(tag.toLowerCase())) (seen.add(tag.toLowerCase()), out.push(tag));
  return out;
}

export function report(plan: ImportPlan, groups: PlanGroup[], results: ApplyResult[]): string {
  const lines = [
    '# Raport importu z Instagrama',
    '',
    `- Data: ${new Date().toLocaleString('pl-PL')}`,
    `- Źródła: ${plan.sources.map((s) => path.basename(s)).join(', ')}`,
    `- Pliki z publikacjami: ${plan.files.join(', ')}`,
    `- Posty zaimportowane wcześniej (pominięte): ${plan.alreadyImported}`,
    '',
  ];
  if (plan.warnings.length) lines.push('## Ostrzeżenia z eksportu', '', ...plan.warnings.map((w) => `- ${w}`), '');
  for (const result of results) {
    const group = groups.find((g) => g.id === result.group)!;
    lines.push(
      `## ${result.title} — ${result.action}`,
      '',
      `Adres szkicu: ${result.slug ?? '—'} · posty: ${result.posts} · zdjęcia książki: ${result.photos} · błędy: ${result.errors}`,
      '',
    );
    const notes = [...group.flags, ...result.notes];
    if (notes.length) lines.push('Do sprawdzenia:', ...notes.map((n) => `- ${n}`), '');
    for (const post of group.posts) {
      lines.push(`### Post ${post.id} (${post.timestamp.slice(0, 10)})`, '', '```text', post.caption.replace(/```/g, "'''"), '```', '');
    }
  }
  return lines.join('\n');
}
