import { glob } from 'astro/loaders';
import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { workspace } from '../core/paths.ts';
import { bookSchema } from '../core/schema.ts';

const ws = workspace();
const entries = (base: string) =>
  glob({ pattern: '*/index.md', base, generateId: ({ entry }) => entry.split('/')[0]! });

const books = defineCollection({
  loader: entries(ws.dirs.published),
  schema: ({ image }) => bookSchema(image()),
});

/** Szkice są ładowane WYŁĄCZNIE przez lokalny podgląd panelu redakcyjnego. */
const drafts = defineCollection({
  loader: process.env.ULTRAS_PREVIEW === '1' ? entries(ws.dirs.draft) : async () => [],
  schema: ({ image }) => bookSchema(image()),
});

const pages = defineCollection({
  loader: glob({ pattern: 'o-ultrasie.md', base: ws.dirs.data }),
  schema: z.object({ title: z.string(), lead: z.string().default(''), approved: z.boolean().default(false) }),
});

export const collections = { books, drafts, pages };
