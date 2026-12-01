/**
 * Miniatury błędów w Erracie: wycinek zdjęcia wokół czerwonego zaznaczenia autora (`focus`, core/marks.ts).
 * Pliki powstają przy budowaniu (src/pages/errata/kadry/[name].webp.ts); oryginalne zdjęcia zostają nietknięte.
 * Błędy bez `focus` mają zwykłą miniaturę całego zdjęcia (src/lib/errata.ts).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parseDocument } from '../../core/frontmatter.ts';
import { cropBox, type Focus } from '../../core/marks.ts';
import { getBooks, href, ws } from './site.ts';

export const THUMB = { width: 540, height: 405 } as const;

const thumbName = (slug: string, errorId: string) => `${slug}--${errorId}`;
export const errorThumbHref = (slug: string, errorId: string) => href(`errata/kadry/${thumbName(slug, errorId)}.webp`);

type RawBook = { errors?: { photos?: { file?: string }[] }[] };

/** Błędy, których pierwsze zdjęcie ma zaznaczony obszar — z plikiem źródłowym na dysku. */
export async function errorThumbs(): Promise<{ name: string; file: string; focus: Focus }[]> {
  const list = [];
  for (const book of await getBooks()) {
    const dir = path.join(book.isDraft ? ws.dirs.draft : ws.dirs.published, book.slug);
    // Nazwy plików bierzemy z samego wpisu (Astro podaje już przetworzone obrazy).
    const raw = parseDocument(readFileSync(path.join(dir, 'index.md'), 'utf8')).data as RawBook;
    for (const [i, error] of book.data.errors.entries()) {
      const focus = error.photos[0]?.focus;
      const file = raw.errors?.[i]?.photos?.[0]?.file;
      if (focus && file) list.push({ name: thumbName(book.slug, error.id), file: path.join(dir, file), focus });
    }
  }
  return list;
}

export async function renderErrorThumb(file: string, focus: Focus): Promise<Buffer> {
  const { width = 0, height = 0 } = await sharp(file).metadata();
  return sharp(file)
    .extract(cropBox(width, height, focus, THUMB.width / THUMB.height))
    .resize(THUMB.width, THUMB.height, { fit: 'cover' })
    .webp({ quality: 80 })
    .toBuffer();
}
