/** Walidacja treści — wspólna dla `npm run validate`, buildu i panelu przed publikacją. */
import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { dHash, hasPrivateMetadata, hashDistance, LIMITS, sha256 } from './images.ts';
import { isValidIsbn } from './isbn.ts';
import { referencedFiles, writeAtomic, type Entry, type Store } from './store.ts';
import type { Book, Category } from './schema.ts';
import { isSafeSlug } from './slug.ts';

export interface Issue {
  level: 'error' | 'warning';
  slug?: string;
  message: string;
}

/** Wymagania, które wpis musi spełnić, żeby pojawić się publicznie. Pola opcjonalne nie blokują. */
export function publicationIssues(book: Book, body: string, categories: Category[]): Issue[] {
  const issues: Issue[] = [];
  const err = (message: string) => issues.push({ level: 'error', message });
  const warn = (message: string) => issues.push({ level: 'warning', message });
  const cats = new Set(categories.map((c) => c.id));

  if (!book.title) err('Brakuje tytułu.');
  if (!book.authors.length) err('Brakuje autora.');
  if (!book.photos.length) err('Brakuje fotografii głównej.');
  if (!body.trim()) warn('Recenzja jest pusta.');
  if (!book.editions.length) err('Wpis musi mieć co najmniej jedno wydanie.');

  const editionIds = new Set<string>();
  for (const edition of book.editions) {
    if (editionIds.has(edition.id)) err(`Powtórzony identyfikator wydania: ${edition.id}.`);
    editionIds.add(edition.id);
    if (edition.isbn && !isValidIsbn(edition.isbn)) warn(`ISBN „${edition.isbn}” ma błędną cyfrę kontrolną.`);
    if (edition.errataStatus === 'clean' && book.errors.some((e) => e.edition === edition.id)) {
      err('Wydanie oznaczone jako „czyste konto” ma dodane błędy.');
    }
  }

  const errorIds = new Set<string>();
  book.errors.forEach((error, i) => {
    const label = `Błąd ${i + 1}`;
    if (errorIds.has(error.id)) err(`${label}: powtórzony identyfikator.`);
    errorIds.add(error.id);
    if (!editionIds.has(error.edition)) err(`${label}: wskazuje nieistniejące wydanie.`);
    if (error.category && !cats.has(error.category)) err(`${label}: nieznana kategoria „${error.category}”.`);
    if (!error.photos.length && !error.wrong && !error.comment) err(`${label}: dodaj zdjęcie albo opis.`);
  });

  const missingAlt = book.errors.flatMap((e) => e.photos).filter((p) => !p.alt).length;
  if (book.photos.some((p) => !p.alt)) warn('Fotografia książki nie ma opisu alternatywnego (zostanie użyty tytuł).');
  if (missingAlt) warn(`Zdjęcia błędów bez opisu alternatywnego: ${missingAlt}.`);
  if (book.needsReview.length) err(`Wpis wymaga weryfikacji (potwierdź w panelu): ${book.needsReview.join('; ')}`);
  return issues;
}

export async function fileIssues(entry: Entry): Promise<Issue[]> {
  const issues: Issue[] = [];
  const used = referencedFiles(entry.data);
  for (const name of used) {
    const file = path.join(entry.dir, name);
    if (!existsSync(file)) {
      issues.push({ level: 'error', message: `Brakuje pliku zdjęcia: ${name}` });
      continue;
    }
    try {
      const meta = await sharp(file).metadata();
      if (await hasPrivateMetadata(file)) {
        issues.push({ level: 'error', message: `Zdjęcie ${name} zawiera metadane EXIF/XMP — uruchom npm run optimize:images.` });
      }
      const { size } = await stat(file);
      if (Math.max(meta.width, meta.height) > LIMITS.error.edge || size > 4 * 1024 * 1024) {
        issues.push({ level: 'warning', message: `Zdjęcie ${name} jest zbyt duże — uruchom npm run optimize:images.` });
      }
    } catch {
      issues.push({ level: 'error', message: `Uszkodzony plik zdjęcia: ${name}` });
    }
  }
  if (entry.status === 'published') {
    for (const name of await readdir(entry.dir)) {
      if (name !== 'index.md' && name !== '.DS_Store' && !used.includes(name)) {
        issues.push({ level: 'warning', message: `Nieużywany plik w katalogu wpisu: ${name}` });
      }
    }
  }
  return issues;
}

export interface PhotoHash {
  slug: string;
  name: string;
  sha: string;
  dhash: string;
}

/** Odciski wszystkich zdjęć (z pamięcią podręczną, więc tysiące plików liczymy tylko raz). */
export async function photoIndex(store: Store, entries: Entry[]): Promise<PhotoHash[]> {
  const cacheFile = path.join(store.ws.dirs.cache, 'hashes.json');
  let cache: Record<string, { mtime: number; sha: string; dhash: string }> = {};
  try {
    cache = JSON.parse(await readFile(cacheFile, 'utf8'));
  } catch {
    /* brak pamięci podręcznej */
  }
  const seen: PhotoHash[] = [];
  for (const entry of entries) {
    for (const name of new Set(referencedFiles(entry.data))) {
      const file = path.join(entry.dir, name);
      try {
        const { mtimeMs } = await stat(file);
        const key = path.relative(store.ws.root, file);
        let hit = cache[key];
        if (!hit || hit.mtime !== mtimeMs) {
          const data = await readFile(file);
          hit = cache[key] = { mtime: mtimeMs, sha: sha256(data), dhash: await dHash(data) };
        }
        seen.push({ slug: entry.slug, name, sha: hit.sha, dhash: hit.dhash });
      } catch {
        /* brakujące pliki raportuje fileIssues */
      }
    }
  }
  await writeAtomic(cacheFile, JSON.stringify(cache));
  return seen;
}

// Jednolite obrazy dają zerowy odcisk — nie uznajemy ich za duplikaty.
export const samePhoto = (a: { sha: string; dhash: string }, b: { sha: string; dhash: string }) =>
  a.sha === b.sha || (a.dhash !== '0000000000000000' && hashDistance(a.dhash, b.dhash) <= 1);

/** Ten sam plik lub wizualnie identyczne zdjęcie w różnych miejscach. */
export async function duplicatePhotoIssues(store: Store, entries: Entry[]): Promise<Issue[]> {
  const seen = await photoIndex(store, entries);
  // Szukamy po skrótach (identyczny plik lub odcisk różny o najwyżej 1 bit) — czas rośnie liniowo.
  const bySha = new Map<string, PhotoHash>();
  const byLook = new Map<string, PhotoHash>();
  const variants = (dhash: string) => {
    const value = BigInt(`0x${dhash}`);
    return [dhash, ...Array.from({ length: 64 }, (_, bit) => (value ^ (1n << BigInt(bit))).toString(16).padStart(16, '0'))];
  };
  const issues: Issue[] = [];
  for (const photo of seen) {
    const flat = photo.dhash === '0000000000000000';
    const match = bySha.get(photo.sha) ?? (flat ? undefined : variants(photo.dhash).map((v) => byLook.get(v)).find(Boolean));
    if (match) {
      issues.push({ level: 'warning', slug: match.slug, message: `Możliwy duplikat zdjęcia: ${match.slug}/${match.name} i ${photo.slug}/${photo.name}` });
    }
    bySha.set(photo.sha, photo);
    if (!flat) byLook.set(photo.dhash, photo);
  }
  return issues;
}

export async function validateEntry(store: Store, entry: Entry): Promise<Issue[]> {
  const issues = publicationIssues(entry.data, entry.body, await store.categories());
  if (!isSafeSlug(entry.slug)) issues.push({ level: 'error', message: 'Nieprawidłowy adres URL (nazwa katalogu).' });
  if (entry.status === 'published' && !entry.data.publishedAt) {
    issues.push({ level: 'error', message: 'Opublikowany wpis nie ma daty publikacji.' });
  }
  issues.push(...(await fileIssues(entry)));
  return issues.map((i) => ({ ...i, slug: entry.slug }));
}

/** Sprawdza wszystko, co trafi na stronę. Szkice nie blokują buildu. */
export async function validateSite(store: Store, { duplicates = true } = {}): Promise<Issue[]> {
  const issues: Issue[] = [];
  await store.settings().catch((e) => issues.push({ level: 'error', message: `src/data/settings.yaml: ${e.message}` }));
  await store.categories().catch((e) => issues.push({ level: 'error', message: `src/data/categories.yaml: ${e.message}` }));
  if (issues.length) return issues;

  const { entries, broken } = await store.list();
  for (const item of broken) {
    issues.push({ level: item.status === 'published' ? 'error' : 'warning', slug: item.slug, message: item.error });
  }
  const published = entries.filter((e) => e.status === 'published');
  for (const entry of published) issues.push(...(await validateEntry(store, entry)));

  const ids = new Map<string, string>();
  const slugs = new Map<string, string>();
  for (const entry of entries) {
    const other = ids.get(entry.data.id);
    if (other) issues.push({ level: 'error', slug: entry.slug, message: `Ten sam identyfikator co wpis „${other}”.` });
    ids.set(entry.data.id, entry.slug);
    if (slugs.has(entry.slug)) {
      issues.push({ level: 'error', slug: entry.slug, message: 'Wpis istnieje jednocześnie w dwóch statusach.' });
    }
    slugs.set(entry.slug, entry.status);
  }
  if (duplicates) issues.push(...(await duplicatePhotoIssues(store, published)));
  return issues;
}
