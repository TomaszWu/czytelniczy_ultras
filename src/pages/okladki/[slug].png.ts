/** Bitmapy tytułów na okładkę książki Ultrasa — po jednej na lekturę biorącą udział w losowaniu (src/lib/cover.ts). */
import type { APIRoute, GetStaticPaths } from 'astro';
import type { CoverLayout } from '../../../core/cover.ts';
import { getCoverBooks, renderCoverPng } from '../../lib/cover.ts';

export const getStaticPaths = (async () =>
  (await getCoverBooks()).map(({ slug, layout }) => ({ params: { slug }, props: { layout } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const { layout } = props as { layout: CoverLayout };
  return new Response(new Uint8Array(await renderCoverPng(layout)), { headers: { 'content-type': 'image/png' } });
};
