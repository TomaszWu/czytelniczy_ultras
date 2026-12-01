/**
 * Zaznaczenia błędów na zdjęciach: autor podkreśla błąd na czerwono (kreska, kółko, czasem czerwone emoji).
 * `findMarks` znajduje takie zaznaczenia zwykłą analizą kolorów (bez AI) i zwraca obszar, który je obejmuje.
 * `cropBox` wyznacza z niego wycinek do miniatury w Erracie (zdjęcie oryginalne zostaje nietknięte).
 */
import sharp from 'sharp';

/** Prostokąt w ułamkach szerokości i wysokości zdjęcia (0–1). */
export interface Focus {
  left: number;
  top: number;
  width: number;
  height: number;
}

const ANALYSIS_WIDTH = 400;

/** Wyraźna czerwień długopisu lub zakreślacza; papier, skóra i brązy nie przechodzą. */
const isRed = (r: number, g: number, b: number) => r > 120 && r - g > 60 && r - b > 45 && g < 150;

interface Blob {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  n: number;
}

function blobs(mask: Uint8Array, w: number, h: number): Blob[] {
  const seen = new Uint8Array(w * h);
  const found: Blob[] = [];
  const stack: number[] = [];
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || seen[i]) continue;
    const blob: Blob = { x0: w, y0: h, x1: 0, y1: 0, n: 0 };
    seen[i] = 1;
    stack.push(i);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w;
      const y = (p - x) / w;
      blob.n++;
      blob.x0 = Math.min(blob.x0, x);
      blob.x1 = Math.max(blob.x1, x);
      blob.y0 = Math.min(blob.y0, y);
      blob.y1 = Math.max(blob.y1, y);
      // Sąsiedztwo 5×5: przerywana kreska długopisu to wciąż jedna kreska.
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (mask[q] && !seen[q]) {
            seen[q] = 1;
            stack.push(q);
          }
        }
      }
    }
    found.push(blob);
  }
  return found;
}

/**
 * Obszar czerwonych zaznaczeń na zdjęciu albo `undefined`, gdy ich nie ma.
 * Liczą się tylko cienkie kreski (poziome lub pionowe) — duże czerwone plamy, np. okładka czy kwiaty, są pomijane.
 */
export async function findMarks(input: string | Buffer): Promise<Focus | undefined> {
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width: ANALYSIS_WIDTH, withoutEnlargement: true })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels } = info;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (isRed(data[i * channels]!, data[i * channels + 1]!, data[i * channels + 2]!)) mask[i] = 1;
  }
  const scale = w / ANALYSIS_WIDTH; // progi dobrane dla szerokości 400 px
  const marks = blobs(mask, w, h).filter((b) => {
    const bw = b.x1 - b.x0 + 1;
    const bh = b.y1 - b.y0 + 1;
    const long = Math.max(bw, bh);
    const short = Math.min(bw, bh);
    // Kreska dotykająca brzegu zdjęcia to zwykle ucięty przedmiot w tle, nie zaznaczenie.
    const atEdge = b.x0 === 0 || b.y0 === 0 || b.x1 === w - 1 || b.y1 === h - 1;
    return !atEdge && long >= 12 * scale && long / short >= 3 && short <= 14 * scale && b.n / (bw * bh) > 0.12;
  });
  if (!marks.length) return undefined;
  const x0 = Math.min(...marks.map((b) => b.x0));
  const y0 = Math.min(...marks.map((b) => b.y0));
  const x1 = Math.max(...marks.map((b) => b.x1)) + 1;
  const y1 = Math.max(...marks.map((b) => b.y1)) + 1;
  // Zaokrąglamy krawędzie, nie rozmiar — dzięki temu obszar nigdy nie wychodzi poza zdjęcie.
  const round = (v: number) => Math.round(v * 1000) / 1000;
  const [left, top, right, bottom] = [round(x0 / w), round(y0 / h), round(x1 / w), round(y1 / h)];
  return { left, top, width: round(right - left), height: round(bottom - top) };
}

export interface CropBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Wycinek zdjęcia o proporcjach `aspect` wokół zaznaczenia: z marginesem i nie mniejszy niż `minShare` szerokości
 * zdjęcia (żeby było widać kontekst, a tekst dało się przeczytać na miniaturze).
 */
export function cropBox(width: number, height: number, focus: Focus, aspect = 4 / 3, minShare = 0.5): CropBox {
  let w = Math.max(focus.width * width * 1.3, width * minShare);
  let h = w / aspect;
  if (h < focus.height * height * 1.6) {
    h = focus.height * height * 1.6;
    w = h * aspect;
  }
  if (w > width) {
    w = width;
    h = w / aspect;
  }
  if (h > height) {
    h = height;
    w = Math.min(width, h * aspect);
  }
  const cx = (focus.left + focus.width / 2) * width;
  const cy = (focus.top + focus.height / 2) * height;
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
  const left = Math.round(clamp(cx - w / 2, width - w));
  const top = Math.round(clamp(cy - h / 2, height - h));
  return { left, top, width: Math.min(Math.round(w), width - left), height: Math.min(Math.round(h), height - top) };
}
