/**
 * npm run batman:frames                        — arkusze animacji Batmana z oryginalnej grafiki regału.
 * npm run batman:frames -- --podglad <katalog> — dodatkowo warstwy i klatki w pełnej rozdzielczości (PNG).
 *
 * Wejście: src/assets/brand/regal-batman.webp — oryginał autora (kopia zapasowa, nigdy nie jest zmieniany)
 * i src/assets/brand/batman-ziewanie/faza-01…06.webp — twarz z klatek ziewnięcia (z referencji autora).
 * Wyjście: src/assets/brand/batman-1x.webp i batman-2x.webp — arkusze w rozmiarze wyświetlania (układ: core/batman.ts),
 * oraz obrazy statyczne regału złożone z tych arkuszy (bezstratnie, więc warstwy = obraz co do piksela):
 * batman-regal-1x/2x.webp — kot w spoczynku (motywy Klasyka i Harlequin), batman-regal-sen-1x/2x.webp — kot śpi
 * na klatce autora `sleep_hold` (motyw Noir; docs/motywy.md).
 * Uruchomić ponownie po zmianie oryginału, klatek albo wysokości regału (DISPLAY_HEIGHT).
 *
 * Kontury (2026-12-19, docs/motywy.md): oryginał i klatki autora mają wokół rysunku półprzezroczystą ciemną poświatę —
 * resztkę tła, na którym powstały (na ciemnym nagłówku niewidoczną, na różowym — brudne obwódki uszu, grzbietu, liści).
 * Dlatego alfa jest zero-jedynkowa: przed pomniejszeniem (≥ 50% → kryjący piksel, mniej → przezroczysty; barwy bez
 * zmian, bez progowania kolorów) i po nim (schodkowe krawędzie pixel artu zamiast rozmytych). Ten sam krok dla
 * oryginału i każdej klatki, więc warstwy dalej zgadzają się z obrazem statycznym co do piksela.
 *
 * Warstwy (wszystko z pikseli oryginału):
 * - regał z książkami i aloesem bez kota — miejsca zasłonięte przez kota odtworzone z sąsiednich pikseli
 *   (wierzch niebieskiej książki pod łapami, deska pod brzuchem z odcinka deski obok kota);
 * - kot: wyłącznie jego piksele; w klatkach mrugania i uszu zmienione są tylko fragmenty niezbędne do ruchu
 *   (powieki, zgięte uszy). W klatkach ziewnięcia zmieniona jest tylko twarz (gotowe wycinki, niżej).
 *
 * Chowanie się za regał: osobny arkusz batman-skok-1x/2x.webp z 50 klatek autora (28 różnych; wycinki
 * w src/assets/brand/batman-skok/, kolejność i czasy w jego animation.json — core/batman.ts). Klatki bez zmian.
 * W tym samym arkuszu „Haps” (28 klatek autora, 11 różnych; wycinki w src/assets/brand/batman-haps/) i zasypianie
 * (7 klatek autora, 6 bez oryginału; wycinki w src/assets/brand/batman-sen/).
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {
  DISPLAY_HEIGHT,
  DISPLAY_WIDTH,
  FRAMES,
  FULL_CELLS,
  HAPS_CELLS,
  HAPS_SAME,
  HEAD,
  SLEEP_CELLS,
  SLEEP_HOLD,
  JUMP,
  JUMP_CELLS,
  JUMP_SAME,
  JUMP_SHEET,
  SHEET,
  SOURCE,
  fullCell,
  hapsCell,
  headCell,
  jumpCell,
  sleepCell,
  type Frame,
  type FullCell,
} from '../core/batman.ts';

const INPUT = 'src/assets/brand/regal-batman.webp';
const OUTPUT = (density: number) => `src/assets/brand/batman-${density}x.webp`;
const JUMP_OUTPUT = (density: number) => `src/assets/brand/batman-skok-${density}x.webp`;
const STATIC_OUTPUT = (density: number) => `src/assets/brand/batman-regal-${density}x.webp`;
const ASLEEP_OUTPUT = (density: number) => `src/assets/brand/batman-regal-sen-${density}x.webp`;
const previewIndex = process.argv.indexOf('--podglad');
const previewDir = previewIndex > 0 ? process.argv[previewIndex + 1] : undefined;

type RGBA = [number, number, number, number];
type Point = [number, number];
const CLEAR: RGBA = [0, 0, 0, 0];

class Bitmap {
  readonly data: Uint8ClampedArray;
  constructor(
    readonly width: number,
    readonly height: number,
    data?: Uint8ClampedArray,
  ) {
    this.data = data ?? new Uint8ClampedArray(width * height * 4);
  }
  clone() {
    return new Bitmap(this.width, this.height, this.data.slice());
  }
  has(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }
  get(x: number, y: number): RGBA {
    if (!this.has(x, y)) return CLEAR;
    const i = (y * this.width + x) * 4;
    return [this.data[i]!, this.data[i + 1]!, this.data[i + 2]!, this.data[i + 3]!];
  }
  set(x: number, y: number, color: RGBA) {
    if (this.has(x, y)) this.data.set(color, (y * this.width + x) * 4);
  }
  alpha(x: number, y: number) {
    return this.has(x, y) ? this.data[(y * this.width + x) * 4 + 3]! : 0;
  }
  /** Zostawia tylko piksele spełniające warunek (reszta przezroczysta). */
  keep(test: (x: number, y: number) => boolean) {
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) if (!test(x, y)) this.set(x, y, CLEAR);
    return this;
  }
}

async function load(file: string) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== SOURCE.width || info.height !== SOURCE.height) {
    throw new Error(`${file}: ${info.width}×${info.height}, oczekiwano ${SOURCE.width}×${SOURCE.height}`);
  }
  return new Bitmap(info.width, info.height, new Uint8ClampedArray(data));
}

// ---------------------------------------------------------------- kot i regał

/**
 * Obszar, w którym leżą piksele kota (współrzędne oryginału). Wyłączone: liście aloesu, deska obok kota
 * i stos książek pod łapami — z wyjątkiem cienia, który kot rzuca na niebieską książkę.
 */
function inCatRegion(x: number, y: number) {
  if (x < 383 || x > 992 || y < 0 || y >= 420) return false;
  if (y < 305 && x > 986) return false; // liście aloesu
  if (y >= 387 && x >= 988) return false; // deska na prawo od kota
  if (y >= 323 && y < 340 && x < 418) return false; // widoczny wierzch niebieskiej książki
  if (y >= 340 && y < 376 && x < 567) return false; // niebieska książka
  if (y >= 376 && x < 594) return false; // kremowa książka z konturem
  return true;
}

function catMask(original: Bitmap) {
  return (x: number, y: number) => inCatRegion(x, y) && original.alpha(x, y) > 0;
}

/** Regał bez kota: miejsca pod kotem odtworzone z pikseli tego samego regału. */
function shelfWithoutCat(original: Bitmap, isCat: (x: number, y: number) => boolean) {
  const shelf = original.clone();
  for (let y = 0; y < shelf.height; y++) for (let x = 0; x < shelf.width; x++) if (isCat(x, y)) shelf.set(x, y, CLEAR);
  // Wierzch niebieskiej książki pod łapami i przedramieniem: kolumna tuż obok (kontur, wierzch, nad nim tło).
  for (let x = 418; x < 567; x++) for (let y = 300; y < 340; y++) if (isCat(x, y)) shelf.set(x, y, original.get(410, y));
  // Prawy kontur niebieskiej książki (na oryginale zlewał się z konturem kota).
  const ink = original.get(500, 372); // dolny kontur tej samej książki
  for (let x = 567; x < 573; x++) for (let y = 323; y < 376; y++) if (isCat(x, y)) shelf.set(x, y, ink);
  // Deska pod kotem: kafle z odcinka deski między kotem a doniczką, odbijane lustrzanie (bez widocznych szwów).
  const [from, to] = [990, 1045];
  const width = to - from;
  for (let x = 594; x < 988; x++) {
    const k = (x - 594) % (2 * width);
    const source = k < width ? from + k : to - 1 - (k - width);
    for (let y = 387; y < 420; y++) if (isCat(x, y)) shelf.set(x, y, original.get(source, y));
  }
  return shelf;
}

// ---------------------------------------------------------------- oczy

const INK: RGBA = [14, 18, 26, 255];
const EYES = [
  { x0: 410, x1: 447, y0: 168, y1: 201 }, // lewe (od widza)
  { x0: 487, x1: 547, y0: 177, y1: 208 }, // prawe
];

function isEyePixel([r, g, b]: RGBA) {
  return Math.max(r, g, b) < 80 || (b > 140 && g > 110 && r < 140);
}

/** Dla każdej kolumny oka: pierwszy i ostatni wiersz oka (kontur, tęczówka). */
function eyeColumns(original: Bitmap, eye: (typeof EYES)[number]) {
  const columns = new Map<number, { top: number; bottom: number }>();
  for (let x = eye.x0; x < eye.x1; x++) {
    let top = -1;
    let bottom = -1;
    for (let y = eye.y0; y < eye.y1; y++) {
      if (!isEyePixel(original.get(x, y))) continue;
      if (top < 0) top = y;
      bottom = y;
    }
    if (top >= 0) columns.set(x, { top, bottom });
  }
  return columns;
}

function average(bitmap: Bitmap, x: number, y0: number, y1: number): RGBA {
  const sum = [0, 0, 0];
  for (let y = y0; y <= y1; y++) bitmap.get(x, y).slice(0, 3).forEach((v, i) => (sum[i]! += v));
  const n = y1 - y0 + 1;
  return [Math.round(sum[0]! / n), Math.round(sum[1]! / n), Math.round(sum[2]! / n), 255];
}

/**
 * Powieka opuszczona do ułamka `closed` wysokości oka (1 = oko zamknięte). Skóra powieki to kolory
 * sierści tuż nad i pod okiem (pionowe przejście), uśredniane w bloki jak piksele oryginału; brzeg powieki
 * to ciemna kreska jak kontur oka. Dolna część oka pod powieką zostaje z oryginału.
 */
function closeEyes(frame: Bitmap, original: Bitmap, closed: number) {
  const BLOCK = { w: 8, h: 7 };
  const LASH = 6;
  for (const eye of EYES) {
    const skin = new Map<string, RGBA>();
    for (const [x, { top, bottom }] of eyeColumns(original, eye)) {
      const above = average(original, x, top - 7, top - 2);
      const below = average(original, x, bottom + 2, bottom + 7);
      const height = bottom - top + 1;
      const edge = top + Math.round(closed * height);
      for (let y = top; y < edge; y++) {
        if (y >= edge - LASH) {
          frame.set(x, y, INK);
        } else {
          const t = height > 1 ? (y - top) / (height - 1) : 0;
          skin.set(`${x},${y}`, [0, 1, 2].map((i) => above[i]! + (below[i]! - above[i]!) * t).concat(255) as RGBA);
        }
      }
    }
    // Uśrednienie w bloki (jak „piksele” oryginału), żeby powieka nie była gładkim gradientem.
    const blocks = new Map<string, { sum: number[]; n: number; pixels: Point[] }>();
    for (const [key, color] of skin) {
      const [x, y] = key.split(',').map(Number) as Point;
      const id = `${Math.floor((x - eye.x0) / BLOCK.w)},${Math.floor((y - eye.y0) / BLOCK.h)}`;
      const block = blocks.get(id) ?? { sum: [0, 0, 0], n: 0, pixels: [] };
      color.slice(0, 3).forEach((v, i) => (block.sum[i]! += v));
      block.n++;
      block.pixels.push([x, y]);
      blocks.set(id, block);
    }
    for (const { sum, n, pixels } of blocks.values()) {
      const color = [...sum.map((v) => Math.round(v / n)), 255] as RGBA;
      for (const [x, y] of pixels) frame.set(x, y, color);
    }
  }
}

// ---------------------------------------------------------------- uszy

/**
 * Ucho = piksele kota nad linią a–b (nasada ucha). Ruch to obrót wokół środka nasady o kąt, który rośnie
 * z odległością od linii nasady (na niej zero, od BEND px pełny kąt): ucho zgina się, a nasada zostaje
 * przy głowie — bez szczelin. Odwzorowanie odwrotne liczone iteracyjnie (najbliższy sąsiad — bez rozmycia).
 * Zgięte ucho nie zasłania głowy (rysowane tylko na pustym tle).
 */
interface Ear {
  a: Point;
  b: Point;
  box: [number, number, number, number];
}
const EAR_LEFT: Ear = { a: [386, 152], b: [500, 96], box: [380, 0, 506, 160] };
const EAR_RIGHT: Ear = { a: [526, 100], b: [648, 178], box: [520, 0, 684, 184] };
const BEND = 45;

function bendEar(frame: Bitmap, ear: Ear, degrees: number) {
  const source = frame.clone();
  const [x0, y0, x1, y1] = ear.box;
  const [ax, ay] = ear.a;
  const [bx, by] = ear.b;
  const length = Math.hypot(bx - ax, by - ay);
  /** Odległość od linii nasady (dodatnia nad nią, czyli w stronę czubka ucha). */
  const above = (x: number, y: number) => ((bx - ax) * (ay - y) - (by - ay) * (ax - x)) / length;
  const isEar = (x: number, y: number) => x >= x0 && x < x1 && y >= y0 && y < y1 && above(x, y) > 0 && source.alpha(x, y) > 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (isEar(x, y)) frame.set(x, y, CLEAR);
  const theta = (degrees * Math.PI) / 180;
  const [px, py] = [(ax + bx) / 2, (ay + by) / 2];
  const weight = (x: number, y: number) => {
    const s = Math.min(1, Math.max(0, above(x, y) / BEND));
    return s * s * (3 - 2 * s);
  };
  const margin = 40;
  for (let y = Math.max(0, y0 - margin); y < y1 + margin; y++) {
    for (let x = x0 - margin; x < x1 + margin; x++) {
      if (frame.alpha(x, y) > 0) continue;
      // Szukamy punktu źródłowego s, który po obrocie o θ·w(s) trafia w (x, y).
      let [sx, sy] = [x, y];
      for (let i = 0; i < 6; i++) {
        const phi = theta * weight(sx, sy);
        [sx, sy] = [px + (x - px) * Math.cos(phi) + (y - py) * Math.sin(phi), py - (x - px) * Math.sin(phi) + (y - py) * Math.cos(phi)];
      }
      const [rx, ry] = [Math.round(sx), Math.round(sy)];
      if (isEar(rx, ry)) frame.set(x, y, source.get(rx, ry));
    }
  }
}

// ---------------------------------------------------------------- ziewnięcie (z referencji autora)

/**
 * Ziewnięcie z odchyleniem głowy: twarz z 6 referencji autora (batman-ziewanie-odchylenie-glowy-referencje.zip,
 * 2026-12-04) przeniesiona na oryginał — uszy, czubek głowy, ciało i regał zostają z oryginału (opis: docs/batman.md).
 * Klatki złożono raz, poza repozytorium (content-private/warsztat/batman-ziewanie-odchylenie/sklad.mts); poza
 * obszarem FACE są bajt w bajt identyczne z oryginałem, więc w repozytorium leży tylko ten wycinek (bezstratny WebP
 * z dokładnymi pikselami): oryginał + wycinek = gotowa klatka.
 */
const YAWN_DIR = 'src/assets/brand/batman-ziewanie';
const FACE = { x: 380, y: 108, width: 199, height: 197 };
const YAWN_FRAMES = ['ziewniecie-1', 'ziewniecie-2', 'ziewniecie-3', 'ziewniecie-4', 'ziewniecie-5', 'ziewniecie-6'] as const satisfies readonly Frame[];

async function yawnFaces() {
  return Promise.all(
    YAWN_FRAMES.map(async (_, i) => {
      const file = path.join(YAWN_DIR, `faza-${String(i + 1).padStart(2, '0')}.webp`);
      const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      if (info.width !== FACE.width || info.height !== FACE.height) throw new Error(`${file}: ${info.width}×${info.height}, oczekiwano ${FACE.width}×${FACE.height}`);
      return new Bitmap(info.width, info.height, new Uint8ClampedArray(data));
    }),
  );
}

/** Klatka ziewnięcia (oryginał z twarzą z wycinka), z której zostaje sam kot — jego maska z tej klatki (otwarty pyszczek). */
function yawnFrame(original: Bitmap, face: Bitmap) {
  const frame = original.clone();
  for (let y = 0; y < face.height; y++) {
    frame.data.set(face.data.subarray(y * face.width * 4, (y + 1) * face.width * 4), ((FACE.y + y) * frame.width + FACE.x) * 4);
  }
  return frame.keep((x, y) => inCatRegion(x, y) && frame.alpha(x, y) > 0);
}

// ---------------------------------------------------------------- klatki

/** Warstwy i klatki w rozdzielczości oryginału. */
function sourceCells(original: Bitmap, faces: Bitmap[]) {
  const isCat = catMask(original);
  const shelf = shelfWithoutCat(original, isCat);
  const cat = original.clone().keep(isCat);
  const derive = (change: (frame: Bitmap) => void) => {
    const frame = cat.clone();
    change(frame);
    return frame;
  };

  const full: Record<FullCell | 'spoczynek', Bitmap> = { regal: shelf, cialo: cat, spoczynek: cat };
  const frames: Record<Frame, Bitmap> = {
    spoczynek: cat,
    'mrugniecie-1': derive((f) => closeEyes(f, original, 0.5)),
    'mrugniecie-2': derive((f) => closeEyes(f, original, 1)),
    'ucho-lewe-1': derive((f) => bendEar(f, EAR_LEFT, -6)),
    'ucho-lewe-2': derive((f) => bendEar(f, EAR_LEFT, -13)),
    'ucho-prawe-1': derive((f) => bendEar(f, EAR_RIGHT, 6)),
    'ucho-prawe-2': derive((f) => bendEar(f, EAR_RIGHT, 13)),
    ...(Object.fromEntries(YAWN_FRAMES.map((name, i) => [name, yawnFrame(original, faces[i]!)])) as Record<(typeof YAWN_FRAMES)[number], Bitmap>),
  };
  return { full, frames };
}

/**
 * Pomniejszenie całego obrazu do rozmiaru wyświetlania dokładnie tak jak getImage (fit: fill) robi to z oryginałem
 * dla obrazu statycznego: przez bezstratny WebP, bo sharp zmniejsza WebP już przy dekodowaniu (shrink-on-load),
 * co daje inny wynik niż skalowanie surowych pikseli. Dzięki temu warstwy = obraz statyczny, bez przeskoku.
 */
async function shrink(bitmap: Bitmap, density: number) {
  const width = DISPLAY_WIDTH * density;
  const height = DISPLAY_HEIGHT * density;
  const webp = await sharp(Buffer.from(clean(bitmap).data), { raw: { width: bitmap.width, height: bitmap.height, channels: 4 } })
    .webp({ lossless: true })
    .toBuffer();
  const data = await sharp(webp).resize({ width, height, fit: 'fill' }).ensureAlpha().raw().toBuffer();
  return clean(new Bitmap(width, height, new Uint8ClampedArray(data)));
}

/**
 * Alfa zero-jedynkowa (kopia): piksel co najmniej w połowie kryjący zostaje w całości, reszta znika. Usuwa
 * półprzezroczystą ciemną poświatę wokół rysunku (resztkę tła oryginału), barw nie zmienia.
 */
function clean(bitmap: Bitmap) {
  const out = bitmap.clone();
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = out.data[i]! >= 128 ? 255 : 0;
  return out;
}

function blit(target: Bitmap, source: Bitmap, sx: number, sy: number, w: number, h: number, tx: number, ty: number) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) target.set(tx + x, ty + y, source.get(sx + x, sy + y));
}

/**
 * Kolor pod przezroczystymi pikselami = kolor najbliższego sąsiada. WebP zapisuje barwę w blokach 2×2,
 * więc bez tego krawędzie kota i regału ściemniałyby od czarnego „nic” obok.
 */
function bleed(bitmap: Bitmap, rounds = 4) {
  for (let round = 0; round < rounds; round++) {
    const source = bitmap.clone();
    for (let y = 0; y < bitmap.height; y++) {
      for (let x = 0; x < bitmap.width; x++) {
        if (source.alpha(x, y) > 0 || source.get(x, y).slice(0, 3).some((v) => v > 0)) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const neighbour = source.get(x + dx, y + dy);
          if (neighbour[3] > 0 || neighbour.slice(0, 3).some((v) => v > 0)) {
            bitmap.set(x, y, [neighbour[0], neighbour[1], neighbour[2], 0]);
            break;
          }
        }
      }
    }
  }
}

async function sheet(full: Record<FullCell | 'spoczynek', Bitmap>, frames: Record<Frame, Bitmap>, density: number) {
  const d = density;
  const out = new Bitmap(SHEET.width * d, SHEET.height * d);
  const [W, H] = [DISPLAY_WIDTH * d, DISPLAY_HEIGHT * d];
  const head = { x: HEAD.x * d, y: HEAD.y * d, w: HEAD.width * d, h: HEAD.height * d };
  const inHead = (x: number, y: number) => x >= head.x && x < head.x + head.w && y >= head.y && y < head.y + head.h;
  const idle = await shrink(full.spoczynek, d);

  for (const name of FULL_CELLS) {
    const cell = name === 'cialo' ? idle.clone() : await shrink(full[name], d);
    // Ciało = spoczynek bez obszaru głowy (kolor zostaje pod przezroczystością — bez szwu na granicy).
    if (name === 'cialo') for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inHead(x, y)) cell.data[(y * W + x) * 4 + 3] = 0;
    const { x, y } = fullCell(name);
    blit(out, cell, 0, 0, W, H, x * d, y * d);
  }
  for (const name of FRAMES) {
    const frame = await shrink(frames[name], d);
    // Poza obszarem głowy klatka musi być identyczna ze spoczynkiem — inaczej warstwy by się rozjechały.
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (inHead(x, y)) continue;
        const i = (y * W + x) * 4;
        const differs = [0, 1, 2, 3].some((k) => frame.data[i + k] !== idle.data[i + k]);
        if (differs) throw new Error(`klatka ${name} (${d}×) wychodzi poza obszar głowy w punkcie ${x / d},${y / d} — powiększ HEAD`);
      }
    }
    const { x, y } = headCell(name);
    blit(out, frame, head.x, head.y, head.w, head.h, x * d, y * d);
  }
  bleed(out);
  const file = OUTPUT(d);
  await sharp(Buffer.from(out.data), { raw: { width: out.width, height: out.height, channels: 4 } })
    .webp({ quality: 92, alphaQuality: 100, smartSubsample: true, effort: 6 })
    .toFile(file);
  return file;
}

// ---------------------------------------------------------------- chowanie się za regał (klatki autora)

/**
 * 50 klatek autora (pełne sceny 1317 × 794, pakiet batman-skoki-kolejnosc-dla-claude.zip, 2026-12-05): 1 i 50 to
 * oryginał, a pozostałe różnią się od niego tylko w obszarze kota JUMP_SOURCE. Poza nim w klatkach jest jedynie
 * niewidoczny szum przezroczystości (alfa ≤ 2/255; w klatkach 4–6 i 35–37 także półprzezroczysta obwódka regału
 * nałożona dwa razy — ta sama barwa, w rozmiarze wyświetlania różnica rzędu kilku poziomów jasności), którego nie
 * przenosimy: tam zostaje oryginał. W repozytorium leży wycinek JUMP_SOURCE każdej różnej klatki (bezstratny WebP
 * z dokładnymi pikselami; eksport i kontrola poza repozytorium: content-private/warsztat/batman-skoki-kolejnosc/eksport.mts).
 * Oryginał + wycinek = klatka autora; kot nie jest skalowany ani poprawiany.
 */
const JUMP_DIR = 'src/assets/brand/batman-skok';
const JUMP_SOURCE = { x: 308, y: 0, width: 857, height: 416 };

async function jumpFrames(original: Bitmap) {
  const frames = new Map<number, Bitmap>();
  for (const frame of JUMP_CELLS) {
    const file = path.join(JUMP_DIR, `klatka-${String(frame).padStart(2, '0')}.webp`);
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== JUMP_SOURCE.width || info.height !== JUMP_SOURCE.height) {
      throw new Error(`${file}: ${info.width}×${info.height}, oczekiwano ${JUMP_SOURCE.width}×${JUMP_SOURCE.height}`);
    }
    const scene = original.clone();
    for (let y = 0; y < info.height; y++) {
      scene.data.set(data.subarray(y * info.width * 4, (y + 1) * info.width * 4), ((JUMP_SOURCE.y + y) * scene.width + JUMP_SOURCE.x) * 4);
    }
    frames.set(frame, scene);
  }
  for (const [copy, of] of Object.entries(JUMP_SAME)) if (!frames.has(of)) throw new Error(`klatka ${copy} = ${of}, a ${of} nie ma w arkuszu`);
  return frames;
}

/**
 * „Haps” (animowany WebP autora batman-haps-final.webp, 2026-12-06, bezstratny): klatki 0 i 27 to oryginał, pozostałe
 * różnią się od niego tylko sylwetką kota w obszarze HAPS_SOURCE. W repozytorium leży wycinek tego obszaru z każdej
 * różnej klatki (eksport i kontrola: content-private/warsztat/batman-haps/eksport.mts); oryginał + wycinek = klatka.
 */
const HAPS_DIR = 'src/assets/brand/batman-haps';
const HAPS_SOURCE = { x: 340, y: 0, width: 712, height: 424 };

/** Zasypianie (pakiet batman-zasypianie-dla-claude.zip, 2026-12-06): wycinek tego samego obszaru co „Haps”. */
const SLEEP_DIR = 'src/assets/brand/batman-sen';

async function hapsFrames(original: Bitmap, cells: readonly number[] = HAPS_CELLS, dir = HAPS_DIR) {
  const frames = new Map<number, Bitmap>();
  for (const frame of cells) {
    const file = path.join(dir, `klatka-${String(frame).padStart(2, '0')}.webp`);
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== HAPS_SOURCE.width || info.height !== HAPS_SOURCE.height) {
      throw new Error(`${file}: ${info.width}×${info.height}, oczekiwano ${HAPS_SOURCE.width}×${HAPS_SOURCE.height}`);
    }
    const scene = original.clone();
    for (let y = 0; y < info.height; y++) {
      scene.data.set(data.subarray(y * info.width * 4, (y + 1) * info.width * 4), ((HAPS_SOURCE.y + y) * scene.width + HAPS_SOURCE.x) * 4);
    }
    frames.set(frame, scene);
  }
  if (dir === HAPS_DIR) for (const [copy, of] of Object.entries(HAPS_SAME)) if (!frames.has(of)) throw new Error(`Haps: klatka ${copy} = ${of}, a ${of} nie ma w arkuszu`);
  return frames;
}

type SheetScene = { label: string; cell: { x: number; y: number }; scene: Bitmap };

/** Arkusz: tło (oryginał bez obszaru JUMP) i obszar JUMP każdej klatki, pomniejszone jak obraz statyczny. */
async function jumpSheet(original: Bitmap, scenes: SheetScene[], density: number) {
  const d = density;
  const out = new Bitmap(JUMP_SHEET.width * d, JUMP_SHEET.height * d);
  const [W, H] = [DISPLAY_WIDTH * d, DISPLAY_HEIGHT * d];
  const box = { x: JUMP.x * d, y: JUMP.y * d, w: JUMP.width * d, h: JUMP.height * d };
  const inJump = (x: number, y: number) => x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
  const rest = await shrink(original, d);
  const background = rest.clone();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inJump(x, y)) background.data[(y * W + x) * 4 + 3] = 0;
  blit(out, background, 0, 0, W, H, 0, 0);
  let [bx0, by0, bx1, by1] = [Infinity, Infinity, -1, -1];
  for (const { label: frame, cell, scene } of scenes) {
    const shrunk = await shrink(scene, d);
    for (let i = 0; i < shrunk.data.length; i += 4) {
      if ([0, 1, 2, 3].every((k) => shrunk.data[i + k] === rest.data[i + k])) continue;
      const [x, y] = [(i / 4) % W, Math.floor(i / 4 / W)];
      [bx0, by0, bx1, by1] = [Math.min(bx0, x), Math.min(by0, y), Math.max(bx1, x), Math.max(by1, y)];
      if (!inJump(x, y)) {
        throw new Error(`klatka ${frame} (${d}×) zmienia się poza obszarem JUMP w punkcie ${x / d},${y / d} — powiększ JUMP`);
      }
    }
    blit(out, shrunk, box.x, box.y, box.w, box.h, cell.x * d, cell.y * d);
  }
  console.log(`  zmiany względem oryginału (${d}×): x ${bx0 / d}–${(bx1 + 1) / d}, y ${by0 / d}–${(by1 + 1) / d} px CSS`);
  bleed(out);
  const file = JUMP_OUTPUT(d);
  await sharp(Buffer.from(out.data), { raw: { width: out.width, height: out.height, channels: 4 } })
    .webp({ quality: 92, alphaQuality: 100, smartSubsample: true, effort: 6 })
    .toFile(file);
  return file;
}

// ---------------------------------------------------------------- obrazy statyczne

async function decoded(file: string) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bitmap = new Bitmap(info.width, info.height, new Uint8ClampedArray(data));
  for (let i = 3; i < bitmap.data.length; i += 4) {
    if (bitmap.data[i] !== 0 && bitmap.data[i] !== 255) throw new Error(`${file}: alfa ${bitmap.data[i]} — oczekiwano 0 albo 255`);
  }
  return bitmap;
}

/** Kryjące piksele komórki arkusza na obrazie (alfa jest zero-jedynkowa, więc to dokładnie to, co pokaże przeglądarka). */
function overlay(target: Bitmap, sheetImage: Bitmap, sx: number, sy: number, w: number, h: number, tx: number, ty: number) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const pixel = sheetImage.get(sx + x, sy + y);
      if (pixel[3] === 255) target.set(tx + x, ty + y, pixel);
    }
  }
}

async function writeLossless(bitmap: Bitmap, file: string) {
  bleed(bitmap);
  await sharp(Buffer.from(bitmap.data), { raw: { width: bitmap.width, height: bitmap.height, channels: 4 } })
    .webp({ lossless: true, effort: 6 })
    .toFile(file);
  return file;
}

/**
 * Obraz statyczny = to, co pokazują warstwy, złożone z tych samych (zdekodowanych) arkuszy: w spoczynku regał, ciało
 * i głowa `spoczynek`; śpiący kot (Noir) — tło arkusza klatek autora i kadr `sleep_hold`. Podmiana obrazu na warstwy
 * jest więc niewidoczna co do piksela.
 */
async function statics(density: number) {
  const d = density;
  const [W, H] = [DISPLAY_WIDTH * d, DISPLAY_HEIGHT * d];
  const main = await decoded(OUTPUT(d));
  const idle = new Bitmap(W, H);
  for (const name of FULL_CELLS) overlay(idle, main, fullCell(name).x * d, fullCell(name).y * d, W, H, 0, 0);
  const headAt = headCell('spoczynek');
  overlay(idle, main, headAt.x * d, headAt.y * d, HEAD.width * d, HEAD.height * d, HEAD.x * d, HEAD.y * d);
  const jump = await decoded(JUMP_OUTPUT(d));
  const asleep = new Bitmap(W, H);
  overlay(asleep, jump, 0, 0, W, H, 0, 0);
  const hold = sleepCell(SLEEP_HOLD);
  overlay(asleep, jump, hold.x * d, hold.y * d, JUMP.width * d, JUMP.height * d, JUMP.x * d, JUMP.y * d);
  return [await writeLossless(idle, STATIC_OUTPUT(d)), await writeLossless(asleep, ASLEEP_OUTPUT(d))];
}

async function main() {
  const original = await load(INPUT);
  const { full, frames } = sourceCells(original, await yawnFaces());
  for (const density of [1, 2]) console.log(await sheet(full, frames, density));
  const scenes = await jumpFrames(original);
  const haps = await hapsFrames(original);
  const sleep = await hapsFrames(original, SLEEP_CELLS, SLEEP_DIR);
  const cells: SheetScene[] = [
    ...[...scenes].map(([frame, scene]) => ({ label: `skoku ${frame}`, cell: jumpCell(frame), scene })),
    ...[...haps].map(([frame, scene]) => ({ label: `Haps ${frame}`, cell: hapsCell(frame), scene })),
    ...[...sleep].map(([frame, scene]) => ({ label: `snu ${frame}`, cell: sleepCell(frame), scene })),
  ];
  for (const density of [1, 2]) console.log(await jumpSheet(original, cells, density));
  for (const density of [1, 2]) console.log((await statics(density)).join('\n'));
  if (previewDir) {
    await mkdir(previewDir, { recursive: true });
    for (const [frame, scene] of scenes) {
      await sharp(Buffer.from(scene.data), { raw: { width: scene.width, height: scene.height, channels: 4 } })
        .png()
        .toFile(path.join(previewDir, `skok-${String(frame).padStart(2, '0')}.png`));
    }
    for (const [frame, scene] of haps) {
      await sharp(Buffer.from(scene.data), { raw: { width: scene.width, height: scene.height, channels: 4 } })
        .png()
        .toFile(path.join(previewDir, `haps-${String(frame).padStart(2, '0')}.png`));
    }
  }

  if (previewDir) {
    await mkdir(previewDir, { recursive: true });
    const { width, height } = SOURCE;
    const all = { ...full, ...frames } as Record<string, Bitmap>;
    await Promise.all(
      Object.entries(all).map(([name, bitmap]) =>
        sharp(Buffer.from(bitmap.data), { raw: { width, height, channels: 4 } })
          .png()
          .toFile(path.join(previewDir, `${name}.png`)),
      ),
    );
    console.log(`podgląd: ${previewDir}`);
  }
}

await main();
