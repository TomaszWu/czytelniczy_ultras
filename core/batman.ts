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
import hapsManifest from '../src/assets/brand/batman-haps/animation.json';
import sleepManifest from '../src/assets/brand/batman-sen/animation.json';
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
 * Osobny arkusz batman-skok-1x/2x.webp (wspólny dla chowania się i „Haps”, niżej):
 * - komórka 232×140 w lewym górnym rogu: tło — oryginał bez obszaru JUMP (ta część sceny w żadnej klatce się nie zmienia);
 * - pod nią komórki JUMP kolejnych klatek (bez oryginału i powtórzeń), po JUMP_COLUMNS w rzędzie: najpierw chowanie się,
 *   potem „Haps”.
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

// ---------------------------------------------------------------- „Haps” (klatki autora)

/**
 * „Haps”: kot unosi zad, czai się i dwa razy próbuje złapać kursor łapą, po czym wraca do leżenia — 28 klatek autora
 * (animowany WebP batman-haps-final.webp, 2026-12-06; bezstratny) odtwarzanych wyłącznie według manifestu
 * src/assets/brand/batman-haps/animation.json (kolejność i czasy z pliku autora, nazwy klatek z jego planszy).
 * Klatki 0 i 27 to oryginał; pozostałe różnią się od niego tylko sylwetką kota (wycinki w src/assets/brand/batman-haps/).
 */
export const HAPS_PHASES = ['przygotowanie', 'chwyt_1', 'chwyt_2', 'powrot'] as const;
export type HapsPhase = (typeof HAPS_PHASES)[number];

export interface HapsStep {
  /** numer klatki autora (frames/frame-NN.png, od 0) */
  frame: number;
  /** czas wyświetlania (ms) */
  ms: number;
  phase: HapsPhase;
}

export const HAPS_STEPS: readonly HapsStep[] = hapsManifest.timeline.map(({ frame, duration_ms, phase }) => {
  const number = /^frames\/frame-(\d+)\.png$/.exec(frame)?.[1];
  if (!number || !HAPS_PHASES.includes(phase as HapsPhase)) throw new Error(`batman-haps/animation.json: nieznany krok ${frame} (${phase})`);
  return { frame: Number(number), ms: duration_ms, phase: phase as HapsPhase };
});

/** Klatki „Haps” identyczne ze wskazaną (sprawdzone przy eksporcie: content-private/warsztat/batman-haps/eksport.mts). */
export const HAPS_SAME: Readonly<Record<number, number>> = {
  8: 5, // gotowość = czajenie
  ...{ 13: 10, 14: 9, 15: 5 }, // cofnięcie i podkurczenie łapy, przerwa — te same pozy co w wyciągnięciu
  ...{ 16: 9, 17: 10, 18: 11, 19: 12, 20: 10, 21: 9, 22: 5 }, // drugi chwyt = pierwszy
  ...{ 23: 4, 24: 3, 25: 2, 26: 1 }, // powrót = przygotowanie od końca
};
export const isHapsRest = (frame: number) => frame === 0 || frame === 27;
export const HAPS_CELLS = HAPS_STEPS.map(({ frame }) => frame).filter((frame) => !isHapsRest(frame) && !(frame in HAPS_SAME));

// ---------------------------------------------------------------- zasypianie (klatki autora)

/**
 * Zasypianie: kot powoli opuszcza głowę, zamyka oczy i zasypia na przednich łapach; śpi do zbliżenia kursora, wtedy
 * się budzi — 7 klatek autora (batman-zasypianie-dla-claude.zip, 2026-12-06) według jego manifestu
 * src/assets/brand/batman-sen/animation.json (kopia bez zmian): `sleep` raz, potem stoi na `sleep_hold` bez zapętlania,
 * na zbliżenie kursora `wake` i z powrotem `idle` (oryginał). Klatka 0 to oryginał; 1–6 różnią się od niego tylko
 * głową i łapami (wycinki w src/assets/brand/batman-sen/).
 */
export interface SleepStep {
  /** numer klatki autora (frames/frame-NN.png, od 0) */
  frame: number;
  /** czas wyświetlania (ms) */
  ms: number;
}
const sleepFrame = (file: string) => {
  const number = /^frames\/frame-(\d+)\.png$/.exec(file)?.[1];
  if (!number) throw new Error(`batman-sen/animation.json: nieznana klatka ${file}`);
  return Number(number);
};
const sleepSteps = (steps: { file: string; duration_ms: number }[]) => steps.map(({ file, duration_ms }) => ({ frame: sleepFrame(file), ms: duration_ms }));
export const SLEEP_STEPS: readonly SleepStep[] = sleepSteps(sleepManifest.sleep);
export const WAKE_STEPS: readonly SleepStep[] = sleepSteps(sleepManifest.wake);
/** Klatka, na której kot śpi (bez zapętlania). */
export const SLEEP_HOLD = sleepFrame(sleepManifest.sleep_hold);
export const isSleepRest = (frame: number) => frame === sleepFrame(sleepManifest.idle);
export const SLEEP_CELLS = [...new Set([...SLEEP_STEPS, ...WAKE_STEPS].map(({ frame }) => frame))].filter((frame) => !isSleepRest(frame)).sort((a, b) => a - b);
/** Zasypia po tylu ms (losowo z przedziału) bez interakcji z kotem — propozycja autora: 45–60 s. */
export const SLEEP_AFTER_MS = [45_000, 60_000] as const;
/** Drzemka na koniec serii zaczepek (ziewnięcie, potem sen): tyle ms śpi (losowo z przedziału) — kursor go nie budzi, budzi się sam. */
export const NAP_MS = [55_000, 65_000] as const;

/** Kot w spoczynku (px CSS względem regału) — w niego celuje zaczepka kursorem. */
export const CAT = { x: 67, y: 0, width: 109, height: 74 } as const;

/**
 * Zaczepka kursorem. Prowokacja = wejście kursora myszy na kota (CAT z marginesem `near` px); kolejna liczy się dopiero
 * po odsunięciu kursora i ponownym wejściu (osobne wejścia dzieli co najmniej `gapMs` — drganie na krawędzi to jedno).
 * Reakcje po kolei (`reactions`, decyzja autora 2026-12-06): 1. i 2. — „Haps”, 3. — ucieczka za regał (chowanie się),
 * 4. — ziewnięcie i od razu drzemka (`nap`, ok. minuty — NAP_MS; poprawka autora 2026-12-06: „po ziewnięciu
 * powinien zasnąć na minutę”); potem licznik od zera. Zbliżenie kursora do kota śpiącego z nudów (SLEEP_AFTER_MS) tylko go
 * budzi — to nie jest prowokacja. Seria przepada, gdy kolejna prowokacja nie nastąpi w `windowMs` od końca
 * poprzedniej reakcji. Wejścia w trakcie reakcji się nie liczą.
 */
export type Reaction = 'haps' | 'hide' | 'yawn' | 'sleep' | 'nap';
export const PROVOCATION = {
  reactions: ['haps', 'haps', 'hide', 'nap'] as readonly Reaction[],
  near: 8,
  gapMs: 300,
  windowMs: 10_000,
} as const;

const JUMP_COLUMNS = 3;
const SHEET_CELLS = JUMP_CELLS.length + HAPS_CELLS.length + SLEEP_CELLS.length;
export const JUMP_SHEET = {
  width: Math.max(DISPLAY_WIDTH, JUMP_COLUMNS * JUMP.width),
  height: DISPLAY_HEIGHT + Math.ceil(SHEET_CELLS / JUMP_COLUMNS) * JUMP.height,
} as const;

const sheetCell = (i: number) => ({ x: (i % JUMP_COLUMNS) * JUMP.width, y: DISPLAY_HEIGHT + Math.floor(i / JUMP_COLUMNS) * JUMP.height });

/** Położenie komórki klatki chowania się w arkuszu (px CSS); tło jest w (0, 0). */
export function jumpCell(frame: number) {
  const i = JUMP_CELLS.indexOf(JUMP_SAME[frame] ?? frame);
  if (i < 0) throw new Error(`klatka ${frame} nie ma komórki w arkuszu`);
  return sheetCell(i);
}

/** Położenie komórki klatki „Haps” w arkuszu (px CSS) — za klatkami chowania się. */
export function hapsCell(frame: number) {
  const i = HAPS_CELLS.indexOf(HAPS_SAME[frame] ?? frame);
  if (i < 0) throw new Error(`klatka Haps ${frame} nie ma komórki w arkuszu`);
  return sheetCell(JUMP_CELLS.length + i);
}

/** Położenie komórki klatki zasypiania w arkuszu (px CSS) — za klatkami „Haps”. */
export function sleepCell(frame: number) {
  const i = SLEEP_CELLS.indexOf(frame);
  if (i < 0) throw new Error(`klatka snu ${frame} nie ma komórki w arkuszu`);
  return sheetCell(JUMP_CELLS.length + HAPS_CELLS.length + i);
}
