/**
 * Batman — kot autora na regale w zwartym nagłówku podstron — jako żywa postać. Moduł ładuje starter
 * z Header.astro dopiero po wczytaniu strony, od 1024 px i tylko bez prefers-reduced-motion; do tego czasu
 * (i zawsze bez JS) widać statyczny regał z oryginału.
 *
 * Warstwy z jednego arkusza (batman-1x/2x.webp, układ w core/batman.ts): regał bez kota, ciało kota i klatka
 * głowy. Chowanie się za regał ma osobny arkusz z gotowymi klatkami autora (batman-skok-1x/2x.webp, pobierany
 * w tle po ożyciu kota, tylko przy precyzyjnym kursorze): tło regału bez obszaru kota i kadr bieżącej klatki.
 * Klatkę wybiera object-position — nic się nie przesuwa i nie zmienia układu strony; obrazy nie są skalowane
 * w CSS (arkusze mają już rozmiar wyświetlania, 1× i 2×).
 *
 * Zachowanie (zawsze jeden ruch naraz; czas płynie tylko, gdy karta jest aktywna, a regał widoczny):
 * mruganie co 5–15 s (czasem podwójne albo powolne), ruch ucha co 10–30 s, ziewnięcie co 30–90 s.
 * Zaczepiany kursorem myszy (osobne wejścia kursora na kota, PROVOCATION): po pierwszym i drugim „Haps” — unosi zad
 * i dwa razy próbuje złapać kursor (28 klatek autora, 3 s); po trzecim ucieka za regał, trzy razy się wychyla
 * (patrzy; mruga; rusza uchem) i wraca na półkę (50 klatek autora, 16,5 s); po czwartym ziewa i od razu zasypia na ok.
 * minutę (drzemki kursor nie przerywa, budzi się sam); potem licznik od zera. Zasypia też sam po 45–60 s bez interakcji (kursor przy kocie, zaczepki): opuszcza głowę,
 * zamyka oczy i śpi na przednich łapach (7 klatek autora) bez zapętlania, aż kursor się zbliży — wtedy się budzi;
 * samo obudzenie nie jest prowokacją. W czasie snu inne ruchy czekają. Każda animacja raz, dokładnie według manifestu autora; w trakcie kursor niczego nie zmienia, a inne ruchy
 * czekają. Karta w tle albo nagłówek poza ekranem w trakcie: od razu oryginał.
 */
import {
  CAT,
  DISPLAY_HEIGHT,
  DISPLAY_WIDTH,
  HAPS_STEPS,
  HEAD,
  JUMP,
  JUMP_STEPS,
  PROVOCATION,
  NAP_MS,
  SLEEP_AFTER_MS,
  SLEEP_HOLD,
  SLEEP_STEPS,
  WAKE_STEPS,
  fullCell,
  hapsCell,
  headCell,
  isHapsRest,
  isJumpRest,
  isSleepRest,
  jumpCell,
  sleepCell,
  type Reaction,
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
  // chowanie się: tło regału bez obszaru kota i kadr bieżącej klatki; arkusz dociąga się później (loadJump)
  const jumpBackground = layer('skok-tlo', { x: 0, y: 0, width: DISPLAY_WIDTH, height: DISPLAY_HEIGHT }, false);
  const jumpFrame = layer('skok', JUMP, false);
  jumpBackground.style.objectPosition = '0px 0px';
  jumpBackground.hidden = jumpFrame.hidden = true;
  scene.append(shelf, body, head, jumpBackground, jumpFrame);

  function show(frame: Frame) {
    const { x, y } = headCell(frame);
    head.style.objectPosition = `${-x}px ${-y}px`;
  }
  /** Komórka klatki autora w arkuszu albo null — z powrotem zwykłe warstwy w spoczynku (oryginał). */
  function showJump(cell: { x: number; y: number } | null) {
    const jumping = cell !== null;
    if (jumping) {
      jumpFrame.style.objectPosition = `${-cell.x}px ${-cell.y}px`;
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
      // chowanie się przerwane (karta w tle, nagłówek poza ekranem): od razu oryginał, bez czekania na powrót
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

  // ---------- „Haps” i chowanie się za regał (klatki i czasy autora)
  let jumpReady = false;
  let jumpWanted: Reaction | null = null;
  let reacting = false;
  let lastReaction = -Infinity;
  let resting = false;

  /**
   * Wszystkie klatki naraz (jeden arkusz) w tle, po ożyciu kota — tylko przy precyzyjnym kursorze, bo bez myszy
   * kota nie da się zaczepić. Animacja jest możliwa dopiero, gdy obie warstwy są zdekodowane: bez mignięć.
   */
  function loadJump() {
    if (!jumpSrc || !jumpSrcset || !matchMedia('(any-pointer: fine)').matches) return;
    for (const img of [jumpBackground, jumpFrame]) {
      img.srcset = jumpSrcset;
      img.src = jumpSrc;
    }
    Promise.all([jumpBackground.decode(), jumpFrame.decode()])
      .then(() => (jumpReady = true))
      .catch(() => undefined);
  }

  /**
   * Cała sekwencja raz, krok po kroku według manifestu autora; kończy się oryginałem (z `hold` — ostatnią klatką).
   * Zwraca false, gdy przerwana (karta w tle, nagłówek poza ekranem, ograniczony ruch) — wtedy zawsze oryginał.
   */
  async function playSheet(
    steps: readonly { frame: number; ms: number }[],
    cell: (frame: number) => { x: number; y: number },
    isRest: (frame: number) => boolean,
    hold = false,
  ) {
    jumping = true;
    jumpAborted = false;
    for (const { frame, ms } of steps) {
      if (!alive || jumpAborted) break;
      showJump(isRest(frame) ? null : cell(frame));
      await pause(ms);
    }
    jumping = false;
    const done = alive && !jumpAborted;
    if (!hold || !done) showJump(null);
    return done;
  }
  /** „Haps”: unosi zad, dwa razy próbuje złapać kursor i wraca do leżenia (28 klatek autora). */
  const haps = () => playSheet(HAPS_STEPS, hapsCell, isHapsRest);
  /** Ucieczka za regał z trzema wychyleniami i powrotem na półkę (50 klatek autora). */
  const hide = () => playSheet(JUMP_STEPS, jumpCell, isJumpRest);

  /**
   * Zasypianie (7 klatek autora): `sleep` raz, potem kot śpi na klatce SLEEP_HOLD — bez zapętlania i bez innych ruchów.
   * Sen z nudów: aż kursor zbliży się do kota (wakeWanted); kursor, który wszedł na kota w trakcie zasypiania, budzi go
   * zaraz po zaśnięciu. Drzemka (`napMs`, koniec serii zaczepek): śpi tyle czasu aktywnego, kursor go nie budzi, budzi
   * się sam. Potem `wake` i oryginał. Karta w tle w czasie snu: śpi dalej (zegar stoi).
   */
  let sleeping = false;
  let napping = false;
  let wakeWanted = false;
  async function sleep(napMs?: number) {
    sleeping = true;
    napping = napMs !== undefined;
    wakeWanted = false;
    provocations = 0; // po śnie seria zaczepek od początku
    if (await playSheet(SLEEP_STEPS, sleepCell, isSleepRest, true)) {
      showJump(sleepCell(SLEEP_HOLD));
      if (napMs !== undefined) {
        const end = clock.now() + napMs;
        while (alive && clock.now() < end) await clock.sleep(end - clock.now());
      } else {
        while (alive && !wakeWanted) await clock.sleep(3_600_000);
      }
      if (alive) await playSheet(WAKE_STEPS, sleepCell, isSleepRest);
    }
    showJump(null);
    sleeping = napping = wakeWanted = false;
  }
  /** Koniec serii zaczepek: ziewa na kursor i od razu zasypia na ok. minutę. */
  async function nap() {
    await yawn();
    if (alive) await sleep(random(...NAP_MS));
  }

  const reactions: Record<Reaction, () => Promise<unknown>> = { haps, hide, yawn: () => yawn(), sleep: () => sleep(), nap };
  async function react(reaction: Reaction) {
    reacting = true;
    await reactions[reaction]();
    reacting = false;
    lastReaction = clock.now();
    touched();
  }

  /** Ostatnia interakcja z kotem (kursor przy kocie, reakcja) — od niej liczy się czas do zaśnięcia. */
  let lastInteraction = 0;
  let sleepAfter = random(...SLEEP_AFTER_MS);
  function touched() {
    lastInteraction = clock.now();
    sleepAfter = random(...SLEEP_AFTER_MS);
  }

  /**
   * Zaczepka: każde osobne wejście kursora na kota to jedna prowokacja (następna dopiero po odsunięciu kursora
   * i ponownym wejściu). Reakcje po kolei według PROVOCATION.reactions: „Haps”, „Haps”, ucieczka za regał, ziewnięcie i drzemka — potem
   * licznik od zera. Seria przepada po 10 s bez prowokacji od końca poprzedniej reakcji. Reakcja rusza po bieżącym
   * ruchu (np. mrugnięciu), nigdy równolegle z nim. W trakcie reakcji i w karcie w tle wejścia się nie liczą.
   */
  let provocations = 0;
  let lastProvocation = -Infinity;
  function provoked() {
    if (sleeping) {
      // śpiący z nudów kot się budzi — to nie jest prowokacja (licznik bez zmian); drzemki kursor nie przerywa
      if (!napping && !wakeWanted && !clock.paused) {
        wakeWanted = true;
        clock.wake();
      }
      return;
    }
    if (!alive || !jumpReady || reacting || jumpWanted || clock.paused) return;
    const now = clock.now();
    if (now - lastProvocation < PROVOCATION.gapMs) return;
    if (now - Math.max(lastProvocation, lastReaction) > PROVOCATION.windowMs) provocations = 0;
    lastProvocation = now;
    jumpWanted = PROVOCATION.reactions[provocations]!;
    provocations = (provocations + 1) % PROVOCATION.reactions.length;
    if (resting) clock.wake();
  }

  const pointer = { x: 0, y: 0, present: false };
  let inZone = false;
  let checkRequested = false;
  const check = () => {
    checkRequested = false;
    const rect = root.getBoundingClientRect();
    const { near } = PROVOCATION;
    const inside =
      pointer.present &&
      pointer.x >= rect.left + CAT.x - near &&
      pointer.x <= rect.left + CAT.x + CAT.width + near &&
      pointer.y >= rect.top + CAT.y - near &&
      pointer.y <= rect.top + CAT.y + CAT.height + near;
    if (inside && !inZone) provoked();
    if (inside && !sleeping) touched();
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
    yawn: () => random(30_000, 90_000),
  };

  async function life() {
    const now = clock.now();
    touched();
    const due: Record<Action, number> = { blink: now + interval.blink(), ear: now + interval.ear(), yawn: now + interval.yawn() };
    // odstęp po każdym ruchu: nic nie nakłada się ani nie następuje tuż po sobie (także zaległe zdarzenia)
    const breather = () => {
      const after = clock.now() + random(900, 1600);
      for (const action of Object.keys(due) as Action[]) due[action] = Math.max(due[action], after);
    };
    while (alive) {
      if (jumpWanted) {
        const reaction = jumpWanted;
        jumpWanted = null;
        await react(reaction);
        if (reaction === 'yawn' || reaction === 'nap') due.yawn = clock.now() + interval.yawn(); // bez drugiego ziewnięcia tuż po nim
        breather();
        continue;
      }
      const [next, when] = (Object.entries(due) as [Action, number][]).reduce((a, b) => (b[1] < a[1] ? b : a));
      // zasypianie po SLEEP_AFTER_MS bez interakcji — tylko z arkuszem klatek (przy myszy, którą da się kota obudzić)
      const sleepAt = jumpReady ? lastInteraction + sleepAfter : Infinity;
      if (sleepAt <= when) {
        resting = true;
        const woken = await clock.sleep(Math.max(0, sleepAt - clock.now()));
        resting = false;
        if (!alive) return;
        // przerwane albo w międzyczasie była interakcja (kursor nadal przy kocie): nie zasypia
        if (woken || inZone || clock.now() < lastInteraction + sleepAfter) continue;
        await react('sleep');
        breather();
        continue;
      }
      resting = true;
      const woken = await clock.sleep(Math.max(0, when - clock.now()));
      resting = false;
      if (!alive) return;
      if (woken) continue; // przerwane — np. zaczepka kursorem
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
    jumpWanted = null;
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
