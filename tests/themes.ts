/**
 * npm run test:themes — motywy strony (docs/motywy.md) na zbudowanej stronie (najpierw `npm run build`):
 * Klasyka bez JavaScriptu i bez wyboru, motyw przed pierwszym malowaniem, pamięć `cu.theme.v1` (także zła wartość,
 * zablokowana pamięć, inna karta, powrót), bez automatycznego przełączania, przełącznik (trzy klawisze z klawiatury
 * i kursorem; na telefonie jeden przycisk z panelem: dotyk, Enter, spacja, strzałki, Escape, klik poza, zmiana
 * rozmiaru), zmiana bez przesunięć i bez utraty miejsca w recenzji, pasek nawigacji bez obcinania i poziomego
 * przewijania (320–1440 px), warianty grafik tylko bieżącego motywu (inne się nie pobierają), przejście osiedla
 * w barwę stopki (Klasyka i Harlequin, tylko z linkami obok, nie na postaci), para i płomień przy stoliku, Batman
 * w Noir (śpi; z Noir się budzi, do Noir zasypia; bez myszy nieruchomy) i kontrast tekstu.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium, type Browser, type BrowserContext, type BrowserContextOptions, type Page } from 'playwright';
import sharp from 'sharp';
import { SLEEP_HOLD, headCell, sleepCell } from '../core/batman.ts';
import { createConsent } from '../core/consent.ts';
import { THEME_KEY, THEMES, type ThemeId } from '../core/theme.ts';

const port = 4337;
const base = `http://localhost:${port}/`;
const server = spawn('node_modules/.bin/astro', ['preview', '--port', String(port), '--ignore-lock'], { stdio: 'ignore' });
const step = (msg: string) => console.log(`✓ ${msg}`);
const IDS = THEMES.map(({ id }) => id);
const PAGE_BG: Record<ThemeId, string> = { paper: 'rgb(237, 235, 221)', night: 'rgb(18, 33, 39)', pink: 'rgb(255, 208, 227)' };

/** Pliki wariantów grafik motywów (nazwy z src/assets/brand, po buildzie z hashem). */
const VARIANTS: Record<ThemeId, RegExp[]> = {
  paper: [/stolik-paper-/, /stopka-paper/],
  night: [/stolik-night-/, /para-[12]x/, /stopka-night/, /batman-regal-sen-/],
  pink: [/stolik-pink-/, /plomien-[12]x/, /stopka-pink/, /logo-litery-pink/, /ultras-reading-pink/],
};
/** Wspólne dla Klasyki i Harlequinu, w Noir niepotrzebne: regał z obudzonym kotem. */
const AWAKE_SHELF = /batman-regal-[12]x/;

let browser: Browser | undefined;
try {
  for (let i = 0; i < 80; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  browser = await chromium.launch({ channel: 'chrome' });
  const consent = JSON.stringify(createConsent(false));
  /** Kontekst z zapisaną decyzją o cookies (bez banera) i opcjonalnie zapisanym motywem. */
  const context = async (options: BrowserContextOptions = {}, theme?: string) => {
    const ctx = await browser!.newContext({ viewport: { width: 1440, height: 900 }, ...options });
    // tsx (esbuild keepNames) opakowuje funkcje w __name — w przeglądarce trzeba go podstawić.
    await ctx.addInitScript('window.__name = (fn) => fn');
    await ctx.addInitScript(
      ([c, key, t]) => {
        try {
          if (!localStorage.getItem('ultras:zgoda')) localStorage.setItem('ultras:zgoda', c!);
          if (t && !sessionStorage.getItem('test:motyw')) {
            localStorage.setItem(key!, t);
            sessionStorage.setItem('test:motyw', '1');
          }
        } catch {}
      },
      [consent, THEME_KEY, theme ?? ''],
    );
    return ctx;
  };
  const open = async (ctx: BrowserContext, path = '') => {
    const page = await ctx.newPage();
    const errors: string[] = [];
    const requests: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(new URL(path, base).href, { waitUntil: 'networkidle' });
    return { page, errors, requests };
  };
  const theme = (page: Page) => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  const waitTheme = (page: Page, id: ThemeId) => page.waitForFunction((t) => document.documentElement.getAttribute('data-theme') === t, id);
  const noScroll = async (page: Page, label: string) =>
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${label}: poziome przewijanie`);

  // ---------- Bez JavaScriptu: Klasyka, bez przełącznika, nic z innych motywów ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
    const { page, requests } = await open(ctx, 'errata/');
    assert.equal(await theme(page), null);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), PAGE_BG.paper);
    assert.ok(await page.locator('.cu-switch').isHidden(), 'bez JS przełącznik ukryty');
    assert.ok(await page.locator('.masthead__logo img[data-motyw~="paper"]').isVisible());
    assert.ok(await page.locator('img[data-motyw="pink"]').first().isHidden());
    const extra = requests.filter((u) => [...VARIANTS.night, ...VARIANTS.pink].some((re) => re.test(u)));
    assert.deepEqual(extra, [], 'bez JS pobrano warianty innych motywów');
    await ctx.close();
  }
  step('bez JavaScriptu: Klasyka, przełącznik ukryty, warianty innych motywów niepobierane');

  // ---------- Domyślnie: Klasyka, nic nie zapisane, bez automatycznego przełączania ----------
  for (const colorScheme of ['light', 'dark'] as const) {
    const ctx = await context({ colorScheme });
    const { page, errors } = await open(ctx, 'errata/');
    assert.equal(await theme(page), 'paper', `prefers-color-scheme: ${colorScheme}`);
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#102c29');
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), THEME_KEY), null, 'motyw zapisany bez wyboru');
    assert.equal(await page.locator('input[name="cu-theme"]:checked').getAttribute('value'), 'paper');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  step('domyślnie Klasyka (także przy ciemnym motywie systemu — bez automatycznego przełączania), nic nie zapisane');

  // ---------- Zapisany motyw przed pierwszym malowaniem; zła wartość; zablokowana pamięć ----------
  for (const id of IDS) {
    const ctx = await context({}, id);
    await ctx.addInitScript(() => {
      const w = window as unknown as { __motyw: { body: string | null; meta: string | null; changes: number } };
      w.__motyw = { body: null, meta: null, changes: 0 };
      new MutationObserver((records) => {
        for (const r of records) {
          if (r.type === 'attributes') w.__motyw.changes++;
          for (const node of r.addedNodes)
            if (node.nodeName === 'BODY') {
              w.__motyw.body = document.documentElement.getAttribute('data-theme');
              w.__motyw.meta = document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? null;
            }
        }
      }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-theme'] });
    });
    const { page } = await open(ctx, 'ksiazki/doktor-faustus/');
    const seen = await page.evaluate(() => (window as unknown as { __motyw: object }).__motyw);
    assert.deepEqual(seen, { body: id, meta: THEMES.find((t) => t.id === id)!.color, changes: 1 }, `${id}: motyw przed <body>`);
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), PAGE_BG[id]);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), id === 'night' ? 'dark' : 'light');
    await ctx.close();
  }
  {
    const ctx = await context({}, 'neon');
    const { page } = await open(ctx);
    assert.equal(await theme(page), 'paper', 'zła wartość → Klasyka');
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript('window.__name = (fn) => fn');
    await ctx.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('zablokowana', 'SecurityError');
        },
      });
    });
    const { page, errors } = await open(ctx, 'errata/');
    assert.equal(await theme(page), 'paper');
    await page.locator('label[data-key="night"]').click();
    await waitTheme(page, 'night');
    assert.deepEqual(errors, [], 'zablokowana pamięć: błędy na stronie');
    await ctx.close();
  }
  step('zapisany motyw ustawiony przed pierwszym malowaniem (jedna zmiana, właściwy theme-color i color-scheme); zła wartość → Klasyka; zablokowana pamięć — zmiana w bieżącym widoku bez błędów');

  // ---------- Komputer: trzy klawisze przed lupą, kursor, klawiatura, pamięć, inna karta ----------
  {
    const ctx = await context();
    const { page, errors, requests } = await open(ctx, 'errata/');
    const geo = await page.evaluate(() => {
      const box = (el: Element) => el.getBoundingClientRect();
      const labels = [...document.querySelectorAll('.cu-switch label')].map(box);
      const keys = [...document.querySelectorAll('.cu-key')].map(box);
      const icons = [...document.querySelectorAll('.cu-key svg')].map(box);
      const search = box(document.querySelector('.mainnav__search')!);
      return {
        labels: labels.map((r) => [r.width, r.height]),
        keys: keys.map((r) => [r.width, r.height]),
        icons: icons.map((r) => [r.width, r.height]),
        gap: search.left - labels[2]!.right,
        order: [...document.querySelector('.mainnav__inner')!.children].map((el) => el.className),
        radius: getComputedStyle(document.querySelector('.cu-key')!).borderRadius,
        compact: getComputedStyle(document.querySelector('.cu-open')!).display !== 'none',
      };
    });
    assert.equal(geo.compact, false);
    assert.deepEqual(geo.labels, [[44, 44], [44, 44], [44, 44]], 'pole klawisza 44 × 44');
    assert.deepEqual(geo.keys, [[36, 36], [36, 36], [36, 36]], 'płytka 36 × 36');
    assert.deepEqual(geo.icons, [[26, 26], [26, 26], [26, 26]], 'ikona 26 × 26');
    assert.ok(geo.gap >= 8 && geo.gap <= 12, `odstęp od lupy ${geo.gap}px`);
    assert.deepEqual(geo.order, ['', 'mainnav__theme', 'mainnav__search'], 'przełącznik tuż przed lupą');
    assert.equal(geo.radius, '0px', 'ostre rogi');

    // nazwa przy najechaniu (widoczne nazwy — zawsze najwyżej jedna)
    const names = () =>
      page.locator('.cu-name').evaluateAll((els) => els.filter((el) => getComputedStyle(el).display !== 'none').map((el) => el.textContent!.trim().toUpperCase()));
    const away = () => page.mouse.move(5, 600);
    await page.locator('label[data-key="pink"]').hover();
    assert.deepEqual(await names(), ['HARLEQUIN']);
    // kursorem; po kliknięciu nazwa nie zostaje (fokus z myszy), na sąsiednim klawiszu — tylko jego
    await page.locator('label[data-key="night"]').click();
    await waitTheme(page, 'night');
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), THEME_KEY), 'night');
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#09161b');
    await page.locator('label[data-key="paper"]').hover();
    assert.deepEqual(await names(), ['KLASYKA'], 'po kliknięciu nazwa wybranego motywu nie może zostać');
    await away();
    assert.deepEqual(await names(), [], 'kursor poza klawiszami: bez nazw');
    // klawiatura: Tab z ostatniej zakładki → zaznaczony motyw; strzałki zmieniają; fokus widoczny i z nazwą
    await page.locator('.mainnav li:last-child a').focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => (document.activeElement as HTMLInputElement).value), 'night');
    assert.notEqual(await page.locator('label[data-key="night"] .cu-key').evaluate((el) => getComputedStyle(el).outlineStyle), 'none', 'widoczny fokus');
    assert.deepEqual(await names(), ['NOIR'], 'nazwa przy fokusie z klawiatury');
    await page.locator('label[data-key="pink"]').hover();
    assert.deepEqual(await names(), ['HARLEQUIN'], 'fokus i kursor naraz: nazwa spod kursora');
    await away();
    assert.deepEqual(await names(), ['NOIR']);
    await page.keyboard.press('ArrowRight');
    await waitTheme(page, 'pink');
    await page.keyboard.press('ArrowLeft');
    await waitTheme(page, 'night');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'mainnav__search', 'Tab dalej do lupy');
    // druga karta idzie za zmianą; po przeładowaniu motyw zostaje
    const other = await ctx.newPage();
    await other.goto(new URL('o-ultrasie/', base).href);
    assert.equal(await theme(other), 'night');
    await page.locator('label[data-key="pink"]').click();
    await waitTheme(page, 'pink');
    await waitTheme(other, 'pink');
    await page.reload();
    assert.equal(await theme(page), 'pink');
    assert.equal(await page.locator('input[name="cu-theme"]:checked').getAttribute('value'), 'pink');
    // w pamięci przeglądarki tylko wybór motywu (i decyzja o cookies)
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).sort()), [THEME_KEY, 'ultras:zgoda'].sort());
    assert.deepEqual(errors, []);
    void requests;
    await ctx.close();
  }
  step('komputer: trzy klawisze 44/36/26 px tuż przed lupą (odstęp 8–12 px, ostre rogi), nazwa przy najechaniu i fokusie z klawiatury (najwyżej jedna, po kliknięciu nie zostaje); kursor, Tab i strzałki; wybór w localStorage cu.theme.v1, druga karta i przeładowanie idą za nim');

  // ---------- Telefon: jeden przycisk i panel (dotyk, klawiatura, Escape, klik poza, zmiana rozmiaru) ----------
  for (const width of [320, 390]) {
    const ctx = await context({ viewport: { width, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const { page, errors } = await open(ctx, 'ksiazki/doktor-faustus/');
    const button = page.locator('.cu-open');
    assert.ok(await button.isVisible(), `${width}px: przycisk motywu`);
    assert.ok(await page.locator('.cu-options').isHidden(), `${width}px: panel zamknięty`);
    const b = (await button.boundingBox())!;
    assert.deepEqual([b.width, b.height], [44, 44]);
    // wszystkie zakładki i lupa widoczne, w całości, bez poziomego przewijania
    const nav = await page.evaluate(() => {
      const inner = document.querySelector('.mainnav__inner')!.getBoundingClientRect();
      const items = [...document.querySelectorAll('.mainnav li a, .mainnav__search, .cu-open')].map((el) => el.getBoundingClientRect());
      return items.every((r) => r.left >= inner.left - 0.5 && r.right <= inner.right + 0.5 && r.width > 0);
    });
    assert.ok(nav, `${width}px: coś w pasku nawigacji wychodzi poza pasek`);
    await noScroll(page, `${width}px`);

    // dotyk: otwiera, wybór zamyka i oddaje fokus przyciskowi
    await button.tap();
    assert.equal(await button.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.evaluate(() => (document.activeElement as HTMLInputElement).value), 'paper', 'fokus na bieżącym motywie');
    const names = await page.locator('.cu-options .cu-name').allInnerTexts();
    assert.deepEqual(names.map((n) => n.replace(/[^A-Za-z]/g, '').toUpperCase()), ['KLASYKA', 'NOIR', 'HARLEQUIN']);
    const panel = (await page.locator('.cu-options').boundingBox())!;
    assert.ok(panel.x >= 0 && panel.x + panel.width <= width, `${width}px: panel wychodzi poza ekran`);
    await noScroll(page, `${width}px, otwarty panel`);
    await page.locator('label[data-key="pink"]').tap();
    await waitTheme(page, 'pink');
    await page.waitForFunction(() => !document.querySelector('.cu-switch')!.classList.contains('is-open'));
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'cu-open', 'po wyborze fokus na przycisku');
    assert.equal(await button.getAttribute('aria-expanded'), 'false');

    // klawiatura: Enter otwiera, strzałka zmienia (panel zostaje), Escape zamyka i oddaje fokus
    await button.focus();
    await page.keyboard.press('Enter');
    assert.equal(await button.getAttribute('aria-expanded'), 'true');
    await page.keyboard.press('ArrowDown');
    await waitTheme(page, 'paper');
    assert.equal(await button.getAttribute('aria-expanded'), 'true', 'strzałka nie zamyka');
    await page.keyboard.press('Escape');
    assert.equal(await button.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.evaluate(() => document.activeElement?.className), 'cu-open');
    // spacja i Enter na motywie zamykają
    for (const key of ['Space', 'Enter']) {
      await page.keyboard.press('Enter');
      assert.equal(await button.getAttribute('aria-expanded'), 'true');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press(key);
      assert.equal(await button.getAttribute('aria-expanded'), 'false', `${key} zamyka`);
    }
    await waitTheme(page, 'pink');
    // klik (dotyk) poza panelem zamyka bez zmiany motywu
    await button.tap();
    await page.touchscreen.tap(3, 30); // tło nagłówka (nie link)
    assert.equal(await button.getAttribute('aria-expanded'), 'false', 'klik poza zamyka');
    assert.equal(await theme(page), 'pink');
    // zmiana rozmiaru do trybu pełnego zamyka panel
    await button.tap();
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.waitForFunction(() => !document.querySelector('.cu-switch')!.classList.contains('is-open'));
    assert.ok(await button.isHidden());
    assert.ok(await page.locator('label[data-key="night"]').isVisible(), 'po poszerzeniu trzy klawisze');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  step('telefon (320 i 390 px): jeden przycisk 44 px z ikoną motywu, wszystkie zakładki i lupa w pasku; panel z nazwami — dotyk, Enter, spacja, strzałki, Escape (fokus wraca), klik poza; zmiana rozmiaru do trybu pełnego zamyka panel');

  // ---------- Wszystkie motywy × szerokości: pasek bez obcinania, bez przewijania, ten sam układ ----------
  {
    const layouts = new Map<string, string>();
    for (const id of IDS)
      for (const width of [320, 390, 768, 1024, 1440]) {
        const ctx = await context({ viewport: { width, height: 900 } }, id);
        for (const path of ['', 'ksiazki/doktor-faustus/']) {
          const { page, errors } = await open(ctx, path);
          await noScroll(page, `${id} ${width}px /${path}`);
          const r = await page.evaluate(() => {
            const slot = document.querySelector('.mainnav__theme')!.getBoundingClientRect();
            const compact = getComputedStyle(document.querySelector('.cu-open')!).display !== 'none';
            const boxes = ['.masthead', '.mainnav', 'main', '.footer'].map((s) => {
              const b = document.querySelector(s)!.getBoundingClientRect();
              return [s, Math.round(b.top + scrollY), Math.round(b.height)].join(':');
            });
            return { slot: slot.width, compact, boxes: boxes.join(' ') };
          });
          assert.equal(r.compact, r.slot < 132, `${id} ${width}px: tryb przełącznika niezgodny z miejscem (${r.slot}px)`);
          const key = `${width} ${path}`;
          if (!layouts.has(key)) layouts.set(key, r.boxes);
          assert.equal(r.boxes, layouts.get(key), `${id} ${width}px /${path}: inny układ niż w Klasyce`);
          assert.deepEqual(errors, []);
          await page.close();
        }
        await ctx.close();
      }
  }
  step('wszystkie motywy przy 320/390/768/1024/1440 px (strona główna i książka): bez poziomego przewijania, tryb przełącznika według miejsca (< 132 px — jeden przycisk), identyczny układ jak w Klasyce');

  // ---------- Zmiana motywu bez przesunięć i bez utraty miejsca w recenzji ----------
  {
    const ctx = await context();
    const { page } = await open(ctx, 'ksiazki/doktor-faustus/');
    await page.evaluate(() => scrollTo(0, 1200));
    const before = await page.evaluate(() => ({ y: scrollY, p: document.querySelector('.book p:nth-of-type(3)')!.getBoundingClientRect().top }));
    for (const id of ['night', 'pink', 'paper'] as const) {
      await page.evaluate((t) => document.querySelector<HTMLInputElement>(`input[name="cu-theme"][value="${t}"]`)!.click(), id);
      await waitTheme(page, id);
      const after = await page.evaluate(() => ({ y: scrollY, p: document.querySelector('.book p:nth-of-type(3)')!.getBoundingClientRect().top }));
      assert.deepEqual(after, before, `${id}: przesunięcie albo utrata miejsca`);
    }
    await ctx.close();
  }
  step('zmiana motywu w trakcie czytania: to samo miejsce w recenzji, nic się nie przesuwa');

  // ---------- Warianty grafik: widoczny i pobrany tylko bieżący motyw ----------
  for (const id of IDS) {
    const ctx = await context({ viewport: { width: 1440, height: 900 } }, id);
    const { page, requests } = await open(ctx, 'errata/');
    // stopka (lazy) też: przewinięcie na dół
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);
    const others = IDS.filter((t) => t !== id).flatMap((t) => VARIANTS[t]);
    const wrong = requests.filter((u) => others.some((re) => re.test(u)) || (id === 'night' && AWAKE_SHELF.test(u)));
    assert.deepEqual(wrong, [], `${id}: pobrano warianty innych motywów`);
    const own = VARIANTS[id].filter((re) => !requests.some((u) => re.test(u)));
    assert.deepEqual(own.map(String), [], `${id}: nie pobrano własnych wariantów`);
    const shown = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[data-motyw]')].filter((el) => el.getClientRects().length > 0).map((el) => el.dataset.motyw!),
    );
    assert.ok(shown.length > 0 && shown.every((m) => m.split(' ').includes(id)), `${id}: widoczne warianty ${shown.join(', ')}`);
    await ctx.close();
  }
  step('warianty grafik (logo, postać, stolik, regał, stopka): widoczny i pobierany tylko wariant bieżącego motywu');

  // ---------- Stopka: osiedle przechodzi w barwę stopki (paczka v4, kod/stopka.css) ----------
  {
    const FOOTER_RGB: Record<ThemeId, number[]> = { paper: [0x16, 0x39, 0x4f], night: [0x0d, 0x17, 0x1d], pink: [0x5f, 0x14, 0x3d] };
    /** Koniec przejścia: tyle pikseli przed prawą krawędzią sceny (global.css, --b), jak w makiecie 1440. */
    const TAIL: Partial<Record<ThemeId, number>> = { paper: 49, pink: 23 };
    for (const width of [390, 768, 1024, 1440])
      for (const id of IDS) {
        const label = `${id} ${width}px`;
        const ctx = await context({ viewport: { width, height: 900 } }, id);
        const { page, errors } = await open(ctx, 'errata/');
        await page.locator('.footer').scrollIntoViewIfNeeded();
        await page.waitForFunction(() =>
          [...document.querySelectorAll<HTMLImageElement>('.footer__scene img')]
            .filter((i) => i.getClientRects().length)
            .every((i) => i.complete && i.naturalWidth > 1),
        );
        const r = await page.evaluate(() => {
          const scene = document.querySelector('.footer__scene')!;
          const img = [...scene.querySelectorAll('img')].find((i) => i.getClientRects().length)!;
          return {
            width: scene.getBoundingClientRect().width,
            overlay: getComputedStyle(scene, '::after').content !== 'none',
            mask: getComputedStyle(img).maskImage,
          };
        });
        const side = width >= 760; // linki obok ilustracji
        assert.equal(r.overlay, side && id !== 'night', `${label}: przejście w barwę stopki`);
        if (!side) assert.equal(r.mask, 'none', `${label}: na telefonie bez poziomego wygaszenia`);
        if (side) assert.ok(r.width >= 340, `${label}: scena ${r.width} px — postać przycięta`);
        if (r.overlay) {
          const clip = (await page.locator('.footer__scene').boundingBox())!;
          const shot = async () => sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
          const { data: faded, info } = await shot();
          await page.addStyleTag({ content: '.footer__scene::after { display: none !important }' });
          const { data: raw } = await shot();
          // wymiary z obrazu (położenie stopki bywa ułamkowe, zrzut ma wtedy o piksel mniej niż prostokąt)
          const W = info.width;
          const H = info.height;
          const at = (buf: Buffer, x: number, y: number) => [...buf.subarray((y * W + x) * 3, (y * W + x) * 3 + 3)];
          // postać (do 330 px) i głowa nad krawędzią stopki (18 wierszy sceny) bez zmian
          let touched = 0;
          for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) if ((x < 330 || y < 18) && at(faded, x, y).some((v, k) => v !== at(raw, x, y)[k])) touched++;
          assert.equal(touched, 0, `${label}: przejście zachodzi na postać albo głowę`);
          // za przejściem barwa stopki (gdy scena jest dość szeroka na całe przejście)
          const end = W - TAIL[id]!;
          if (end >= 390)
            for (const y of [24, 100, H - 4]) {
              const c = at(faded, end + 2, y);
              assert.ok(c.every((v, k) => Math.abs(v - FOOTER_RGB[id][k]!) <= 2), `${label}: za przejściem ${c} zamiast barwy stopki`);
            }
        }
        assert.deepEqual(errors, []);
        await ctx.close();
      }
  }
  step('stopka: w Klasyce i Harlequinie (od 760 px) osiedle przechodzi w barwę stopki, przejście nie zachodzi na postać ani na głowę nad krawędzią, scena co najmniej 340 px; na telefonie bez poziomego wygaszenia; Noir bez przejścia');

  // ---------- Para i płomień przy stoliku; ograniczony ruch ----------
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    for (const id of IDS) {
      const ctx = await context({ viewport: { width: 1440, height: 900 }, reducedMotion }, id);
      const { page } = await open(ctx, 'errata/');
      const r = await page.evaluate(() => {
        const anim = (s: string) => {
          const el = document.querySelector(s);
          return el && el.getClientRects().length ? getComputedStyle(el).animationName : null;
        };
        return { steam: anim('.stolik__para img'), flame: anim('.stolik__plomien img') };
      });
      const moving = reducedMotion === 'no-preference';
      assert.equal(r.steam, id === 'night' ? (moving ? 'para-ruch, para-blask' : 'none') : null, `${id}: para (${reducedMotion})`);
      assert.equal(r.flame, id === 'pink' ? (moving ? 'plomien' : 'none') : null, `${id}: płomień (${reducedMotion})`);
      await ctx.close();
    }
  }
  step('stolik: para nad herbatą tylko w Noir, migoczący płomień tylko w Harlequinie, w Klasyce lemoniada bez pary; przy ograniczonym ruchu stoją');

  // ---------- Batman w Noir ----------
  {
    const hold = sleepCell(SLEEP_HOLD);
    const rest = headCell('spoczynek');
    const state = (page: Page) =>
      page.evaluate(
        ([h, r]) => {
          const one = (n: string) => document.querySelector<HTMLImageElement>(`.batman__layer--${n}`);
          const jump = one('skok');
          const head = one('glowa');
          if (!document.querySelector('.batman[data-zywy]') || !jump || !head) return 'statyczny';
          if (!jump.hidden && jump.style.objectPosition === `${-h!.x}px ${-h!.y}px`) return 'śpi';
          if (jump.hidden && !head.hidden && head.style.objectPosition === `${-r!.x}px ${-r!.y}px`) return 'czuwa';
          return 'w ruchu';
        },
        [hold, rest] as const,
      );
    const until = async (page: Page, want: string, ms = 8000) => {
      let last = '';
      for (let t = 0; t < ms; t += 100) {
        last = await state(page);
        if (last === want) return;
        await page.waitForTimeout(100);
      }
      assert.fail(`Batman: oczekiwano „${want}”, jest „${last}”`);
    };
    const ctx = await context({ viewport: { width: 1440, height: 900 } }, 'night');
    const { page, errors } = await open(ctx, 'errata/');
    await until(page, 'śpi');
    // obraz statyczny w Noir = śpiący kot co do piksela
    const clip = (await page.locator('.batman').boundingBox())!;
    const layered = await page.screenshot({ clip });
    await page.evaluate(() => document.querySelector('.batman')!.removeAttribute('data-zywy'));
    const still = await page.screenshot({ clip });
    assert.ok(layered.equals(still), 'Noir: śpiący kot w warstwach różni się od obrazu statycznego');
    await page.evaluate(() => document.querySelector('.batman')!.setAttribute('data-zywy', ''));
    // z Noir do Klasyki: budzi się; z powrotem: zasypia
    await page.locator('label[data-key="paper"]').click();
    await until(page, 'czuwa');
    await page.locator('label[data-key="night"]').click();
    await until(page, 'śpi');
    // Harlequin też budzi
    await page.locator('label[data-key="pink"]').click();
    await until(page, 'czuwa');
    assert.deepEqual(errors, []);
    await ctx.close();

    // bez myszy (ekran dotykowy od 1024 px): w Noir obraz statyczny, w Klasyce kot żyje
    const touch = await context({ viewport: { width: 1280, height: 800 }, isMobile: true, hasTouch: true }, 'night');
    const t = await open(touch, 'errata/');
    await t.page.waitForTimeout(2500);
    assert.equal(await state(t.page), 'statyczny', 'Noir bez myszy: kot nieruchomy');
    assert.ok(await t.page.locator('.batman__static[data-motyw="night"]').isVisible());
    assert.ok(!t.requests.some((u) => /batman-skok-[12]x/.test(u)), 'bez myszy arkusz klatek się nie pobiera');
    await t.page.locator('label[data-key="paper"]').tap();
    await waitTheme(t.page, 'paper');
    await until(t.page, 'czuwa');
    await t.page.locator('label[data-key="night"]').tap();
    await until(t.page, 'statyczny');
    assert.deepEqual(t.errors, []);
    await touch.close();
  }
  step('Batman w Noir: śpi (warstwy = obraz statyczny co do piksela); Klasyka i Harlequin budzą, powrót do Noir usypia (klatki autora); bez myszy w Noir nieruchomy, po zmianie motywu żyje');

  // ---------- Kontrast tekstu (WCAG AA ≥ 4,5 : 1) ----------
  {
    const pairs: [string, string][] = [
      ['.book h1', 'body'],
      ['.book p', 'body'],
      ['.crumbs a', 'body'],
      ['.mainnav li a:not([aria-current])', '.mainnav'],
      ['.mainnav li a[aria-current]', '.mainnav li a[aria-current]'],
      ['.footer__links a', '.footer'],
      ['.footer__name', '.footer'],
      ['.masthead__kicker', '.masthead'],
    ];
    for (const id of IDS) {
      const ctx = await context({ viewport: { width: 1440, height: 900 } }, id);
      const { page } = await open(ctx, 'ksiazki/doktor-faustus/');
      const ratios = await page.evaluate((list) => {
        const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
        const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        const lum = ([r, g, b]: number[]) => 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
        /** Tło: pierwsza nieprzezroczysta barwa w górę drzewa (tła obrazkowe/gradienty — barwa pod spodem). */
        const background = (el: Element | null): number[] => {
          for (; el; el = el.parentElement) {
            const c = rgb(getComputedStyle(el).backgroundColor);
            if (c.length >= 3 && (c[3] ?? 1) > 0.5) return c;
          }
          return [255, 255, 255];
        };
        return list.flatMap(([fg, bg]) => {
          const a = document.querySelector(fg);
          const b = document.querySelector(bg);
          if (!a || !b) return [];
          const x = lum(rgb(getComputedStyle(a).color));
          const y = lum(background(b));
          return [[fg, (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)] as const];
        });
      }, pairs);
      for (const [selector, ratio] of ratios) assert.ok(ratio >= 4.5, `${id}: kontrast ${selector} ${ratio.toFixed(2)} : 1`);
      await ctx.close();
    }
  }
  step('kontrast tekstu we wszystkich motywach ≥ 4,5 : 1 (treść, okruszki, nawigacja, aktywna zakładka, stopka, nagłówek)');

  console.log('OK — motywy działają');
} finally {
  await browser?.close();
  server.kill();
}
