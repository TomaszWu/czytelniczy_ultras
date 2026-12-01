import { getImage } from 'astro:assets';
import { errata } from '../../core/catalog.ts';
import { errorThumbHref, THUMB } from './error-thumbs.ts';
import { errorHref, getBooks, getCategories } from './site.ts';

/** Erratę generujemy z rekordów książek — nie ma osobnej bazy błędów. */
let cache: ReturnType<typeof collect> | undefined;
// W buildzie liczymy raz dla wszystkich stron Erraty; w podglądzie zawsze od nowa.
export const getErrata = () => (import.meta.env.DEV ? collect() : (cache ??= collect()));

async function collect() {
  const list = errata(await getBooks(), getCategories());
  return Promise.all(
    list.map(async (item) => {
      const photo = item.photos[0];
      // Zdjęcie z zaznaczeniem błędu: wycinek wokół zaznaczenia; bez niego — całe zdjęcie.
      const thumb = photo?.focus
        ? { src: errorThumbHref(item.slug, item.errorId), attributes: THUMB }
        : photo
          ? await getImage({ src: photo.file, width: Math.min(540, photo.file.width), format: 'webp' })
          : undefined;
      return {
        url: errorHref(item.slug, item.errorId),
        slug: item.slug,
        title: item.title,
        authors: item.authors,
        publisher: item.publisher ?? '',
        year: item.year ?? null,
        page: item.page ?? '',
        category: item.categoryLabel ?? '',
        comment: item.comment ?? '',
        wrong: item.wrong ?? '',
        date: item.date ?? '',
        more: Math.max(0, item.photos.length - 1),
        image: thumb
          ? { src: thumb.src, width: Number(thumb.attributes.width), height: Number(thumb.attributes.height), alt: photo!.alt }
          : null,
      };
    }),
  );
}
export type ErrataItem = Awaited<ReturnType<typeof collect>>[number];
