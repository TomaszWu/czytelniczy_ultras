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
    title = new RegExp(QUOTED, 'u').exec(head)?.[1]?.trim() ?? '';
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
