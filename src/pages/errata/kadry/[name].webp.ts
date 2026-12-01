/** Miniatury błędów przycięte do czerwonego zaznaczenia autora (src/lib/error-thumbs.ts). */
import type { APIRoute, GetStaticPaths } from 'astro';
import type { Focus } from '../../../../core/marks.ts';
import { errorThumbs, renderErrorThumb } from '../../../lib/error-thumbs.ts';

export const getStaticPaths = (async () =>
  (await errorThumbs()).map(({ name, file, focus }) => ({ params: { name }, props: { file, focus } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const { file, focus } = props as { file: string; focus: Focus };
  return new Response(new Uint8Array(await renderErrorThumb(file, focus)), { headers: { 'content-type': 'image/webp' } });
};
