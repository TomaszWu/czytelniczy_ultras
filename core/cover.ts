/**
 * Napis na okładce książki, którą trzyma Ultras (nagłówek strony): tytuł lektury jako prawdziwa bitmapa.
 *
 * - Własny font bitmapowy 5 px (wielkie litery, polskie znaki, cyfry), rysowany w siatce pikseli sprite'a
 *   `src/assets/brand/ultras-reading.webp` (342 × 334). Piksel tekstu = 2 albo 1,5 piksela sprite'a.
 * - Napis jest obrócony jak okładka (górna krawędź przy kartkach opada w lewo), a obrót liczymy
 *   metodą najbliższego sąsiada w siatce sprite'a: piksele zostają kwadratowe i zgodne z postacią.
 * - Na okładkę trafia tylko tekst, który mieści się w całości na ciemnej przedniej okładce
 *   (maska liczona z samego sprite'a). Kolejno: pełny tytuł, potem pierwszy człon (przed „. ”, „: ” itd.).
 *   Gdy nic się nie mieści, zwracamy null — książka nie bierze udziału w losowaniu (decyzja autora).
 *
 * Moduł jest czysty (bez sharp i plików) — maskę podaje wywołujący (src/lib/cover.ts, testy).
 */

/** Obszar sprite'a, w którym leży okładka (współrzędne pikseli sprite'a). Bitmapa napisu ma dokładnie ten rozmiar. */
export const COVER_REGION = { x: 92, y: 200, width: 91, height: 96 } as const;
/** Punkt na ciemnej przedniej okładce, od którego liczymy maskę. */
const SEED = { x: 140, y: 250 };
/** Jasność (średnia RGB), poniżej której piksel należy do ciemnej okładki. */
const DARK = 58;
/** Kąt napisu: równolegle do krawędzi kartek (tekst wznosi się w prawo). */
export const COVER_ANGLE = (-22 * Math.PI) / 180;
/** Kremowo-złoty kolor liter (jak w referencji autora). */
export const COVER_COLOR = [223, 209, 173] as const;
/** Możliwe środki bloku tekstu (piksele sprite'a), od najbardziej typowego. */
const CENTERS: [number, number][] = [
  [134, 242], [137, 245], [131, 239], [140, 248], [137, 241], [134, 246], [143, 250], [140, 244],
];
/** Skale (piksele sprite'a na piksel tekstu): większa, gdy się mieści. */
const SCALES = [2, 1.5] as const;
const MAX_LINES = 3;
/** Odstęp między liniami w pikselach tekstu: akcent (2) + litera (5) + ogonek (1). */
const LINE_PITCH = 8;

/**
 * Glify: 5 wierszy litery; opcjonalnie `top` (akcent, 2 wiersze nad literą, z jednym pustym)
 * i `tail` (ogonek, wiersz pod literą; może sięgać o kolumnę dalej, w odstęp). `#` = piksel.
 */
interface Glyph {
  rows: string[];
  top?: string;
  tail?: string;
}

const g = (rows: string, extra: Partial<Glyph> = {}): Glyph => ({ rows: rows.split('/'), ...extra });

const BASE: Record<string, Glyph> = {
  A: g('.#./#.#/###/#.#/#.#'),
  B: g('##./#.#/##./#.#/##.'),
  C: g('.##/#../#../#../.##'),
  D: g('##./#.#/#.#/#.#/##.'),
  E: g('###/#../##./#../###'),
  F: g('###/#../##./#../#..'),
  G: g('.##/#../#.#/#.#/.##'),
  H: g('#.#/#.#/###/#.#/#.#'),
  I: g('#/#/#/#/#'),
  J: g('..#/..#/..#/#.#/.#.'),
  K: g('#.#/#.#/##./#.#/#.#'),
  L: g('#../#../#../#../###'),
  M: g('#...#/##.##/#.#.#/#...#/#...#'),
  N: g('#..#/##.#/#.##/#..#/#..#'),
  O: g('.#./#.#/#.#/#.#/.#.'),
  P: g('##./#.#/##./#../#..'),
  Q: g('.#./#.#/#.#/##./.##'),
  R: g('##./#.#/##./#.#/#.#'),
  S: g('.##/#../.#./..#/##.'),
  T: g('###/.#./.#./.#./.#.'),
  U: g('#.#/#.#/#.#/#.#/###'),
  V: g('#.#/#.#/#.#/#.#/.#.'),
  W: g('#...#/#...#/#.#.#/#.#.#/.#.#.'),
  X: g('#.#/#.#/.#./#.#/#.#'),
  Y: g('#.#/#.#/.#./.#./.#.'),
  Z: g('###/..#/.#./#../###'),
  '0': g('###/#.#/#.#/#.#/###'),
  '1': g('.#./##./.#./.#./###'),
  '2': g('##./..#/.#./#../###'),
  '3': g('##./..#/.#./..#/##.'),
  '4': g('#.#/#.#/###/..#/..#'),
  '5': g('###/#../##./..#/##.'),
  '6': g('.##/#../###/#.#/###'),
  '7': g('###/..#/.#./.#./.#.'),
  '8': g('###/#.#/###/#.#/###'),
  '9': g('###/#.#/###/..#/##.'),
  '.': g('././././#'),
  ',': g('././././#', { tail: '#' }),
  ':': g('./#/./#/.'),
  '-': g('../../##/../..'),
  '?': g('##./..#/.#./.../.#.'),
  '!': g('#/#/#/./#'),
  "'": g('#/./././.'),
  '"': g('#.#/.../.../.../...'),
  '(': g('.#/#./#./#./.#'),
  ')': g('#./.#/.#/.#/#.'),
  '&': g('.#./#.#/.#./#.#/.##'),
};

const GLYPHS: Record<string, Glyph> = {
  ...BASE,
  // ogonek po skosie od prawej nogi (w kolumnie odstępu), żeby nie zlał się z literą
  Ą: { ...BASE.A!, tail: '...#' },
  Ę: { ...BASE.E!, tail: '...#' },
  Ć: { ...BASE.C!, top: '..#' },
  Ń: { ...BASE.N!, top: '..#.' },
  Ó: { ...BASE.O!, top: '..#' },
  Ś: { ...BASE.S!, top: '..#' },
  Ź: { ...BASE.Z!, top: '..#' },
  Ż: { ...BASE.Z!, top: '.#.' },
  Ł: g('.#../.##./.#../##../.###'),
};

const SPACE = 3;

/** Wielkie litery; znaki spoza fontu: polskie zostają, inne tracą znaki diakrytyczne, cudzysłowy i myślniki — proste odpowiedniki. */
export function normalize(text: string): string {
  return [...text.toLocaleUpperCase('pl-PL').replace(/[’‘`]/g, "'").replace(/[„”“«»]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim()]
    .map((ch) => (ch === ' ' || GLYPHS[ch] ? ch : ch.normalize('NFD').replace(/\p{M}/gu, '')))
    .join('');
}

/** Czy wszystkie znaki mają glify (po normalizacji). */
export const drawable = (text: string) => [...text].every((ch) => ch === ' ' || Boolean(GLYPHS[ch]));

/** Szerokość linii w pikselach tekstu (odstęp 1 px między znakami). */
export function measure(line: string): number {
  let width = 0;
  const chars = [...line];
  chars.forEach((ch, i) => {
    width += ch === ' ' ? SPACE : GLYPHS[ch]!.rows[0]!.length;
    if (i < chars.length - 1 && ch !== ' ' && chars[i + 1] !== ' ') width += 1;
  });
  return width;
}

/**
 * Teksty do sprawdzenia, od najlepszego. Tytuł z podtytułem („Kocia filozofia. Sens życia…”) — sam tytuł główny,
 * jak na okładce. Bez podtytułu — pełny tytuł, a gdy się nie zmieści, pierwszy człon (przed „, czyli”, „: ”, „ – ”).
 */
export function candidates(title: string): string[] {
  const full = normalize(title);
  const main = full.split('. ')[0]!.trim();
  const first = main.split(/: |, CZYLI | - /)[0]!.trim();
  return [...new Set([main, first])].map((text) => text.replace(/[.,:;]+$/, '')).filter((text) => text && drawable(text));
}

/** Jednoliterowe słowo (W, Z, I, O…) nie może kończyć linii ani stać w niej samo (polska typografia). */
const orphan = (line: string) => /(^|\s)\S$/u.test(line);

/** Podziały słów na 1–3 linie (bez dzielenia słów): najpierw mniej linii, potem równiejsze. */
export function wraps(text: string): string[][] {
  const words = text.split(' ');
  const out: string[][] = [];
  const walk = (start: number, lines: string[]) => {
    if (start === words.length) return void out.push(lines);
    if (lines.length === MAX_LINES) return;
    for (let end = start + 1; end <= words.length; end++) walk(end, [...lines, words.slice(start, end).join(' ')]);
  };
  walk(0, []);
  const spread = (lines: string[]) => Math.max(...lines.map(measure));
  return out
    .filter((lines) => lines.length === 1 || lines.slice(0, -1).every((line) => !orphan(line)))
    .sort((a, b) => a.length - b.length || spread(a) - spread(b));
}

export interface CoverLayout {
  lines: string[];
  scale: number;
  /** Środek bloku tekstu w pikselach sprite'a. */
  x: number;
  y: number;
}

/** Bitmapa linii w pikselach tekstu (wyśrodkowane), wiersz 0 = akcent pierwszej linii; +1 kolumna na ogonek na końcu linii. */
function textBitmap(lines: string[]) {
  const inner = Math.max(...lines.map(measure));
  const width = inner + 1;
  const height = lines.length * LINE_PITCH - 1;
  const bits = new Uint8Array(width * height);
  lines.forEach((line, li) => {
    let x = Math.floor((inner - measure(line)) / 2);
    const base = li * LINE_PITCH + 2; // wiersz górny litery
    const chars = [...line];
    chars.forEach((ch, i) => {
      if (ch === ' ') return void (x += SPACE);
      const glyph = GLYPHS[ch]!;
      const put = (gx: number, gy: number) => {
        if (gx >= 0 && gx < width && gy >= 0 && gy < height) bits[gy * width + gx] = 1;
      };
      glyph.rows.forEach((row, ry) => [...row].forEach((c, rx) => c === '#' && put(x + rx, base + ry)));
      if (glyph.top) [...glyph.top].forEach((c, rx) => c === '#' && put(x + rx, base - 2));
      if (glyph.tail) [...glyph.tail].forEach((c, rx) => c === '#' && put(x + rx, base + 5));
      x += glyph.rows[0]!.length + (i < chars.length - 1 && chars[i + 1] !== ' ' ? 1 : 0);
    });
  });
  return { width, height, bits, centerX: inner / 2 };
}

/** Próbki na bok piksela sprite'a i próg pokrycia: piksel jest literą, gdy tekst zakrywa ≥ COVERAGE jego powierzchni. */
const SUB = 4;
const COVERAGE = 0.25;

/**
 * Napis obrócony w siatce sprite'a: maska o rozmiarze COVER_REGION (1 = piksel litery).
 * Odwzorowanie odwrotne z nadpróbkowaniem: każdy piksel sprite'a jest w całości literą albo tłem (bez półtonów),
 * a cienkie kreski przy skali 1,5 nie znikają po obrocie.
 */
export function rasterize(layout: CoverLayout): Uint8Array {
  const text = textBitmap(layout.lines);
  const out = new Uint8Array(COVER_REGION.width * COVER_REGION.height);
  const cos = Math.cos(COVER_ANGLE);
  const sin = Math.sin(COVER_ANGLE);
  const need = Math.ceil(COVERAGE * SUB * SUB);
  for (let ry = 0; ry < COVER_REGION.height; ry++) {
    for (let rx = 0; rx < COVER_REGION.width; rx++) {
      let hits = 0;
      for (let sy = 0; sy < SUB; sy++) {
        for (let sx = 0; sx < SUB; sx++) {
          // punkt próbki względem środka bloku, obrót odwrotny, potem do pikseli tekstu
          const dx = COVER_REGION.x + rx + (sx + 0.5) / SUB - layout.x;
          const dy = COVER_REGION.y + ry + (sy + 0.5) / SUB - layout.y;
          const tx = Math.floor((dx * cos + dy * sin) / layout.scale + text.centerX);
          const ty = Math.floor((-dx * sin + dy * cos) / layout.scale + text.height / 2);
          if (tx >= 0 && ty >= 0 && tx < text.width && ty < text.height && text.bits[ty * text.width + tx]) hits++;
        }
      }
      if (hits >= need) out[ry * COVER_REGION.width + rx] = 1;
    }
  }
  return out;
}

/** Maska ciemnej przedniej okładki w obszarze COVER_REGION (z obwódką 1 px zapasu), z pikseli RGBA sprite'a. */
export function coverMask(rgba: Uint8Array | Buffer, spriteWidth: number): Uint8Array {
  const { x: ox, y: oy, width, height } = COVER_REGION;
  const dark = new Uint8Array(width * height);
  const isDark = (x: number, y: number) => {
    const i = ((oy + y) * spriteWidth + ox + x) * 4;
    return rgba[i + 3]! > 0 && (rgba[i]! + rgba[i + 1]! + rgba[i + 2]!) / 3 < DARK;
  };
  const stack: [number, number][] = [[SEED.x - ox, SEED.y - oy]];
  dark[(SEED.y - oy) * width + SEED.x - ox] = 1;
  while (stack.length) {
    const [x, y] = stack.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height || dark[ny * width + nx] || !isDark(nx, ny)) continue;
      dark[ny * width + nx] = 1;
      stack.push([nx, ny]);
    }
  }
  // zapas 1 px od krawędzi okładki (kartek, grzbietu, dłoni)
  const safe = new Uint8Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let all = true;
      for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (!dark[(y + dy) * width + x + dx]) all = false;
      safe[y * width + x] = all ? 1 : 0;
    }
  }
  return safe;
}

/** Czy cały napis leży na ciemnej okładce. */
export function fits(layout: CoverLayout, mask: Uint8Array): boolean {
  const pixels = rasterize(layout);
  let any = false;
  for (let i = 0; i < pixels.length; i++) {
    if (!pixels[i]) continue;
    any = true;
    if (!mask[i]) return false;
  }
  return any;
}

/** Najlepszy układ napisu dla tytułu albo null, gdy nie mieści się ani pełny tytuł, ani jego pierwszy człon. */
export function coverText(title: string, mask: Uint8Array): CoverLayout | null {
  for (const text of candidates(title)) {
    const options = wraps(text);
    for (const scale of SCALES) {
      for (const lines of options) {
        // szybkie odrzucenie: za szeroko albo za wysoko nawet na najszerszym pasie okładki
        if (Math.max(...lines.map(measure)) * scale > 80 || (lines.length * LINE_PITCH - 1) * scale > 60) continue;
        for (const [x, y] of CENTERS) {
          const layout = { lines, scale, x, y };
          if (fits(layout, mask)) return layout;
        }
      }
    }
  }
  return null;
}
