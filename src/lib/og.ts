import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';

const brand = (name: string) => path.resolve('src/assets/brand', name);
// Gotowe obrazki trzymamy w pamięci podręcznej buildu (GitHub Actions też ją zachowuje).
const CACHE = path.resolve('node_modules/.astro/og');
const VERSION = 'v2';

/** Podgląd Open Graph 1200×630: logotyp i Ultras z pakietu + (jeśli jest) cała fotografia książki. */
export async function ogImage(cover?: string): Promise<Response> {
  const photo = cover ? await readFile(cover) : undefined;
  const key = createHash('sha256').update(VERSION).update(photo ?? 'default').digest('hex').slice(0, 24);
  const cached = path.join(CACHE, `${key}.jpg`);
  const jpeg = await readFile(cached).catch(async () => {
    const layers: OverlayOptions[] = [];
    if (photo) {
      layers.push({ input: await sharp(photo).resize(470, 630, { fit: 'contain', background: '#101C20' }).toBuffer(), left: 0, top: 0 });
    }
    const center = photo ? 835 : 600;
    layers.push({ input: brand('logo.webp'), left: center - 281, top: 70 });
    layers.push({ input: brand('ultras-reading.webp'), left: center - 171, top: 630 - 334 });
    const output = await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#101C20' } })
      .composite(layers)
      .jpeg({ quality: 86, mozjpeg: true })
      .toBuffer();
    await mkdir(CACHE, { recursive: true });
    await writeFile(cached, output);
    return output;
  });
  return new Response(new Uint8Array(jpeg), { headers: { 'content-type': 'image/jpeg' } });
}
