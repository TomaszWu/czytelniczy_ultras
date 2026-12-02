/**
 * Lektury do losowania na okładkę w nagłówku (tylko opublikowane i tylko te, których tytuł się mieści).
 * Pobierane przez src/scripts/cover-title.ts wyłącznie na dużych ekranach.
 */
import type { APIRoute } from 'astro';
import { getCoverBooks } from '../lib/cover.ts';

export const GET: APIRoute = async () =>
  new Response(
    JSON.stringify((await getCoverBooks()).map(({ slug, title, author, url, image }) => ({ slug, title, author, url, image }))),
    { headers: { 'content-type': 'application/json; charset=utf-8' } },
  );
