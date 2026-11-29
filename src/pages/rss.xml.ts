import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { Marked } from 'marked';
import { absolute, bookHref, excerpt, getBooks, getSettings, href } from '../lib/site.ts';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Surowy HTML z recenzji jest w kanale pokazywany jako tekst.
const markdown = new Marked({ renderer: { html: ({ text }) => escape(text) } });

export const GET: APIRoute = async (context) => {
  const settings = getSettings();
  const books = (await getBooks()).slice(0, 50);
  return rss({
    title: settings.siteName,
    description: settings.description,
    site: absolute(href(), context.site),
    customData: '<language>pl</language>',
    items: books.map((book) => ({
      title: `${book.data.title} — ${book.data.authors.join(', ')}`,
      link: absolute(bookHref(book.slug), context.site),
      pubDate: new Date(book.data.publishedAt ?? Date.now()),
      description: excerpt(book.entry.body ?? '', 300),
      content: markdown.parse(book.entry.body ?? '') as string,
    })),
  });
};
