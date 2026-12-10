import { readFileSync } from 'node:fs';
import { satteri } from '@astrojs/markdown-satteri';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { parse } from 'yaml';

const settings = parse(readFileSync(new URL('./src/data/settings.yaml', import.meta.url), 'utf8'));
const preview = process.env.ULTRAS_PREVIEW === '1';

// Adres i podkatalog podaje GitHub Actions; lokalnie wystarczają wartości domyślne.
const site = process.env.SITE_URL || settings.siteUrl || 'http://localhost:4321';
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  site,
  base,
  output: 'static',
  trailingSlash: 'always',
  // Podgląd redakcyjny (ze szkicami) ma osobną pamięć podręczną, żeby nie mieszać się z publicznym buildem.
  cacheDir: preview ? './.cache/astro-preview' : './node_modules/.astro',
  integrations: [sitemap({ filter: (page) => !/\/(szukaj|404|lektury\/karty)\/?$/.test(page) })],
  // Bez „inteligentnej” interpunkcji: tekst autora ma zostać dokładnie taki, jak został napisany.
  markdown: { processor: satteri({ features: { smartPunctuation: false } }) },
  devToolbar: { enabled: false },
});
