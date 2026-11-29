import type { APIRoute } from 'astro';
import { absolute, href } from '../lib/site.ts';

export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\nSitemap: ${absolute(href('sitemap-index.xml'), site)}\n`);
