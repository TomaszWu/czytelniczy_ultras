/** Zdjęcia posta na Instagram: JPEG 4:5 (core/instagram.ts); pliki wpisu bez zmian. */
import path from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import { renderInstagramImage, type PostImage } from '../../../../core/instagram.ts';
import { instagramPosts } from '../../../lib/instagram.ts';

export const getStaticPaths = (async () =>
  (await instagramPosts()).flatMap(({ slug, dir, post }) =>
    post.images.map((image, i) => ({ params: { slug, n: String(i + 1) }, props: { file: path.join(dir, image.file), focus: image.focus } })),
  )) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const { file, focus } = props as { file: string; focus: PostImage['focus'] };
  return new Response(new Uint8Array(await renderInstagramImage(file, focus)), { headers: { 'content-type': 'image/jpeg' } });
};
