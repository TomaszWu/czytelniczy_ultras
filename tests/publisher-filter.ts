/**
 * npm run test:filter — filtr „Wydawnictwa” w katalogu lektur, na zbudowanej stronie (najpierw `npm run build`).
 * Komputer i telefon: rozwijanie, liczniki z danych, wyszukiwanie, wybór, ×, adres URL, wstecz/dalej,
 * sortowanie, wejście z linku, klawiatura, brak poziomego przewijania; Errata bez zmian.
 * Zrzuty: argument 1 (domyślnie screenshots/wydawnictwa).
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Page } from 'playwright';
import { parseDocument } from '../core/frontmatter.ts';
import { publisherIndex } from '../core/catalog.ts';

const port = 4331;
const base = `http://localhost:${port}`;
const out = process.argv[2] ?? 'screenshots/wydawnictwa';

// Oczekiwane liczby prosto z plików wpisów — niezależnie od kodu strony.
const dir = 'src/content/books';
const books = [];
for (const slug of await readdir(dir)) {
  const file = path.join(dir, slug, 'index.md');
  const text = await readFile(file, 'utf8').catch(() => '');
  if (text) books.push(parseDocument(text).data as { editions: { publisher?: string }[] });
}
const expected = publisherIndex(books as never);
assert.ok(expected.length > 1, 'katalog potrzebuje co najmniej dwóch wydawnictw');
const biggest = [...expected].sort((a, b) => b.count - a.count)[0]!;

const server = spawn('node_modules/.bin/astro', ['preview', '--port', String(port), '--ignore-lock'], { stdio: 'ignore' });
const errors: string[] = [];
const ok = (msg: string) => console.log(`✓ ${msg}`);
try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });

  const noScroll = async (page: Page) =>
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'poziome przewijanie');
  const cards = (page: Page) => page.locator('[data-grid] > li');
  /** Zrzut: bez banera cookies (zamknięty „Tylko niezbędne”) i z doczytanymi zdjęciami kart. */
  const shot = async (page: Page, name: string) => {
    await page.evaluate(() =>
      Promise.all([...document.querySelectorAll<HTMLImageElement>('[data-grid] img')].filter((i) => i.getBoundingClientRect().top < innerHeight * 1.5).map((i) => (i.loading = 'eager', i.decode().catch(() => undefined)))),
    );
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${name}.png` });
  };
  const dismissCookies = async (page: Page) => {
    const button = page.getByRole('button', { name: 'Tylko niezbędne' });
    if (await button.isVisible().catch(() => false)) await button.click();
  };

  // ---------- komputer ----------
  const desk = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  desk.on('pageerror', (e) => errors.push(e.message));
  await desk.goto(`${base}/`);
  await dismissCookies(desk);
  const own = await cards(desk).count();
  const toggle = desk.locator('[data-pfilter-toggle]');
  await toggle.waitFor();
  const headBox = await desk.locator('.masthead').boundingBox();
  const gridBox = await desk.locator('[data-grid]').boundingBox();
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  const opts = desk.locator('[role="option"]');
  assert.equal(await opts.count(), expected.length + 1);
  assert.match((await opts.first().innerText()).replace(/\s+/g, ' '), new RegExp(`Wszystkie wydawnictwa ${books.length}`, 'i'));
  for (const [i, row] of expected.entries()) {
    assert.equal(await opts.nth(i + 1).getAttribute('data-name'), row.name);
    assert.equal((await opts.nth(i + 1).locator('.pfilter__n').innerText()).trim(), String(row.count));
  }
  ok(`lista: ${expected.length} wydawnictw alfabetycznie, liczniki zgodne z plikami`);
  assert.deepEqual(await desk.locator('.masthead').boundingBox(), headBox, 'nagłówek się przesunął');
  assert.deepEqual(await desk.locator('[data-grid]').boundingBox(), gridBox, 'siatka się przesunęła');
  ok('rozwinięcie nie przesuwa nagłówka ani kart');
  assert.equal(await desk.evaluate(() => scrollY), 0, 'rozwinięcie przewinęło stronę');
  await desk.evaluate(() => scrollTo(0, document.querySelector('.stats')!.getBoundingClientRect().top + scrollY - 20));
  await shot(desk, 'komputer-rozwijak');
  await desk.evaluate(() => scrollTo(0, 0));

  // wyszukiwanie bez polskich znaków
  const search = desk.locator('[data-pfilter-search]');
  assert.ok(await search.evaluate((el) => el === document.activeElement), 'fokus w polu wyszukiwania');
  const sample = expected.find((r) => /[ąćęłńóśźż]/i.test(r.name)) ?? expected[0]!;
  const term = sample.name.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ł/gi, 'l').slice(0, 5).toLowerCase();
  await search.fill(term);
  assert.ok(await desk.locator(`[role="option"][data-value="${sample.key}"]`).isVisible());
  await search.fill('qqqzzz');
  assert.ok(await desk.locator('[data-pfilter-none]').isVisible());
  ok(`wyszukiwanie („${term}” → ${sample.name}; brak wyników ma komunikat)`);
  await search.fill('');

  // Escape i klik poza
  await desk.keyboard.press('Escape');
  assert.ok(await desk.locator('[data-pfilter-panel]').isHidden());
  assert.ok(await toggle.evaluate((el) => el === document.activeElement), 'fokus wraca na przycisk');
  await toggle.click();
  await desk.mouse.click(5, 600);
  assert.ok(await desk.locator('[data-pfilter-panel]').isHidden());
  ok('zamyka Escape i klik poza listą');

  // wybór myszą
  await toggle.click();
  await desk.locator(`[role="option"][data-value="${biggest.key}"]`).click();
  await desk.waitForFunction((n) => document.querySelectorAll('[data-grid] > li').length === n && !document.querySelector('[data-grid][aria-busy]'), biggest.count);
  assert.ok(await desk.locator('[data-pfilter-panel]').isHidden());
  assert.equal(new URL(desk.url()).searchParams.get('wydawnictwo'), biggest.key);
  assert.equal(await desk.locator('[data-pfilter-name]').textContent(), biggest.name);
  assert.match((await desk.locator('[data-pfilter-count]').textContent())!, new RegExp(`^${biggest.count} `));
  assert.ok(await desk.locator('[data-catalog-pagination]').isHidden());
  const keys = await cards(desk).evaluateAll((li) => li.map((l) => (l as HTMLElement).dataset.wydawnictwa!));
  assert.ok(keys.every((k) => k.split(' ').includes(biggest.key)));
  const firstNewest = await cards(desk).first().locator('.card__title').innerText();
  ok(`wybór „${biggest.name}”: ${biggest.count} kart, adres ?wydawnictwo=${biggest.key}, nazwa i liczba widoczne`);
  await desk.evaluate(() => scrollTo(0, document.querySelector('.stats')!.getBoundingClientRect().top + scrollY - 20));
  await shot(desk, 'komputer-filtr');

  // sortowanie razem z filtrem
  await desk.locator('.sort a', { hasText: 'Od najstarszych' }).click();
  await desk.waitForURL(/najstarsze\/\?wydawnictwo=/);
  await desk.waitForFunction((n) => document.querySelectorAll('[data-grid] > li').length === n, biggest.count);
  assert.equal(await cards(desk).last().locator('.card__title').innerText(), firstNewest);
  ok('„Od najstarszych” zachowuje filtr i odwraca kolejność');
  await desk.goBack();
  await desk.waitForFunction((n) => document.querySelectorAll('[data-grid] > li').length === n, biggest.count);

  // wstecz / dalej i ×
  await desk.goBack();
  await desk.waitForFunction((n) => document.querySelectorAll('[data-grid] > li').length === n, own);
  assert.ok(await desk.locator('[data-pfilter-active]').isHidden());
  assert.ok(await desk.locator('[data-catalog-pagination]').isVisible());
  await desk.goForward();
  await desk.waitForFunction((n) => document.querySelectorAll('[data-grid] > li').length === n, biggest.count);
  ok('wstecz/dalej przywracają stan');
  await desk.goto(`${base}/?zostaw=1&wydawnictwo=${biggest.key}`);
  await desk.waitForFunction((n) => document.querySelectorAll('[data-grid] > li').length === n, biggest.count);
  ok('wejście wprost z przefiltrowanego adresu');
  await desk.locator('[data-pfilter-clear]').click();
  assert.equal(await cards(desk).count(), own);
  assert.equal(new URL(desk.url()).search, '?zostaw=1');
  ok('× czyści filtr, usuwa tylko swój parametr');

  // klawiatura
  await toggle.focus();
  await desk.keyboard.press('ArrowDown');
  await desk.keyboard.press('ArrowDown');
  await desk.keyboard.press('ArrowDown');
  await desk.keyboard.press('Enter');
  await desk.waitForFunction(() => new URLSearchParams(location.search).get('wydawnictwo') !== null);
  assert.equal(new URL(desk.url()).searchParams.get('wydawnictwo'), expected[1]!.key);
  await toggle.click();
  assert.equal(await desk.locator('[aria-selected="true"]').getAttribute('data-value'), expected[1]!.key);
  await desk.keyboard.press('Escape');
  ok('obsługa klawiaturą, wybrane wydawnictwo wyróżnione');
  await desk.goto(`${base}/?wydawnictwo=nie-ma-takiego`);
  await desk.waitForFunction(() => !location.search);
  assert.equal(await cards(desk).count(), own);
  ok('nieznane wydawnictwo w adresie → pełna lista');
  await desk.goto(`${base}/strona/2/?wydawnictwo=${biggest.key}`);
  await desk.waitForFunction((n) => document.querySelectorAll('[data-grid] > li').length === n, biggest.count);
  ok('działa też na kolejnych stronach katalogu');
  await noScroll(desk);

  // Errata bez zmian
  await desk.goto(`${base}/errata/`);
  assert.equal(await desk.locator('[data-pfilter], .stats').count(), 0);
  assert.equal(await desk.locator('.filters select[name="wydawnictwo"]').count(), 1);
  const pub = await desk.locator('.filters select[name="wydawnictwo"] option').nth(1).getAttribute('value');
  await desk.selectOption('.filters select[name="wydawnictwo"]', pub!);
  await desk.waitForFunction(() => location.search.includes('wydawnictwo='));
  const shown = await desk.locator('.errata__grid [data-f="publisher"]').allInnerTexts();
  assert.ok(shown.length > 0 && shown.every((t) => t.startsWith(pub!)));
  ok('Errata: dotychczasowy filtr wydawnictw działa jak wcześniej');

  // ---------- telefon ----------
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  phone.on('pageerror', (e) => errors.push(e.message));
  for (const width of [390, 320]) {
    await phone.setViewportSize({ width, height: 844 });
    await phone.goto(`${base}/`);
    await dismissCookies(phone);
    const t = phone.locator('[data-pfilter-toggle]');
    await phone.evaluate(() => scrollTo(0, document.querySelector('.stats')!.getBoundingClientRect().top + scrollY - 10));
    await t.tap();
    const panel = await phone.locator('[data-pfilter-panel]').boundingBox();
    assert.ok(panel && panel.x >= 0 && panel.x + panel.width <= width, `lista poza ekranem przy ${width}px`);
    await noScroll(phone);
    const list = phone.locator('[data-pfilter-list]');
    assert.ok(await list.evaluate((el) => el.scrollHeight > el.clientHeight), 'długa lista się przewija');
    await shot(phone, `telefon-${width}-rozwijak`);
    await phone.locator(`[role="option"][data-value="${biggest.key}"]`).tap();
    await phone.waitForFunction((n) => document.querySelectorAll('[data-grid] > li').length === n, biggest.count);
    await noScroll(phone);
    await phone.evaluate(() => scrollTo(0, document.querySelector('.catalog')!.getBoundingClientRect().top + scrollY - 10));
    await shot(phone, `telefon-${width}-filtr`);
    ok(`telefon ${width}px: lista mieści się na ekranie, przewija się, filtr działa`);
  }
  await browser.close();
  assert.deepEqual(errors, [], 'błędy JS na stronie');
  ok('bez błędów JavaScript');
} finally {
  server.kill();
}
