/**
 * Jedyna definicja modelu danych. Korzystają z niej: strona (Astro Content Collections),
 * panel redakcyjny, importer i walidator.
 *
 * Jeden katalog = jeden wpis o książce. Wpis ma jedno lub więcej wydań; każdy błąd
 * wskazuje konkretne wydanie (`errors[].edition`). Statystyki i Errata są liczone
 * z tych rekordów — niczego się nie duplikuje.
 */
import { z } from 'zod';

const clean = (v: unknown) => (v === null || v === undefined ? undefined : String(v).trim() || undefined);
const optText = z.preprocess(clean, z.string().optional());
const text = z.preprocess((v) => (v === null || v === undefined ? '' : String(v).trim()), z.string());
const list = z.preprocess(
  (v) => (Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean) : []),
  z.array(z.string()),
);
const optInt = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === null || v === undefined || v === '' ? undefined : Number(v)),
    z.number().int().min(min).max(max).optional(),
  );

/** Data w formacie RRRR-MM-DD (parser YAML bywa skłonny zamieniać ją na obiekt Date). */
const optDate = z.preprocess(
  (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : clean(v)),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data musi mieć format RRRR-MM-DD')
    .refine((s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s), 'Nieistniejąca data')
    .optional(),
);
const optDateTime = z.preprocess((v) => (v instanceof Date ? v.toISOString() : clean(v)), z.string().optional());

export const PHOTO_FILE_RE = /^\.\/[a-z0-9][a-z0-9._-]*\.(webp|avif|jpe?g|png)$/i;
export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const unit = z.number().min(0).max(1);

export function photoSchema<F extends z.ZodType>(file: F) {
  return z.object({
    file,
    alt: text,
    /** Sposób prezentacji na liście: auto = przytnij tylko gdy proporcje są niemal 3:4. */
    fit: z.enum(['auto', 'cover', 'contain']).default('auto'),
    /**
     * Zdjęcia błędów: obszar czerwonego zaznaczenia autora (ułamki szerokości i wysokości, core/marks.ts).
     * Miniatura w Erracie pokazuje wycinek wokół niego. Brak = całe zdjęcie;
     * `false` = całe zdjęcie na stałe (automat już go nie uzupełni).
     */
    focus: z
      .union([
        z
          .object({ left: unit, top: unit, width: unit, height: unit })
          .refine(
            (f) => f.width > 0 && f.height > 0 && f.left + f.width <= 1.0001 && f.top + f.height <= 1.0001,
            'Obszar zaznaczenia wychodzi poza zdjęcie',
          ),
        z.literal(false),
      ])
      .optional(),
  });
}

export const editionSchema = z.object({
  id: z.string().regex(ID_RE),
  publisher: optText,
  year: optInt(1400, 2200),
  translators: list,
  isbn: optText,
  pages: optInt(1, 100000),
  /** clean = autor sprawdził i nie odnotował błędów. Brak błędów NIE oznacza clean. */
  errataStatus: z.enum(['unknown', 'clean']).default('unknown'),
});

export function errorSchema<F extends z.ZodType>(file: F) {
  return z.object({
    id: z.string().regex(ID_RE),
    edition: z.string().regex(ID_RE),
    photos: z.array(photoSchema(file)).default([]),
    page: optText,
    category: optText,
    wrong: optText,
    correct: optText,
    comment: optText,
    addedAt: optDate,
  });
}

/** Dane źródłowe importu — tylko identyfikatory, bez danych osobowych. */
export const sourceSchema = z.object({
  platform: z.literal('instagram'),
  id: z.string(),
  timestamp: optDateTime,
});

export function bookSchema<F extends z.ZodType>(file: F) {
  return z.object({
    id: z.string().regex(ID_RE),
    title: text,
    authors: list,
    tags: list,
    publishedAt: optDate,
    readAt: optDate,
    createdAt: optDateTime,
    updatedAt: optDateTime,
    /** true, gdy wpis był już kiedyś opublikowany — wtedy adres URL jest zamrożony. */
    urlLocked: z.boolean().default(false),
    editions: z.array(editionSchema).default([]),
    photos: z.array(photoSchema(file)).default([]),
    errors: z.array(errorSchema(file)).default([]),
    sources: z.array(sourceSchema).default([]),
    /** Notatki „do sprawdzenia” (np. po imporcie). Nie są pokazywane na stronie. */
    needsReview: list,
  });
}

export const fileRef = z.string().regex(PHOTO_FILE_RE, 'Nieprawidłowa nazwa pliku zdjęcia');
export const storedBookSchema = bookSchema(fileRef);

export type Book = z.infer<typeof storedBookSchema>;
export type Edition = Book['editions'][number];
export type BookError = Book['errors'][number];
export type Photo = Book['photos'][number];
export type Status = 'published' | 'draft' | 'archived';

export const categorySchema = z.object({ id: z.string().regex(ID_RE), label: z.string().min(1) });
export type Category = z.infer<typeof categorySchema>;

/** Ścieżka pliku w `public/` (bez adresów zewnętrznych, `..` i ukośnika na początku); pusta = wyłączone. */
const localPublicPath = z
  .string()
  .regex(/^$|^(?!.*\.\.)[A-Za-z0-9_][A-Za-z0-9_./-]*$/, 'Podaj ścieżkę pliku w katalogu public/, np. media/film.mp4');

export const settingsSchema = z.object({
  siteName: z.string().default('Czytelniczy Ultras'),
  kicker: z.string().default('EST. 2022 / NIEZALEŻNA TRYBUNA LITERACKA'),
  tagline: z.string().default('DO OSTATNIEJ STRONY.'),
  speech: z.string().default(''),
  /**
   * Nagranie w dymku na stronie głównej (od 1024 px). Ścieżki względem katalogu `public/`, tylko pliki lokalne.
   * Brak pliku filmu = sam plakat; brak plakatu = tekst z `speech`; brak napisów = bez napisów.
   */
  speechVideo: localPublicPath.default('media/ultras-original.mp4'),
  speechPoster: localPublicPath.default('media/ultras-poster.webp'),
  speechCaptions: localPublicPath.default('media/ultras-original.vtt'),
  /**
   * Pełne nagranie na podstronie „Ja w mediach” (plakat ten sam co w dymku: `speechPoster`).
   * Brak pliku = sam plakat, bez czasu w metryczce; brak napisów = bez napisów.
   */
  mediaVideo: localPublicPath.default('media/ultras-full.mp4'),
  mediaCaptions: localPublicPath.default('media/ultras-full.vtt'),
  description: z.string().default(''),
  instagramUrl: z.url({ protocol: /^https?$/ }),
  /** Hasztagi dopisywane do każdego posta na Instagram po tagach wpisu (core/instagram.ts), bez „#”. */
  instagramHashtags: list,
  /** Pełny adres opublikowanej strony (do RSS, linków i Open Graph). */
  siteUrl: z.string().default(''),
  /** Identyfikator pomiaru Google Analytics 4 (`G-…`); pusty = bez analityki. Nigdy w podglądzie panelu. */
  analyticsId: z
    .string()
    .regex(/^$|^G-[A-Z0-9]+$/, 'Podaj identyfikator pomiaru GA4, np. G-ABC123XYZ')
    .default(''),
  /**
   * Polityka prywatności (/prywatnosc/), potrzebne przy statystykach: administrator danych (imię i nazwisko albo nazwa)
   * i e-mail w sprawach danych. Puste = „autor bloga”, kontakt przez Instagram.
   */
  privacyController: z.string().trim().default(''),
  privacyEmail: z.union([z.literal(''), z.email('Podaj adres e-mail')]).default(''),
});
export type Settings = z.infer<typeof settingsSchema>;
