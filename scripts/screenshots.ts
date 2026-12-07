/**
 * npm run screenshots — zrzuty ekranu zbudowanej strony (najpierw `npm run build` lub `build:demo`)
 * oraz automatyczne kontrole: poziome przewijanie, niewczytane obrazy, błędy w konsoli.
 * Wymaga zainstalowanego Google Chrome.
 */
import { spawn } from 'node:child_process';
import { mkdir, readdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = 4329;
const base = `http://localhost:${port}`;
const out = process.argv[2] ?? 'screenshots';
const widths = [1440, 1024, 768, 390, 320];

const books = await readdir('dist/ksiazki').catch(() => [] as string[]);
const longest = process.argv[3] ?? books.sort()[0];
const pages: [string, string][] = [
  ['home', '/'],
  ...(longest ? ([['book', `/ksiazki/${longest}/`]] as [string, string][]) : []),
  ['errata', '/errata/'],
  ['media', '/media/'],
  ['archive', '/archiwum/'],
  ['privacy', '/prywatnosc/'],
  ['search', '/szukaj/'],
  ['404', '/nie-ma-takiej-strony/'],
];

const server = spawn('node_modules/.bin/astro', ['preview', '--port', String(port), '--ignore-lock'], { stdio: 'ignore' });
let failed = 0;
try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(base).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  for (const width of widths) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    for (const [name, url] of pages) {
      const page = await context.newPage();
      const problems: string[] = [];
      page.on('console', (m) => m.type() === 'error' && !(name === '404' && m.text().includes('404')) && problems.push(m.text()));
      page.on('pageerror', (e) => problems.push(e.message));
      await page.goto(base + url, { waitUntil: 'networkidle' });
      // Wymuszamy wczytanie leniwych obrazów przed zrzutem.
      await page.evaluate(async () => {
        document.querySelectorAll('img').forEach((img) => (img.loading = 'eager'));
        await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
        await document.fonts.ready;
      });
      const report = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        broken: [...document.images].filter((i) => i.getAttribute('src') && i.offsetParent && !i.naturalWidth).map((i) => i.src),
      }));
      if (report.overflow > 0) problems.push(`poziome przewijanie: +${report.overflow}px`);
      if (report.broken.length) problems.push(`niewczytane obrazy: ${report.broken.join(', ')}`);
      await page.screenshot({ path: `${out}/${name}-${width}.png`, fullPage: true });
      if (problems.length) {
        failed++;
        console.log(`✖ ${name} @${width}: ${problems.join(' | ')}`);
      }
      await page.close();
    }
    await context.close();
  }
  await browser.close();
  console.log(failed ? `Problemy: ${failed}` : `OK — ${pages.length * widths.length} widoków bez problemów, zrzuty w ${out}/`);
} finally {
  server.kill();
}
process.exitCode = failed ? 1 : 0;
