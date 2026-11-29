/** Logika filtrów Erraty (czysta — testowana osobno). Działa zawsze na całym zbiorze. */
export interface Filterable {
  title: string;
  authors: string[];
  publisher: string;
  category: string;
  date: string;
}
export interface Query {
  typ: string;
  wydawnictwo: string;
  autor: string;
  ksiazka: string;
  sort: string;
}

const collator = new Intl.Collator('pl', { sensitivity: 'base', numeric: true });

export function filterErrata<T extends Filterable>(items: T[], q: Query): T[] {
  const result = items.filter(
    (e) =>
      (!q.typ || e.category === q.typ) &&
      (!q.wydawnictwo || e.publisher === q.wydawnictwo) &&
      (!q.autor || e.authors.includes(q.autor)) &&
      (!q.ksiazka || e.title === q.ksiazka),
  );
  // Dane wejściowe są posortowane od najnowszych; sortowanie jest stabilne.
  if (q.sort === 'najstarsze') return result.reverse();
  if (q.sort === 'ksiazka') return result.sort((a, b) => collator.compare(a.title, b.title));
  if (q.sort === 'autor') return result.sort((a, b) => collator.compare(a.authors[0] ?? '', b.authors[0] ?? ''));
  if (q.sort === 'wydawnictwo') return result.sort((a, b) => collator.compare(a.publisher || 'żżż', b.publisher || 'żżż'));
  return result;
}
