/**
 * npm run optimize:images            — naprawia zdjęcia dodane ręcznie (metadane EXIF, zbyt duży rozmiar,
 *                                      format inny niż WebP).
 * npm run optimize:images -- --dry-run — tylko pokazuje, co by zrobił.
 * Oryginał każdego zmienianego pliku zostaje w content-private/originals/.
 */
import { existsSync } from 'node:fs';
import { readFile, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { hasPrivateMetadata, LIMITS, processImage, sha256 } from '../core/images.ts';
import { inside, workspace } from '../core/paths.ts';
import { createStore, referencedFiles, writeAtomic } from '../core/store.ts';

const dryRun = process.argv.includes('--dry-run');
const store = createStore(workspace());
const { entries } = await store.list();
let changed = 0;

for (const entry of entries) {
  const errorFiles = new Set(entry.data.errors.flatMap((e) => e.photos.map((p) => p.file.slice(2))));
  const renames = new Map<string, string>();
  for (const name of new Set(referencedFiles(entry.data))) {
    const file = path.join(entry.dir, name);
    if (!existsSync(file)) continue;
    const kind = errorFiles.has(name) ? 'error' : 'cover';
    const meta = await sharp(file).metadata();
    const reasons = [
      (await hasPrivateMetadata(file)) && 'metadane',
      Math.max(meta.width, meta.height) > LIMITS[kind].edge && 'za duże wymiary',
      (await stat(file)).size > 4 * 1024 * 1024 && 'za duży plik',
      meta.format !== 'webp' && 'format',
    ].filter(Boolean);
    if (!reasons.length) continue;
    changed++;
    console.log(`${entry.slug}/${name}: ${reasons.join(', ')}`);
    if (dryRun) continue;
    const input = await readFile(file);
    const image = await processImage(input, kind);
    const backup = inside(store.ws.dirs.originals, entry.slug, `${sha256(input).slice(0, 12)}${path.extname(name)}`);
    if (!existsSync(backup)) await writeAtomic(backup, input);
    await writeAtomic(inside(entry.dir, image.filename), image.data);
    if (image.filename !== name) {
      renames.set(`./${name}`, `./${image.filename}`);
      await unlink(file);
    }
  }
  if (renames.size) {
    const photos = [...entry.data.photos, ...entry.data.errors.flatMap((e) => e.photos)];
    for (const photo of photos) photo.file = renames.get(photo.file) ?? photo.file;
    await store.write(entry.status, entry.slug, entry.data, entry.body);
  }
}
console.log(changed ? `${dryRun ? 'Do poprawienia' : 'Poprawiono'}: ${changed}` : 'Wszystkie zdjęcia są w porządku.');
