import type { APIRoute } from 'astro';
import { absolute, href } from '../lib/site.ts';

export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\nDisallow: ${href('lektury/karty/')}\nDisallow: ${href('instagram/')}\nSitemap: ${absolute(href('sitemap-index.xml'), site)}\n`);
