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
  // ziewnięcie z odchyleniem głowy: twarz z referencji autora na oryginale (src/assets/brand/batman-ziewanie/)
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

// ---------------------------------------------------------------- skok za regał (klatki autora)

/**
 * Skok za regał, wychylenie, mrugnięcie i powrót — 32 klatki autora (pakiet batman-skoki-materialy-claude.zip,
 * 2026-12-04; czasy z jego animation.json). Każda klatka to cała scena (regał z kotem); poza obszarem JUMP
 * (px CSS, po pomniejszeniu) jest identyczna z oryginałem. Kot w klatkach ruchu jest powiększony do skali oryginału
 * (w pakiecie był mniejszy i zmieniał rozmiar — scripts/batman.ts, normalizeCat). Osobny arkusz batman-skok-1x/2x.webp:
 * - komórka 232×140 w lewym górnym rogu: tło skoku — oryginał bez obszaru JUMP;
 * - pod nią komórki JUMP z kolejnymi klatkami (bez oryginału i powtórzeń), po JUMP_COLUMNS w rzędzie.
 */
/** Obszar zmian w skoku (px CSS względem regału); sięga 16 px ponad regał — kot w ruchu w skali oryginału jest wyższy. */
export const JUMP = { x: 60, y: -16, width: 132, height: 92 } as const;

/** [numer klatki autora, czas w ms]; 0 i 31 to oryginał (spoczynek na początku i na końcu). */
export const JUMP_STEPS: readonly (readonly [number, number])[] = [
  [0, 700], // spoczynek — oryginał
  [1, 95], // unosi tułów, przenosi ciężar
  [2, 110], // podnosi przednie łapy
  [3, 125], // przykuca przed skokiem
  [4, 100], // przenosi ciężar na tylne łapy
  [5, 90], // odbija się za regał
  [6, 80], // opada za regał
  [7, 80], // znika za blatem
  [8, 70], // ostatni fragment grzbietu
  [9, 1050], // całkowicie schowany
  [10, 80], // wychyla uszy
  [11, 90], // wychyla głowę
  [12, 100], // wychyla głowę wyżej
  [13, 540], // wystają tylko głowa i uszy
  [14, 80], // przymyka oczy
  [15, 120], // mruga
  [16, 80], // otwiera oczy
  [17, 550], // rozgląda się
  [18, 100], // chowa głowę
  [19, 90], // chowa uszy
  [20, 80], // znika
  [21, 1050], // ponownie całkowicie schowany
  [22, 75], // odbicie od podłoża za regałem
  [23, 75], // unosi głowę i przednie łapy
  [24, 80], // wyciąga przednie łapy
  [25, 90], // wydłuża ciało podczas skoku
  [26, 110], // szczyt skoku — przednie łapy w przód
  [27, 90], // opuszcza przednie łapy do lądowania
  [28, 135], // ląduje, ugina łapy
  [29, 125], // amortyzuje i składa tylne łapy
  [30, 180], // układa się na książkach
  [31, 950], // spoczynek — oryginał
];

/** Klatki autora, które są dokładnie takie same jak wskazana (generator to sprawdza). */
export const JUMP_SAME: Readonly<Record<number, number>> = { 16: 14, 17: 13, 21: 9 };
/** Klatka autora będąca oryginałem (spoczynek). */
export const isJumpRest = (frame: number) => frame === 0 || frame === 31;

/** Klatki w arkuszu skoku, w tej kolejności. */
export const JUMP_CELLS = JUMP_STEPS.map(([frame]) => frame).filter((frame) => !isJumpRest(frame) && !(frame in JUMP_SAME));

const JUMP_COLUMNS = 4;
export const JUMP_SHEET = {
  width: Math.max(DISPLAY_WIDTH, JUMP_COLUMNS * JUMP.width),
  height: DISPLAY_HEIGHT + Math.ceil(JUMP_CELLS.length / JUMP_COLUMNS) * JUMP.height,
} as const;

/** Położenie komórki klatki skoku w arkuszu skoku (px CSS); tło skoku jest w (0, 0). */
export function jumpCell(frame: number) {
  const i = JUMP_CELLS.indexOf(JUMP_SAME[frame] ?? frame);
  if (i < 0) throw new Error(`klatka skoku ${frame} nie ma komórki`);
  return { x: (i % JUMP_COLUMNS) * JUMP.width, y: DISPLAY_HEIGHT + Math.floor(i / JUMP_COLUMNS) * JUMP.height };
}
