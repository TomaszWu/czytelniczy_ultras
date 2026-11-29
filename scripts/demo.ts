/**
 * npm run demo [-- --count 30] — generuje treści DEMONSTRACYJNE w katalogu demo/ (poza repozytorium).
 * Książki, autorzy, wydawnictwa i błędy są zmyślone; nie dotyczą żadnych prawdziwych wydań.
 */
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { workspace } from '../core/paths.ts';
import { createStore } from '../core/store.ts';

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const total = Number(arg('--count') ?? 30);
const photosDir = arg('--photos'); // opcjonalnie: lokalne zdjęcia do porównań wizualnych
const errorPhotosDir = arg('--error-photos');

const ws = workspace(process.cwd(), true);
await rm(path.join(ws.root, 'demo'), { recursive: true, force: true });
await mkdir(ws.dirs.published, { recursive: true });
const store = createStore(ws);

const palette = ['#b4531f', '#24563f', '#31588f', '#7a2e3b', '#5a4b8a', '#1f6b6b', '#8a6a1f', '#3f4a54'];
const svg = (w: number, h: number, body: string) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);

async function coverImage(n: number) {
  if (photosDir) {
    const files = (await readdir(photosDir)).filter((f) => !/^error|material/.test(f)).sort();
    if (files.length) return readFile(path.join(photosDir, files[n % files.length]!));
  }
  const bg = palette[n % palette.length]!;
  const accent = palette[(n + 3) % palette.length]!;
  const dots = Array.from({ length: 60 }, (_, i) => {
    const x = (i * 197 + n * 61) % 900;
    const y = (i * 311 + n * 37) % 1200;
    return `<circle cx="${x}" cy="${y}" r="${14 + ((i * 7) % 40)}" fill="${palette[(i + n) % palette.length]}" opacity="0.55"/>`;
  }).join('');
  return sharp(
    svg(900, 1200, `<rect width="900" height="1200" fill="${bg}"/>${dots}
      <rect x="225" y="280" width="450" height="660" fill="#f0e9da"/>
      <rect x="225" y="280" width="48" height="660" fill="${accent}"/>
      <text x="470" y="470" text-anchor="middle" font-family="Georgia" font-size="74" fill="#171b19">DEMO</text>
      <text x="470" y="590" text-anchor="middle" font-family="Georgia" font-size="150" fill="${accent}">${String(n + 1).padStart(2, '0')}</text>`),
  ).jpeg().toBuffer();
}

async function errorImage(n: number) {
  if (errorPhotosDir) {
    const files = (await readdir(errorPhotosDir)).filter((f) => /^error/.test(f)).sort();
    if (files.length) return readFile(path.join(errorPhotosDir, files[n % files.length]!));
  }
  return sharp(
    svg(1400, 700, `<rect width="1400" height="700" fill="#e9e2d2"/>
      <g font-family="Georgia" font-size="66" fill="#2a2622">
        <text x="90" y="170">To jest przykładowy fragment strony ${n}.</text>
        <text x="90" y="300">Zawiera celowo wpisaną literuwkę,</text>
        <text x="90" y="430">aby pokazać działanie galerii.</text>
      </g>
      <rect x="700" y="325" width="300" height="8" fill="#b83232"/>
      <text x="90" y="620" font-family="monospace" font-size="38" fill="#b83232">MATERIAŁ DEMONSTRACYJNY</text>`),
  ).jpeg().toBuffer();
}

const titles = ['Książka przykładowa', 'Powieść próbna', 'Tom demonstracyjny', 'Opowieści testowe', 'Dziennik makietowy'];
const authors = ['Autorka Przykładowa', 'Autor Demonstracyjny', 'Zażółć Gęśląjaźń', 'Imię Nazwisko'];
const houses = ['Wydawnictwo Demo', 'Oficyna Próbna', 'Dom Wydawniczy Test'];
const categories = ['literowka', 'interpunkcja', 'sklad', 'blad-jezykowy', 'przeklad'];
const paragraph =
  'To jest treść demonstracyjna. Służy wyłącznie do sprawdzenia, jak układa się tekst recenzji na stronie — z polskimi znakami: zażółć gęślą jaźń. Nie opisuje żadnej prawdziwej książki.';
const review = (long: boolean) =>
  [
    `*Przykładowy układ recenzji.* ${paragraph}`,
    paragraph,
    '## Śródtytuł demonstracyjny',
    '> Przykład wyróżnionego fragmentu — nie jest cytatem z książki.',
    ...Array.from({ length: long ? 40 : 2 }, (_, i) => `${i + 1}. akapit dalszej części. ${paragraph}`.replace('. akapit', '\\. akapit')),
    '- pierwszy punkt listy\n- drugi punkt listy',
  ].join('\n\n');

for (let n = total - 1; n >= 0; n--) {
  const date = new Date(Date.UTC(2026, 10, 28) - n * 6 * 86400000).toISOString().slice(0, 10);
  const entry = await store.create({
    title: `${titles[n % titles.length]} ${String(n + 1).padStart(2, '0')}`,
    authors: [authors[n % authors.length]!],
    tags: ['demo'],
    publishedAt: date,
    editions: [
      {
        id: 'w1',
        publisher: houses[n % houses.length],
        year: 2020 + (n % 6),
        translators: n % 3 === 0 ? ['Tłumacz Przykładowy'] : [],
        pages: 120 + n * 7,
        errataStatus: n % 4 === 2 ? 'clean' : 'unknown',
      },
    ],
  }, review(n === 0));
  const photo = await store.addPhoto(entry.slug, await coverImage(n), 'cover');
  const errorCount = n % 4 === 2 || n % 4 === 3 ? 0 : (n % 4) + (n % 3) + 1;
  const errors = [];
  for (let e = 0; e < errorCount; e++) {
    const image = await store.addPhoto(entry.slug, await errorImage(n * 10 + e), 'error');
    errors.push({
      id: `e_demo${n}x${e}`,
      edition: 'w1',
      photos: [{ file: image.file, alt: 'Demonstracyjny fragment tekstu z zaznaczonym miejscem', fit: 'auto' as const }],
      page: String(12 + e * 31),
      category: categories[(n + e) % categories.length],
      wrong: e === 0 ? 'literuwkę' : undefined,
      correct: e === 0 ? 'literówkę' : undefined,
      comment: 'Wpis demonstracyjny — nie jest prawdziwym znaleziskiem.',
    });
  }
  const current = await store.get(entry.slug);
  await store.save(entry.slug, { ...current.data, photos: [{ file: photo.file, alt: '', fit: 'auto' }], errors }, current.body);
  await store.setStatus(entry.slug, 'published');
}
await rm(ws.dirs.originals, { recursive: true, force: true });
console.log(`Utworzono ${total} demonstracyjnych wpisów w demo/. Podgląd: npm run dev:demo`);
