/** Przyjmowanie zdjęć: weryfikacja, obrót wg EXIF, usunięcie metadanych, zmniejszenie, WebP. */
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const run = promisify(execFile);

export const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;
const MAX_PIXELS = 120_000_000;

export type PhotoKind = 'cover' | 'error';

/** Zdjęcia błędów zostawiamy większe, żeby tekst dało się odczytać po powiększeniu. Nigdy nie przycinamy. */
export const LIMITS: Record<PhotoKind, { edge: number; quality: number }> = {
  cover: { edge: 2400, quality: 84 },
  error: { edge: 3200, quality: 90 },
};

export interface ProcessedImage {
  data: Buffer;
  filename: string;
  width: number;
  height: number;
  sourceHash: string;
  originalExt: string;
}

export function sha256(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

function sniff(data: Buffer): string | null {
  if (data.length < 12) return null;
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (data.toString('ascii', 4, 8) === 'ftyp') {
    const brand = data.toString('ascii', 8, 12);
    if (/^avi[fs]/.test(brand)) return 'avif';
    if (/^(heic|heix|hevc|mif1|msf1)/.test(brand)) return 'heic';
  }
  const magic = data.toString('hex', 0, 4);
  if (magic === '49492a00' || magic === '4d4d002a') return 'tiff';
  return null;
}

/** HEIC z iPhone'a: sharp go nie dekoduje, ale macOS ma wbudowane narzędzie `sips`. */
async function heicToJpeg(data: Buffer): Promise<Buffer> {
  if (process.platform !== 'darwin') {
    throw new Error('Zdjęcia HEIC są obsługiwane tylko na macOS. Wyeksportuj zdjęcie jako JPG.');
  }
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ultras-heic-'));
  try {
    const input = path.join(dir, 'in.heic');
    const output = path.join(dir, 'out.jpg');
    await writeFile(input, data);
    await run('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '95', input, '--out', output]);
    return await readFile(output);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function processImage(input: Buffer, kind: PhotoKind): Promise<ProcessedImage> {
  if (input.length > MAX_UPLOAD_BYTES) throw new Error('Plik jest zbyt duży (limit 40 MB).');
  const type = sniff(input);
  if (!type) throw new Error('To nie jest obsługiwane zdjęcie (dozwolone: JPG, PNG, WebP, AVIF, HEIC, TIFF).');
  const decodable = type === 'heic' ? await heicToJpeg(input) : input;
  const { edge, quality } = LIMITS[kind];
  let result;
  try {
    result = await sharp(decodable, { limitInputPixels: MAX_PIXELS })
      .rotate() // orientacja z EXIF; sharp domyślnie nie zapisuje żadnych metadanych
      .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true });
  } catch (error) {
    throw new Error(`Nie udało się odczytać zdjęcia: ${(error as Error).message}`);
  }
  const sourceHash = sha256(input);
  return {
    data: result.data,
    filename: `${kind === 'cover' ? 'foto' : 'blad'}-${sourceHash.slice(0, 12)}.webp`,
    width: result.info.width,
    height: result.info.height,
    sourceHash,
    originalExt: type,
  };
}

/** Odcisk wizualny (dHash 64-bit) — wykrywa to samo zdjęcie po przekompresowaniu. */
export async function dHash(input: Buffer | string): Promise<string> {
  const pixels = await sharp(input).rotate().greyscale().resize(9, 8, { fit: 'fill' }).raw().toBuffer();
  let bits = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      bits = (bits << 1n) | (pixels[y * 9 + x]! > pixels[y * 9 + x + 1]! ? 1n : 0n);
    }
  }
  return bits.toString(16).padStart(16, '0');
}

export function hashDistance(a: string, b: string): number {
  let diff = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (diff) {
    n += Number(diff & 1n);
    diff >>= 1n;
  }
  return n;
}

/** Czy opublikowany plik niesie metadane, które nie powinny wyciec (EXIF/XMP/IPTC, w tym GPS). */
export async function hasPrivateMetadata(file: string | Buffer): Promise<boolean> {
  const meta = await sharp(file).metadata();
  return Boolean(meta.exif || meta.xmp || meta.iptc);
}
