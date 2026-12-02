/**
 * npm run test:video — dymek z nagraniem w nagłówku (strona główna i podstrony) w prawdziwej przeglądarce (Google Chrome):
 * od 1024 px pełne działanie, poniżej brak dymku i brak pobierania czegokolwiek związanego z nagraniem.
 * Domyślnie sprawdza zbudowaną stronę (najpierw `npm run build`); można podać adres działającego serwera:
 *   npm run test:video -- http://localhost:4321/
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium, type BrowserContext, type Page } from 'playwright';
import { formatDuration, readMp4Info } from '../core/mp4.ts';

const port = 4331;
const base = process.argv[2] ?? `http://localhost:${port}/`;
const server = process.argv[2]
  ? undefined
  : spawn('node_modules/.bin/astro', ['preview', '--port', String(port), '--ignore-lock'], { stdio: 'ignore' });

const BUBBLE = '[data-vbubble]';
const step = (name: string) => console.log(`✓ ${name}`);

type Snapshot = {
  state: string;
  src: string | null;
  paused: boolean;
  muted: boolean;
  time: number;
  posterVisible: boolean;
  startVisible: boolean;
  badgeVisible: boolean;
  hintVisible: boolean;
  controlsVisible: boolean;
  controlsInert: boolean;
};

const snapshot = (page: Page) =>
  page.evaluate((selector): Snapshot => {
    const root = document.querySelector<HTMLElement>(selector)!;
    const video = root.querySelector('video')!;
    const shown = (el: Element | null) => {
      if (!el) return false;
      const style = getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0' && el.getClientRects().length > 0;
    };
    const controls = root.querySelector<HTMLElement>('.vbubble__controls')!;
    return {
      state: root.dataset.state!,
      src: video.getAttribute('src'),
      paused: video.paused,
      muted: video.muted,
      time: video.currentTime,
      posterVisible: shown(root.querySelector('.vbubble__poster')),
      startVisible: shown(root.querySelector('.vbubble__start')),
      badgeVisible: shown(root.querySelector('.vbubble__badge')),
      hintVisible: shown(root.querySelector('.vbubble__hint')),
      controlsVisible: shown(controls),
      controlsInert: controls.inert,
    };
  }, BUBBLE);

async function until(page: Page, check: (s: Snapshot) => boolean, label: string, timeout = 10_000) {
  const end = Date.now() + timeout;
  let last: Snapshot | undefined;
  while (Date.now() < end) {
    last = await snapshot(page);
    if (check(last)) return last;
    await page.waitForTimeout(50);
  }
  throw new Error(`Przekroczono czas: ${label}\n${JSON.stringify(last)}`);
}

async function open(context: BrowserContext, ready = true, path = '') {
  const page = await context.newPage();
  // tsx (esbuild keepNames) opakowuje funkcje w __name — w przeglądarce trzeba go podstawić.
  await page.addInitScript('window.__name = (fn) => fn');
  const errors: string[] = [];
  const media: string[] = [];
  /** Wszystko, co dotyczy nagrania: film, plakat, napisy, moduł odtwarzacza. */
  const related: string[] = [];
  /** Grafika biblioteczki z Batmanem (zwarty nagłówek podstron). */
  const shelf: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    const url = r.url();
    if (url.endsWith('.mp4')) media.push(url);
    if (/\/media\/|video-bubble/.test(url)) related.push(url);
    if (url.includes('batman-biblioteczka')) shelf.push(url);
  });
  await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
  if (ready) await page.locator(`${BUBBLE}[data-ready]`).waitFor();
  return { page, errors, media, related, shelf };
}

const DESKTOP = 1024;

/** Środek dymku i punkt daleko poza nim. */
async function points(page: Page) {
  const box = (await page.locator(BUBBLE).boundingBox())!;
  return { inside: { x: box.x + box.width / 2, y: box.y + box.height / 2 }, outside: { x: 5, y: box.y + box.height + 200 } };
}

let browser;
try {
  for (let i = 0; i < 80; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  browser = await chromium.launch({ channel: 'chrome' });

  // ---------- Desktop (mysz) ----------
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { page, errors, media } = await open(desktop);
  const { inside, outside } = await points(page);

  let s = await snapshot(page);
  assert.equal(s.state, 'idle');
  assert.ok(s.posterVisible && s.badgeVisible && !s.hintVisible && !s.controlsVisible, 'plakat z ikoną, bez przycisków');
  assert.equal(s.src, null, 'adres filmu dopiero po interakcji');
  assert.equal(await page.locator(`${BUBBLE} video`).getAttribute('preload'), 'none');
  assert.equal(await page.locator(`${BUBBLE} video`).getAttribute('playsinline'), '');
  assert.equal(media.length, 0, 'film nie jest pobierany przy wczytaniu strony');
  step('stan początkowy: plakat, ikona, brak pobierania filmu');

  await page.mouse.move(inside.x, inside.y);
  s = await until(page, (x) => x.state === 'preview' && !x.paused && x.time > 0.3, 'podgląd po najechaniu');
  assert.ok(s.muted, 'podgląd bez dźwięku');
  assert.ok(!s.posterVisible && !s.badgeVisible && s.hintVisible, 'film zamiast plakatu, podpowiedź o dźwięku');
  assert.ok(media.length > 0);
  step('najechanie: podgląd bez dźwięku od początku, podpowiedź „kliknij”');

  await page.mouse.move(outside.x, outside.y);
  s = await until(page, (x) => x.state === 'idle', 'powrót po zjechaniu');
  assert.ok(s.paused && s.time === 0 && s.posterVisible && s.badgeVisible, 'pauza, początek, plakat');
  step('zjechanie: pauza, przewinięcie na początek, plakat');

  for (let i = 0; i < 12; i++) {
    await page.mouse.move(inside.x, inside.y);
    await page.mouse.move(outside.x, outside.y);
  }
  await page.waitForTimeout(400);
  s = await snapshot(page);
  assert.ok(s.state === 'idle' && s.paused && s.posterVisible, `szybkie najeżdżanie kończy się plakatem: ${JSON.stringify(s)}`);
  await page.mouse.move(inside.x, inside.y);
  await until(page, (x) => x.state === 'preview' && !x.paused, 'podgląd po serii najechań');
  step('szybkie najeżdżanie i zjeżdżanie: bez konfliktów');

  await page.waitForTimeout(800);
  await page.mouse.click(inside.x, inside.y);
  s = await until(page, (x) => x.state === 'playing' && !x.paused && !x.muted, 'odtwarzanie z dźwiękiem');
  assert.ok(s.time < 0.6, `kliknięcie zaczyna od początku (${s.time})`);
  assert.ok(s.controlsVisible && !s.controlsInert && !s.startVisible);
  step('kliknięcie: od początku, z dźwiękiem, przyciski widoczne');

  await page.mouse.move(outside.x, outside.y);
  await page.waitForTimeout(700);
  s = await snapshot(page);
  assert.ok(s.state === 'playing' && !s.paused && s.time > 0.5, 'gra dalej po zjechaniu myszą');
  assert.ok(!s.controlsVisible, 'przyciski chowają się, gdy mysz opuści dymek');
  step('zjechanie podczas odtwarzania: film gra dalej');

  await page.mouse.move(inside.x, inside.y);
  await page.getByRole('button', { name: 'Wstrzymaj' }).click();
  s = await until(page, (x) => x.state === 'paused' && x.paused, 'pauza');
  const pausedAt = s.time;
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Wznów' }).click();
  s = await until(page, (x) => x.state === 'playing' && !x.paused && x.time > pausedAt, 'wznowienie');
  assert.ok(s.time >= pausedAt && s.time < pausedAt + 1, 'wznowienie bez cofania na początek');
  step('pauza i wznowienie bez restartu');

  await page.getByRole('button', { name: 'Wycisz' }).click();
  s = await until(page, (x) => x.muted, 'wyciszenie');
  assert.ok(!s.paused);
  await page.getByRole('button', { name: 'Włącz dźwięk' }).click();
  await until(page, (x) => !x.muted && !x.paused, 'włączenie dźwięku');
  step('wyciszanie i włączanie dźwięku');

  await page.locator(`${BUBBLE} video`).click(); // kliknięcie w obraz = pauza
  await until(page, (x) => x.state === 'paused', 'pauza kliknięciem w obraz');
  await page.locator(`${BUBBLE} video`).click();
  await until(page, (x) => x.state === 'playing', 'wznowienie kliknięciem w obraz');
  step('kliknięcie w obraz: pauza i wznowienie');

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await until(page, (x) => x.state === 'paused' && x.paused, 'pauza po ukryciu karty');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  });
  step('ukrycie karty: pauza');

  await page.getByRole('button', { name: 'Wznów' }).click();
  await page.evaluate((sel) => {
    const v = document.querySelector<HTMLVideoElement>(`${sel} video`)!;
    v.currentTime = v.duration - 0.4;
  }, BUBBLE);
  s = await until(page, (x) => x.state === 'idle', 'koniec nagrania');
  assert.ok(s.paused && s.time === 0 && s.posterVisible && s.badgeVisible && !s.controlsVisible, 'po końcu: plakat i ikona');
  await page.waitForTimeout(600);
  assert.equal((await snapshot(page)).state, 'idle', 'bez zapętlenia');
  step('koniec nagrania: plakat, ikona, bez zapętlenia');
  assert.deepEqual(errors, []);
  await page.close();

  // ---------- Klawiatura ----------
  const keys = await open(desktop);
  await keys.page.locator(`${BUBBLE} .vbubble__start`).focus();
  assert.ok(await keys.page.locator(`${BUBBLE} .vbubble__start`).evaluate((el) => el.matches(':focus-visible') || document.activeElement === el));
  await keys.page.keyboard.press('Enter');
  s = await until(keys.page, (x) => x.state === 'playing' && !x.paused && !x.muted, 'start z klawiatury');
  assert.equal(await keys.page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Wstrzymaj', 'fokus na „Wstrzymaj”');
  await keys.page.keyboard.press('Space');
  await until(keys.page, (x) => x.state === 'paused', 'pauza spacją');
  await keys.page.keyboard.press('Tab');
  assert.equal(await keys.page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Wycisz');
  await keys.page.keyboard.press('Enter');
  await until(keys.page, (x) => x.muted, 'wyciszenie z klawiatury');
  const outline = await keys.page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  assert.notEqual(outline, 'none', 'widoczny fokus');
  step('klawiatura: start, pauza, wyciszenie, widoczny fokus');
  await keys.page.close();
  await desktop.close();

  // ---------- Ograniczony ruch ----------
  const calm = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const reduced = await open(calm);
  const p2 = await points(reduced.page);
  await reduced.page.mouse.move(p2.inside.x, p2.inside.y);
  await reduced.page.waitForTimeout(800);
  s = await snapshot(reduced.page);
  assert.ok(s.state === 'idle' && s.src === null, 'bez automatycznego podglądu');
  await reduced.page.mouse.click(p2.inside.x, p2.inside.y);
  await until(reduced.page, (x) => x.state === 'playing' && !x.paused, 'kliknięcie nadal działa');
  step('prefers-reduced-motion: bez podglądu po najechaniu, kliknięcie działa');
  await calm.close();

  // ---------- Telefon i tablet: bez dymku i bez pobierania nagrania ----------
  for (const [width, touch] of [[390, true], [320, true], [768, true], [1023, false]] as const) {
    const narrow = await browser.newContext({ viewport: { width, height: 844 }, isMobile: touch, hasTouch: touch });
    const small = await open(narrow, false);
    const report = await small.page.evaluate((selector) => {
      const tabs = [...document.querySelectorAll('.mainnav li')].map((li) => li.getBoundingClientRect());
      const bubble = document.querySelector(selector)!;
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        hidden: getComputedStyle(bubble).display === 'none' && bubble.getClientRects().length === 0,
        ready: bubble.hasAttribute('data-ready'),
        navRows: new Set(tabs.map((t) => Math.round(t.top))).size,
        navRoom: Math.round(document.querySelector('.mainnav__search')!.getBoundingClientRect().left - Math.max(...tabs.map((t) => t.right))),
        mascot: document.querySelector('.masthead__mascot')!.getBoundingClientRect().width > 0,
      };
    }, BUBBLE);
    assert.equal(report.overflow, 0, `${width}px: poziome przewijanie`);
    assert.ok(report.hidden && !report.ready && report.mascot, `${width}px: dymek ukryty, odtwarzacz nieuruchomiony`);
    assert.deepEqual(small.related, [], `${width}px: pobrano ${small.related.join(', ')}`);
    // Na telefonie trzy zakładki w jednym rzędzie, obok lupy.
    if (width < 760) {
      assert.equal(report.navRows, 1, `${width}px: zakładki w ${report.navRows} rzędach`);
      assert.ok(report.navRoom >= 8, `${width}px: zakładki dochodzą do lupy (${report.navRoom}px odstępu)`);
    }
    assert.deepEqual(small.errors, []);
    // Podstrona: biblioteczka z Batmanem też tylko od 1024 px — tu ukryta i niepobierana, nagłówek bez zmian.
    const sub = await open(narrow, false, 'errata/');
    const subReport = await sub.page.evaluate(() => ({
      shelfRects: document.querySelector('.masthead__shelf')!.getClientRects().length,
      mastheadHeight: Math.round(document.querySelector('.masthead')!.getBoundingClientRect().height),
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
    assert.equal(subReport.shelfRects, 0, `${width}px: biblioteczka widoczna`);
    assert.deepEqual(sub.shelf, [], `${width}px: pobrano biblioteczkę`);
    assert.equal(subReport.mastheadHeight, width < 760 ? 118 : 188, `${width}px: wysokość nagłówka podstrony`);
    assert.equal(subReport.overflow, 0);
    assert.deepEqual(sub.errors, []);
    await narrow.close();
  }
  step('telefon i tablet (320–1023 px): bez dymku i biblioteczki, bez pobierania filmu, plakatu, modułu i grafiki, zwarty nagłówek');

  // ---------- Podstrony: bez dymku (ani filmu, ani tekstu) ----------
  for (const path of ['errata/', 'media/']) {
    const wideSub = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const sub = await open(wideSub, false, path);
    assert.equal(await sub.page.locator(`${BUBBLE}, .speech`).count(), 0, `${path}: bez dymku i bez tekstu w nagłówku`);
    assert.ok(!sub.related.some((u) => /video-bubble|ultras-original/.test(u)), `${path}: pobrano ${sub.related.join(', ')}`);
    assert.deepEqual(sub.errors, []);
    await wideSub.close();
  }
  step('podstrony (także „Ja w mediach”): w nagłówku bez dymku i tekstu, krótkie nagranie nie jest pobierane');

  // ---------- Podstrony od 1024 px: biblioteczka z Batmanem na prawo od postaci ----------
  for (const [width, path] of [[1920, 'errata/'], [1440, 'media/'], [1280, 'ksiazki/'], [1024, 'errata/']] as const) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    let target: string = path;
    if (path === 'ksiazki/') {
      const probe = await ctx.newPage();
      await probe.goto(new URL('', base).href);
      target = (await probe.locator('a[href*="/ksiazki/"]').first().getAttribute('href'))!.replace(/^\//, '');
      await probe.close();
    }
    const sub = await open(ctx, false, target);
    const r = await sub.page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const img = document.querySelector<HTMLImageElement>('.masthead__shelf img')!;
      const shelf = box('.masthead__shelf img');
      const mascot = box('.masthead__mascot');
      const ig = box('.masthead__ig');
      return {
        loaded: img.complete && img.naturalWidth === 486,
        ratio: shelf.width / shelf.height,
        width: shelf.width,
        gapMascot: shelf.left - mascot.right,
        navGap: box('.mainnav').top - shelf.bottom,
        right: Math.round(ig.right - shelf.right),
        mascotHeight: mascot.height,
        mastheadHeight: box('.masthead').height,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    assert.ok(r.loaded, `${width}px ${target}: grafika biblioteczki się nie wczytała`);
    assert.ok(Math.abs(r.ratio - 486 / 196) < 0.02, `${width}px: zniekształcone proporcje (${r.ratio})`);
    assert.ok(r.width <= 344 && r.width >= 250, `${width}px: szerokość biblioteczki ${r.width}px`);
    assert.ok(r.gapMascot >= 30, `${width}px: biblioteczka za blisko postaci (${r.gapMascot}px)`);
    assert.ok(Math.abs(r.navGap) < 1, `${width}px: dół biblioteczki nie leży na pasku nawigacji (${r.navGap}px)`);
    assert.equal(r.right, 0, `${width}px: prawa krawędź nie równa się z linkiem do Instagrama`);
    assert.equal(r.mastheadHeight, 188, `${width}px: zmieniła się wysokość nagłówka`);
    assert.equal(r.overflow, 0);
    assert.equal(sub.shelf.length, 1);
    assert.deepEqual(sub.errors, []);
    await ctx.close();
  }
  const wideHome = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const homeWide = await open(wideHome);
  assert.equal(await homeWide.page.locator('.masthead__shelf').count(), 0, 'strona główna: bez biblioteczki');
  assert.deepEqual(homeWide.shelf, []);
  await wideHome.close();
  step('podstrony od 1024 px: biblioteczka z Batmanem obok postaci, na pasku nawigacji, w proporcjach; na stronie głównej jej nie ma');

  // ---------- „Ja w mediach”: pełne nagranie ----------
  const full = readMp4Info('public/media/ultras-full.mp4')!;
  const LONG = '.media__video';
  const longState = (p: Page) =>
    p.evaluate((sel) => {
      const v = document.querySelector<HTMLVideoElement>(sel)!;
      return { paused: v.paused, muted: v.muted, time: v.currentTime };
    }, LONG);
  const untilLong = async (p: Page, check: (x: Awaited<ReturnType<typeof longState>>) => boolean, label: string) => {
    const end = Date.now() + 10_000;
    while (Date.now() < end) {
      if (check(await longState(p))) return;
      await p.waitForTimeout(50);
    }
    throw new Error(`Przekroczono czas: ${label}\n${JSON.stringify(await longState(p))}`);
  };

  const mediaDesk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const mp = await open(mediaDesk, false, 'media/');
  const attrs = await mp.page.locator(LONG).evaluate((v: HTMLVideoElement) => {
    const box = v.getBoundingClientRect();
    return { preload: v.getAttribute('preload'), playsinline: v.hasAttribute('playsinline'), controls: v.controls, autoplay: v.autoplay, poster: v.getAttribute('poster'), ratio: box.width / box.height };
  });
  assert.ok(attrs.preload === 'none' && attrs.playsinline && attrs.controls && !attrs.autoplay, JSON.stringify(attrs));
  assert.equal(attrs.poster, new URL('media/ultras-poster.webp', base).pathname, 'ta sama miniatura co w dymku na stronie głównej');
  assert.ok(Math.abs(attrs.ratio - full.width / full.height) < 0.01, `proporcje filmu: ${attrs.ratio}`);
  assert.equal(await mp.page.locator('.media__facts time').textContent(), formatDuration(full.duration), 'czas z pliku');
  assert.equal(await mp.page.locator('.mainnav a[aria-current="page"]').textContent(), 'Ja w mediach');
  assert.deepEqual(mp.media, [], 'film nie jest pobierany przy wczytaniu');
  // Nagłówek jak na Erracie: zwarty wariant, bez statystyk.
  assert.equal(await mp.page.locator('.top--compact').count(), 1, 'zwarty nagłówek jak na pozostałych podstronach');
  assert.equal(await mp.page.locator('.stats').count(), 0, 'bez paska statystyk');
  step(`„Ja w mediach”: zwarty nagłówek, pełne nagranie ${full.width}×${full.height}, ${formatDuration(full.duration)}, ta sama miniatura, nic się nie pobiera`);

  const longBox = (await mp.page.locator(LONG).boundingBox())!;
  await mp.page.mouse.move(longBox.x + longBox.width / 2, longBox.y + longBox.height / 3);
  await mp.page.waitForTimeout(600);
  assert.ok((await longState(mp.page)).paused, 'najechanie nie odtwarza pełnego nagrania');
  await mp.page.locator(LONG).focus();
  await mp.page.keyboard.press('Space'); // natywna obsługa klawiatury
  await untilLong(mp.page, (x) => !x.paused && !x.muted && x.time > 0.3, 'pełne nagranie po naciśnięciu spacji');
  assert.deepEqual(mp.errors, []);
  await mediaDesk.close();
  step('pełne nagranie: start dopiero na polecenie (klawiatura), z dźwiękiem; najechanie nic nie robi');

  const mediaPhone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mm = await open(mediaPhone, false, 'media/');
  const phone = await mm.page.evaluate((sel) => {
    const video = document.querySelector(sel)!.getBoundingClientRect();
    const content = document.querySelector('.media')!.getBoundingClientRect();
    const search = document.querySelector('.mainnav__search')!.getBoundingClientRect();
    const tabs = [...document.querySelectorAll('.mainnav li')].map((li) => li.getBoundingClientRect());
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      videoShare: video.width / content.width,
      tabsVisible: tabs.length === 3 && tabs.every((t) => t.left >= 0 && t.right <= search.left),
    };
  }, LONG);
  assert.equal(phone.overflow, 0);
  assert.ok(phone.videoShare > 0.9, `film na prawie całą szerokość treści (${phone.videoShare})`);
  assert.ok(phone.tabsVisible, 'trzy zakładki widoczne obok lupy');
  // Natywny odtwarzacz: dotknięcie obrazu pokazuje przyciski, ▶ jest w lewym dolnym rogu.
  const phoneBox = (await mm.page.locator(LONG).boundingBox())!;
  await mm.page.locator(LONG).tap({ position: { x: 24, y: phoneBox.height - 48 } });
  await untilLong(mm.page, (x) => !x.paused && x.time > 0.3, 'pełne nagranie na telefonie');
  assert.deepEqual(mm.errors, []);
  await mediaPhone.close();
  step('„Ja w mediach” na telefonie: pełne nagranie na całą szerokość i działa');

  // ---------- Zmiana szerokości okna ----------
  const resizing = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const wide = await open(resizing);
  const p4 = await points(wide.page);
  await wide.page.mouse.click(p4.inside.x, p4.inside.y);
  await until(wide.page, (x) => x.state === 'playing' && !x.paused && !x.muted, 'odtwarzanie przed zwężeniem');
  await wide.page.setViewportSize({ width: 800, height: 900 });
  s = await until(wide.page, (x) => x.state === 'idle', 'zatrzymanie po zwężeniu okna');
  assert.ok(s.paused && s.src === null, 'film zatrzymany i zwolniony (bez dźwięku w tle)');
  assert.equal(await wide.page.locator(BUBBLE).isVisible(), false, 'dymek znika z układu');
  await wide.page.setViewportSize({ width: 1440, height: 900 });
  await wide.page.mouse.move(5, 800);
  await wide.page.mouse.move(p4.inside.x, p4.inside.y);
  await until(wide.page, (x) => x.state === 'preview' && !x.paused, 'podgląd po ponownym poszerzeniu');
  assert.deepEqual(wide.errors, []);
  await resizing.close();

  const growing = await browser.newContext({ viewport: { width: 800, height: 900 } });
  const later = await open(growing, false);
  assert.deepEqual(later.related, []);
  await later.page.setViewportSize({ width: DESKTOP, height: 900 });
  await later.page.locator(`${BUBBLE}[data-ready]`).waitFor();
  const p5 = await points(later.page);
  await later.page.mouse.move(p5.inside.x, p5.inside.y);
  await until(later.page, (x) => x.state === 'preview' && !x.paused, 'podgląd po poszerzeniu do 1024 px');
  assert.deepEqual(later.errors, []);
  await growing.close();
  step('zmiana szerokości: zwężenie zatrzymuje i zwalnia film, poszerzenie włącza dymek');

  // ---------- Brak pliku filmu ----------
  const broken = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await broken.route('**/*.mp4', (route) => route.fulfill({ status: 404, body: '' }));
  const missing = await open(broken);
  const p3 = await points(missing.page);
  await missing.page.mouse.move(p3.inside.x, p3.inside.y);
  s = await until(missing.page, (x) => x.state === 'static', 'sam plakat przy braku filmu');
  assert.ok(s.posterVisible && !s.startVisible && !s.controlsVisible && !s.hintVisible, 'bez martwego odtwarzacza');
  await missing.page.mouse.click(p3.inside.x, p3.inside.y);
  assert.equal((await snapshot(missing.page)).state, 'static');
  assert.deepEqual(missing.errors, []);
  step('brak pliku filmu: sam plakat, bez błędów na stronie');
  await broken.close();

  console.log('OK — dymek z nagraniem działa');
} finally {
  await browser?.close();
  server?.kill();
}
