/**
 * Batman — kot autora na regale w zwartym nagłówku podstron — jako żywa postać. Moduł ładuje starter
 * z Header.astro dopiero po wczytaniu strony, od 1024 px i tylko bez prefers-reduced-motion; do tego czasu
 * (i zawsze bez JS) widać statyczny regał z oryginału.
 *
 * Warstwy z jednego arkusza (batman-1x/2x.webp, układ w core/batman.ts): regał bez kota, ciało kota i klatka
 * głowy. Skok za regał ma osobny arkusz (batman-skok-1x/2x.webp, pobierany w tle po ożyciu kota): tło regału
 * bez obszaru kota i kadr kota z bieżącej klatki. Klatkę wybiera object-position — nic się nie przesuwa i nie
 * zmienia układu strony.
 *
 * Zachowanie (zawsze jeden ruch naraz; czas płynie tylko, gdy karta jest aktywna, a regał widoczny):
 * mruganie co 5–15 s (czasem podwójne albo powolne), ruch ucha co 10–30 s, ziewnięcie co 60–180 s;
 * kursor myszy w pobliżu kota: w 25% przypadków (najwyżej raz na 60 s) skok za regał, wychylenie, mrugnięcie
 * i powrót — klatki i czasy autora. Karta w tle albo nagłówek poza ekranem w trakcie skoku: od razu oryginał.
 */
import {
  DISPLAY_HEIGHT,
  DISPLAY_WIDTH,
  HEAD,
  JUMP,
  JUMP_STEPS,
  fullCell,
  headCell,
  isJumpRest,
  jumpCell,
  type Frame,
  type FullCell,
} from '../../core/batman.ts';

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
  const jumpSrc = root.dataset.batmanJumpSrc;
  const jumpSrcset = root.dataset.batmanJump;

  // ---------- warstwy
  const scene = document.createElement('div');
  scene.className = 'batman__scene';
  scene.setAttribute('aria-hidden', 'true');
  const layer = (name: string, box: { x: number; y: number; width: number; height: number }, sheet = true) => {
    const img = new Image(box.width, box.height);
    img.className = `batman__layer batman__layer--${name}`;
    img.alt = '';
    img.decoding = 'async';
    img.fetchPriority = 'low';
    if (sheet) {
      img.srcset = srcset;
      img.src = src;
    }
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
  // skok: tło regału bez obszaru kota i kadr kota; arkusz skoku dociąga się później (loadJump)
  const jumpBackground = layer('skok-tlo', { x: 0, y: 0, width: DISPLAY_WIDTH, height: DISPLAY_HEIGHT }, false);
  const jumpFrame = layer('skok', JUMP, false);
  jumpBackground.style.objectPosition = '0px 0px';
  jumpBackground.hidden = jumpFrame.hidden = true;
  scene.append(shelf, body, head, jumpBackground, jumpFrame);

  function show(frame: Frame) {
    const { x, y } = headCell(frame);
    head.style.objectPosition = `${-x}px ${-y}px`;
  }
  /** Klatka skoku (numer klatki autora) albo null — z powrotem zwykłe warstwy w spoczynku (oryginał). */
  function showJump(frame: number | null) {
    const jumping = frame !== null && !isJumpRest(frame);
    if (jumping) {
      const { x, y } = jumpCell(frame);
      jumpFrame.style.objectPosition = `${-x}px ${-y}px`;
    } else {
      show('spoczynek');
    }
    shelf.hidden = body.hidden = head.hidden = jumping;
    jumpBackground.hidden = jumpFrame.hidden = !jumping;
  }
  show('spoczynek');
  root.append(scene);

  // ---------- czas, widoczność, preferencje
  const clock = new Clock();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let onScreen = true;
  let jumping = false;
  let jumpAborted = false;
  const sync = () => {
    if (document.hidden || !onScreen) {
      clock.pause();
      // skok przerwany (karta w tle, nagłówek poza ekranem): od razu oryginał, bez czekania na powrót
      if (jumping) {
        jumpAborted = true;
        showJump(null);
        clock.wake();
      }
    } else {
      clock.resume();
    }
  };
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
   * Ziewnięcie z odchyleniem głowy (2,4 s, czasy autora): przymrużenie, uniesienie nosa i uchylenie pyszczka,
   * odchylenie głowy z zamkniętymi oczami, pełne ziewnięcie, zamykanie i opuszczanie głowy, rozluźnienie
   * z zamkniętymi oczami i powrót dokładnie do oryginału.
   */
  async function yawn() {
    await play([
      ['ziewniecie-1', 200], // przymrużenie oczu
      ['ziewniecie-2', 250], // uchyla pyszczek, unosi nos
      ['ziewniecie-3', 300], // odchyla głowę, zamyka oczy, szerzej otwiera szczękę
      ['ziewniecie-4', 850], // pełne ziewnięcie
      ['ziewniecie-5', 350], // zamyka pyszczek, opuszcza głowę
      ['ziewniecie-6', 450], // rozluźnienie, oczy jeszcze zamknięte
      ['spoczynek', 0],
    ]);
  }

  // ---------- skok za regał (klatki i czasy autora)
  let jumpReady = false;
  let jumpWanted = false;
  let lastJump = -Infinity;
  let resting = false;

  /** Arkusz skoku w tle, po ożyciu kota; skok możliwy dopiero, gdy obie warstwy są zdekodowane. */
  function loadJump() {
    if (!jumpSrc || !jumpSrcset) return;
    for (const img of [jumpBackground, jumpFrame]) {
      img.srcset = jumpSrcset;
      img.src = jumpSrc;
    }
    Promise.all([jumpBackground.decode(), jumpFrame.decode()])
      .then(() => (jumpReady = true))
      .catch(() => undefined);
  }

  async function jump() {
    jumping = true;
    jumpAborted = false;
    for (const [frame, ms] of JUMP_STEPS) {
      if (!alive || jumpAborted) break;
      showJump(frame);
      await pause(ms);
    }
    jumping = false;
    showJump(null);
    lastJump = clock.now();
  }

  /** Kursor wszedł w pobliże kota: czasem (25%, najwyżej raz na 60 s) skok — po bieżącym ruchu, nigdy w trakcie. */
  function nearCat() {
    if (!alive || !jumpReady || jumping || jumpWanted || clock.paused) return;
    if (clock.now() - lastJump < 60_000 || !chance(0.25)) return;
    jumpWanted = true;
    if (resting) clock.wake();
  }

  const pointer = { x: 0, y: 0, present: false };
  let inZone = false;
  let checkRequested = false;
  const NEAR = 16; // margines wokół obszaru kota (px)
  const check = () => {
    checkRequested = false;
    const rect = root.getBoundingClientRect();
    const inside =
      pointer.present &&
      pointer.x >= rect.left + JUMP.x - NEAR &&
      pointer.x <= rect.left + JUMP.x + JUMP.width + NEAR &&
      pointer.y >= rect.top + JUMP.y - NEAR &&
      pointer.y <= rect.top + JUMP.y + JUMP.height + NEAR;
    if (inside && !inZone) nearCat();
    inZone = inside;
  };
  const schedule = () => {
    if (checkRequested) return;
    checkRequested = true;
    requestAnimationFrame(check);
  };
  addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType !== 'mouse') return; // tylko precyzyjny kursor
      Object.assign(pointer, { x: event.clientX, y: event.clientY, present: true });
      schedule();
    },
    { passive: true },
  );
  document.documentElement.addEventListener('mouseleave', () => {
    pointer.present = false;
    schedule();
  });
  addEventListener('scroll', schedule, { passive: true });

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
    // odstęp po każdym ruchu: nic nie nakłada się ani nie następuje tuż po sobie (także zaległe zdarzenia)
    const breather = () => {
      const after = clock.now() + random(900, 1600);
      for (const action of Object.keys(due) as Action[]) due[action] = Math.max(due[action], after);
    };
    while (alive) {
      if (jumpWanted) {
        jumpWanted = false;
        await jump();
        breather();
        continue;
      }
      const [next, when] = (Object.entries(due) as [Action, number][]).reduce((a, b) => (b[1] < a[1] ? b : a));
      resting = true;
      const woken = await clock.sleep(Math.max(0, when - clock.now()));
      resting = false;
      if (!alive) return;
      if (woken) continue; // przerwane — np. kursor przy kocie
      await actions[next]();
      due[next] = clock.now() + interval[next]();
      breather();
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
    jumpWanted = false;
    clock.wake();
    showJump(null);
  }
  calm.addEventListener('change', () => (calm.matches ? stop() : start()));

  // Warstwy pokazujemy dopiero po wczytaniu arkusza — do tego czasu statyczny regał (wyglądają identycznie).
  Promise.all([shelf, body, head].map((img) => img.decode()))
    .then(() => {
      root.dataset.zywy = '';
      start();
      if ('requestIdleCallback' in window) requestIdleCallback(loadJump, { timeout: 2000 });
      else setTimeout(loadJump, 300);
    })
    .catch(() => scene.remove());
}
