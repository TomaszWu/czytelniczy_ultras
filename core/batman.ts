/**
 * Batman — kot autora leżący na regale w zwartym nagłówku podstron — jako żywa postać.
 * Wspólne stałe generatora klatek (scripts/batman.ts), nagłówka (Header.astro) i animacji (src/scripts/batman.ts):
 * układ arkuszy, kroki animacji z manifestów autora, czynności kota i jego pamięć między podstronami (na końcu pliku).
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

// ---------------------------------------------------------------- czynności kota

/** Ziewnięcie z odchyleniem głowy (czasy autora, razem 2,4 s): klatki głowy na zwykłych warstwach, na końcu oryginał. */
export const YAWN_STEPS: readonly (readonly [Frame, number])[] = [
  ['ziewniecie-1', 200], // przymrużenie oczu
  ['ziewniecie-2', 250], // uchyla pyszczek, unosi nos
  ['ziewniecie-3', 300], // odchyla głowę, zamyka oczy, szerzej otwiera szczękę
  ['ziewniecie-4', 850], // pełne ziewnięcie
  ['ziewniecie-5', 350], // zamyka pyszczek, opuszcza głowę
  ['ziewniecie-6', 450], // rozluźnienie, oczy jeszcze zamknięte
  ['spoczynek', 0],
];

/**
 * Kadr: klatka głowy na zwykłych warstwach (`head`) albo klatka autora z arkusza chowania się, „Haps” i snu (`cell`;
 * null = oryginał, czyli zwykłe warstwy w spoczynku) — i czas jej wyświetlania w ms (Infinity = do odwołania).
 */
export type Shot = { head: Frame; ms: number } | { cell: { x: number; y: number } | null; ms: number };

/** Czynność z ustalonym przebiegiem: reakcja na zaczepkę, sen z nudów (`sleep`) albo obudzenie z niego (`wake`). */
export type ActName = Reaction | 'wake';
export const ACTS: readonly ActName[] = ['haps', 'hide', 'yawn', 'sleep', 'nap', 'wake'];
export interface Act {
  name: ActName;
  /** Początek (ms epoki, Date.now()). Czas płynie zawsze, więc z niego wynika, która klatka wypada teraz. */
  since: number;
  /** Długość drzemki po ziewnięciu (ms, NAP_MS) — tylko `nap`. */
  nap?: number;
}

const fromSheet = (
  steps: readonly { frame: number; ms: number }[],
  cell: (frame: number) => { x: number; y: number },
  isRest: (frame: number) => boolean,
): Shot[] => steps.map(({ frame, ms }) => ({ cell: isRest(frame) ? null : cell(frame), ms }));

/** Kadry czynności po kolei, według manifestów autora. Sen z nudów kończy się snem do odwołania (obudzenie = `wake`). */
export function actShots(act: Act): Shot[] {
  const asleep = (ms: number): Shot => ({ cell: sleepCell(SLEEP_HOLD), ms });
  switch (act.name) {
    case 'haps':
      return fromSheet(HAPS_STEPS, hapsCell, isHapsRest);
    case 'hide':
      return fromSheet(JUMP_STEPS, jumpCell, isJumpRest);
    case 'yawn':
      return YAWN_STEPS.map(([head, ms]) => ({ head, ms }));
    case 'sleep':
      return [...fromSheet(SLEEP_STEPS, sleepCell, isSleepRest), asleep(Infinity)];
    case 'wake':
      return fromSheet(WAKE_STEPS, sleepCell, isSleepRest);
    case 'nap':
      return [
        ...actShots({ name: 'yawn', since: act.since }),
        ...fromSheet(SLEEP_STEPS, sleepCell, isSleepRest),
        asleep(act.nap ?? NAP_MS[0]),
        ...fromSheet(WAKE_STEPS, sleepCell, isSleepRest),
      ];
  }
}

/** Koniec czynności (ms epoki); Infinity — sen z nudów, aż kursor obudzi kota. */
export function actEnd(act: Act): number {
  return actShots(act).reduce((end, { ms }) => end + ms, act.since);
}

/** Czy czynność potrzebuje arkusza klatek autora (pobieranego tylko przy myszy). */
export const usesSheet = (act: Act) => act.name !== 'yawn';

// ---------------------------------------------------------------- pamięć między podstronami

/**
 * Pamięć kota w karcie przeglądarki (sessionStorage; docs/batman.md, docs/prywatnosc.md): czynność w toku z jej
 * początkiem, seria zaczepek i ostatnia interakcja. Dzięki niej na kolejnej podstronie, po odświeżeniu i „wstecz” kot
 * żyje dalej tak, jakby czas płynął także pod nieobecność. Bez identyfikatorów; czasy w ms epoki (Date.now()).
 */
export const MEMORY_KEY = 'ultras:batman';
export const MEMORY_VERSION = 1;

export interface Life {
  /** czynność w toku (null — spoczynek, czyli zwykłe życie: mruganie, uszy, ziewanie) */
  act: Act | null;
  /** seria zaczepek: ile już było, ostatnia prowokacja i koniec ostatniej reakcji (0 = nigdy) */
  provocations: number;
  lastProvocation: number;
  lastReaction: number;
  /** ostatnia interakcja (kursor przy kocie, koniec reakcji) i po ilu ms bez niej kot zasypia (SLEEP_AFTER_MS) */
  lastInteraction: number;
  sleepAfter: number;
}

export interface Memory extends Life {
  v: typeof MEMORY_VERSION;
  /**
   * Dla skryptu w nagłówku, który przed wyświetleniem regału sprawdza, czy kot jest w spoczynku (Header.astro):
   * do kiedy trwa czynność (0 — żadna, null — sen do odwołania) i kiedy kot zaśnie z nudów (null — nie zaśnie, bez myszy).
   */
  away: number | null;
  sleepAt: number | null;
}

/** Kot od nowa: w spoczynku, bez zaczepek; czas do zaśnięcia z nudów liczy się od teraz. */
export const freshLife = (now: number, sleepAfter: number): Life => ({
  act: null,
  provocations: 0,
  lastProvocation: 0,
  lastReaction: 0,
  lastInteraction: now,
  sleepAfter,
});

/** Zapis z podpowiedzią dla skryptu w nagłówku. `sheet` — kot może zasnąć (przy myszy, z arkuszem klatek). */
export function toMemory(life: Life, sheet: boolean): Memory {
  const end = life.act ? actEnd(life.act) : 0;
  return {
    v: MEMORY_VERSION,
    ...life,
    away: end === Infinity ? null : end,
    sleepAt: sheet && end !== Infinity ? Math.max(life.lastInteraction, end) + life.sleepAfter : null,
  };
}

const isTime = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const within = (value: number, [min, max]: readonly [number, number]) => value >= min && value <= max;

/** Odczyt pamięci: brak, uszkodzony zapis albo inna wersja = null (kot zaczyna od nowa). */
export function readMemory(raw: string | null): Life | null {
  let data: unknown;
  try {
    data = JSON.parse(raw ?? 'null');
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const { v, act, provocations, lastProvocation, lastReaction, lastInteraction, sleepAfter } = data as Record<string, unknown>;
  if (v !== MEMORY_VERSION || !isTime(lastProvocation) || !isTime(lastReaction) || !isTime(lastInteraction)) return null;
  if (!isTime(sleepAfter) || !within(sleepAfter, SLEEP_AFTER_MS)) return null;
  if (!Number.isInteger(provocations) || !within(provocations as number, [0, PROVOCATION.reactions.length - 1])) return null;
  let current: Act | null = null;
  if (act !== null) {
    if (!act || typeof act !== 'object') return null;
    const { name, since, nap } = act as Record<string, unknown>;
    if (!ACTS.includes(name as ActName) || !isTime(since)) return null;
    if (name === 'nap' ? !isTime(nap) || !within(nap, NAP_MS) : nap !== undefined) return null;
    current = { name: name as ActName, since, ...(name === 'nap' ? { nap: nap as number } : {}) };
  }
  return { act: current, provocations: provocations as number, lastProvocation, lastReaction, lastInteraction, sleepAfter };
}

/**
 * Co działo się pod nieobecność — czas płynie także wtedy. Czynność w toku trwa dalej (od klatki, która wypada teraz);
 * zakończona = od jej końca spoczynek (koniec reakcji to ostatnia reakcja i interakcja); po `sleepAfter` bez interakcji
 * kot zasnął (sen z nudów od tamtej chwili) — o ile mógł (`sheet`: mysz i arkusz klatek). Czynność, której nie da się
 * pokazać (bez arkusza) albo z początkiem w przyszłości (przestawiony zegar), kończy się teraz.
 * Zwraca stan na „teraz”; `act` to czynność do dokończenia albo null.
 */
export function settle(life: Life, now: number, sheet: boolean): Life {
  let { act, provocations, lastReaction, lastInteraction } = life;
  if (act) {
    const end = act.since > now || (!sheet && usesSheet(act)) ? now : actEnd(act);
    if (end > now) return life;
    lastReaction = Math.max(lastReaction, end);
    lastInteraction = Math.max(lastInteraction, end);
    act = null;
  }
  const sleepAt = lastInteraction + life.sleepAfter;
  if (sheet && sleepAt <= now) {
    act = { name: 'sleep', since: sleepAt };
    provocations = 0; // po śnie seria zaczepek od początku
  }
  return { ...life, act, provocations, lastReaction, lastInteraction };
}
