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
import manifest from '../src/assets/brand/batman-skok/animation.json';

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

// ---------------------------------------------------------------- chowanie się za regał (klatki autora)

/**
 * Chowanie się za regał: zeskok, trzy wychylenia (patrzy; mruga; rusza uchem) i jeden wyskok z powrotem na półkę —
 * 50 klatek autora (pakiet batman-skoki-kolejnosc-dla-claude.zip, 2026-12-05) odtwarzanych wyłącznie według jego
 * manifestu: src/assets/brand/batman-skok/animation.json (kopia bez zmian; kolejność klatek, czasy, etapy).
 * Klatki są takie, jakie dostarczył autor — bez skalowania kota, dorysowywania i nowych pozycji.
 *
 * Każda klatka to cała scena 1317 × 794. Klatki 1 i 50 to oryginał (spoczynek); pozostałe różnią się od niego tylko
 * w obszarze kota, więc w repozytorium leży wycinek tego obszaru z każdej różnej klatki (scripts/batman.ts).
 * Osobny arkusz batman-skok-1x/2x.webp:
 * - komórka 232×140 w lewym górnym rogu: tło — oryginał bez obszaru JUMP (ta część sceny w żadnej klatce się nie zmienia);
 * - pod nią komórki JUMP kolejnych klatek (bez oryginału i powtórzeń), po JUMP_COLUMNS w rzędzie.
 */
/** Obszar, w którym klatki różnią się od oryginału (px CSS względem regału; generator sprawdza, że nic nie wychodzi poza). */
export const JUMP = { x: 52, y: 0, width: 156, height: 76 } as const;

/** Etapy z manifestu autora (pole „phase”), w kolejności odtwarzania. */
export const PHASES = ['descent', 'hidden', 'peek_1', 'peek_2_blink', 'peek_3_ear', 'return'] as const;
export type Phase = (typeof PHASES)[number];

/**
 * Tempo etapów: mnożnik czasów z manifestu (1 = czasy autora; 0.8 = o 20% szybciej, 1.5 = o połowę wolniej).
 * Kolejność klatek zawsze jest taka jak w manifeście — tu zmienia się tylko czas ich wyświetlania.
 */
export const PHASE_TEMPO: Readonly<Record<Phase, number>> = {
  descent: 1, // zeskok za regał (klatki 1–9)
  hidden: 1, // ukrycie (10, 18, 30, 42)
  peek_1: 1, // 1. wychylenie — patrzy (11–17)
  peek_2_blink: 1, // 2. wychylenie — patrzy i mruga (19–29)
  peek_3_ear: 1, // 3. wychylenie — patrzy i rusza uchem (31–41)
  return: 1, // wyskok i lądowanie (43–50)
};

export interface JumpStep {
  /** numer klatki autora (frames/frame-NN.png) */
  frame: number;
  /** czas wyświetlania (ms) */
  ms: number;
  phase: Phase;
}

/** Kroki animacji w kolejności manifestu: klatka, czas (× PHASE_TEMPO), etap. */
export const JUMP_STEPS: readonly JumpStep[] = manifest.timeline.map(({ frame, duration_ms, phase }) => {
  const number = /^frames\/frame-(\d+)\.png$/.exec(frame)?.[1];
  if (!number || !PHASES.includes(phase as Phase)) throw new Error(`animation.json: nieznany krok ${frame} (${phase})`);
  return { frame: Number(number), ms: Math.round(duration_ms * PHASE_TEMPO[phase as Phase]), phase: phase as Phase };
});

/** Klatki autora, które są dokładnie takie same jak wskazana (sprawdzone na plikach PNG z pakietu przy eksporcie). */
export const JUMP_SAME: Readonly<Record<number, number>> = {
  ...{ 18: 10, 30: 10, 42: 10 }, // ukrycie
  ...{ 19: 11, 20: 12, 21: 13, 31: 11, 32: 12, 33: 13 }, // wysuwanie głowy jak w 1. wychyleniu
  ...{ 22: 14, 26: 14, 34: 14, 38: 14 }, // głowa wychylona, patrzy
  ...{ 27: 15, 28: 16, 29: 17, 39: 15, 40: 16, 41: 17 }, // chowanie głowy jak w 1. wychyleniu
  25: 23, // mrugnięcie: przymknięte oczy przed zamkniętymi i po nich
};
/** Klatki autora będące oryginałem (spoczynek na początku i po lądowaniu). */
export const isJumpRest = (frame: number) => frame === 1 || frame === 50;

/** Klatki w arkuszu, w tej kolejności (bez oryginału i powtórzeń). */
export const JUMP_CELLS = JUMP_STEPS.map(({ frame }) => frame).filter((frame) => !isJumpRest(frame) && !(frame in JUMP_SAME));

/** Kot w spoczynku (px CSS względem regału) — w niego celuje zaczepka kursorem. */
export const CAT = { x: 67, y: 0, width: 109, height: 74 } as const;

/**
 * Zaczepka kursorem (DLA_CLAUDE.md autora: „po trzeciej odrębnej prowokacji kursorem odtwórz animację raz”).
 * Prowokacja = wejście kursora myszy na kota (CAT z marginesem `near` px). Osobne wejścia dzieli co najmniej `gapMs`
 * (drganie kursora na krawędzi to jedno wejście); seria przepada, gdy kolejne wejście nie nastąpi w `windowMs`.
 * Po animacji przerwa `cooldownMs`.
 */
export const PROVOCATION = { count: 3, near: 8, gapMs: 300, windowMs: 10_000, cooldownMs: 60_000 } as const;

const JUMP_COLUMNS = 3;
export const JUMP_SHEET = {
  width: Math.max(DISPLAY_WIDTH, JUMP_COLUMNS * JUMP.width),
  height: DISPLAY_HEIGHT + Math.ceil(JUMP_CELLS.length / JUMP_COLUMNS) * JUMP.height,
} as const;

/** Położenie komórki klatki autora w arkuszu (px CSS); tło jest w (0, 0). */
export function jumpCell(frame: number) {
  const i = JUMP_CELLS.indexOf(JUMP_SAME[frame] ?? frame);
  if (i < 0) throw new Error(`klatka ${frame} nie ma komórki w arkuszu`);
  return { x: (i % JUMP_COLUMNS) * JUMP.width, y: DISPLAY_HEIGHT + Math.floor(i / JUMP_COLUMNS) * JUMP.height };
}
