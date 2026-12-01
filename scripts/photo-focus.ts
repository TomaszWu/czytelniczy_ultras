/**
 * npm run photos:focus               — szuka czerwonych zaznaczeń na zdjęciach błędów, które jeszcze nie mają
 *                                      obszaru `focus` (np. dodanych ręcznie), i zapisuje go we wpisie.
 * npm run photos:focus -- --dry-run  — tylko pokazuje, co by zrobił.
 * npm run photos:focus -- --force    — liczy obszar od nowa także tam, gdzie już jest.
 * Zdjęć z `focus: false` (całe zdjęcie na życzenie autora) nie rusza nigdy.
 *
 * Zmienia wyłącznie pole `focus` przy zdjęciach błędów; tekst wpisu, daty i pliki zdjęć zostają nietknięte.
 * Panel i import robią to samo automatycznie dla nowo dodanych zdjęć (core/store.ts).
 */
import path from 'node:path';
import { serializeDocument } from '../core/frontmatter.ts';
import { findMarks } from '../core/marks.ts';
import { inside, workspace } from '../core/paths.ts';
import { storedBookSchema } from '../core/schema.ts';
import { createStore, writeAtomic } from '../core/store.ts';

const dryRun = process.argv.includes('--dry-run');
const force = process.argv.includes('--force');
const store = createStore(workspace());
const { entries } = await store.list();
let found = 0;
let missing = 0;
let changedEntries = 0;

for (const entry of entries) {
  const data = structuredClone(entry.data);
  let changed = false;
  for (const [i, error] of data.errors.entries()) {
    for (const photo of error.photos) {
      if (photo.focus === false || (photo.focus && !force)) continue;
      const focus = await findMarks(inside(entry.dir, photo.file.replace(/^\.\//, '')));
      if (focus) {
        found++;
        if (JSON.stringify(focus) !== JSON.stringify(photo.focus)) {
          photo.focus = focus;
          changed = true;
        }
      } else {
        missing++;
        if (photo.focus) {
          delete photo.focus;
          changed = true;
        }
        console.log(`bez zaznaczenia: ${entry.slug} — błąd ${i + 1}${error.page ? `, s. ${error.page}` : ''} (${photo.file})`);
      }
    }
  }
  if (!changed) continue;
  changedEntries++;
  if (!dryRun) await writeAtomic(path.join(entry.dir, 'index.md'), serializeDocument(storedBookSchema.parse(data), entry.body));
}

console.log(
  `${dryRun ? '[próba] ' : ''}Zaznaczenie znalezione na ${found} zdjęciach, bez zaznaczenia: ${missing}. ` +
    `Zmienione wpisy: ${changedEntries}.`,
);
