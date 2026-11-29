import type { APIRoute } from 'astro';
import { getErrata } from '../lib/errata.ts';

export const GET: APIRoute = async () =>
  new Response(JSON.stringify(await getErrata()), { headers: { 'content-type': 'application/json; charset=utf-8' } });
