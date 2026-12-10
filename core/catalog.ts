/** Czyste funkcje: sortowanie, statystyki, Errata. Używane przez stronę i panel. */
import type { Book, BookError, Category, Edition, Photo } from './schema.ts';
import { slugify } from './slug.ts';

export interface CatalogItem<P = Photo> {
  slug: string;
  data: Omit<Book, 'photos' | 'errors'> & { photos: P[]; errors: (Omit<BookError, 'photos'> & { photos: P[] })[] };
}

const collator = new Intl.Collator('pl', { sensitivity: 'base', numeric: true });
export const compareText = (a: string, b: string) => collator.compare(a, b);

/** Najnowsze najpierw; przy tej samej dacie decyduje moment utworzenia, potem adres (stabilnie). */
export function byNewest<T extends { slug: string; data: { publishedAt?: string; createdAt?: string } }>(a: T, b: T): number {
  return (
    (b.data.publishedAt ?? '9999').localeCompare(a.data.publishedAt ?? '9999') ||
    (b.data.createdAt ?? '').localeCompare(a.data.createdAt ?? '') ||
    a.slug.localeCompare(b.slug)
  );
}

export function publishersOf(book: { editions: Edition[] }): string[] {
  return [...new Set(book.editions.map((e) => e.publisher).filter((p): p is string => Boolean(p)))];
}

/** Klucz wydawnictwa w adresie (?wydawnictwo=czarne): bez wielkości liter i polskich znaków — jak w statystykach. */
export const publisherKey = (name: string) => slugify(name) || name.toLocaleLowerCase('pl');

/** Klucze wszystkich wydawnictw książki (z każdego wydania). */
export function publisherKeys(book: { editions: Edition[] }): string[] {
  return [...new Set(publishersOf(book).map(publisherKey))];
}

/**
 * Wydawnictwa katalogu do filtra lektur: klucz, nazwa (najczęstsza pisownia) i liczba książek
 * (książka liczy się raz na wydawnictwo, z któregokolwiek wydania). Alfabetycznie.
 */
export function publisherIndex(books: { editions: Edition[] }[]): { key: string; name: string; count: number }[] {
  const rows = new Map<string, { count: number; names: Map<string, number> }>();
  for (const book of books) {
    const seen = new Set<string>();
    for (const name of publishersOf(book)) {
      const key = publisherKey(name);
      const row = rows.get(key) ?? { count: 0, names: new Map<string, number>() };
      if (!seen.has(key)) row.count++;
      seen.add(key);
      row.names.set(name, (row.names.get(name) ?? 0) + 1);
      rows.set(key, row);
    }
  }
  return [...rows]
    .map(([key, row]) => ({ key, name: [...row.names].sort((a, b) => b[1] - a[1] || compareText(a[0], b[0]))[0]![0], count: row.count }))
    .sort((a, b) => compareText(a.name, b.name));
}

export function stats(items: CatalogItem<unknown>[]) {
  const publishers = new Set<string>();
  const authors = new Map<string, { books: number; errors: number }>();
  const houses = new Map<string, { books: number; errors: number }>();
  let errors = 0;
  const bump = (map: Map<string, { books: number; errors: number }>, key: string, books: number, errs: number) => {
    const row = map.get(key) ?? { books: 0, errors: 0 };
    row.books += books;
    row.errors += errs;
    map.set(key, row);
  };
  for (const { data } of items) {
    errors += data.errors.length;
    for (const author of data.authors) bump(authors, author, 1, data.errors.length);
    for (const publisher of publishersOf(data)) {
      publishers.add(publisher.toLocaleLowerCase('pl'));
      const own = new Set(data.editions.filter((e) => e.publisher === publisher).map((e) => e.id));
      bump(houses, publisher, 1, data.errors.filter((e) => own.has(e.edition)).length);
    }
  }
  const rows = (map: Map<string, { books: number; errors: number }>) =>
    [...map].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.books - a.books || compareText(a.name, b.name));
  return { books: items.length, errors, publishers: publishers.size, byAuthor: rows(authors), byPublisher: rows(houses) };
}

export type Verdict = { kind: 'errors'; count: number } | { kind: 'clean' } | { kind: 'unknown' };

/** Zieleń tylko przy potwierdzonym braku błędów; brak danych nie jest dowodem bezbłędności. */
export function verdict(data: { errors: unknown[]; editions: Edition[] }): Verdict {
  if (data.errors.length) return { kind: 'errors', count: data.errors.length };
  if (data.editions.length && data.editions.every((e) => e.errataStatus === 'clean')) return { kind: 'clean' };
  return { kind: 'unknown' };
}

export function errata<P>(items: CatalogItem<P>[], categories: Category[]) {
  const labels = new Map(categories.map((c) => [c.id, c.label]));
  return [...items].sort(byNewest).flatMap((book) =>
    book.data.errors.map((error) => {
      const edition = book.data.editions.find((e) => e.id === error.edition);
      return {
        key: `${book.slug}--${error.id}`,
        slug: book.slug,
        errorId: error.id,
        title: book.data.title,
        authors: book.data.authors,
        publisher: edition?.publisher,
        year: edition?.year,
        page: error.page,
        category: error.category,
        categoryLabel: error.category ? (labels.get(error.category) ?? error.category) : undefined,
        wrong: error.wrong,
        comment: error.comment,
        date: error.addedAt ?? book.data.publishedAt,
        photos: error.photos,
      };
    }),
  );
}
