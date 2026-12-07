import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getCollection } from 'astro:content';
import { parse } from 'yaml';
import { byNewest } from '../../core/catalog.ts';
import { workspace } from '../../core/paths.ts';
import { categorySchema, settingsSchema } from '../../core/schema.ts';

export const ws = workspace();
export const isPreview = process.env.ULTRAS_PREVIEW === '1' && import.meta.env.DEV;
export const PAGE_SIZE = 12;
export const ERRATA_PAGE_SIZE = 24;

const yaml = (name: string) => parse(readFileSync(path.join(ws.dirs.data, name), 'utf8'));
export const getSettings = () => settingsSchema.parse(yaml('settings.yaml'));
/** Identyfikator Google Analytics, gdy strona ma statystyki (nigdy w podglądzie panelu) — wtedy baner zgody (docs/prywatnosc.md). */
export const getAnalyticsId = () => (isPreview ? '' : getSettings().analyticsId);
export const getCategories = () => categorySchema.array().parse(yaml('categories.yaml') ?? []);

let books: ReturnType<typeof collectBooks> | undefined;
/** Opublikowane książki (w podglądzie redakcyjnym również szkice), od najnowszej. */
export const getBooks = () => (import.meta.env.DEV ? collectBooks() : (books ??= collectBooks()));

async function collectBooks() {
  const published = await getCollection('books');
  const drafts = isPreview ? await getCollection('drafts') : [];
  return [...published, ...drafts]
    .map((entry) => ({ slug: entry.id, data: entry.data, entry, isDraft: entry.collection === 'drafts' }))
    .sort(byNewest);
}
export type SiteBook = Awaited<ReturnType<typeof collectBooks>>[number];

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
/** Każdy odnośnik wewnętrzny przechodzi przez tę funkcję (GitHub Pages w podkatalogu). */
export const href = (target = '') => base + target.replace(/^\//, '');
export const bookHref = (slug: string) => href(`ksiazki/${slug}/`);
export const errorHref = (slug: string, id: string) => `${bookHref(slug)}#blad-${id}`;
export const absolute = (target: string, site: URL | undefined) => new URL(target, site ?? 'http://localhost:4321').href;

export const formatDate = (iso?: string) =>
  iso
    ? new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(iso),
      )
    : undefined;

export const plainText = (markdown: string) =>
  markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/(\*\*|__|\*|_|`)/g, '')
    .replace(/\\$/gm, '')
    .replace(/\\(.)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

export function excerpt(markdown: string, max = 200): string {
  const text = plainText(markdown);
  if (text.length <= max) return text;
  return `${text.slice(0, text.lastIndexOf(' ', max))}…`;
}
