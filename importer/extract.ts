/**
 * Rozpoznawanie metadanych z opisu posta. Tylko jawne wzorce; nic nie jest zgadywane ani wymyślane.
 * Wszystko, co tu wykryjemy, trafia do ręcznej weryfikacji.
 */
import { isValidIsbn, normalizeIsbn } from '../core/isbn.ts';

export interface Extracted {
  title: string;
  authors: string[];
  publisher: string;
  translators: string[];
  isbn: string;
  year: string;
  pages: string[];
  mentionsErrors: boolean;
}

const NAME = String.raw`\p{Lu}[\p{L}'’.\-]*(?:[ ]\p{Lu}[\p{L}'’.\-]*|[ ](?:van|von|de|da|le|del)){1,4}`;
const QUOTED = String.raw`[„"“«]([^„"“”«»\n]{2,120})["”“»]`;
const SEP = String.raw`\s*(?:[–—\-|:,]\s*)?`;
const stripEmoji = (s: string) => s.replace(/[\p{Extended_Pictographic}️]/gu, '').trim();

export function extract(caption: string): Extracted {
  const lines = caption.split('\n').map(stripEmoji).filter(Boolean);
  const head = lines[0] ?? '';
  let title = '';
  let authors: string[] = [];

  const authorFirst = new RegExp(`^(${NAME})${SEP}${QUOTED}`, 'u').exec(head);
  const titleFirst = new RegExp(`^${QUOTED}\\s*(?:[–—\\-|,]\\s*)?(${NAME})\\s*[.!]?$`, 'u').exec(head);
  if (authorFirst) {
    authors = [authorFirst[1]!.trim()];
    title = authorFirst[2]!.trim();
  } else if (titleFirst) {
    title = titleFirst[1]!.trim();
    authors = [titleFirst[2]!.replace(/\.$/, '').trim()];
  } else {
    // Sam tytuł w cudzysłowie w pierwszej linii. Cytatów z wnętrza zdania nie bierzemy za tytuł —
    // to zwykle przytoczone błędne słowa.
    title = new RegExp(`^${QUOTED}\\s*[.!]?$`, 'u').exec(head)?.[1]?.trim() ?? '';
  }

  let publisher = /(?:\bwydawnictwo|\bwyd\.)\s*:?[ \t]*([^\n,.;#|()@]{2,60})/iu.exec(caption)?.[1]?.trim() ?? '';
  // „Wydawnictwo Literackie” to nazwa własna — przymiotnik bez słowa „Wydawnictwo” nic nie znaczy.
  if (/^\p{Lu}\p{L}+(?:kie|cie)$/u.test(publisher)) publisher = `Wydawnictwo ${publisher}`;
  const translator = new RegExp(
    `(?:[Tt]łum(?:aczenie|aczył[a]?|\\.)?|[Pp]rzeł(?:ożył[a]?|\\.)?|[Pp]rzekład)\\s*:?[ \\t]*(${NAME})`,
    'u',
  ).exec(caption)?.[1];
  const isbnRaw = /ISBN(?:-1[03])?\s*:?\s*([0-9][0-9\- ]{8,16}[0-9Xx])/i.exec(caption)?.[1] ?? '';

  return {
    title,
    authors,
    publisher: /^(i |to |nie |oraz )/i.test(publisher) ? '' : publisher,
    translators: translator ? [translator.replace(/\.$/, '')] : [],
    isbn: isbnRaw && isValidIsbn(isbnRaw) ? normalizeIsbn(isbnRaw) : '',
    year: /(?:rok wydania|wydanie z)\s*:?\s*((?:19|20)\d\d)/i.exec(caption)?.[1] ?? '',
    pages: [...caption.matchAll(/(?:^|[^\p{L}])(?:s\.|str\.|stron(?:a|ie|y))\s*(\d{1,4})/giu)].map((m) => m[1]!),
    mentionsErrors: /błąd|błęd|literówk|korekt|errat|chochlik|wpadk|byk[ió]/i.test(caption),
  };
}

/** Opis posta jako Markdown: tekst pozostaje identyczny, znaki specjalne są tylko „zabezpieczone”. */
export function captionToMarkdown(caption: string): string {
  return caption
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n[ \t]*\n+/)
    .map((paragraph) =>
      paragraph
        .split('\n')
        .map((line) =>
          line
            .trim()
            .replace(/[\\`*_[\]<>~|]/g, '\\$&')
            .replace(/^(#{1,6})(?=\s|$)/, '\\$1')
            .replace(/^([-+=])/, '\\$1')
            .replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2'),
        )
        .join('\\\n'),
    )
    .join('\n\n');
}

export interface CaptionError {
  page: string;
  comment: string;
}

export interface CaptionParts {
  /** Linie w rodzaju „str. 31 - nawias z kosmosu” — każda to osobny błąd. */
  errors: CaptionError[];
  /** Pozostały tekst (recenzja) bez bloku hashtagów; treść linii bez zmian. */
  review: string;
  /** Oznaczone konta (np. wydawnictwa) z bloku hashtagów — tylko jako wskazówka. */
  handles: string[];
  /** Hashtagi z całego opisu (bez „#”, w pisowni autora, bez powtórzeń) — trafiają do tagów wpisu. */
  tags: string[];
}

const HASHTAG = /#([\p{L}\p{N}_]+)/gu;

/** Hashtagi w kolejności wystąpienia; powtórzenia różniące się wielkością liter liczą się raz. */
export function captionTags(caption: string): string[] {
  const seen = new Map<string, string>();
  for (const [, tag] of caption.matchAll(HASHTAG)) if (!seen.has(tag!.toLowerCase())) seen.set(tag!.toLowerCase(), tag!);
  return [...seen.values()];
}

const PAGES = String.raw`\d{1,4}(?:\s*(?:[-–]|oraz|i|&&|,)\s*\d{1,4})*`;
const ERROR_LINE = new RegExp(String.raw`^(?:str(?:ona|ony)?\.?|s\.)\s*(${PAGES})\s*(?:[-–—:;]+\s*)?(.*)$`, 'iu');
const LISTED_LINE = new RegExp(String.raw`^(${PAGES})\s*[-–—:]\s*(.+)$`, 'u');
const TAG_LINE = /^(?:[#@][\p{L}\p{N}_.]+[\s,]*)+$/u;
const TRAILING_TAGS = /(?:\s+#[\p{L}\p{N}_]+)+\s*$/u;

const normalizePage = (pages: string) =>
  pages.replace(/\s*(?:oraz|i|&&|,)\s*/g, ', ').replace(/\s*[-–]\s*/g, '–').trim();

/** Rozdziela opis posta na błędy (strona + komentarz autora) i recenzję. Niczego nie przeredagowuje. */
export function splitCaption(caption: string): CaptionParts {
  const errors: CaptionError[] = [];
  const handles = new Set<string>();
  const kept: string[] = [];
  let listing = false;
  for (const raw of caption.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (/^stron[ya]?\s*:?\s*$/iu.test(line)) {
      listing = true;
      continue;
    }
    const direct = ERROR_LINE.exec(line);
    const listed = listing ? LISTED_LINE.exec(line) : null;
    const match = direct ?? listed;
    if (match && (match[2]!.trim() || direct)) {
      errors.push({ page: normalizePage(match[1]!), comment: match[2]!.trim().replace(/[;,]\s*$/, '') });
      continue;
    }
    if (line) listing = false;
    if (TAG_LINE.test(line)) {
      for (const handle of line.match(/@[\p{L}\p{N}_.]+/gu) ?? []) handles.add(handle.replace(/\.$/, ''));
      continue;
    }
    kept.push(raw.replace(TRAILING_TAGS, ''));
  }
  const review = kept.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { errors, review, handles: [...handles], tags: captionTags(caption) };
}
