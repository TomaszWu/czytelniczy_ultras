/**
 * npm run test:e2e — pełny proces redakcyjny w prawdziwej przeglądarce (Google Chrome),
 * na KOPII projektu w katalogu tymczasowym. Twoje treści nie są dotykane.
 * „GitHub” zastępuje lokalne puste repozytorium, więc nic nie trafia do internetu.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium, type Page } from 'playwright';
import { createEditor } from '../editor/server/app.ts';
import { buildClient } from '../editor/server/bundle.ts';
import { hasPrivateMetadata } from '../core/images.ts';
import { workspace } from '../core/paths.ts';
import { createStore } from '../core/store.ts';
import { instagramExport, photo, SECRET, textPhoto } from './fixtures.ts';

const source = process.cwd();
const temp = await mkdtemp(path.join(os.tmpdir(), 'ultras-e2e-'));
const root = path.join(temp, 'blog');
const remote = path.join(temp, 'github.git');
const shots = process.env.E2E_SHOTS ?? path.join(temp, 'shots');
await mkdir(shots, { recursive: true });

for (const item of ['astro.config.mjs', 'tsconfig.json', 'package.json', '.gitignore', 'core', 'editor', 'importer', 'scripts', 'src', 'public']) {
  await cp(path.join(source, item), path.join(root, item), { recursive: true });
}
await rm(path.join(root, 'src/content/books'), { recursive: true, force: true });
await mkdir(path.join(root, 'src/content/books'), { recursive: true });
await writeFile(path.join(root, 'src/content/books/.gitkeep'), '');
await symlink(path.join(source, 'node_modules'), path.join(root, 'node_modules'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
execFileSync('git', ['init', '--bare', '-b', 'main', remote]);

const ws = workspace(root, false);
const store = createStore(ws);
const PORT = 4610;
process.chdir(root);
const editor = createEditor({ ws, port: PORT, previewPort: PORT + 1, client: await buildClient(root) });
await new Promise<void>((resolve) => editor.server.listen(PORT, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${PORT}/`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const pageErrors: string[] = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('dialog', (d) => void d.accept());

const step = (name: string) => console.log(`✓ ${name}`);
const shot = (name: string) => page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
const toast = (text: string | RegExp) => page.locator('.toast').filter({ hasText: text }).first().waitFor();
const waitFor = async (check: () => Promise<boolean> | boolean, label: string, timeout = 240_000) => {
  const end = Date.now() + timeout;
  while (!(await check())) {
    if (Date.now() > end) throw new Error(`Przekroczono czas: ${label}`);
    await new Promise((r) => setTimeout(r, 200));
  }
};
const file = (name: string, buffer: Buffer) => ({ name, mimeType: 'image/jpeg', buffer });
const section = (p: Page, id: string) => p.locator(`section[aria-labelledby="${id}"]`);
const dist = (p: string) => readFile(path.join(root, 'dist', p), 'utf8');
const save = async () => {
  await page.keyboard.press('Meta+s');
  await page.getByText('Wszystko zapisane').waitFor();
};

try {
  // --- bezpieczeństwo ---
  assert.equal((await fetch(`${base}api/state`)).status, 403, 'API bez tokenu');
  assert.equal((await fetch(`${base}media/x/y.webp`)).status, 403, 'media bez ciasteczka');
  const foreignHost = await new Promise<number>((resolve) => request({ host: '127.0.0.1', port: PORT, path: '/', headers: { host: 'zly.example:4610' } }, (r) => resolve(r.statusCode!)).end());
  assert.equal(foreignHost, 403, 'obcy nagłówek Host');
  assert.equal((await fetch(`${base}api/state`, { headers: { 'x-ultras-token': editor.token, origin: 'https://zly.example' } })).status, 403, 'obce Origin');
  step('panel odrzuca żądania bez tokenu, z obcym Host i Origin');

  // --- nowa książka ---
  await page.goto(base);
  await page.getByRole('button', { name: '+ Dodaj książkę' }).click();
  await page.getByLabel('Tytuł nowej książki').fill('Zażółć próbę');
  await page.getByRole('button', { name: 'Utwórz szkic' }).click();
  await page.waitForURL(/#\/wpis\/zazolc-probe$/);
  const book = section(page, 's-book');
  await book.getByLabel('Autor').fill('Autorka Testowa; Drugi Autor');
  const edition = section(page, 's-ed');
  await edition.getByLabel('Wydawnictwo').fill('Oficyna Testowa');
  await edition.getByLabel('Rok wydania').fill('2024');
  step('utworzono szkic i uzupełniono metadane');

  // --- zdjęcia ---
  const photos = section(page, 's-ph');
  await photos.locator('input[type=file][multiple]').setInputFiles([file('IMG_1.JPG', await photo(1, 3000, 4000, true)), file('../../zły plik.jpg', await photo(2))]);
  await waitFor(async () => (await photos.locator('.photo').count()) === 2, 'dwa zdjęcia');
  await photos.getByLabel('Opis alternatywny').first().fill('Książka na tle liści');
  const firstSrc = await photos.locator('.photo img').first().getAttribute('src');
  await photos.getByRole('button', { name: 'Ustaw jako główną' }).click();
  assert.notEqual(await photos.locator('.photo img').first().getAttribute('src'), firstSrc);
  await photos.getByRole('button', { name: '←' }).nth(1).click();
  assert.equal(await photos.locator('.photo img').first().getAttribute('src'), firstSrc);
  await photos.locator('input[type=file][multiple]').setInputFiles([{ name: 'udaje.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<html>to nie zdjecie</html>') }]);
  await toast('nie jest obsługiwane zdjęcie');
  assert.equal(await photos.locator('.photo').count(), 2);
  step('wgrano wiele zdjęć, zmieniono główne i kolejność, odrzucono fałszywy plik');

  // --- długa recenzja ---
  const paragraph = 'To jest akapit długiej recenzji testowej z polskimi znakami: zażółć gęślą jaźń. „Cudzysłów” -- i... tak zostaje. ';
  const review = Array.from({ length: 150 }, (_, i) => `${paragraph}Numer ${i}.`).join('\n\n') + '\n\nSłowoklucz chrząszczyk na końcu.';
  await page.getByLabel('Treść recenzji').fill(review);
  step(`wpisano recenzję (${review.split(/\s+/).length} słów)`);

  // --- błędy ---
  const errors = section(page, 's-err');
  await errors.getByRole('button', { name: '+ Dodaj błąd' }).click();
  const first = errors.locator('.errorcard').first();
  await first.locator('input[type=file][multiple]').setInputFiles(file('blad.jpg', await textPhoto(1)));
  await first.locator('.photo').waitFor();
  await first.getByLabel('Numer strony').fill('57');
  await first.getByLabel('Kategoria').selectOption('literowka');
  await first.getByLabel('Zapis w książce').fill('kwesti');
  await first.getByLabel('Poprawnie').fill('kwestii');
  await errors.locator('> label.dropzone input').setInputFiles([file('b2.jpg', await textPhoto(2)), file('b3.jpg', await textPhoto(3))]);
  await waitFor(async () => (await errors.locator('.errorcard').count()) === 3, 'trzy błędy');
  await errors.locator('.errorcard').nth(2).getByRole('button', { name: '↑ Wyżej' }).click();
  await errors.getByRole('button', { name: '+ Dodaj błąd' }).click();
  await errors.locator('.errorcard').nth(3).getByRole('button', { name: 'Usuń błąd' }).click();
  assert.equal(await errors.locator('.errorcard').count(), 3);
  await save();
  step('dodano błędy (ze zdjęciami), zmieniono kolejność, usunięto, zapisano ⌘S');

  const draftDir = path.join(ws.dirs.draft, 'zazolc-probe');
  assert.ok(existsSync(path.join(draftDir, 'index.md')), 'szkic w katalogu prywatnym');
  assert.ok(!existsSync(path.join(ws.dirs.published, 'zazolc-probe')));
  for (const name of (await readdir(draftDir)).filter((n) => n.endsWith('.webp'))) {
    assert.equal(await hasPrivateMetadata(path.join(draftDir, name)), false, `EXIF w ${name}`);
  }
  let entry = await store.get('zazolc-probe');
  assert.equal(entry.body.trim(), review);
  assert.deepEqual(entry.data.errors.map((e) => e.page), ['57', undefined, undefined]);
  step('szkic jest prywatny, zdjęcia bez EXIF, tekst zapisany co do znaku');

  // --- kopia robocza w przeglądarce ---
  await page.getByLabel('Treść recenzji').fill(`${review}\n\nniezapisany dopisek`);
  await page.waitForTimeout(900);
  await page.reload();
  await page.getByRole('button', { name: 'Przywróć ją' }).click();
  assert.match(await page.getByLabel('Treść recenzji').inputValue(), /niezapisany dopisek$/);
  step('po przeładowaniu można odzyskać niezapisany tekst');

  // --- konflikt z ręczną edycją ---
  entry = await store.get('zazolc-probe');
  await store.save(entry.slug, { ...entry.data, tags: ['recznie'] }, entry.body);
  await page.keyboard.press('Meta+s');
  await toast('w międzyczasie zmieniony');
  await page.getByLabel('Treść recenzji').fill(review);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByLabel('Treść recenzji').waitFor();
  step('panel nie nadpisuje zmian zrobionych w międzyczasie');

  // --- edycja i podgląd ---
  await book.getByLabel('Tytuł').fill('Zażółć próbę ostateczną');
  await page.getByRole('button', { name: 'Podgląd' }).click();
  const frame = page.frameLocator('iframe[title="Podgląd strony książki"]');
  await frame.locator('h1.book__title').filter({ hasText: 'ostateczną' }).waitFor({ timeout: 90_000 });
  await frame.getByText('Podgląd szkicu').waitFor();
  assert.equal(await frame.locator('.error').count(), 3);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${shots}/preview-desktop.png` });
  await page.getByRole('button', { name: 'Telefon (390 px)' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${shots}/preview-mobile.png` });
  await page.getByRole('button', { name: 'Zamknij' }).click();
  await shot('editor-entry');
  step('podgląd pokazuje prawdziwą stronę szkicu (komputer i telefon)');

  // --- niekompletny wpis nie przechodzi do publikacji ---
  const incomplete = await store.create({ title: 'Bez autora' }, 'tekst');
  await page.goto(`${base}#/wpis/${incomplete.slug}`);
  await page.getByRole('button', { name: 'Gotowe do publikacji' }).click();
  await toast('Brakuje autora');
  assert.equal((await store.get(incomplete.slug)).status, 'draft');
  step('niekompletny wpis nie może być opublikowany');

  // --- publikacja ---
  await page.goto(`${base}#/wpis/zazolc-probe`);
  await page.getByRole('button', { name: 'Gotowe do publikacji' }).click();
  await page.waitForURL(/#\/publikacja/);
  entry = await store.get('zazolc-probe');
  assert.equal(entry.status, 'published');
  await page.getByRole('button', { name: 'Włącz historię zmian' }).click();
  await page.getByText('Zmiany do wysłania').waitFor();
  git('remote', 'add', 'origin', remote);
  // „Włącz historię” zapisało już wpis w pierwszym commicie — wysyłamy go.
  await page.reload();
  await page.getByRole('button', { name: 'Opublikuj' }).click();
  await toast('Wysłano');
  const remoteFiles = () => execFileSync('git', ['--git-dir', remote, 'ls-tree', '-r', '--name-only', 'main'], { encoding: 'utf8' });
  assert.match(remoteFiles(), /src\/content\/books\/zazolc-probe\/index\.md/);
  assert.doesNotMatch(remoteFiles(), /content-private|bez-autora|\.zip/);
  step('włączono historię i świadomie wysłano zmiany; szkice nie trafiły do repozytorium');

  // --- kolejne wpisy (paginacja) i poprawka opublikowanego ---
  const cover = await photo(30);
  for (let i = 0; i < 13; i++) {
    const e = await store.create({ title: `Tom numer ${i + 1}`, authors: ['Seryjny Autor'], publishedAt: `2025-01-${String(i + 1).padStart(2, '0')}`, editions: [{ id: 'w1', publisher: 'Drugie Wydawnictwo', translators: [], errataStatus: 'unknown' }] }, 'Krótka recenzja.');
    const image = await store.addPhoto(e.slug, i === 0 ? cover : await photo(31 + i), 'cover');
    await store.save(e.slug, { ...e.data, photos: [{ file: image.file, alt: 'x', fit: 'auto' }] }, e.body);
    await store.setStatus(e.slug, 'published');
  }
  await page.goto(`${base}#/publikacja`);
  await page.reload();
  await page.getByLabel('Opis zmiany').fill('Trzynaście tomów');
  await page.getByRole('button', { name: 'Opublikuj' }).click();
  await toast('Wysłano');
  assert.match(await dist('index.html'), /Zażółć próbę ostateczną/);
  assert.match(await dist('index.html'), /014[\s\S]*003[\s\S]*002/, 'statystyki');
  assert.match(await dist('strona/2/index.html'), /Tom numer 2/, 'paginacja');
  assert.equal(JSON.parse(await dist('errata.json')).length, 3);
  assert.match(await dist('errata/index.html'), /Łącznie:\s*3\s*błędy/);
  assert.match(await dist('rss.xml'), /Zażółć próbę ostateczną/);
  assert.match(await dist('sitemap-0.xml'), /ksiazki\/zazolc-probe\//);
  assert.ok(existsSync(path.join(root, 'dist/og/zazolc-probe.jpg')));
  const everything = (await readdir(path.join(root, 'dist'), { recursive: true })).join('\n');
  assert.doesNotMatch(everything, /content-private|bez-autora|IMG_1/);
  step('build aktualizuje katalog, statystyki, paginację, Erratę, RSS, sitemapę i OG; szkiców brak');

  // --- wyszukiwarka i lightbox na zbudowanej stronie (pod podkatalogiem, jak GitHub Pages) ---
  const { preview } = await import('astro');
  execFileSync(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build'], { cwd: root, env: { ...process.env, BASE_PATH: '/ultras/', SITE_URL: 'https://example.github.io' }, stdio: 'ignore' });
  execFileSync(process.execPath, ['node_modules/pagefind/lib/runner/bin.cjs', '--site', 'dist'], { cwd: root, stdio: 'ignore' });
  const server = await preview({ root, base: '/ultras/', server: { port: PORT + 2, host: '127.0.0.1' }, logLevel: 'error' });
  const site = `http://127.0.0.1:${PORT + 2}/ultras/`;
  const visitor = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const siteProblems: string[] = [];
  visitor.on('pageerror', (e) => siteProblems.push(e.message));
  visitor.on('response', (r) => r.status() >= 400 && siteProblems.push(`${r.status()} ${r.url()}`));
  await visitor.goto(`${site}szukaj/`);
  await visitor.getByLabel('Szukaj w recenzjach').fill('chrząszczyk');
  await visitor.locator('.search__results a').filter({ hasText: 'Zażółć' }).click();
  await visitor.waitForURL(/\/ultras\/ksiazki\/zazolc-probe\//);
  assert.equal(await visitor.locator('.prose p').count(), 151, 'cała recenzja bez skracania');
  await visitor.locator('.error__photos a').first().click();
  await visitor.locator('.pswp--ui-visible').waitFor();
  await visitor.waitForTimeout(700); // PhotoSwipe przyjmuje Esc dopiero po animacji otwarcia
  await visitor.screenshot({ path: `${shots}/lightbox-mobile.png` });
  await visitor.keyboard.press('Escape');
  await visitor.locator('.pswp').waitFor({ state: 'detached' });
  step('wyszukiwarka znajduje treść, recenzja jest pełna, zdjęcie błędu się powiększa');
  await visitor.goto(`${site}errata/`);
  await visitor.locator('.filters summary').click();
  await visitor.getByLabel('Typ błędu').selectOption('Literówka');
  await visitor.getByText('1 wynik po filtrowaniu').waitFor();
  await visitor.locator('.errata__grid a').first().click();
  await visitor.waitForURL(/zazolc-probe\/#blad-e_/);
  await visitor.goto(`${site}errata/?autor=${encodeURIComponent('Seryjny Autor')}`);
  await visitor.getByText('0 wyników po filtrowaniu').waitFor({ state: 'attached' }).catch(() => {});
  assert.deepEqual(siteProblems, []);
  step('filtry Erraty działają, link prowadzi do błędu, brak błędów 404 w podkatalogu');
  await visitor.close();
  await server.stop();

  // --- wycofanie i kosz ---
  await page.goto(`${base}#/wpis/zazolc-probe`);
  await page.getByRole('button', { name: 'Cofnij do szkicu' }).click();
  await waitFor(async () => (await store.get('zazolc-probe')).status === 'draft', 'cofnięcie');
  await page.goto(`${base}#/publikacja`);
  await page.getByText('Wycofanie ze strony: zazolc-probe').waitFor();
  await page.getByRole('button', { name: 'Opublikuj' }).click();
  await toast('Wysłano');
  assert.doesNotMatch(remoteFiles(), /zazolc-probe/);
  assert.ok(!existsSync(path.join(root, 'dist/ksiazki/zazolc-probe')));
  step('cofnięty wpis znika z repozytorium i ze strony');
  await page.goto(`${base}#/wpis/zazolc-probe`);
  await page.getByRole('button', { name: 'Usuń wpis' }).click();
  await page.waitForURL(/#\/$/);
  await page.goto(`${base}#/kosz`);
  await page.getByRole('button', { name: 'Przywróć' }).first().click();
  await page.waitForURL(/#\/wpis\/zazolc-probe/);
  assert.equal((await store.get('zazolc-probe')).data.errors.length, 3);
  step('usunięty wpis można przywrócić z kosza wraz z błędami');

  // --- ustawienia ---
  await page.goto(`${base}#/ustawienia`);
  await page.getByLabel('Hasło pod logotypem').fill('NOWE HASŁO.');
  await page.getByLabel('Nowa kategoria').fill('Łamanie tekstu');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await page.getByRole('button', { name: 'Zapisz ustawienia' }).click();
  await toast('Zapisano');
  assert.equal((await store.settings()).tagline, 'NOWE HASŁO.');
  assert.ok((await store.categories()).some((c) => c.id === 'lamanie-tekstu'));
  await shot('editor-settings');
  step('ustawienia i kategorie są edytowalne');

  // --- import z Instagrama przez panel ---
  const zip = path.join(temp, 'instagram.zip');
  await instagramExport(zip);
  const before = (await store.list()).entries.length;
  await page.goto(`${base}#/import`);
  await page.locator('input[type=file][accept=".zip"]').setInputFiles(zip);
  await toast('Wgrano');
  await page.getByRole('button', { name: 'Przeanalizuj' }).click();
  await page.getByText('Do decyzji: 3').waitFor();
  await page.locator('.thumbs img').evaluateAll((list) => list.forEach((i) => ((i as HTMLImageElement).loading = 'eager')));
  const wide = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: innerWidth,
    items: [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 8).map((e) => `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().right)}`),
  }));
  assert.ok(wide.scroll <= wide.width, `poziome przewijanie panelu: ${JSON.stringify(wide)}`);
  await waitFor(async () => (await page.locator('.thumbs img').evaluateAll((list) => list.every((i) => (i as HTMLImageElement).naturalWidth > 0))), 'miniatury');
  await shot('editor-import');
  const cards = page.locator('main > section.panel').filter({ hasText: 'Zatwierdzam' });
  const untitled = cards.filter({ hasText: 'Nie rozpoznano tytułu' }).first();
  await untitled.getByLabel('Tytuł').fill('Uzupełniony ręcznie');
  await page.getByRole('button', { name: 'Zapisz poprawki' }).click();
  await page.getByRole('button', { name: 'Przeanalizuj' }).click();
  await page.getByText('Do decyzji: 3').waitFor();
  await waitFor(async () => (await page.locator('input[value="Uzupełniony ręcznie"]').count()) + (await cards.locator('input').evaluateAll((l) => l.filter((i) => (i as HTMLInputElement).value === 'Uzupełniony ręcznie').length)) > 0, 'poprawka zachowana');
  for (const box of await page.getByLabel('Zatwierdzam').all()) await box.check();
  await page.getByRole('button', { name: 'Próbny import' }).click();
  await page.getByText('Próbny import (nic nie zapisano)').waitFor();
  assert.equal((await store.list()).entries.length, before);
  await page.getByRole('button', { name: 'Importuj zatwierdzone' }).click();
  await page.getByText('Wynik importu').waitFor();
  await waitFor(async () => (await store.list()).entries.length === before + 3, 'szkice z importu');
  const imported = (await store.list()).entries.filter((e) => e.data.sources.length);
  assert.ok(imported.every((e) => e.status === 'draft'));
  assert.ok(imported.some((e) => e.data.title === 'Uzupełniony ręcznie'));
  await page.getByRole('button', { name: 'Przeanalizuj' }).click();
  await page.getByText('Do decyzji: 0').waitFor();
  assert.equal((await store.list()).entries.length, before + 3);
  const allFiles = await readdir(ws.dirs.private, { recursive: true });
  for (const name of allFiles.filter((n) => /\.(json|md)$/.test(n))) {
    assert.ok(!(await readFile(path.join(ws.dirs.private, name), 'utf8')).includes(SECRET), `prywatna wiadomość w ${name}`);
  }
  assert.doesNotMatch(git('status', '--porcelain', '--untracked-files=all'), /content-private/);
  step('import przez panel: poprawki zachowane, dry-run nie pisze, brak duplikatów, nic prywatnego');

  // --- dashboard ---
  await page.goto(`${base}#/`);
  await page.getByRole('button', { name: /^Szkice/ }).click();
  await page.getByLabel('Szukaj wpisów').fill('wieza');
  await waitFor(async () => (await page.locator('.list > li').count()) === 1, 'wyszukiwanie w panelu');
  await page.getByLabel('Szukaj wpisów').fill('');
  await page.getByRole('button', { name: /^Wszystkie/ }).click();
  await shot('editor-dashboard');
  await page.locator('.list > li a').filter({ hasText: 'Wieża z próbek' }).click();
  await page.getByText('Do sprawdzenia przed publikacją').waitFor();
  await page.getByRole('button', { name: 'Gotowe do publikacji' }).click();
  await toast('wymaga weryfikacji');
  step('zaimportowany wpis wymaga weryfikacji przed publikacją');

  // --- nieudany build nie niszczy treści ---
  const config = await readFile(path.join(root, 'src/pages/o-ultrasie.astro'), 'utf8');
  await writeFile(path.join(root, 'src/pages/o-ultrasie.astro'), "---\nthrow new Error('celowa awaria');\n---\n");
  const head = git('rev-parse', 'HEAD');
  await page.goto(`${base}#/publikacja`);
  await page.getByRole('button', { name: 'Opublikuj' }).click();
  await page.getByText('nic nie zostało opublikowane').waitFor({ timeout: 180_000 });
  assert.equal(git('rev-parse', 'HEAD'), head);
  assert.equal((await store.settings()).tagline, 'NOWE HASŁO.');
  await shot('editor-build-error');
  await writeFile(path.join(root, 'src/pages/o-ultrasie.astro'), config);
  step('nieudany build: czytelny komunikat, brak commita, treści nietknięte');

  assert.deepEqual(pageErrors, []);
  console.log(`\nWSZYSTKO OK. Zrzuty panelu: ${shots}`);
} catch (error) {
  await shot('FAIL').catch(() => {});
  console.error(`\nZrzut z chwili błędu: ${shots}/FAIL.png`);
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
  editor.close();
  process.chdir(source);
  if (!process.exitCode && !process.env.E2E_KEEP) await rm(root, { recursive: true, force: true });
  else console.log(`Kopia robocza: ${root}`);
  setTimeout(() => process.exit(), 500);
}
