/** Opis posta na Instagram dla GitHub Action (src/lib/instagram.ts). */
import type { APIRoute, GetStaticPaths } from 'astro';
import type { InstagramPost, PublishedPost } from '../../../core/instagram.ts';
import { instagramPosts } from '../../lib/instagram.ts';

export const getStaticPaths = (async () =>
  (await instagramPosts()).map(({ slug, post }) => ({ params: { slug }, props: { post } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params, props }) => {
  const { post } = props as { post: InstagramPost };
  const body: PublishedPost = {
    slug: params.slug!,
    caption: post.caption,
    images: post.images.map((_, i) => `${params.slug}/${i + 1}.jpg`),
    problems: post.problems,
  };
  return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json; charset=utf-8' } });
};
