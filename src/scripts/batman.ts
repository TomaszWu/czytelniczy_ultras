/**
 * Batman — kot autora na regale w zwartym nagłówku podstron — jako żywa postać. Moduł ładuje starter
 * z Header.astro dopiero po wczytaniu strony, od 1024 px i tylko bez prefers-reduced-motion; do tego czasu
 * (i zawsze bez JS) widać statyczny regał z oryginału.
 *
 * Warstwy z jednego arkusza (batman-1x/2x.webp, układ w core/batman.ts): regał bez kota, ciało kota i klatka
 * głowy. Klatkę wybiera object-position — nic się nie przesuwa i nie zmienia układu strony.
 *
 * Zachowanie (zawsze jeden ruch naraz; czas płynie tylko, gdy karta jest aktywna, a regał widoczny):
 * mruganie co 5–15 s (czasem podwójne albo powolne), ruch ucha co 10–30 s, ziewnięcie co 60–180 s.
 */
import { DISPLAY_HEIGHT, DISPLAY_WIDTH, HEAD, fullCell, headCell, type Frame, type FullCell } from '../../core/batman.ts';

const random = (min: number, max: number) => min + Math.random() * (max - min);
const chance = (p: number) => Math.random() < p;

interface Wait {
  until: number;
  resolve: (woken: boolean) => void;
  timer: number;
}

/** Zegar „czasu aktywnego”: stoi, gdy karta jest w tle albo regał poza ekranem. */
class Clock {
  private pausedAt: number | null = null;
  private offset = 0;
  private waits = new Set<Wait>();

  now() {
    return (this.pausedAt ?? performance.now()) - this.offset;
  }
  get paused() {
    return this.pausedAt !== null;
  }
  pause() {
    if (this.pausedAt !== null) return;
    this.pausedAt = performance.now();
    for (const wait of this.waits) clearTimeout(wait.timer);
  }
  resume() {
    if (this.pausedAt === null) return;
    this.offset += performance.now() - this.pausedAt;
    this.pausedAt = null;
    for (const wait of this.waits) this.arm(wait);
  }
  /** Czeka `ms` czasu aktywnego; wake() kończy wszystkie czekania od razu (wynik true). */
  sleep(ms: number) {
    return new Promise<boolean>((resolve) => {
      const wait: Wait = { until: this.now() + ms, resolve, timer: 0 };
      this.waits.add(wait);
      if (!this.paused) this.arm(wait);
    });
  }
  wake() {
    for (const wait of [...this.waits]) this.finish(wait, true);
  }
  private arm(wait: Wait) {
    wait.timer = window.setTimeout(() => this.finish(wait, false), Math.max(0, wait.until - this.now()));
  }
  private finish(wait: Wait, woken: boolean) {
    clearTimeout(wait.timer);
    this.waits.delete(wait);
    wait.resolve(woken);
  }
}

export function attach(root: HTMLElement) {
  if (root.dataset.batmanReady !== undefined) return;
  root.dataset.batmanReady = '';
  const src = root.dataset.batmanSrc;
  const srcset = root.dataset.batmanSheet;
  if (!src || !srcset) return;

  // ---------- warstwy
  const scene = document.createElement('div');
  scene.className = 'batman__scene';
  scene.setAttribute('aria-hidden', 'true');
  const layer = (name: string, box: { x: number; y: number; width: number; height: number }) => {
    const img = new Image(box.width, box.height);
    img.className = `batman__layer batman__layer--${name}`;
    img.alt = '';
    img.decoding = 'async';
    img.fetchPriority = 'low';
    img.srcset = srcset;
    img.src = src;
    Object.assign(img.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` });
    return img;
  };
  const full = (name: FullCell) => {
    const img = layer(name, { x: 0, y: 0, width: DISPLAY_WIDTH, height: DISPLAY_HEIGHT });
    const { x, y } = fullCell(name);
    img.style.objectPosition = `${-x}px ${-y}px`;
    return img;
  };
  const shelf = full('regal');
  const body = full('cialo');
  const head = layer('glowa', HEAD);
  scene.append(shelf, body, head);

  function show(frame: Frame) {
    const { x, y } = headCell(frame);
    head.style.objectPosition = `${-x}px ${-y}px`;
  }
  show('spoczynek');
  root.append(scene);

  // ---------- czas, widoczność, preferencje
  const clock = new Clock();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let onScreen = true;
  const sync = () => (document.hidden || !onScreen ? clock.pause() : clock.resume());
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => {
    onScreen = !!entry?.isIntersecting;
    sync();
  }).observe(root);

  // ---------- ruchy
  let alive = false;
  const pause = (ms: number) => clock.sleep(ms);
  async function play(steps: [Frame, number][]) {
    for (const [frame, ms] of steps) {
      if (!alive) return;
      show(frame);
      if (ms) await pause(ms);
    }
  }

  async function blink() {
    if (chance(0.15)) {
      // powolne mrugnięcie — kocie „lubię cię”
      await play([['mrugniecie-1', 130], ['mrugniecie-2', 650], ['mrugniecie-1', 160], ['spoczynek', 0]]);
      return;
    }
    const once: [Frame, number][] = [['mrugniecie-1', 45], ['mrugniecie-2', 75], ['mrugniecie-1', 45], ['spoczynek', 0]];
    await play(once);
    if (chance(0.2)) {
      await pause(150);
      await play(once);
    }
  }

  async function flick() {
    const side = chance(0.5) ? 'lewe' : 'prawe';
    const once: [Frame, number][] = [[`ucho-${side}-1`, 50], [`ucho-${side}-2`, 110], [`ucho-${side}-1`, 60], ['spoczynek', 0]];
    await play(once);
    if (chance(0.3)) {
      await pause(120);
      await play(once);
    }
  }

  /**
   * Ziewnięcie z klatek autora (ok. 2,3 s): powolne przymrużenie, otwieranie pyszczka, zatrzymanie w szczycie,
   * zamykanie, rozluźnienie z zamkniętymi oczami i powrót dokładnie do oryginału.
   */
  async function yawn() {
    await play([
      ['ziewniecie-1', 240], // przymrużenie oczu
      ['ziewniecie-2', 220], // początek ziewania
      ['ziewniecie-3', 260], // otwieranie pyszczka
      ['ziewniecie-4', random(800, 950)], // pełne ziewnięcie
      ['ziewniecie-5', 300], // zamykanie pyszczka
      ['ziewniecie-6', 420], // rozluźnienie
      ['spoczynek', 0],
    ]);
  }

  // ---------- życie
  type Action = 'blink' | 'ear' | 'yawn';
  const actions: Record<Action, () => Promise<void>> = { blink, ear: flick, yawn };
  const interval: Record<Action, () => number> = {
    blink: () => random(5_000, 15_000),
    ear: () => random(10_000, 30_000),
    yawn: () => random(60_000, 180_000),
  };

  async function life() {
    const now = clock.now();
    const due: Record<Action, number> = { blink: now + interval.blink(), ear: now + interval.ear(), yawn: now + interval.yawn() };
    while (alive) {
      const [next, when] = (Object.entries(due) as [Action, number][]).reduce((a, b) => (b[1] < a[1] ? b : a));
      await clock.sleep(Math.max(0, when - clock.now()));
      if (!alive) return;
      await actions[next]();
      due[next] = clock.now() + interval[next]();
      // odstęp po każdym ruchu: nic nie nakłada się ani nie następuje tuż po sobie (także zaległe zdarzenia)
      const after = clock.now() + random(900, 1600);
      for (const action of Object.keys(due) as Action[]) due[action] = Math.max(due[action], after);
    }
  }

  // Po włączeniu „ogranicz ruch” kot od razu nieruchomieje; nowe życie rusza dopiero, gdy poprzednie
  // dobiegnie końca (żeby dwa przebiegi nigdy nie sterowały klatkami naraz).
  let running: Promise<void> = Promise.resolve();
  let wanted = false;
  function start() {
    if (wanted || calm.matches) return;
    wanted = true;
    running = running.then(() => {
      if (!wanted) return;
      alive = true;
      return life();
    });
  }
  function stop() {
    wanted = false;
    alive = false;
    clock.wake();
    show('spoczynek');
  }
  calm.addEventListener('change', () => (calm.matches ? stop() : start()));

  // Warstwy pokazujemy dopiero po wczytaniu arkusza — do tego czasu statyczny regał (wyglądają identycznie).
  Promise.all([shelf, body, head].map((img) => img.decode()))
    .then(() => {
      root.dataset.zywy = '';
      start();
    })
    .catch(() => scene.remove());
}
