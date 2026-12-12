/**
 * Post na Instagram złożony z wpisu (docs/instagram.md) — bez AI, według stałego układu (decyzja autora
 * 2026-12-12): jedno zdjęcie (fotografia główna książki) i krótki opis, który zaprasza na bloga. Recenzja
 * i błędy zostają na stronie:
 *
 *   Inwazja jaszczurów — Karel Čapek
 *   1 błąd w wydaniu Dwie Siostry 2025. Recenzja i errata na blogu:
 *   czytelniczyultras.pl/ksiazki/inwazja-jaszczurow (link w bio)
 *
 *   #literaturaczeska #dwiesiostry #dystopia
 *
 * Adres jest w opisie, nie w komentarzu: na Instagramie linki nie są klikalne ani tu, ani tu — klikalny jest
 * tylko link w bio. Używają tego: panel (podgląd i wysyłka) oraz strona (src/pages/instagram/…: opis w JSON
 * i zdjęcie JPEG, które pobiera GitHub Action `instagram.yml` i sam Instagram).
 */
import sharp from 'sharp';
import { verdict } from './catalog.ts';
import type { Focus } from './marks.ts';
import { count, FORMS } from './plural.ts';
import type { Book } from './schema.ts';

/** Limity Instagrama (Graph API, publikowanie treści). */
export const LIMITS = {
  caption: 2200,
  /** Instagram od grudnia 2025 przyjmuje najwyżej 5 hasztagów w poście. */
  hashtags: 5,
} as const;

/** Zdjęcie w poście: 4:5 (pion), 1080 × 1350 — największy format zdjęcia w kanale. */
export const IMAGE = { width: 1080, height: 1350 } as const;
/** Przycinamy do 4:5 tylko wtedy, gdy znika najwyżej tyle zdjęcia; inaczej całe zdjęcie z marginesem. */
export const MAX_CROP = 0.15;
/** Kolor marginesu = papier ze strony (`--paper` w global.css). */
export const MARGIN = '#eeebdd';

export interface PostProblem {
  level: 'error' | 'warning';
  message: string;
}

export interface PostImage {
  /** Nazwa pliku we wpisie (./foto-….webp). */
  file: string;
  focus?: Focus;
  label: string;
}

export interface InstagramPost {
  caption: string;
  /** Adres wpisu wpisany w opis (bez https://). */
  address: string;
  hashtags: string[];
  images: PostImage[];
  problems: PostProblem[];
}

/** Hasztag bez „#”, spacji i znaków, których Instagram nie przyjmuje. */
export const hashtag = (tag: string) => tag.replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '');

type PostBook = Pick<Book, 'title' | 'authors' | 'editions' | 'errors' | 'photos' | 'tags' | 'sources'>;

/** „Dwie Siostry 2025” — wydanie, którego dotyczą błędy (tylko gdy jest jedno takie wydanie). */
function editionName(book: PostBook, ids: string[]): string {
  const unique = [...new Set(ids)];
  if (unique.length !== 1) return '';
  const edition = book.editions.find((e) => e.id === unique[0]);
  return [edition?.publisher, edition?.year].filter(Boolean).join(' ');
}

/** Linijka o błędach: „1 błąd w wydaniu Dwie Siostry 2025. Recenzja i errata na blogu:”. */
export function summaryLine(book: PostBook): string {
  const result = verdict(book);
  if (result.kind === 'errors') {
    const edition = editionName(book, book.errors.map((e) => e.edition));
    return `${count(result.count, FORMS.blad)}${edition ? ` w wydaniu ${edition}` : ''}. Recenzja i errata na blogu:`;
  }
  if (result.kind === 'clean') {
    const edition = editionName(book, book.editions.map((e) => e.id));
    return `Nie odnotowano błędów${edition ? ` w wydaniu ${edition}` : ''}. Recenzja na blogu:`;
  }
  return 'Recenzja na blogu:';
}

export function buildPost(book: PostBook, slug: string, siteUrl: string, extraHashtags: string[] = []): InstagramPost {
  const problems: PostProblem[] = [];
  const photo = book.photos[0];
  if (!photo) problems.push({ level: 'error', message: 'Wpis nie ma fotografii książki — Instagram wymaga zdjęcia.' });
  if (book.sources.some((s) => s.platform === 'instagram')) {
    problems.push({ level: 'error', message: 'Ten wpis pochodzi z Instagrama (import) — post już tam jest.' });
  }

  const site = siteUrl.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!site) problems.push({ level: 'error', message: 'Brak adresu strony w Ustawieniach — post nie miałby adresu wpisu.' });
  const address = site ? `${site}/ksiazki/${slug}` : '';

  // Hasztagi: tagi wpisu, potem stałe z Ustawień; bez powtórzeń (wielkość liter bez znaczenia).
  const seen = new Set<string>();
  const tags = [...book.tags, ...extraHashtags].map(hashtag).filter((t) => {
    const key = t.toLocaleLowerCase('pl');
    return t && !seen.has(key) && Boolean(seen.add(key));
  });
  if (tags.length > LIMITS.hashtags) {
    problems.push({ level: 'warning', message: `Instagram przyjmuje najwyżej ${LIMITS.hashtags} hasztagów — pominięte zostaną: ${tags.slice(LIMITS.hashtags).map((t) => `#${t}`).join(' ')}.` });
  }
  const hashtags = tags.slice(0, LIMITS.hashtags);

  const head = [book.title, book.authors.join(', ')].filter(Boolean).join(' — ');
  const caption = [[head, summaryLine(book), address && `${address} (link w bio)`].filter(Boolean).join('\n'), hashtags.map((t) => `#${t}`).join(' ')]
    .filter(Boolean)
    .join('\n\n');
  if (caption.length > LIMITS.caption) problems.push({ level: 'error', message: `Opis ma ${caption.length} znaków, a Instagram przyjmuje ${LIMITS.caption}.` });

  return { caption, address, hashtags, images: photo ? [{ file: photo.file, label: 'Fotografia książki' }] : [], problems };
}

/** Okno 4:5 wokół zaznaczenia autora (albo środka zdjęcia); `undefined` = zdjęcie całe, z marginesem. */
export function instagramCrop(width: number, height: number, focus?: Focus): { left: number; top: number; width: number; height: number } | undefined {
  const target = IMAGE.width / IMAGE.height;
  const ratio = width / height;
  const cx = focus ? focus.left + focus.width / 2 : 0.5;
  const cy = focus ? focus.top + focus.height / 2 : 0.5;
  if (Math.abs(ratio - target) < 0.005) return { left: 0, top: 0, width, height };
  if (ratio < target) {
    const h = Math.round(width / target);
    if (1 - h / height > MAX_CROP) return undefined;
    const top = Math.min(Math.max(Math.round(cy * height - h / 2), 0), height - h);
    return { left: 0, top, width, height: h };
  }
  const w = Math.round(height * target);
  if (1 - w / width > MAX_CROP) return undefined;
  const left = Math.min(Math.max(Math.round(cx * width - w / 2), 0), width - w);
  return { left, top: 0, width: w, height };
}

/** Zdjęcie do posta: JPEG 1080 × 1350. Plik we wpisie zostaje bez zmian. */
export async function renderInstagramImage(file: string | Buffer, focus?: Focus): Promise<Buffer> {
  const { width = 0, height = 0 } = await sharp(file).metadata();
  const crop = instagramCrop(width, height, focus);
  const image = crop
    ? sharp(file).extract(crop).resize(IMAGE.width, IMAGE.height, { fit: 'fill' })
    : sharp(file).resize(IMAGE.width, IMAGE.height, { fit: 'contain', background: MARGIN });
  return image.flatten({ background: MARGIN }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}

/** To, co strona publikuje w /instagram/<adres>.json — czyta to GitHub Action (scripts/instagram-send.ts). */
export interface PublishedPost {
  slug: string;
  caption: string;
  /** Adresy zdjęć względem pliku JSON. */
  images: string[];
  problems: PostProblem[];
}
