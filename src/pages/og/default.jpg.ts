import type { APIRoute } from 'astro';
import { ogImage } from '../../lib/og.ts';

export const GET: APIRoute = () => ogImage();
