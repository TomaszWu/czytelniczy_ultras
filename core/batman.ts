/**
 * Batman — kot autora leżący na regale w zwartym nagłówku podstron — jako żywa postać.
 * Wspólne stałe generatora klatek (scripts/batman.ts), nagłówka (Header.astro) i animacji (src/scripts/batman.ts).
 *
 * Oryginał: src/assets/brand/regal-batman.webp (kopia zapasowa i obraz statyczny — nigdy nie jest zmieniany).
 * Arkusze src/assets/brand/batman-1x.webp i batman-2x.webp (gęstość 1× i 2×) mają już rozmiar wyświetlania
 * i są wycinane dopiero po pomniejszeniu całego obrazu, więc warstwy składają się co do piksela:
 * - kolumna 0 (pełne komórki 232×140): regał bez kota i ciało kota (spoczynek bez obszaru głowy);
 * - kolumny 1–2: klatki głowy (obszar HEAD) — różnią się od spoczynku tylko w tym obszarze.
 */
export const SOURCE = { width: 1317, height: 794 } as const;

/** Wysokość regału na stronie (px CSS); szerokość z proporcji oryginału. */
export const DISPLAY_HEIGHT = 140;
export const DISPLAY_WIDTH = Math.round((DISPLAY_HEIGHT * SOURCE.width) / SOURCE.height);

export const FULL_CELLS = ['regal', 'cialo'] as const;
export type FullCell = (typeof FULL_CELLS)[number];

export const FRAMES = [
  'spoczynek',
  'mrugniecie-1',
  'mrugniecie-2',
  'ucho-lewe-1',
  'ucho-lewe-2',
  'ucho-prawe-1',
  'ucho-prawe-2',
  // ziewnięcie: klatki narysowane przez autora (src/assets/brand/batman-ziewanie/)
  'ziewniecie-1',
  'ziewniecie-2',
  'ziewniecie-3',
  'ziewniecie-4',
  'ziewniecie-5',
  'ziewniecie-6',
] as const;
export type Frame = (typeof FRAMES)[number];

/** Obszar głowy z uszami (px CSS względem regału); generator sprawdza, że każda zmiana mieści się w nim. */
export const HEAD = { x: 56, y: 0, width: 72, height: 56 } as const;

const HEAD_ROWS = Math.ceil(FRAMES.length / 2);
export const SHEET = {
  width: DISPLAY_WIDTH + 2 * HEAD.width,
  height: Math.max(FULL_CELLS.length * DISPLAY_HEIGHT, HEAD_ROWS * HEAD.height),
} as const;

/** Położenie komórki w arkuszu (px CSS). */
export function fullCell(name: FullCell) {
  return { x: 0, y: FULL_CELLS.indexOf(name) * DISPLAY_HEIGHT };
}

export function headCell(frame: Frame) {
  const i = FRAMES.indexOf(frame);
  return { x: DISPLAY_WIDTH + Math.floor(i / HEAD_ROWS) * HEAD.width, y: (i % HEAD_ROWS) * HEAD.height };
}
