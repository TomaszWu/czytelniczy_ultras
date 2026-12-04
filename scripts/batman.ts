/**
 * npm run batman:frames                        — arkusze animacji Batmana z oryginalnej grafiki regału.
 * npm run batman:frames -- --podglad <katalog> — dodatkowo warstwy i klatki w pełnej rozdzielczości (PNG).
 *
 * Wejście: src/assets/brand/regal-batman.webp — oryginał autora (kopia zapasowa, nigdy nie jest zmieniany)
 * i src/assets/brand/batman-ziewanie/faza-01…06.webp — twarz z klatek ziewnięcia (z referencji autora).
 * Wyjście: src/assets/brand/batman-1x.webp i batman-2x.webp — arkusze w rozmiarze wyświetlania (układ: core/batman.ts).
 * Uruchomić ponownie po zmianie oryginału, klatek albo wysokości regału (DISPLAY_HEIGHT).
 *
 * Warstwy (wszystko z pikseli oryginału):
 * - regał z książkami i aloesem bez kota — miejsca zasłonięte przez kota odtworzone z sąsiednich pikseli
 *   (wierzch niebieskiej książki pod łapami, deska pod brzuchem z odcinka deski obok kota);
 * - kot: wyłącznie jego piksele; w klatkach mrugania i uszu zmienione są tylko fragmenty niezbędne do ruchu
 *   (powieki, zgięte uszy). W klatkach ziewnięcia zmieniona jest tylko twarz (gotowe wycinki, niżej).
 *
 * Skok za regał: osobny arkusz batman-skok-1x/2x.webp z 32 klatek autora (src/assets/brand/batman-skok/).
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {
  DISPLAY_HEIGHT,
  DISPLAY_WIDTH,
  FRAMES,
  FULL_CELLS,
  HEAD,
  JUMP,
  JUMP_CELLS,
  JUMP_SAME,
  JUMP_SHEET,
  SHEET,
  SOURCE,
  fullCell,
  headCell,
  jumpCell,
  type Frame,
  type FullCell,
} from '../core/batman.ts';

const INPUT = 'src/assets/brand/regal-batman.webp';
const OUTPUT = (density: number) => `src/assets/brand/batman-${density}x.webp`;
const JUMP_OUTPUT = (density: number) => `src/assets/brand/batman-skok-${density}x.webp`;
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
  const height = (DISPLAY_HEIGHT + (bitmap.height === SOURCE.height + PAD ? PAD_CSS : 0)) * density;
  const webp = await sharp(Buffer.from(bitmap.data), { raw: { width: bitmap.width, height: bitmap.height, channels: 4 } })
    .webp({ lossless: true })
    .toBuffer();
  const data = await sharp(webp).resize({ width, height, fit: 'fill' }).ensureAlpha().raw().toBuffer();
  return new Bitmap(width, height, new Uint8ClampedArray(data));
}

/**
 * Zapas nad oryginałem dla klatek, w których kot wystaje ponad regał: 397 px oryginału = dokładnie 70 px CSS
 * (794/140 = 397/70), więc płótno z zapasem pomniejsza się w obszarze oryginału bajt w bajt tak samo jak oryginał.
 */
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const PAD = SOURCE.height / gcd(SOURCE.height, DISPLAY_HEIGHT);
const PAD_CSS = DISPLAY_HEIGHT / gcd(SOURCE.height, DISPLAY_HEIGHT);
if (PAD_CSS < -JUMP.y) throw new Error('zapas nad regałem mniejszy niż wysunięcie obszaru skoku');

function padTop(bitmap: Bitmap) {
  const out = new Bitmap(bitmap.width, bitmap.height + PAD);
  out.data.set(bitmap.data, bitmap.width * PAD * 4);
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

// ---------------------------------------------------------------- skok za regał (klatki autora)

/**
 * 32 klatki autora (pełne sceny 1317 × 794, pakiet batman-skoki-materialy-claude.zip, 2026-12-04) są poza obszarem
 * kota (x 382–1016, y 0–415) bajt w bajt identyczne z oryginałem; w repozytorium leży tylko wycinek JUMP_SOURCE
 * każdej różnej klatki (bezstratny WebP z dokładnymi pikselami). Oryginał + wycinek = dostarczona klatka.
 */
const JUMP_DIR = 'src/assets/brand/batman-skok';
const JUMP_SOURCE = { x: 380, y: 0, width: 640, height: 416 };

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
  for (const [copy, of] of Object.entries(JUMP_SAME)) if (!frames.has(of)) throw new Error(`klatka skoku ${copy} = ${of}, a ${of} nie ma w arkuszu`);
  return frames;
}

/**
 * Kot w klatkach ruchu z pakietu jest mniejszy niż kot leżący na regale i w kolejnych klatkach zmienia rozmiar
 * (autor: „jak się rusza, nagle się zmniejsza, a jak siada, znowu się powiększa”). Klatki złożono z pomocniczych
 * póz z pakietu (sprites/pose-*.png), które są narysowane we wspólnej skali — rozstaw oczu ok. 54,8 px przy
 * głowie w trzech czwartych, a w oryginale 92,3 px — ale wklejono je w różnych powiększeniach (×1,18–1,63).
 * Dopasowanie póz do klatek (2026-12-04, poza, obrót, skala; błąd 4–11/255) dało powiększenia poniżej; żeby kot
 * miał rozmiar oryginału, pozę trzeba wkleić w powiększeniu 92,3/54,8 = ×1,6855, czyli kota w klatce powiększyć
 * o ×1,6855 / (powiększenie w klatce). Głowa przy wychylaniu (klatki 10–20) to oryginalna głowa (skala 1);
 * w 22–23 wklejono ją w skali 0,884 i 0,891.
 *
 * Powiększenie jest równomierne (proporcje bez zmian), wokół punktu na linii deski (y = 390; od 391 w dół deska
 * zasłania kota): stopy i cięcie przez deskę zostają na miejscu. Środek: środek widocznego kota, a w klatce 8
 * (widać tylko grzbiet) — środek pozy z dopasowania.
 */
const PLANK_TOP = 390;
const TARGET = 92.3 / 54.76;
const JUMP_PLACED: Readonly<Record<number, number>> = {
  1: 1.601, // pose-00
  2: 1.382, // pose-01
  3: 1.416, // pose-02
  4: 1.461, // pose-06
  5: 1.379, // pose-03
  6: 1.379,
  7: 1.379,
  8: 1.375,
  24: 1.462, // pose-12
  25: 1.176, // pose-13, obrót −14°
  26: 1.612, // pose-14, obrót −30°
  27: 1.366, // pose-15, obrót 10°
  28: 1.465, // pose-06
  29: 1.416, // pose-02
  30: 1.633, // pose-07
};
const JUMP_HEAD: Readonly<Record<number, number>> = { 22: 0.884, 23: 0.891 };
const JUMP_ANCHOR_X: Readonly<Record<number, number>> = { 8: 809 };

function catScale(frame: number) {
  if (frame in JUMP_PLACED) return TARGET / JUMP_PLACED[frame]!;
  if (frame in JUMP_HEAD) return 1 / JUMP_HEAD[frame]!;
  return 1;
}

/** Klatka z kotem w skali oryginału, na płótnie z zapasem u góry. `empty` = klatka 9 (regał bez kota). */
async function normalizeCat(scene: Bitmap, empty: Bitmap, frame: number) {
  const scale = catScale(frame);
  if (scale === 1) return padTop(scene);
  // kot = piksele różne od pustego regału (nad deską)
  let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
  const cat = new Bitmap(scene.width, scene.height);
  for (let y = 0; y <= PLANK_TOP; y++) {
    for (let x = 0; x < scene.width; x++) {
      const i = (y * scene.width + x) * 4;
      if ([0, 1, 2, 3].every((k) => scene.data[i + k] === empty.data[i + k])) continue;
      cat.data.set(scene.data.subarray(i, i + 4), i);
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    }
  }
  const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
  const crop = new Bitmap(w, h);
  blit(crop, cat, x0, y0, w, h, 0, 0);
  const [W2, H2] = [Math.round(w * scale), Math.round(h * scale)];
  const { data } = await sharp(Buffer.from(crop.data), { raw: { width: w, height: h, channels: 4 } })
    .resize({ width: W2, height: H2, fit: 'fill', kernel: 'lanczos3' })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const big = new Bitmap(W2, H2, new Uint8ClampedArray(data));
  const ax = JUMP_ANCHOR_X[frame] ?? (x0 + x1 + 1) / 2;
  const ay = PLANK_TOP + 1;
  const [tx, ty] = [Math.round(ax + (x0 - ax) * scale), Math.round(ay + (y0 - ay) * scale)];
  if (ty < -PAD) throw new Error(`klatka skoku ${frame}: kot wystaje ponad zapas`);
  // pusty regał, na nim powiększony kot (nad deską; od 391 w dół zasłania go deska)
  const out = padTop(empty);
  for (let y = 0; y < H2; y++) {
    const Y = ty + y;
    if (Y > PLANK_TOP) break;
    for (let x = 0; x < W2; x++) {
      const X = tx + x;
      if (X < 0 || X >= out.width) continue;
      const [r, g, b, a] = big.get(x, y);
      if (!a) continue;
      const [R, G, B, A] = out.get(X, Y + PAD);
      const alpha = a / 255;
      const outA = a + A * (1 - alpha);
      const mix = (c: number, C: number) => (outA ? (c * a + C * A * (1 - alpha)) / outA : 0);
      out.set(X, Y + PAD, [Math.round(mix(r, R)), Math.round(mix(g, G)), Math.round(mix(b, B)), Math.round(outA)]);
    }
  }
  return out;
}

/** Arkusz skoku: tło (oryginał bez obszaru JUMP) i obszar JUMP każdej klatki, pomniejszone jak obraz statyczny. */
async function jumpSheet(original: Bitmap, scenes: Map<number, Bitmap>, density: number) {
  const d = density;
  const out = new Bitmap(JUMP_SHEET.width * d, JUMP_SHEET.height * d);
  const [W, H] = [DISPLAY_WIDTH * d, DISPLAY_HEIGHT * d];
  const top = PAD_CSS * d; // wiersz y = 0 regału w pomniejszonym płótnie z zapasem
  const box = { x: JUMP.x * d, y: JUMP.y * d, w: JUMP.width * d, h: JUMP.height * d };
  const inJump = (x: number, y: number) => x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
  const background = await shrink(original, d);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inJump(x, y)) background.data[(y * W + x) * 4 + 3] = 0;
  blit(out, background, 0, 0, W, H, 0, 0);
  const rest = await shrink(padTop(original), d);
  let [bx0, by0, bx1, by1] = [Infinity, Infinity, -1, -1];
  for (const [frame, scene] of scenes) {
    const shrunk = await shrink(scene, d);
    for (let i = 0; i < shrunk.data.length; i += 4) {
      if ([0, 1, 2, 3].every((k) => shrunk.data[i + k] === rest.data[i + k])) continue;
      const [x, y] = [(i / 4) % W, Math.floor(i / 4 / W) - top];
      [bx0, by0, bx1, by1] = [Math.min(bx0, x), Math.min(by0, y), Math.max(bx1, x), Math.max(by1, y)];
      if (!inJump(x, y)) {
        throw new Error(`klatka skoku ${frame} (${d}×) zmienia się poza obszarem JUMP w punkcie ${x / d},${y / d} — powiększ JUMP`);
      }
    }
    const { x, y } = jumpCell(frame);
    blit(out, shrunk, box.x, top + box.y, box.w, box.h, x * d, y * d);
  }
  console.log(`  zmiany skoku (${d}×): x ${bx0 / d}–${(bx1 + 1) / d}, y ${by0 / d}–${(by1 + 1) / d} px CSS`);
  bleed(out);
  const file = JUMP_OUTPUT(d);
  await sharp(Buffer.from(out.data), { raw: { width: out.width, height: out.height, channels: 4 } })
    .webp({ quality: 92, alphaQuality: 100, smartSubsample: true, effort: 6 })
    .toFile(file);
  return file;
}

async function main() {
  const original = await load(INPUT);
  const { full, frames } = sourceCells(original, await yawnFaces());
  for (const density of [1, 2]) console.log(await sheet(full, frames, density));
  const jump = await jumpFrames(original);
  const empty = jump.get(9)!;
  const scenes = new Map<number, Bitmap>();
  for (const [frame, scene] of jump) scenes.set(frame, await normalizeCat(scene, empty, frame));
  for (const density of [1, 2]) console.log(await jumpSheet(original, scenes, density));
  if (previewDir) {
    await mkdir(previewDir, { recursive: true });
    for (const [frame, scene] of scenes) {
      await sharp(Buffer.from(scene.data), { raw: { width: scene.width, height: scene.height, channels: 4 } })
        .png()
        .toFile(path.join(previewDir, `skok-${String(frame).padStart(2, '0')}.png`));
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
