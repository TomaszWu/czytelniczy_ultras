/**
 * Posty na Instagram ze strony (docs/instagram.md): /instagram/<adres>.json (opis, zdjęcie, problemy)
 * i /instagram/<adres>/<n>.jpg. Tylko dla wpisów spoza importu z Instagrama — tamte już tam są.
 * Czyta je GitHub Action `instagram.yml` (scripts/instagram-send.ts), zdjęcia pobiera sam Instagram.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseDocument } from '../../core/frontmatter.ts';
import { buildPost, type InstagramPost } from '../../core/instagram.ts';
import { storedBookSchema } from '../../core/schema.ts';
import { getBooks, getSettings, ws } from './site.ts';

export async function instagramPosts(): Promise<{ slug: string; dir: string; post: InstagramPost }[]> {
  const { instagramHashtags, siteUrl } = getSettings();
  const list = [];
  for (const book of await getBooks()) {
    if (book.isDraft || book.data.sources.some((s) => s.platform === 'instagram')) continue;
    const dir = path.join(ws.dirs.published, book.slug);
    // Nazwy plików zdjęć bierzemy z samego wpisu (Astro podaje już przetworzone obrazy).
    const doc = parseDocument(readFileSync(path.join(dir, 'index.md'), 'utf8'));
    list.push({ slug: book.slug, dir, post: buildPost(storedBookSchema.parse(doc.data), book.slug, siteUrl, instagramHashtags) });
  }
  return list;
}
