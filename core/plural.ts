/** Polska odmiana przez liczby: 1 błąd, 2 błędy, 5 błędów, 22 błędy, 112 błędów. */
export type Forms = readonly [one: string, few: string, many: string];

export function plural(n: number, [one, few, many]: Forms): string {
  const abs = Math.abs(n);
  if (abs === 1) return one;
  const d = abs % 10;
  const h = abs % 100;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}

export const FORMS = {
  lektura: ['lektura', 'lektury', 'lektur'],
  blad: ['błąd', 'błędy', 'błędów'],
  wydawnictwo: ['wydawnictwo', 'wydawnictwa', 'wydawnictw'],
  zdjecie: ['zdjęcie', 'zdjęcia', 'zdjęć'],
  wynik: ['wynik', 'wyniki', 'wyników'],
  ksiazka: ['książka', 'książki', 'książek'],
  szkic: ['szkic', 'szkice', 'szkiców'],
  zmiana: ['zmiana', 'zmiany', 'zmian'],
  post: ['post', 'posty', 'postów'],
} as const satisfies Record<string, Forms>;

export function count(n: number, forms: Forms): string {
  return `${n} ${plural(n, forms)}`;
}
