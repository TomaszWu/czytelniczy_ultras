import type { APIRoute, GetStaticPaths } from 'astro';
import path from 'node:path';
import { createStore } from '../../../core/store.ts';
import { ogImage } from '../../lib/og.ts';
import { getBooks, ws } from '../../lib/site.ts';

export const getStaticPaths: GetStaticPaths = async () =>
  (await getBooks()).map((book) => ({ params: { slug: book.slug } }));

export const GET: APIRoute = async ({ params }) => {
  const entry = await createStore(ws).get(params.slug!);
  const file = entry.data.photos[0]?.file;
  return ogImage(file ? path.join(entry.dir, file) : undefined);
};
