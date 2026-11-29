/**
 * Opcjonalne pobieranie danych wydania po ISBN (Biblioteka Narodowa, zapasowo Open Library).
 * Wywoływane wyłącznie na kliknięcie w panelu; do usług wysyłany jest tylko numer ISBN.
 * Wynik to propozycja — autor zatwierdza każde pole.
 */
import { isValidIsbn, normalizeIsbn } from './isbn.ts';

export interface IsbnResult {
  source: string;
  title?: string;
  authors?: string[];
  translators?: string[];
  publisher?: string;
  year?: number;
  pages?: number;
}

type MarcField = Record<string, { subfields?: Record<string, string>[] } | string>;

const tidy = (s?: string) => s?.replace(/\s*[/:;,=]\s*$/, '').replace(/^\[|\]$/g, '').trim() || undefined;
const year = (s?: string) => Number(/(1[5-9]\d\d|20\d\d)/.exec(s ?? '')?.[1]) || undefined;
/** „Nazwisko, Imię” → „Imię Nazwisko” */
const person = (s?: string) => {
  const value = tidy(s?.replace(/\(.*?\)/g, '').replace(/\.$/, ''));
  if (!value) return undefined;
  const [last, ...rest] = value.split(',').map((p) => p.trim());
  return rest.length ? `${rest.join(' ')} ${last}` : last;
};

export function parseMarc(fields: MarcField[]): Omit<IsbnResult, 'source'> {
  const all = (tag: string) =>
    fields
      .filter((f) => tag in f)
      .map((f) => {
        const value = f[tag];
        const subs = typeof value === 'object' ? (value.subfields ?? []) : [];
        return Object.assign({}, ...subs) as Record<string, string>;
      });
  const first = (tag: string) => all(tag)[0] ?? {};
  const t = first('245');
  const imprint = { ...first('260'), ...first('264') };
  const contributors = all('700');
  return {
    title: tidy([tidy(t.a), tidy(t.b)].filter(Boolean).join(': ')),
    authors: [person(first('100').a)].filter((x): x is string => Boolean(x)),
    translators: contributors
      .filter((c) => /^(tł|tłum|przekł)/i.test(c.e ?? ''))
      .map((c) => person(c.a))
      .filter((x): x is string => Boolean(x)),
    publisher: tidy(imprint.b),
    year: year(imprint.c),
    pages: Number(/(\d+)(?:,\s*\[\d+\])?\s*(?:s\.|stron)/.exec(first('300').a ?? '')?.[1]) || undefined,
  };
}

async function json(url: string): Promise<any> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(10_000),
    headers: { 'user-agent': 'blog-editor/1.0', accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function lookupIsbn(raw: string): Promise<IsbnResult[]> {
  const isbn = normalizeIsbn(raw);
  if (!isValidIsbn(isbn)) throw new Error('To nie jest poprawny numer ISBN (sprawdź cyfry).');
  const results: IsbnResult[] = [];
  const failures: string[] = [];
  try {
    const data = await json(`https://data.bn.org.pl/api/institutions/bibs.json?isbnIssn=${isbn}&limit=5`);
    for (const bib of data.bibs ?? []) {
      if (bib.kind && bib.kind !== 'książka') continue;
      results.push({ source: 'Biblioteka Narodowa', ...parseMarc(bib.marc?.fields ?? []) });
    }
  } catch (error) {
    failures.push(`Biblioteka Narodowa: ${(error as Error).message}`);
  }
  if (!results.length) {
    try {
      const data = await json(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
      const book = data[`ISBN:${isbn}`];
      if (book) {
        results.push({
          source: 'Open Library',
          title: book.title,
          authors: (book.authors ?? []).map((a: { name: string }) => a.name),
          publisher: book.publishers?.[0]?.name,
          year: year(book.publish_date),
          pages: book.number_of_pages,
        });
      }
    } catch (error) {
      failures.push(`Open Library: ${(error as Error).message}`);
    }
  }
  if (!results.length && failures.length) throw new Error(`Nie udało się pobrać danych (${failures.join('; ')}).`);
  return results;
}
