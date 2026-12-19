/**
 * npm run test:video — dymek z nagraniem w nagłówku (strona główna i podstrony) w prawdziwej przeglądarce (Google Chrome):
 * od 1024 px pełne działanie, poniżej brak dymku i brak pobierania czegokolwiek związanego z nagraniem.
 * Domyślnie sprawdza zbudowaną stronę (najpierw `npm run build`); można podać adres działającego serwera:
 *   npm run test:video -- http://localhost:4321/
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from 'playwright';
import { CAT, FRAMES, HAPS_SAME, HAPS_STEPS, JUMP_SAME, JUMP_STEPS, SLEEP_CELLS, SLEEP_STEPS, WAKE_STEPS, hapsCell, headCell, isHapsRest, isJumpRest, jumpCell, sleepCell } from '../core/batman.ts';
import { createConsent } from '../core/consent.ts';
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
  /** Dekoracje nagłówka i napis na okładce: regał, stolik, lista lektur, bitmapy tytułów, moduł skryptu. */
  const decor: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    const url = r.url();
    if (url.endsWith('.mp4')) media.push(url);
    if (/\/media\/|video-bubble/.test(url)) related.push(url);
    if (/batman|stolik|para-[12]x|plomien|okladki|cover-title/.test(url)) decor.push(url);
  });
  await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
  if (ready) await page.locator(`${BUBBLE}[data-ready]`).waitFor();
  return { page, errors, media, related, decor };
}

const DESKTOP = 1024;

/** Środek dymku i punkt daleko poza nim. */
async function points(page: Page) {
  const box = (await page.locator(BUBBLE).boundingBox())!;
  return { inside: { x: box.x + box.width / 2, y: box.y + box.height / 2 }, outside: { x: 5, y: box.y + box.height + 200 } };
}

let browser: Browser | undefined;
try {
  for (let i = 0; i < 80; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  browser = await chromium.launch({ channel: 'chrome' });
  // Wszystko poza krokiem „zgoda” (na końcu): zapisana odmowa statystyk, więc bez banera zgody na stronie.
  const refused = JSON.stringify(createConsent(false));
  const decidedContext = async (options?: BrowserContextOptions) => {
    const ctx = await browser!.newContext(options);
    await ctx.addInitScript(`try { localStorage.getItem('ultras:zgoda') || localStorage.setItem('ultras:zgoda', ${JSON.stringify(refused)}); } catch {}`);
    return ctx;
  };

  // ---------- Desktop (mysz) ----------
  const desktop = await decidedContext({ viewport: { width: 1440, height: 900 } });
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
  assert.ok(s.state === 'playing' && !s.paused && s.time > 0.5, `gra dalej po zjechaniu myszą: ${JSON.stringify(s)}`);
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
  const calm = await decidedContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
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
    const narrow = await decidedContext({ viewport: { width, height: 844 }, isMobile: touch, hasTouch: touch });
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
    assert.deepEqual(small.decor, [], `${width}px: strona główna pobrała ${small.decor.join(', ')}`);
    assert.ok(await small.page.locator('[data-cover]').evaluate((el) => (el as HTMLElement).hidden), `${width}px: napis na okładce`);
    // Podstrona: regał, stolik i napis na okładce też tylko na dużych ekranach — tu ukryte i niepobierane.
    const sub = await open(narrow, false, 'errata/');
    const subReport = await sub.page.evaluate(() => ({
      decorRects: [...document.querySelectorAll('.masthead__decor, [data-cover]')].reduce((n, el) => n + el.getClientRects().length, 0),
      mastheadHeight: Math.round(document.querySelector('.masthead')!.getBoundingClientRect().height),
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
    assert.equal(subReport.decorRects, 0, `${width}px: dekoracje albo napis widoczne`);
    assert.deepEqual(sub.decor, [], `${width}px: pobrano ${sub.decor.join(', ')}`);
    assert.equal(subReport.mastheadHeight, width < 760 ? 118 : 188, `${width}px: wysokość nagłówka podstrony`);
    assert.equal(subReport.overflow, 0);
    assert.deepEqual(sub.errors, []);
    await narrow.close();
  }
  step('telefon i tablet (320–1023 px): bez dymku, dekoracji i napisu na okładce, nic z nich nie jest pobierane, zwarty nagłówek');

  // ---------- Podstrony: bez dymku (ani filmu, ani tekstu) ----------
  for (const path of ['errata/', 'media/']) {
    const wideSub = await decidedContext({ viewport: { width: 1440, height: 900 } });
    const sub = await open(wideSub, false, path);
    assert.equal(await sub.page.locator(`${BUBBLE}, .speech`).count(), 0, `${path}: bez dymku i bez tekstu w nagłówku`);
    assert.ok(!sub.related.some((u) => /video-bubble|ultras-original/.test(u)), `${path}: pobrano ${sub.related.join(', ')}`);
    assert.deepEqual(sub.errors, []);
    await wideSub.close();
  }
  step('podstrony (także „Ja w mediach”): w nagłówku bez dymku i tekstu, krótkie nagranie nie jest pobierane');

  // ---------- Podstrony od 1024 px: stolik po lewej od postaci (od 1200 px), regał z Batmanem po prawej ----------
  for (const [width, path] of [[1920, 'errata/'], [1440, 'media/'], [1280, 'ksiazki/'], [1200, 'errata/'], [1024, 'errata/']] as const) {
    const ctx = await decidedContext({ viewport: { width, height: 900 } });
    let target: string = path;
    if (path === 'ksiazki/') {
      const probe = await ctx.newPage();
      await probe.goto(new URL('', base).href);
      target = (await probe.locator('a[href*="/ksiazki/"]').first().getAttribute('href'))!.replace(/^\//, '');
      await probe.close();
    }
    const sub = await open(ctx, false, target);
    await sub.page.locator('[data-cover]:not([hidden])').waitFor();
    const r = await sub.page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const loaded = (s: string) => {
        const img = document.querySelector<HTMLImageElement>(s)!;
        return img.complete && img.naturalWidth > 1 && img.getClientRects().length > 0;
      };
      const shelf = box('.masthead__decor--shelf img');
      const table = box('.masthead__decor--table img');
      const mascot = box('.masthead__mascot');
      const nav = box('.mainnav');
      return {
        shelf: loaded('.masthead__decor--shelf img'),
        table: loaded('.masthead__decor--table img'),
        shelfRatio: shelf.width / shelf.height,
        shelfGap: shelf.left - mascot.right,
        shelfNav: nav.top - shelf.bottom,
        shelfRight: Math.round(box('.masthead__ig').right - shelf.right),
        shelfTop: shelf.top - box('.masthead__ig').bottom,
        tableGap: mascot.left - table.right,
        tableLogo: table.left - box('.masthead__brand').right,
        tableNav: nav.top - table.bottom,
        tableRatio: table.width / table.height,
        cover: loaded('[data-cover] img'),
        coverLink: document.querySelectorAll('a[data-cover]').length,
        mastheadHeight: box('.masthead').height,
        overflow: document.documentElement.scrollWidth - innerWidth,
      };
    });
    assert.ok(r.shelf, `${width}px ${target}: regał się nie wczytał`);
    assert.ok(Math.abs(r.shelfRatio - 1317 / 794) < 0.02, `${width}px: zniekształcony regał (${r.shelfRatio})`);
    assert.ok(Math.abs(r.shelfGap - 20) < 1, `${width}px: regał nie stoi 20 px od postaci (${r.shelfGap}px)`);
    assert.ok(Math.abs(r.shelfNav) < 1, `${width}px: dół regału nie leży na pasku nawigacji (${r.shelfNav}px)`);
    assert.ok(r.shelfRight >= 0, `${width}px: regał wychodzi za prawą krawędź treści (link do Instagrama)`);
    assert.ok(r.shelfTop >= 4, `${width}px: regał wchodzi na link do Instagrama`);
    if (width >= 1200) {
      assert.ok(r.table, `${width}px: stolik się nie wczytał`);
      assert.ok(Math.abs(r.tableRatio - 766 / 881) < 0.02, `${width}px: zniekształcony stolik (${r.tableRatio})`);
      assert.ok(r.tableGap >= 12, `${width}px: stolik wchodzi na postać (${r.tableGap}px)`);
      assert.ok(Math.abs(r.tableGap - r.shelfGap) < 1, `${width}px: stolik i regał nie stoją symetrycznie (${r.tableGap} / ${r.shelfGap}px)`);
      assert.ok(r.tableLogo >= 40, `${width}px: stolik za blisko logo (${r.tableLogo}px)`);
      assert.ok(Math.abs(r.tableNav) < 1, `${width}px: dół stolika nie leży na pasku nawigacji`);
    } else {
      assert.ok(!r.table, `${width}px: stolik nie mieści się między logo a postacią`);
    }
    assert.ok(r.cover, `${width}px: brak przygaszonego napisu na okładce`);
    assert.equal(r.coverLink, 0, `${width}px: na podstronie okładka nie jest linkiem`);
    assert.equal(r.mastheadHeight, 188, `${width}px: zmieniła się wysokość nagłówka`);
    assert.equal(r.overflow, 0);
    assert.deepEqual(sub.errors, []);
    await ctx.close();
  }
  step('podstrony od 1024 px: regał z Batmanem i (od 1200 px) stolik na pasku nawigacji, w proporcjach, bez kolizji; przygaszony napis');

  // ---------- Batman: żywy kot na regale (zegar strony pod kontrolą testu, losowanie stałe = 0.1) ----------
  {
    const frameAt = new Map(FRAMES.map((frame) => [`${-headCell(frame).x}px ${-headCell(frame).y}px`, frame]));
    // klatki arkusza autora: „S<n>” — chowanie się, „H<n>” — Haps, „Z<n>” — zasypianie (n = pierwsza klatka o tym wyglądzie)
    const jumpSteps = JUMP_STEPS.filter(({ frame }) => !isJumpRest(frame)).map((s) => ({ ...s, id: `S${JUMP_SAME[s.frame] ?? s.frame}` }));
    const hapsSteps = HAPS_STEPS.filter(({ frame }) => !isHapsRest(frame)).map((s) => ({ ...s, id: `H${HAPS_SAME[s.frame] ?? s.frame}` }));
    const jumpAt = new Map<string, string>([
      ...jumpSteps.map(({ frame, id }) => [`${-jumpCell(frame).x}px ${-jumpCell(frame).y}px`, id] as const),
      ...hapsSteps.map(({ frame, id }) => [`${-hapsCell(frame).x}px ${-hapsCell(frame).y}px`, id] as const),
      ...SLEEP_CELLS.map((frame) => [`${-sleepCell(frame).x}px ${-sleepCell(frame).y}px`, `Z${frame}`] as const),
    ]);
    const IDLE = 'VVVHH'; // widoczne: regał, ciało, głowa; ukryte: tło skoku, kadr skoku
    const JUMPING = 'HHHVV';
    const ctx = await decidedContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const errors: string[] = [];
    const sheets: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const jumpSheets: string[] = [];
    page.on('request', (r) => /batman-[12]x/.test(r.url()) && sheets.push(r.url()));
    page.on('request', (r) => /batman-skok-[12]x/.test(r.url()) && jumpSheets.push(r.url()));
    await page.addInitScript('window.__name = (fn) => fn');
    // Przy 0.1 odstępy są krótkie: mrugnięcie co 6 s (zawsze powolne), ucho co 12 s, ziewnięcie po 36 s, zaśnięcie po 46,5 s.
    await page.addInitScript(() => (Math.random = () => 0.1));
    await page.clock.install();
    await page.goto(new URL('errata/', base).href, { waitUntil: 'load' });
    const shelfBox = (await page.locator('.batman').boundingBox())!;
    const clip = { x: shelfBox.x, y: shelfBox.y, width: shelfBox.width, height: shelfBox.height };
    const still = await page.screenshot({ clip });
    await page.clock.runFor(4000);
    await page.locator('.batman[data-zywy]').waitFor();
    assert.ok(still.equals(await page.screenshot({ clip })), 'warstwy w spoczynku różnią się od statycznego regału');
    assert.equal(new Set(sheets).size, 1, `arkusz klatek pobrany raz (${sheets.join(', ')})`);

    /** Dziennik klatek w samej stronie (każda zmiana atrybutów warstw: klatka głowy, klatka skoku, widoczność, ruch). */
    const record = (p: Page) =>
      p.evaluate(() => {
        const w = window as unknown as { __batman: string[] };
        w.__batman = [];
        const one = (name: string) => document.querySelector<HTMLElement>(`.batman__layer--${name}`)!;
        const [head, jump] = [one('glowa'), one('skok')];
        const layers = ['regal', 'cialo', 'glowa', 'skok-tlo', 'skok'].map(one);
        const record = () =>
          w.__batman.push(
            `${performance.now()}|${head.style.objectPosition}|${jump.hidden ? '-' : jump.style.objectPosition}|${layers.map((el) => (el.hidden ? 'H' : 'V') + el.style.transform).join('')}`,
          );
        for (const el of layers) new MutationObserver(record).observe(el, { attributes: true });
      });
    const journalOf = async (p: Page) => {
      const raw = await p.evaluate(() => (window as unknown as { __batman: string[] }).__batman.splice(0));
      return raw.map((line) => {
        const [at, position, jump, layers] = line.split('|');
        return { at: Number(at), frame: frameAt.get(position!), jump: jump === '-' ? null : (jumpAt.get(jump!) ?? '?'), layers: layers! };
      });
    };
    await record(page);
    const journal = () => journalOf(page);
    const geometry = () =>
      page.evaluate(() => ({
        masthead: document.querySelector('.masthead')!.getBoundingClientRect().height,
        overflow: document.documentElement.scrollWidth - innerWidth,
      }));

    await page.clock.runFor(30_000);
    const log = await journal();
    const seen = new Set(log.map((e) => e.frame));
    assert.ok(['mrugniecie-1', 'mrugniecie-2'].every((f) => seen.has(f as never)), `mruganie: ${[...seen].join(', ')}`);
    assert.ok([...seen].some((f) => f?.startsWith('ucho-')), `ruch uszu: ${[...seen].join(', ')}`);
    assert.ok(log.every((e) => e.frame && e.jump === null && e.layers === IDLE), 'tylko znane klatki głowy; nic się nie przesuwa ani nie znika');
    assert.equal(log.at(-1)?.frame, 'spoczynek', 'po ruchu powrót do spoczynku');

    // Ziewnięcie z odchyleniem głowy: fazy po kolei w czasach autora (razem 2,4 s), bez innych ruchów w trakcie,
    // na końcu dokładnie oryginał.
    await page.clock.runFor(11_000); // do ok. 45 s — przed zaśnięciem
    const yawnLog = await journal();
    const start = yawnLog.findIndex((e) => e.frame === 'ziewniecie-1');
    assert.ok(start >= 0, `ziewnięcie co 30–90 s: ${[...new Set(yawnLog.map((e) => e.frame))].join(', ')}`);
    const sequence = yawnLog.slice(start, start + 7);
    assert.deepEqual(
      sequence.map((e) => e.frame),
      ['ziewniecie-1', 'ziewniecie-2', 'ziewniecie-3', 'ziewniecie-4', 'ziewniecie-5', 'ziewniecie-6', 'spoczynek'],
      'fazy ziewnięcia',
    );
    const phases = sequence.slice(1).map((e, i) => Math.round(e.at - sequence[i]!.at));
    assert.ok(
      [200, 250, 300, 850, 350, 450].every((ms, i) => Math.abs(phases[i]! - ms) <= 20),
      `czasy faz ziewnięcia: ${phases.join('/')} ms (autor: 200/250/300/850/350/450)`,
    );
    assert.ok(yawnLog.every((e) => e.frame && e.jump === null && e.layers === IDLE), 'ziewnięcie: tylko klatki głowy');
    // (koniec sekwencji to klatka „spoczynek”, która — jak sprawdzono wyżej — jest identyczna z obrazem statycznym)

    // Zaczepka kursorem: osobne wejścia kursora na kota (z daleka na środek kota). 1. i 2. — „Haps” (28 klatek autora),
    // 3. — chowanie się (50 klatek autora); każda animacja po kolei, w czasach autora, bez innych ruchów w trakcie,
    // potem dokładnie oryginał. Następna reakcja dopiero po odsunięciu kursora i ponownym wejściu.
    assert.equal(new Set(jumpSheets).size, 1, `arkusz klatek pobrany raz, w tle (${jumpSheets.join(', ')})`);
    const catPoint = { x: shelfBox.x + CAT.x + CAT.width / 2, y: shelfBox.y + CAT.y + CAT.height / 2 };
    const away = async () => {
      await page.mouse.move(shelfBox.x - 250, shelfBox.y + 120, { steps: 2 });
      await page.clock.runFor(400);
    };
    const enter = async () => {
      await page.mouse.move(catPoint.x, catPoint.y, { steps: 4 });
      await page.clock.runFor(400);
    };
    const provoke = async (times: number) => {
      for (let i = 0; i < times; i++) {
        await away();
        await enter();
      }
    };
    /** Sprawdza w dzienniku jedną animację z arkusza: klatki i czasy według manifestu, tylko tło i kadr, na końcu oryginał. */
    const expectSheet = (log: Awaited<ReturnType<typeof journal>>, steps: { id: string; ms: number }[], what: string) => {
      const shown: { id: string; at: number }[] = [];
      for (const e of log) if (e.jump !== null && shown.at(-1)?.id !== e.jump) shown.push({ id: e.jump, at: e.at });
      // kolejne identyczne kadry (np. ta sama poza dwa razy) to jedna zmiana w dzienniku
      const expected = steps.reduce<{ id: string; ms: number }[]>((all, s) => {
        if (all.at(-1)?.id === s.id) all.at(-1)!.ms += s.ms;
        else all.push({ ...s });
        return all;
      }, []);
      assert.deepEqual(shown.map((e) => e.id), expected.map((e) => e.id), `${what}: klatki autora po kolei, według manifestu`);
      const back = log.find((e) => e.at > shown[0]!.at && e.jump === null)!;
      const times = [...shown.map((e) => e.at), back.at];
      const durations = times.slice(1).map((at, i) => Math.round(at - times[i]!));
      assert.ok(
        durations.every((ms, i) => Math.abs(ms - expected[i]!.ms) <= 25),
        `${what}: czasy klatek ${durations.join('/')} ms (manifest: ${expected.map((s) => s.ms).join('/')})`,
      );
      const during = log.filter((e) => e.at >= shown[0]!.at && e.at <= back.at);
      assert.ok(during.every((e) => (e.jump === null ? e.layers === IDLE : e.layers === JUMPING)), `${what}: w animacji tylko tło i kadr klatki`);
      assert.ok(during.every((e) => e.frame === 'spoczynek'), `${what}: w trakcie żadnych innych ruchów kota`);
      assert.ok(back.frame === 'spoczynek' && back.layers === IDLE, `${what}: na końcu dokładnie oryginał`);
      assert.ok(log.filter((e) => e.at > back.at).every((e) => e.jump === null), `${what}: animacja raz, bez powtórki`);
      return shown[0]!.at;
    };
    const hapsCount = (log: Awaited<ReturnType<typeof journal>>) =>
      log.filter((e, i) => e.jump === hapsSteps[0]!.id && (i === 0 || log[i - 1]!.jump === null)).length; // start = H1 po oryginale

    // Od tej chwili czas strony płynie wyłącznie z runFor — ruchy myszy w teście nie wydłużają klatek.
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    /** Kolejne zmiany kadru z arkusza (null = oryginał), od pierwszej klatki z arkusza. */
    const transitions = (log: Awaited<ReturnType<typeof journal>>) => {
      const out: { id: string | null; at: number }[] = [];
      for (const e of log) if (out.length ? out.at(-1)!.id !== e.jump : e.jump !== null) out.push({ id: e.jump, at: e.at });
      return out;
    };
    const expectTimes = (t: { at: number }[], ms: number[], what: string) => {
      const durations = t.slice(1).map((e, i) => Math.round(e.at - t[i]!.at));
      assert.ok(durations.every((d, i) => Math.abs(d - ms[i]!) <= 25), `${what}: czasy ${durations.join('/')} ms (manifest: ${ms.join('/')})`);
    };
    const sleepIds = SLEEP_STEPS.filter((s) => s.frame !== 0).map((s) => `Z${s.frame}`);
    /** Zasypianie według manifestu i sen na ostatniej klatce: bez innych ruchów, bez zapętlania. */
    const expectAsleep = (log: Awaited<ReturnType<typeof journal>>, what: string) => {
      const t = transitions(log);
      assert.deepEqual(t.map((e) => e.id), sleepIds, `${what}: klatki zasypiania po kolei, na końcu sen bez zapętlania`);
      expectTimes(t, SLEEP_STEPS.filter((s) => s.frame !== 0).map((s) => s.ms), what);
      const during = log.filter((e) => e.at >= t[0]!.at);
      assert.ok(during.every((e) => e.layers === JUMPING && e.frame === 'spoczynek'), `${what}: tylko kadr klatki, żadnych innych ruchów`);
    };
    /** Budzenie według manifestu (`wake`): klatki 6…1 i oryginał w czasach autora, bez innych reakcji. */
    const expectWake = (log: Awaited<ReturnType<typeof journal>>, what: string) => {
      const t = transitions(log).filter((e, i) => !(i === 0 && e.id === `Z${WAKE_STEPS[0]!.frame}`)); // pierwsza = klatka snu
      const ids = WAKE_STEPS.slice(1).map((s) => (s.frame === 0 ? null : `Z${s.frame}`));
      assert.deepEqual(t.map((e) => e.id), ids, `${what}: klatki budzenia po kolei, potem oryginał`);
      expectTimes(t, WAKE_STEPS.slice(1).map((s) => s.ms), what);
      assert.ok(log.at(-1)!.jump === null && log.at(-1)!.layers === IDLE, `${what}: na końcu dokładnie oryginał`);
    };

    // Zasypianie po 45–60 s bez interakcji (kursor daleko): opuszcza głowę, zamyka oczy, śpi bez zapętlania i bez
    // innych ruchów (także mrugania i ziewania) — nawet przez kolejne minuty.
    await page.clock.runFor(8000);
    const fellAsleep = await journal();
    expectAsleep(fellAsleep, 'zasypianie bez interakcji');
    await page.clock.runFor(120_000);
    assert.ok((await journal()).every((e) => e.jump === 'Z6' && e.frame === 'spoczynek'), 'śpi, dopóki kursor się nie zbliży');
    // Zbliżenie kursora budzi; samo obudzenie nie jest prowokacją (następne zaczepki: Haps, Haps, ucieczka).
    await away();
    assert.ok((await journal()).every((e) => e.jump === 'Z6'), 'kursor z dala od kota: śpi dalej');
    await enter();
    await page.clock.runFor(1500);
    expectWake(await journal(), 'budzenie');

    // 1. prowokacja: Haps; kursor zostaje na kocie i kilka razy wchodzi w trakcie — nic się nie powtarza
    await provoke(1);
    await provoke(2); // w trakcie: kursor niczego nie restartuje
    await page.clock.runFor(3000); // kursor nadal na kocie: bez odsunięcia nie ma następnej reakcji
    const haps1 = await journal();
    expectSheet(haps1, hapsSteps, '1. Haps');
    assert.equal(hapsCount(haps1), 1, '1. prowokacja: jedno Haps');
    assert.ok(haps1.every((e) => e.jump === null || e.jump.startsWith('H')), '1. prowokacja: samo Haps');
    assert.deepEqual(await geometry(), { masthead: 188, overflow: 0 }, 'animacja nie zmienia nagłówka');
    // 2. prowokacja: znów Haps
    await provoke(1);
    await page.clock.runFor(3500);
    const haps2 = await journal();
    expectSheet(haps2, hapsSteps, '2. Haps');
    assert.ok(haps2.every((e) => e.jump === null || e.jump.startsWith('H')), '2. prowokacja: Haps, nie ucieczka');
    // 3. prowokacja: ucieczka za regał z trzema wychyleniami i powrotem na półkę
    await provoke(1);
    await page.clock.runFor(17_000);
    const hide = await journal();
    expectSheet(hide, jumpSteps, 'ucieczka');
    assert.ok(hide.every((e) => e.jump === null || e.jump.startsWith('S')), '3. prowokacja: sama ucieczka za regał');
    // 4. prowokacja (kot już na półce): ziewnięcie — od razu, jedno — i zaraz potem drzemka na ok. minutę
    await provoke(1);
    await page.clock.runFor(6000);
    const yawned = await journal();
    const first = yawned.findIndex((e) => e.frame === 'ziewniecie-1');
    assert.ok(first >= 0, `4. prowokacja: ziewnięcie (${[...new Set(yawned.map((e) => e.frame))].join(', ')})`);
    assert.ok(yawned[first]!.at - yawned[0]!.at < 1000, '4. prowokacja: ziewnięcie od razu');
    assert.equal(yawned.filter((e, i) => e.frame === 'ziewniecie-1' && yawned[i - 1]?.frame !== e.frame).length, 1, 'jedno ziewnięcie');
    const asleepFrom = yawned.findIndex((e) => e.jump !== null);
    assert.ok(yawned.slice(0, asleepFrom).every((e) => e.jump === null && e.layers === IDLE), '4. prowokacja: ziewnięcie, same klatki głowy');
    const end = yawned.findIndex((e, i) => i > first && e.frame === 'ziewniecie-6');
    assert.equal(yawned.slice(end).find((e) => e.frame !== 'ziewniecie-6')?.frame, 'spoczynek', 'po ziewnięciu oryginał');
    expectAsleep(yawned.slice(end + 1), '4. prowokacja: po ziewnięciu zasypia');
    // drzemka: kursor jej nie przerywa (ani zostając na kocie, ani wchodząc ponownie) — śpi ok. minutę
    const napStart = transitions(yawned).at(-1)!.at;
    for (let i = 0; i < 3; i++) {
      await away();
      await enter();
      await page.clock.runFor(10_000);
    }
    await away();
    await page.clock.runFor(20_000);
    assert.ok((await journal()).every((e) => e.jump === 'Z6' && e.frame === 'spoczynek'), 'drzemka: kursor nie budzi, śpi dalej');
    let woke: Awaited<ReturnType<typeof journal>> = [];
    for (let t = 0; t < 30_000 && !woke.some((e) => e.jump === null); t += 250) {
      await page.clock.runFor(250);
      woke = woke.concat(await journal());
    }
    const napMs = transitions(woke)[0]!.at - napStart;
    assert.ok(napMs >= 55_000 && napMs <= 65_200, `drzemka ok. minuty (${Math.round(napMs)} ms)`);
    await page.clock.runFor(500); // po obudzeniu odstęp 0,9–1,6 s: nic innego jeszcze nie rusza
    expectWake(woke.concat(await journal()), 'budzi się sam po drzemce');
    // po pełnej sekwencji licznik od zera: następna prowokacja to znów Haps
    await provoke(1);
    await page.clock.runFor(3500);
    const again = await journal();
    expectSheet(again, hapsSteps, 'po pełnej sekwencji');
    assert.equal(hapsCount(again), 1, 'po pełnej sekwencji licznik od zera: pierwsza prowokacja to Haps');
    const navOk = await page.evaluate(() => {
      const link = document.querySelector<HTMLAnchorElement>('.mainnav a[href*="media"]')!;
      const r = link.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('a') === link;
    });
    assert.ok(navOk, 'nawigacja pod regałem klikalna');

    // Czas płynie zawsze (decyzja autora 2026-12-08): z nagłówkiem poza ekranem kot zasypia z nudów, w karcie w tle
    // śpi dalej, po powrocie też — dopóki kursor się nie zbliży.
    const tab = (hidden: boolean) =>
      page.evaluate((value) => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
        document.dispatchEvent(new Event('visibilitychange'));
      }, hidden);
    await page.mouse.move(5, 5);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.clock.runFor(60_000);
    expectAsleep(await journal(), 'poza ekranem czas płynie: zasypia z nudów');
    await page.evaluate(() => scrollTo(0, 0));
    await tab(true);
    await page.clock.runFor(60_000);
    await tab(false);
    await page.clock.runFor(5000);
    assert.ok((await journal()).every((e) => e.jump === 'Z6'), 'w karcie w tle i po powrocie śpi dalej');
    await enter();
    await page.clock.runFor(1500);
    expectWake(await journal(), 'po powrocie do karty budzi go kursor');
    assert.deepEqual(errors, []);
    await ctx.close();

    // Karta w tle w trakcie animacji: czas płynie, więc animacja trwa dalej i kończy się o czasie oryginałem.
    const trial = await decidedContext({ viewport: { width: 1440, height: 900 } });
    const trialPage = await trial.newPage();
    await trialPage.addInitScript('window.__name = (fn) => fn');
    await trialPage.addInitScript(() => (Math.random = () => 0.1));
    await trialPage.clock.install();
    await trialPage.goto(new URL('errata/', base).href, { waitUntil: 'load' });
    await trialPage.clock.runFor(1500);
    await trialPage.locator('.batman[data-zywy]').waitFor();
    await trialPage.waitForFunction(() => document.querySelector<HTMLImageElement>('.batman__layer--skok')!.naturalWidth > 0);
    await trialPage.clock.runFor(500);
    const trialBox = (await trialPage.locator('.batman').boundingBox())!;
    await trialPage.mouse.move(trialBox.x - 250, trialBox.y + 120, { steps: 2 });
    await trialPage.clock.runFor(400);
    await trialPage.mouse.move(trialBox.x + CAT.x + CAT.width / 2, trialBox.y + CAT.y + CAT.height / 2, { steps: 4 });
    for (let t = 0; t < 4000 && (await trialPage.locator('.batman__layer--skok').isHidden()); t += 50) await trialPage.clock.runFor(50);
    assert.ok(await trialPage.locator('.batman__layer--skok').isVisible(), 'Haps po pierwszej prowokacji kursorem');
    await trialPage.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.ok(await trialPage.locator('.batman__layer--skok').isVisible(), 'karta w tle w trakcie animacji: animacja trwa');
    await trialPage.clock.runFor(3500);
    await trialPage.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.ok(
      (await trialPage.locator('.batman__layer--skok').isHidden()) && (await trialPage.locator('.batman__layer--glowa').isVisible()),
      'karta w tle: po czasie animacji oryginał',
    );
    await trial.close();

    // Bez precyzyjnego kursora (ekran dotykowy): kot żyje, ale arkusza klatek chowania się nie pobiera.
    const touch = await decidedContext({ viewport: { width: 1280, height: 800 }, isMobile: true, hasTouch: true });
    const touchSub = await open(touch, false, 'errata/');
    await touchSub.page.waitForTimeout(3000);
    assert.ok(await touchSub.page.locator('.batman[data-zywy]').count(), 'ekran dotykowy: kot żyje');
    assert.ok(!touchSub.decor.some((u) => /batman-skok-[12]x/.test(u)), `ekran dotykowy: pobrano ${touchSub.decor.join(', ')}`);
    await touch.close();

    // prefers-reduced-motion: statyczny regał, bez modułu i arkusza klatek.
    const still2 = await decidedContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const calmSub = await open(still2, false, 'errata/');
    await calmSub.page.waitForTimeout(1500);
    assert.ok(!calmSub.decor.some((u) => /batman-(skok-)?[12]x|\/batman\.[\w-]+\.js/.test(u)), `ograniczony ruch: pobrano ${calmSub.decor.join(', ')}`);
    assert.equal(await calmSub.page.locator('.batman[data-zywy], .batman__scene').count(), 0, 'ograniczony ruch: bez animacji');
    await still2.close();

    // ---------- Pamięć między podstronami (decyzja autora 2026-12-08): czas kota płynie także pod nieobecność ----------
    {
      const ctx = await decidedContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript('window.__name = (fn) => fn');
      await ctx.addInitScript(() => (Math.random = () => 0.1));
      // Od początku każdej strony: atrybut „czeka” na <html> (obraz statyczny ukryty), wstawienie regału przez parser,
      // ożycie kota i kadr zaraz po nim — w tym samym zadaniu, przed odświeżeniem obrazu.
      await ctx.addInitScript(() => {
        const w = window as unknown as { __kot: string[] };
        w.__kot = [];
        const pose = () => {
          const jump = document.querySelector<HTMLElement>('.batman__layer--skok');
          return !jump || jump.hidden ? '-' : jump.style.objectPosition;
        };
        new MutationObserver((records) => {
          for (const r of records) {
            if (r.type === 'childList') {
              for (const node of r.addedNodes) if (node instanceof HTMLElement && node.classList.contains('batman')) w.__kot.push('regał');
            } else if (r.attributeName === 'data-batman-czeka') {
              w.__kot.push(r.oldValue === null ? 'czeka' : 'koniec');
            } else if (r.attributeName === 'data-zywy') {
              w.__kot.push('żywy');
              queueMicrotask(() => w.__kot.push(`klatka ${pose()}`));
            }
          }
        }).observe(document, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-batman-czeka', 'data-zywy'] });
      });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.clock.install();
      const go = (path: string) => page.goto(new URL(path, base).href, { waitUntil: 'load' });
      const events = async () => {
        const raw = await page.evaluate(() => (window as unknown as { __kot: string[] }).__kot.splice(0));
        return raw.map((e) => (e.startsWith('klatka ') ? `klatka ${e === 'klatka -' ? 'oryginał' : (jumpAt.get(e.slice(7)) ?? '?')}` : e));
      };
      const lives = () => page.locator('.batman[data-zywy]').waitFor();
      const sheetDecoded = async () => {
        await page.waitForFunction(() => document.querySelector<HTMLImageElement>('.batman__layer--skok')!.naturalWidth > 0);
        await page.evaluate(() => Promise.all([...document.querySelectorAll<HTMLImageElement>('.batman__layer--skok, .batman__layer--skok-tlo')].map((img) => img.decode())));
      };
      const provoke = async () => {
        const box = (await page.locator('.batman').boundingBox())!;
        await page.mouse.move(box.x - 250, box.y + 120, { steps: 2 });
        await page.clock.runFor(400);
        await page.mouse.move(box.x + CAT.x + CAT.width / 2, box.y + CAT.y + CAT.height / 2, { steps: 4 });
        await page.clock.runFor(400);
      };
      const memory = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('ultras:batman') ?? 'null'));
      const now = () => page.evaluate(() => Date.now());
      const clockOrigin = () => page.evaluate(() => Date.now() - performance.now());
      const id = (frame: number) => (isJumpRest(frame) ? null : `S${JUMP_SAME[frame] ?? frame}`);

      // Pierwsza wizyta: kot w spoczynku — obraz statyczny od początku, moduł jak dotąd dopiero po wczytaniu strony.
      await go('errata/');
      await page.clock.runFor(4000);
      await lives();
      assert.deepEqual(await events(), ['regał', 'żywy', 'klatka oryginał'], 'pierwsza wizyta: bez ukrywania obrazu statycznego');
      await page.clock.runFor(2000);
      await sheetDecoded();
      await page.clock.pauseAt((await now()) + 1000);
      const fresh = await memory();
      assert.deepEqual([fresh.v, fresh.act, fresh.provocations, fresh.away], [1, null, 0, 0], 'pamięć karty: kot w spoczynku');

      // 1. i 2. zaczepka: „Haps”; 3.: chowanie się za regał — w pamięci z początkiem. Po ok. 4 s przejście na inną
      // podstronę: kot jest jeszcze za regałem (wychyla się) i od tej klatki ciągnie dalej, w czasach manifestu.
      await provoke();
      await page.clock.runFor(3500);
      await provoke();
      await page.clock.runFor(3500);
      await provoke();
      const hide = (await memory()).act as { name: string; since: number };
      assert.equal(hide?.name, 'hide', 'trzecia zaczepka: chowanie się (w pamięci karty)');
      await page.clock.runFor(4000);
      await go('media/');
      await lives();
      const elapsed = (await now()) - hide.since;
      let end = 0;
      const current = JUMP_STEPS.find((step) => (end += step.ms) > elapsed)!;
      assert.ok(id(current.frame)?.startsWith('S'), `po ${elapsed} ms kot jest za regałem (klatka ${current.frame})`);
      assert.deepEqual(
        await events(),
        ['czeka', 'regał', 'żywy', 'koniec', `klatka ${id(current.frame)}`],
        'powrót w trakcie chowania się: obraz statyczny ukryty, zanim parser wstawi regał, aż do ożycia kota — od razu z klatką, która wypada teraz',
      );
      await record(page);
      const origin = await clockOrigin();
      await page.clock.runFor(16_485 - elapsed + 300);
      const rest: { id: string | null; at: number }[] = [];
      let start = 0;
      for (const step of JUMP_STEPS) {
        if (start + step.ms > elapsed && rest.at(-1)?.id !== id(step.frame)) rest.push({ id: id(step.frame), at: hide.since + Math.max(start, elapsed) });
        start += step.ms;
      }
      const seen = [{ id: id(current.frame), at: hide.since + elapsed }];
      for (const e of await journalOf(page)) if (seen.at(-1)!.id !== e.jump) seen.push({ id: e.jump, at: e.at + origin });
      assert.deepEqual(seen.map((e) => e.id), rest.map((e) => e.id), 'dalszy ciąg chowania się: klatki autora po kolei');
      assert.ok(
        seen.every((e, i) => i === 0 || Math.abs(e.at - rest[i]!.at) <= 25),
        `dalszy ciąg chowania się: czasy z manifestu liczone od początku na poprzedniej stronie (${seen.map((e, i) => Math.round(e.at - rest[i]!.at)).join('/')} ms)`,
      );
      assert.equal(seen.at(-1)!.id, null, 'na końcu oryginał');
      assert.equal((await memory()).act, null, 'po czynności pamięć: spoczynek');

      // Pod nieobecność (strona główna, bez regału) kot zasypia z nudów: po powrocie śpi od razu, bez ponownego
      // zasypiania i bez mignięcia obrazu statycznego; budzi go dopiero kursor.
      await go('');
      await page.clock.runFor(60_000);
      await go('errata/');
      await lives();
      assert.deepEqual(await events(), ['czeka', 'regał', 'żywy', 'koniec', 'klatka Z6'], 'zasnął pod nieobecność: po powrocie od razu śpi');
      await record(page);
      await page.clock.runFor(10_000);
      assert.deepEqual(await journalOf(page), [], 'śpi bez zapętlania');
      await provoke();
      await page.clock.runFor(1500);
      expectWake(await journalOf(page), 'zasnął pod nieobecność: budzi go kursor');

      // Seria zaczepek trwa między podstronami: dwa „Haps” tutaj, trzecia zaczepka na innej podstronie = chowanie się.
      // Kot w spoczynku: obraz statyczny od początku, moduł dopiero po wczytaniu strony.
      await provoke();
      await page.clock.runFor(3500);
      await provoke();
      await page.clock.runFor(3500);
      await go('archiwum/');
      await page.clock.runFor(3000);
      await lives();
      assert.deepEqual(await events(), ['regał', 'żywy', 'klatka oryginał'], 'kot w spoczynku: bez ukrywania obrazu statycznego');
      await page.clock.runFor(2000);
      await sheetDecoded();
      await record(page);
      await provoke();
      await page.clock.runFor(1000);
      const third = await journalOf(page);
      assert.ok(third.some((e) => e.jump?.startsWith('S')) && third.every((e) => !e.jump?.startsWith('H')), 'trzecia zaczepka na innej podstronie: chowanie się');
      assert.deepEqual(errors, []);
      await ctx.close();
    }
  }
  step('Batman: w spoczynku identyczny z obrazem statycznym; mruga, rusza uszami i ziewa (z odchyleniem głowy, czasy autora, 2,4 s); na 1. i 2. prowokację kursorem „Haps” (28 klatek autora), na 3. ucieka za regał (50 klatek), na 4. ziewa i od razu zasypia na ok. minutę (kursor nie budzi); zasypia też sam po 45–60 s bez interakcji, śpi bez zapętlania i innych ruchów do zbliżenia kursora, budzi się według manifestu (obudzenie to nie prowokacja); każda animacja po kolei w czasach z manifestu, raz, bez restartu w trakcie, następna dopiero po odsunięciu kursora, potem licznik od zera; potem dokładnie oryginał; czas płynie także poza ekranem i w karcie w tle; bez myszy arkusz się nie pobiera; przy ograniczonym ruchu statyczny');
  step('Batman — pamięć między podstronami: powrót w trakcie chowania się = dalszy ciąg od klatki, która wypada teraz (czasy liczone od początku na poprzedniej stronie), bez mignięcia obrazu statycznego; zasypia pod nieobecność i po powrocie od razu śpi; seria zaczepek trwa między podstronami; kot w spoczynku — bez zmian w ładowaniu');

  // ---------- Strona główna: losowa lektura na okładce książki Ultrasa ----------
  for (const width of [1440, 1024]) {
    const ctx = await decidedContext({ viewport: { width, height: 900 } });
    const home = await open(ctx);
    assert.equal(await home.page.locator('.masthead__decor').count(), 0, `${width}px: strona główna bez regału i stolika`);
    const cover = home.page.locator('a.masthead__cover:not([hidden])');
    await cover.waitFor();
    const first = { href: await cover.getAttribute('href'), label: await cover.getAttribute('aria-label') };
    assert.match(first.label ?? '', /^Losowa lektura: .+/);
    const book = await ctx.request.get(new URL(first.href!, base).href);
    assert.equal(book.status(), 200, `${width}px: link okładki prowadzi do ${first.href}`);
    const geometry = await home.page.evaluate(() => {
      const mascot = document.querySelector('.masthead__mascot')!.getBoundingClientRect();
      const img = document.querySelector<HTMLImageElement>('a.masthead__cover img')!;
      const cover = img.getBoundingClientRect();
      return { loaded: img.naturalWidth === 91, inside: cover.left >= mascot.left && cover.right <= mascot.right && cover.bottom <= mascot.bottom, scale: cover.width / 91 / (mascot.width / 342) };
    });
    assert.ok(geometry.loaded && geometry.inside, `${width}px: napis poza książką`);
    assert.ok(Math.abs(geometry.scale - 1) < 0.02, `${width}px: napis nie skaluje się razem z postacią`);
    // Przejścia linkami po blogu i wstecz/dalej: ta sama lektura. Odświeżenie i wejście od nowa: nowa, inna niż poprzednio.
    const slugOf = (url: string) => url.match(/([^/]+)(?:\/|\.png)$/)![1];
    let previous = slugOf(first.href!);
    const quietSlug = async () => slugOf((await home.page.locator('[data-cover]:not([hidden]) img').getAttribute('src'))!);
    await Promise.all([home.page.waitForURL(/errata\/$/), home.page.locator('.mainnav a[href$="errata/"]').first().click()]);
    await home.page.waitForLoadState('networkidle');
    assert.equal(await quietSlug(), previous, `${width}px: po przejściu na Erratę inna lektura`);
    await home.page.goBack({ waitUntil: 'networkidle' });
    await cover.waitFor();
    assert.equal(slugOf((await cover.getAttribute('href'))!), previous, `${width}px: po powrocie (wstecz) inna lektura`);
    await home.page.goForward({ waitUntil: 'networkidle' });
    assert.equal(await quietSlug(), previous, `${width}px: po przejściu dalej inna lektura`);
    await Promise.all([home.page.waitForURL(new URL('', base).href), home.page.locator('.mainnav a').first().click()]);
    await cover.waitFor();
    assert.equal(slugOf((await cover.getAttribute('href'))!), previous, `${width}px: po przejściu linkiem na stronę główną inna lektura`);
    for (let i = 0; i < 3; i++) {
      await home.page.reload({ waitUntil: 'networkidle' });
      await cover.waitFor();
      const current = slugOf((await cover.getAttribute('href'))!);
      assert.notEqual(current, previous, `${width}px: po odświeżeniu ta sama lektura (${current})`);
      previous = current;
    }
    await home.page.goto(new URL('errata/', base).href, { waitUntil: 'networkidle' });
    assert.notEqual(await quietSlug(), previous, `${width}px: po wejściu od nowa (wpisany adres) ta sama lektura`);
    await home.page.goto(new URL('', base).href, { waitUntil: 'networkidle' });
    // Klawiatura: fokus na okładce pokazuje pełny tytuł i autora.
    await cover.focus();
    const label = await cover.getAttribute('aria-label');
    const tip = await home.page.locator('a.masthead__cover .masthead__cover-tip').evaluate((el) => ({
      shown: getComputedStyle(el).display !== 'none',
      title: el.querySelector('[data-cover-title]')!.textContent!,
      author: el.querySelector('[data-cover-author]')!.textContent!,
    }));
    assert.ok(tip.shown && tip.title && label === `Losowa lektura: ${tip.title}${tip.author ? ` — ${tip.author}` : ''}`, `${width}px: podpowiedź ${JSON.stringify(tip)}`);
    // Poprzednio pokazanej lektury nie ma już na blogu: losowanie działa normalnie.
    await home.page.evaluate(() => sessionStorage.setItem('ultras:okladka', 'nie-ma-takiej-ksiazki'));
    await home.page.reload({ waitUntil: 'networkidle' });
    await cover.waitFor();
    assert.notEqual(await home.page.evaluate(() => sessionStorage.getItem('ultras:okladka')), 'nie-ma-takiej-ksiazki');
    assert.equal((await ctx.request.get(new URL((await cover.getAttribute('href'))!, base).href)).status(), 200);
    assert.deepEqual(home.errors, []);
    await ctx.close();
  }
  step('strona główna: losowa lektura na okładce (link, podpowiedź z klawiatury), ta sama przy przejściach po blogu (linki, wstecz/dalej), nowa i inna niż poprzednio po odświeżeniu lub wejściu od nowa');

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

  const mediaDesk = await decidedContext({ viewport: { width: 1440, height: 900 } });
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

  const mediaPhone = await decidedContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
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
  const resizing = await decidedContext({ viewport: { width: 1440, height: 900 } });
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

  const growing = await decidedContext({ viewport: { width: 800, height: 900 } });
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
  const broken = await decidedContext({ viewport: { width: 1440, height: 900 } });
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

  // ---------- Zgoda na ciasteczka i prywatność (docs/prywatnosc.md) ----------
  // Ze statystykami (analyticsId w settings.yaml): baner pierwszej wizyty, panel ustawień, Google Analytics dopiero po
  // zgodzie. gtag.js podmieniony na atrapę, która jak prawdziwy zapisuje ciasteczka _ga — test nie łączy się z Google
  // (prawdziwy gtag.js: content-private/warsztat/cookies-audyt/gtag-proba.mts, trafienia przechwytywane lokalnie).
  // Bez statystyk: bez banera, zero ciasteczek i połączeń z innymi serwisami.
  const GTAG = /^https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-[A-Z0-9]+$/;
  const GTAG_STUB = "document.cookie = '_ga=GA1.1.1.1; Path=/; Max-Age=31536000'; document.cookie = '_ga_TEST=GS2.1.1; Path=/; Max-Age=31536000';";
  const origin = new URL(base).origin;
  const analyticsId = (await (await fetch(base)).text()).match(/data-analytics-id="(G-[A-Z0-9]+)"/)?.[1] ?? '';
  const firstBook = ((await (await fetch(new URL('okladki.json', base))).json()) as { url: string }[])[0]!.url;
  const tourPaths = ['', 'errata/', 'media/', 'archiwum/', 'szukaj/', 'prywatnosc/', firstBook];
  const devices: (BrowserContextOptions & { name: string; viewport: { width: number; height: number } })[] = [
    { name: 'desktop', viewport: { width: 1440, height: 900 } },
    { name: 'telefon', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  ];

  /** Kontekst bez zapisanej decyzji; gtag.js = atrapa, inne serwisy zablokowane i zanotowane. */
  async function visitor(options: BrowserContextOptions = { viewport: { width: 1440, height: 900 } }) {
    const ctx = await browser!.newContext(options);
    const gtag: string[] = [];
    const foreign: string[] = [];
    const setCookie: string[] = [];
    await ctx.route(
      (url) => url.origin !== origin,
      (route) => {
        const url = route.request().url();
        if (!GTAG.test(url)) {
          foreign.push(url);
          return route.abort();
        }
        gtag.push(url);
        return route.fulfill({ contentType: 'text/javascript', body: GTAG_STUB });
      },
    );
    ctx.on('response', async (r) => {
      if ((await r.allHeaders().catch(() => ({}) as Record<string, string>))['set-cookie']) setCookie.push(r.url());
    });
    const page = await ctx.newPage();
    await page.addInitScript('window.__name = (fn) => fn');
    return { ctx, page, gtag, foreign, setCookie };
  }
  type Visitor = Awaited<ReturnType<typeof visitor>>;
  type Decision = { version: number; date: string; statistics: boolean };

  /** Widok panelu, zapisana decyzja, ciasteczka, wyłącznik Google Analytics i element z fokusem. */
  const consentState = (page: Page) =>
    page.evaluate((id) => {
      const root = document.querySelector<HTMLElement>('[data-consent]')!;
      const visible = (pane: string) => !root.hidden && !root.querySelector<HTMLElement>(`[data-consent-pane="${pane}"]`)!.hidden;
      const describe = (el: Element | null) =>
        !(el instanceof HTMLElement)
          ? ''
          : el.id === 'tresc'
            ? 'treść'
            : el.hasAttribute('data-consent-settings-title')
              ? 'nagłówek panelu'
              : el instanceof HTMLInputElement
                ? `przełącznik ${el.getAttribute('aria-labelledby')}`
                : (el.getAttribute('aria-label') ?? el.textContent!.trim().replace(/\s+/g, ' '));
      const stored = localStorage.getItem('ultras:zgoda');
      return {
        view: visible('banner') ? 'banner' : visible('settings') ? 'settings' : null,
        decision: (stored ? JSON.parse(stored) : null) as Decision | null,
        cookie: document.cookie,
        disabled: (window as unknown as Record<string, boolean | undefined>)[`ga-disable-${id}`] ?? null,
        focus: describe(document.activeElement),
      };
    }, analyticsId);

  /** Cała strona: nagłówek (Batman, okładka), oba nagrania, wyszukiwarka, książka — co zostaje w przeglądarce, z czym się łączy. */
  async function tour(v: Visitor, name: string, local: string[], link: { text: string; path: string }) {
    const { width } = v.page.viewportSize()!;
    for (const path of tourPaths) {
      await v.page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
      await v.page.mouse.move(100, 100);
      await v.page.mouse.move(width - 150, 110, { steps: 8 });
      if (path === '' && name === 'desktop') await v.page.locator(BUBBLE).click();
      if (path === 'media/') await v.page.locator('[data-media-video]').evaluate((video: HTMLVideoElement) => video.play().catch(() => undefined));
      if (path === 'szukaj/') await v.page.locator('#q').fill('góra');
      await v.page.waitForTimeout(800);
      // od 1024 px: adres lektury z okładki, a od pierwszej strony z regałem (podstrony) także stan kota
      if (name === 'desktop' && path !== '') await v.page.locator('.batman[data-zywy]').waitFor();
      const kept = await v.page.evaluate(() => ({ cookie: document.cookie, local: Object.keys(localStorage), session: Object.keys(sessionStorage).sort() }));
      const session = name !== 'desktop' ? [] : path === '' ? ['ultras:okladka'] : ['ultras:batman', 'ultras:okladka'];
      assert.deepEqual(kept, { cookie: '', local, session }, `${name} /${path}: zapisy w przeglądarce`);
      const href = await v.page.locator('.footer__links a', { hasText: link.text }).getAttribute('href');
      assert.equal(new URL(href!, v.page.url()).href, new URL(link.path, base).href, `${name} /${path}: „${link.text}” w stopce`);
      if (path === 'prywatnosc/') assert.equal(await v.page.locator('h1').textContent(), 'Prywatność i ciasteczka.');
      if (analyticsId) assert.equal((await consentState(v.page)).view, null, `${name} /${path}: po decyzji baner nie wraca`);
    }
    assert.deepEqual(await v.ctx.cookies(), [], `${name}: ciasteczka`);
    assert.deepEqual(v.setCookie, [], `${name}: nagłówki Set-Cookie`);
    assert.deepEqual(v.foreign, [], `${name}: połączenia z innymi serwisami`);
    assert.deepEqual(v.gtag, [], `${name}: Google Analytics`);
  }

  if (!analyticsId) {
    for (const { name, ...options } of devices) {
      const v = await visitor(options);
      await tour(v, name, [], { text: 'Prywatność', path: 'prywatnosc/' });
      assert.equal(await v.page.locator('[data-consent]').count(), 0, `${name}: bez banera`);
      await v.ctx.close();
    }
    step('prywatność (bez statystyk): bez banera; zero ciasteczek, localStorage i połączeń z innymi serwisami (desktop i telefon, nagrania, wyszukiwarka); w sessionStorage tylko adres lektury z okładki i stan kota na regale; „Prywatność” w stopce');
  } else {
    for (const { name, ...options } of devices) {
      const v = await visitor(options);
      const { width, height } = options.viewport;
      await v.page.goto(base, { waitUntil: 'networkidle' });
      let s = await consentState(v.page);
      assert.equal(s.view, 'banner', `${name}: baner przy pierwszej wizycie`);
      assert.deepEqual([s.decision, s.cookie, v.gtag, v.foreign], [null, '', [], []], `${name}: przed decyzją nic nie zapisane, nic z zewnątrz`);
      const box = (await v.page.locator('[data-consent]').boundingBox())!;
      const [right, bottom] = [width - box.x - box.width, height - box.y - box.height];
      if (name === 'desktop') assert.ok(Math.abs(box.width - 510) <= 1 && right >= 28 && Math.abs(bottom - 24) <= 1, `desktop: prawy dolny róg, 510 px ${JSON.stringify(box)}`);
      else assert.ok(Math.abs(box.x - 12) <= 1 && Math.abs(right - 12) <= 1 && Math.abs(bottom - 12) <= 1, `telefon: przy dolnej krawędzi, marginesy 12 px ${JSON.stringify(box)}`);
      assert.equal(await v.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name}: bez poziomego przewijania`);
      const buttons = await v.page.locator('[data-consent-pane="banner"] .consent__action').evaluateAll((list) =>
        list.map((b) => {
          const r = b.getBoundingClientRect();
          const style = getComputedStyle(b);
          return `${Math.round(r.width)}×${Math.round(r.height)} ${style.backgroundColor} ${style.color} ${style.font}`;
        }),
      );
      assert.ok(buttons.length === 2 && buttons[0] === buttons[1], `${name}: przyciski banera równorzędne ${JSON.stringify(buttons)}`);
      await v.page.locator('[data-consent-customize]').click();
      const panelBox = (await v.page.locator('[data-consent]').boundingBox())!;
      assert.ok(panelBox.y >= 0 && panelBox.y + panelBox.height <= height, `${name}: panel ustawień na ekranie`);
      await v.page.keyboard.press('Escape');
      await v.page.mouse.wheel(0, 3000);
      await v.page.waitForTimeout(400);
      await v.page.goto(new URL('errata/', base).href, { waitUntil: 'networkidle' });
      s = await consentState(v.page);
      assert.deepEqual([s.view, s.decision, v.gtag.length], ['banner', null, 0], `${name}: przewijanie i przejście dalej to nie zgoda`);
      await v.page.getByRole('link', { name: 'Ja w mediach' }).first().click();
      await v.page.waitForURL(/\/media\/$/);
      await v.ctx.close();
    }
    step('zgoda — pierwsza wizyta: baner w prawym dolnym rogu (510 px) / na telefonie przy dolnej krawędzi z marginesami 12 px, równorzędne przyciski, bez poziomego przewijania; nic nie zapisane, zero połączeń z Google; przewijanie i przejście dalej to nie zgoda; strona działa przy otwartym banerze');

    for (const { name, ...options } of devices) {
      const v = await visitor(options);
      await v.page.goto(base, { waitUntil: 'networkidle' });
      await v.page.locator('[data-consent-pane="banner"] [data-consent-reject]').click();
      const s = await consentState(v.page);
      assert.deepEqual([s.view, s.decision?.statistics, s.decision?.version, s.focus], [null, false, 1, 'treść'], `${name}: „Tylko niezbędne”`);
      assert.ok(Math.abs(Date.parse(s.decision!.date) - Date.now()) < 60_000, `${name}: data wyboru`);
      await tour(v, name, ['ultras:zgoda'], { text: 'Ustawienia cookies', path: 'prywatnosc/#ustawienia' });
      await v.ctx.close();
    }
    step('zgoda — „Tylko niezbędne”: zapis wyboru z wersją i datą, baner nie wraca; na całej stronie (nagrania, wyszukiwarka, książka; desktop i telefon) zero ciasteczek i połączeń z innymi serwisami, Google Analytics się nie ładuje; w przeglądarce tylko decyzja, adres lektury z okładki i stan kota na regale');

    {
      const v = await visitor();
      await v.page.goto(base, { waitUntil: 'networkidle' });
      await v.page.locator('[data-consent-pane="banner"] [data-consent-accept]').click();
      await v.page.waitForFunction(() => document.cookie.includes('_ga='));
      let s = await consentState(v.page);
      assert.deepEqual([s.view, s.decision?.statistics, v.gtag.length], [null, true, 1], '„Akceptuję wszystkie”: statystyki od razu');
      const layer = JSON.parse(await v.page.evaluate(() => JSON.stringify((window as unknown as { dataLayer: IArguments[] }).dataLayer.map((a) => Array.from(a))))) as unknown[][];
      assert.deepEqual(layer.map((command) => command[0]), ['consent', 'set', 'js', 'config'], 'kolejność poleceń gtag');
      assert.deepEqual(layer[0], ['consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' }]);
      assert.deepEqual(layer[1], ['set', { cookie_expires: 365 * 24 * 60 * 60 }]);
      assert.deepEqual(layer[3], ['config', analyticsId, { allow_google_signals: false, allow_ad_personalization_signals: false }]);
      for (const path of ['errata/', 'media/']) {
        await v.page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
        assert.equal((await consentState(v.page)).view, null, `/${path}: bez banera`);
      }
      await v.page.reload({ waitUntil: 'networkidle' });
      s = await consentState(v.page);
      assert.deepEqual([s.view, s.decision?.statistics, v.gtag.length, v.foreign], [null, true, 4, []], 'przejścia i odświeżenie: decyzja zostaje, statystyki na każdej stronie');
      await v.ctx.close();
    }
    step('zgoda — „Akceptuję wszystkie”: Google Analytics od razu i na każdej kolejnej stronie (także po odświeżeniu); tylko statystyki — reklamy i sygnały Google wyłączone, ciasteczka na 12 miesięcy; baner nie wraca');

    {
      const v = await visitor();
      const { page } = v;
      const statistics = page.locator('[data-consent-statistics]');
      await page.goto(base, { waitUntil: 'networkidle' });
      const tabs = async (count: number) => {
        const seen: string[] = [];
        for (let i = 0; i < count; i++) {
          await page.keyboard.press('Tab');
          seen.push((await consentState(page)).focus);
        }
        return seen;
      };
      assert.deepEqual(await tabs(3), ['Tylko niezbędne', 'Akceptuję wszystkie', 'Dostosuj ustawienia'], 'klawiatura: najpierw baner');
      assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle), 'none', 'widoczny fokus');
      await page.keyboard.press('Enter');
      let s = await consentState(page);
      assert.deepEqual([s.view, s.focus, await statistics.isChecked()], ['settings', 'nagłówek panelu', false], '„Dostosuj ustawienia”: panel, fokus na nagłówku, statystyki wyłączone');
      assert.deepEqual(await tabs(3), ['Zamknij bez zapisywania', 'Szczegóły', 'przełącznik zgoda-statystyki'], 'klawiatura: kolejność w panelu');
      await page.keyboard.press('Space');
      assert.equal(await statistics.isChecked(), true, 'Spacja przełącza');
      await page.keyboard.press('Escape');
      s = await consentState(page);
      assert.deepEqual([s.view, s.decision, s.focus, v.gtag.length], ['banner', null, 'Dostosuj ustawienia', 0], 'Escape: bez zapisu, powrót do banera');
      await page.locator('[data-consent-customize]').click();
      assert.equal(await statistics.isChecked(), false, 'niezapisana zmiana anulowana');
      await statistics.check();
      await page.locator('.consent__close').click();
      assert.deepEqual([(await consentState(page)).view, v.gtag.length], ['banner', 0], '×: bez zapisu');
      await page.locator('[data-consent-customize]').click();
      await statistics.check();
      await page.getByRole('button', { name: 'Wróć bez zapisywania' }).click();
      s = await consentState(page);
      assert.deepEqual([s.view, s.decision, v.gtag.length], ['banner', null, 0], '„Wróć bez zapisywania”: bez zapisu');
      await page.locator('[data-consent-customize]').click();
      await page.locator('.consent__details summary').click();
      const details = await page.locator('.consent__details').innerText();
      for (const text of ['Google Analytics 4', 'Google Ireland Limited', '_ga', `_ga_${analyticsId.slice(2)}`, '12 miesięcy']) {
        assert.ok(details.includes(text), `„Szczegóły”: ${text}`);
      }
      await statistics.check();
      await page.locator('[data-consent-save]').click();
      s = await consentState(page);
      assert.deepEqual([s.view, s.decision?.statistics, v.gtag.length], [null, true, 1], '„Zapisz mój wybór” z włączonymi statystykami');

      const footer = page.locator('.footer [data-consent-open]');
      assert.deepEqual(await footer.evaluate((a) => [a.getAttribute('role'), a.getAttribute('aria-expanded')]), ['button', 'false']);
      await footer.click();
      s = await consentState(page);
      assert.deepEqual([s.view, s.focus, await statistics.isChecked(), await footer.getAttribute('aria-expanded')], ['settings', 'nagłówek panelu', true, 'true'], 'stopka: panel z zapisanym wyborem');
      await statistics.uncheck();
      await page.keyboard.press('Escape');
      s = await consentState(page);
      assert.deepEqual([s.view, s.decision?.statistics, s.focus], [null, true, 'Ustawienia cookies'], 'stopka + Escape: decyzja bez zmian, fokus wraca do stopki');
      assert.ok(s.cookie.includes('_ga='), 'statystyki nadal działają');
      await footer.click();
      await statistics.uncheck();
      await page.locator('[data-consent-save]').click();
      s = await consentState(page);
      assert.deepEqual([s.view, s.decision?.statistics, s.disabled, s.cookie, s.focus], [null, false, true, '', 'Ustawienia cookies'], 'wycofanie: Google Analytics wyłączony, ciasteczka _ga usunięte');
      await page.goto(new URL('errata/', base).href, { waitUntil: 'networkidle' });
      s = await consentState(page);
      assert.deepEqual([s.view, s.cookie, v.gtag.length], [null, '', 1], 'po wycofaniu kolejne strony bez Google Analytics');
      await page.goto(new URL('prywatnosc/', base).href, { waitUntil: 'networkidle' });
      await page.locator('.prose [data-consent-open]').click();
      assert.equal((await consentState(page)).view, 'settings', 'odnośnik na /prywatnosc/ otwiera panel');
      await page.locator('.consent__close').click();
      assert.equal((await consentState(page)).view, null);
      assert.deepEqual(v.foreign, []);
      await v.ctx.close();
    }
    step('zgoda — klawiatura (kolejność, widoczny fokus, Spacja, Escape), anulowanie (×, Escape, „Wróć bez zapisywania”) bez zapisu, „Szczegóły” z usługą, dostawcą i ciasteczkami, indywidualny wybór; „Ustawienia cookies” w stopce i na /prywatnosc/ otwierają panel z zapisanym wyborem, anulowanie go zachowuje; wycofanie wyłącza Google Analytics i usuwa ciasteczka _ga');

    {
      const v = await visitor();
      const other = await v.ctx.newPage();
      await other.addInitScript('window.__name = (fn) => fn');
      await v.page.goto(base, { waitUntil: 'networkidle' });
      await other.goto(new URL('errata/', base).href, { waitUntil: 'networkidle' });
      await v.page.locator('[data-consent-pane="banner"] [data-consent-reject]').click();
      await other.waitForFunction(() => document.querySelector<HTMLElement>('[data-consent]')!.hidden, undefined, { timeout: 5000 });
      await v.ctx.close();

      for (const [reducedMotion, animation] of [['reduce', 'none'], ['no-preference', 'consent-in']] as const) {
        const m = await visitor({ viewport: { width: 1440, height: 900 }, reducedMotion });
        await m.page.goto(base, { waitUntil: 'networkidle' });
        assert.equal(await m.page.locator('[data-consent]').evaluate((el) => getComputedStyle(el).animationName), animation, `animacja przy ${reducedMotion}`);
        await m.ctx.close();
      }

      const low = await visitor({ viewport: { width: 740, height: 420 } });
      await low.page.goto(base, { waitUntil: 'networkidle' });
      await low.page.locator('[data-consent-customize]').click();
      const fit = await low.page.locator('[data-consent]').evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, scrollable: el.scrollHeight > el.clientHeight };
      });
      assert.ok(fit.top >= 0 && fit.bottom <= 420 && fit.scrollable, `niski ekran: panel przewijany ${JSON.stringify(fit)}`);
      await low.page.locator('[data-consent-save]').click();
      assert.equal((await consentState(low.page)).decision?.statistics, false, 'niski ekran: przycisk zapisu osiągalny');
      await low.ctx.close();

      const nojs = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
      const page = await nojs.newPage();
      const outside: string[] = [];
      page.on('request', (r) => {
        if (new URL(r.url()).origin !== origin) outside.push(r.url());
      });
      await page.goto(base, { waitUntil: 'networkidle' });
      assert.equal(await page.locator('[data-consent]').isVisible(), false, 'bez JS: bez banera');
      const href = await page.locator('.footer [data-consent-open]').getAttribute('href');
      assert.equal(new URL(href!, base).href, new URL('prywatnosc/#ustawienia', base).href, 'bez JS: „Ustawienia cookies” prowadzą do polityki');
      assert.deepEqual(outside, [], 'bez JS: zero połączeń z innymi serwisami');
      await nojs.close();
    }
    step('zgoda — decyzja w innej karcie chowa baner bez przeładowania; animacja tylko bez prefers-reduced-motion; na niskim ekranie panel przewijany; bez JavaScriptu bez banera i Google Analytics, „Ustawienia cookies” prowadzą do polityki prywatności');
  }

  console.log('OK — dymek z nagraniem działa');
} finally {
  await browser?.close();
  server?.kill();
}
