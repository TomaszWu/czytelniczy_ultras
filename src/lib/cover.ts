/**
 * Napisy na okładce książki Ultrasa (nagłówek) — część uruchamiana przy buildzie.
 * Układ liczy core/cover.ts; tu: maska okładki ze sprite'a, lista lektur do losowania i bitmapy PNG.
 */
import sharp from 'sharp';
import { COVER_COLOR, COVER_REGION, coverMask, coverText, rasterize, type CoverLayout } from '../../core/cover.ts';
import { workspace } from '../../core/paths.ts';
import { bookHref, getBooks, href } from './site.ts';

const SPRITE = 'src/assets/brand/ultras-reading.webp';

let mask: Promise<Uint8Array> | undefined;
export function loadCoverMask(root = workspace().root): Promise<Uint8Array> {
  return (mask ??= sharp(`${root}/${SPRITE}`)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
    .then(({ data, info }) => coverMask(data, info.width)));
}

export interface CoverBook {
  slug: string;
  title: string;
  author: string;
  url: string;
  image: string;
  layout: CoverLayout;
}

/** Opublikowane lektury, których tytuł (albo jego pierwszy człon) mieści się na okładce — tylko one biorą udział w losowaniu. */
export async function getCoverBooks(): Promise<CoverBook[]> {
  const coverMaskData = await loadCoverMask();
  const out: CoverBook[] = [];
  for (const book of await getBooks()) {
    if (book.isDraft) continue; // podgląd panelu ładuje też szkice — na okładkę tylko opublikowane
    const layout = coverText(book.data.title, coverMaskData);
    if (!layout) continue;
    out.push({
      slug: book.slug,
      title: book.data.title,
      author: book.data.authors.join(', '),
      url: bookHref(book.slug),
      image: href(`okladki/${book.slug}.png`),
      layout,
    });
  }
  return out;
}

/** Przezroczysta bitmapa napisu w rozmiarze obszaru okładki (piksel = piksel sprite'a). */
export function renderCoverPng(layout: CoverLayout): Promise<Buffer> {
  const pixels = rasterize(layout);
  const rgba = Buffer.alloc(pixels.length * 4);
  pixels.forEach((on, i) => {
    if (!on) return;
    rgba[i * 4] = COVER_COLOR[0];
    rgba[i * 4 + 1] = COVER_COLOR[1];
    rgba[i * 4 + 2] = COVER_COLOR[2];
    rgba[i * 4 + 3] = 255;
  });
  return sharp(rgba, { raw: { width: COVER_REGION.width, height: COVER_REGION.height, channels: 4 } })
    .png({ palette: true, colours: 2, compressionLevel: 9 })
    .toBuffer();
}
