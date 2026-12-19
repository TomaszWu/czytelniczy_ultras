/**
 * Batman — kot autora na regale w zwartym nagłówku podstron — jako żywa postać. Moduł ładuje starter
 * z Header.astro dopiero po wczytaniu strony, od 1024 px i tylko bez prefers-reduced-motion (od razu, gdy kot wraca
 * na stronę w trakcie czynności — niżej); do tego czasu (i zawsze bez JS) widać statyczny regał z oryginału.
 *
 * Warstwy z jednego arkusza (batman-1x/2x.webp, układ w core/batman.ts): regał bez kota, ciało kota i klatka
 * głowy. Chowanie się za regał ma osobny arkusz z gotowymi klatkami autora (batman-skok-1x/2x.webp, pobierany
 * w tle po ożyciu kota, tylko przy precyzyjnym kursorze): tło regału bez obszaru kota i kadr bieżącej klatki.
 * Klatkę wybiera object-position — nic się nie przesuwa i nie zmienia układu strony; obrazy nie są skalowane
 * w CSS (arkusze mają już rozmiar wyświetlania, 1× i 2×).
 *
 * Zachowanie (zawsze jeden ruch naraz): mruganie co 5–15 s (czasem podwójne albo powolne), ruch ucha co 10–30 s,
 * ziewnięcie co 30–90 s.
 * Zaczepiany kursorem myszy (osobne wejścia kursora na kota, PROVOCATION): po pierwszym i drugim „Haps” — unosi zad
 * i dwa razy próbuje złapać kursor (28 klatek autora, 3 s); po trzecim ucieka za regał, trzy razy się wychyla
 * (patrzy; mruga; rusza uchem) i wraca na półkę (50 klatek autora, 16,5 s); po czwartym ziewa i od razu zasypia na ok.
 * minutę (drzemki kursor nie przerywa, budzi się sam); potem licznik od zera. Zasypia też sam po 45–60 s bez interakcji
 * (kursor przy kocie, zaczepki): opuszcza głowę, zamyka oczy i śpi na przednich łapach (7 klatek autora) bez
 * zapętlania, aż kursor się zbliży — wtedy się budzi; samo obudzenie nie jest prowokacją. W czasie snu inne ruchy
 * czekają. Każda animacja raz, dokładnie według manifestu autora; w trakcie kursor niczego nie zmienia, a inne ruchy
 * czekają.
 *
 * Czas płynie zawsze — także w karcie w tle, z regałem poza ekranem i na innych stronach (decyzja autora 2026-12-08).
 * Pamięć w karcie przeglądarki (sessionStorage `ultras:batman`, core/batman.ts: Memory) przechowuje czynność z jej
 * początkiem, serię zaczepek i ostatnią interakcję, więc na kolejnej podstronie, po odświeżeniu i „wstecz” kot kończy
 * czynność od klatki, która wypada teraz (np. jest jeszcze za regałem albo już leży na półce), albo śpi, jeśli zasnął
 * pod nieobecność. Gdy wraca w trakcie czynności, skrypt w nagłówku ukrywa obraz statyczny (`data-batman-czeka` na
 * <html>), aż moduł pokaże właściwą klatkę — inaczej mignąłby leżący kot.
 *
 * Motyw Noir (docs/motywy.md): noc — kot śpi. Obraz statyczny to wtedy śpiący kot (klatka autora `sleep_hold`,
 * z generatora), a kot, którego nikt jeszcze nie obudził, śpi od dawna (bez zasypiania na oczach). Kursor budzi go
 * jak zwykle; potem zasypia sam po 45–60 s. Przełączenie na Noir przy obudzonym kocie = zasypianie (klatki autora),
 * powrót do Klasyki lub Harlequina = obudzenie. Bez myszy (bez klatek snu) w Noir kot leży nieruchomo na obrazie
 * statycznym, a w pozostałych motywach żyje jak dotąd.
 */
import {
  CAT,
  DISPLAY_HEIGHT,
  DISPLAY_WIDTH,
  HEAD,
  JUMP,
  MEMORY_KEY,
  NAP_MS,
  PROVOCATION,
  SLEEP_AFTER_MS,
  YAWN_STEPS,
  actShots,
  freshLife,
  fullCell,
  headCell,
  readMemory,
  settle,
  toMemory,
  usesSheet,
  type Act,
  type Frame,
  type FullCell,
  type Reaction,
  type Shot,
} from '../../core/batman.ts';

const random = (min: number, max: number) => min + Math.random() * (max - min);
const chance = (p: number) => Math.random() < p;

/** Atrybut na <html>, który ustawia skrypt w nagłówku (Header.astro): obraz statyczny ukryty do właściwej klatki. */
const WAIT = 'data-batman-czeka';

/** Motyw Noir (`data-theme` na <html>, core/theme.ts): kot śpi. */
const night = () => document.documentElement.getAttribute('data-theme') === 'night';
/** Sen „od dawna” (początek minutę temu): od razu klatka snu, bez zasypiania — jak na obrazie statycznym w Noir. */
const asleep = (now: number): Act => ({ name: 'sleep', since: now - 60_000 });

interface Wait {
  until: number;
  resolve: (woken: boolean) => void;
  timer: number;
}

/**
 * Zegar kota: czas płynie zawsze (Date.now() — ten sam na każdej stronie, więc pamięć między podstronami liczy się
 * w nim wprost). Czekanie kończy się o czasie albo wcześniej przez wake(); poke() przelicza czekania po powrocie karty
 * z tła (przeglądarka przytrzymuje wtedy zegary).
 */
class Clock {
  private waits = new Set<Wait>();

  now() {
    return Date.now();
  }
  /** Czeka do chwili `until` (ms epoki; Infinity = do wake()); wynik true — przerwane przez wake(). */
  until(until: number) {
    return new Promise<boolean>((resolve) => {
      const wait: Wait = { until, resolve, timer: 0 };
      this.waits.add(wait);
      this.arm(wait);
    });
  }
  sleep(ms: number) {
    return this.until(this.now() + ms);
  }
  wake() {
    for (const wait of [...this.waits]) this.finish(wait, true);
  }
  poke() {
    for (const wait of this.waits) {
      clearTimeout(wait.timer);
      this.arm(wait);
    }
  }
  private arm(wait: Wait) {
    // najwyżej godzina naraz (granica setTimeout), potem sprawdzenie od nowa
    const left = Math.min(Math.max(0, wait.until - this.now()), 3_600_000);
    wait.timer = window.setTimeout(() => (this.now() >= wait.until ? this.finish(wait, false) : this.arm(wait)), left);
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
  if (!src || !srcset) return document.documentElement.removeAttribute(WAIT);
  const jumpSrc = root.dataset.batmanJumpSrc;
  const jumpSrcset = root.dataset.batmanJump;
  /** Arkusz klatek autora (chowanie się, „Haps”, sen) tylko przy precyzyjnym kursorze — bez myszy kota nie da się zaczepić ani obudzić. */
  const sheetAllowed = !!jumpSrc && !!jumpSrcset && matchMedia('(any-pointer: fine)').matches;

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
  const render = (shot: Shot) => ('head' in shot ? show(shot.head) : showJump(shot.cell));
  show('spoczynek');
  root.append(scene);

  // ---------- czas, pamięć, preferencje
  const clock = new Clock();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // Stan kota, który trafia do pamięci (core/batman.ts: Life): seria zaczepek, ostatnia interakcja, czynność w toku
  // (reakcja albo sen — mruganie, uszy i ziewanie z nudów nie).
  let provocations = 0;
  let lastProvocation = 0;
  let lastReaction = 0;
  let lastInteraction = 0;
  let sleepAfter = 0;
  let current: Act | null = null;

  /** Stan z pamięci na „teraz” (z tym, co działo się pod nieobecność); zwraca czynność do dokończenia albo null. */
  function recall(sheet: boolean) {
    let stored = null;
    try {
      stored = readMemory(sessionStorage.getItem(MEMORY_KEY));
    } catch {
      // zablokowana pamięć: kot zaczyna od nowa
    }
    const now = clock.now();
    // w Noir kot, którego nikt jeszcze nie obudził, śpi (tylko z klatkami snu — bez nich zostaje obraz statyczny)
    const fresh = freshLife(now, random(...SLEEP_AFTER_MS));
    if (sheet && night()) fresh.act = asleep(now);
    const life = settle(stored ?? fresh, now, sheet);
    ({ provocations, lastProvocation, lastReaction, lastInteraction, sleepAfter } = life);
    current = life.act;
    return life.act;
  }
  function remember() {
    const life = { act: current, provocations, lastProvocation, lastReaction, lastInteraction, sleepAfter };
    try {
      sessionStorage.setItem(MEMORY_KEY, JSON.stringify(toMemory(life, sheetAllowed)));
    } catch {
      // zablokowana pamięć: na następnej stronie kot zacznie od nowa
    }
  }

  // ---------- ruchy
  let alive = false;
  const heads = (steps: readonly (readonly [Frame, number])[]): Shot[] => steps.map(([frame, ms]) => ({ head: frame, ms }));

  /**
   * Kadry po kolei od chwili `since` (ms epoki). Te, które już minęły, pomija — tak kot wraca na stronę w trakcie
   * czynności i nadrabia czas, gdy przeglądarka przytrzymała zegary karty w tle; ostatni kadr zostaje zawsze. Kadr do
   * odwołania (sen z nudów) trwa, aż kursor obudzi kota. Zwraca false, gdy przerwane (alive = false).
   */
  async function play(shots: readonly Shot[], since = clock.now()) {
    let end = since;
    for (const [i, shot] of shots.entries()) {
      if (!alive) return false;
      end += shot.ms;
      if (end < clock.now() && i < shots.length - 1) continue;
      render(shot);
      while (alive && clock.now() < end && !(shot.ms === Infinity && wakeWanted)) await clock.until(end);
    }
    return alive;
  }

  async function blink() {
    if (chance(0.15)) {
      // powolne mrugnięcie — kocie „lubię cię”
      await play(heads([['mrugniecie-1', 130], ['mrugniecie-2', 650], ['mrugniecie-1', 160], ['spoczynek', 0]]));
      return;
    }
    const once = heads([['mrugniecie-1', 45], ['mrugniecie-2', 75], ['mrugniecie-1', 45], ['spoczynek', 0]]);
    await play(once);
    if (chance(0.2)) {
      await clock.sleep(150);
      await play(once);
    }
  }

  async function flick() {
    const side = chance(0.5) ? 'lewe' : 'prawe';
    const once = heads([[`ucho-${side}-1`, 50], [`ucho-${side}-2`, 110], [`ucho-${side}-1`, 60], ['spoczynek', 0]]);
    await play(once);
    if (chance(0.3)) {
      await clock.sleep(120);
      await play(once);
    }
  }

  /**
   * Ziewnięcie z odchyleniem głowy (2,4 s, czasy autora — YAWN_STEPS): przymrużenie, uniesienie nosa i uchylenie
   * pyszczka, odchylenie głowy z zamkniętymi oczami, pełne ziewnięcie, zamykanie i opuszczanie głowy, rozluźnienie
   * z zamkniętymi oczami i powrót dokładnie do oryginału.
   */
  async function yawn() {
    await play(heads(YAWN_STEPS));
  }

  // ---------- reakcje i sen (klatki i czasy autora)
  let jumpReady = false;
  /** Od kiedy kot może zasnąć (arkusz gotowy) — wcześniejszego zasypiania nikt by nie zobaczył. */
  let jumpReadyAt = Infinity;
  let jumpLoad: Promise<boolean> | null = null;
  let jumpWanted: Reaction | null = null;
  let reacting = false;
  let resting = false;
  let sleeping = false;
  let napping = false;
  let wakeWanted = false;
  /** Przełączenie na Noir przy obudzonym kocie: zaśnie po bieżącym ruchu (gdy klatki snu są gotowe). */
  let sleepWanted = false;

  /**
   * Wszystkie klatki naraz (jeden arkusz) — w tle po ożyciu kota albo od razu, gdy kot wraca na stronę w trakcie
   * czynności; tylko przy precyzyjnym kursorze. Animacja jest możliwa dopiero, gdy obie warstwy są zdekodowane: bez mignięć.
   */
  function loadJump() {
    if (!sheetAllowed) return Promise.resolve(false);
    jumpLoad ??= (() => {
      for (const img of [jumpBackground, jumpFrame]) {
        img.srcset = jumpSrcset!;
        img.src = jumpSrc!;
      }
      return Promise.all([jumpBackground.decode(), jumpFrame.decode()]).then(
        () => {
          jumpReady = true;
          jumpReadyAt = clock.now();
          if (resting) clock.wake(); // życie przelicza plan: może już pora zasnąć
          return true;
        },
        () => false,
      );
    })();
    return jumpLoad;
  }

  /**
   * Czynność od jej początku `act.since` — nowa albo z pamięci (rozpoczęta wcześniej, np. na innej podstronie).
   * Na czas trwania trafia do pamięci. „Haps”, chowanie się i sen to klatki autora według manifestów, raz; drzemka
   * to ziewnięcie, zasypianie, sen przez `act.nap` ms (kursor go nie przerywa) i obudzenie; sen z nudów trwa, aż kursor
   * zbliży się do kota (wakeWanted). Zwraca false, gdy przerwana.
   */
  async function perform(act: Act) {
    current = act;
    sleeping = act.name === 'sleep' || act.name === 'nap';
    napping = act.name === 'nap';
    wakeWanted = false;
    if (sleeping) {
      provocations = 0; // po śnie seria zaczepek od początku
      sleepWanted = false;
    }
    remember();
    return play(actShots(act), act.since);
  }

  /** Reakcja (nowa albo z pamięci); po śnie z nudów obudzenie. Koniec reakcji = ostatnia reakcja i interakcja. */
  async function react(what: Reaction | Act) {
    const act: Act = typeof what !== 'string' ? what : { name: what, since: clock.now(), ...(what === 'nap' ? { nap: random(...NAP_MS) } : {}) };
    reacting = true;
    let done = await perform(act);
    if (done && act.name === 'sleep') done = await perform({ name: 'wake', since: clock.now() });
    reacting = sleeping = napping = wakeWanted = false;
    if (!done) return; // przerwana: pamięć bez zmian (np. strona wróciła z pamięci podręcznej przeglądarki)
    current = null;
    lastReaction = clock.now();
    touched();
    remember();
  }

  /** Ostatnia interakcja z kotem (kursor przy kocie, reakcja) — od niej liczy się czas do zaśnięcia. */
  function touched() {
    lastInteraction = clock.now();
    sleepAfter = random(...SLEEP_AFTER_MS);
  }

  /**
   * Zaczepka: każde osobne wejście kursora na kota to jedna prowokacja (następna dopiero po odsunięciu kursora
   * i ponownym wejściu). Reakcje po kolei według PROVOCATION.reactions: „Haps”, „Haps”, ucieczka za regał, ziewnięcie i drzemka — potem
   * licznik od zera. Seria przepada po 10 s bez prowokacji od końca poprzedniej reakcji (także między podstronami).
   * Reakcja rusza po bieżącym ruchu (np. mrugnięciu), nigdy równolegle z nim. W trakcie reakcji wejścia się nie liczą.
   */
  function provoked() {
    if (sleeping) {
      // śpiący z nudów kot się budzi — to nie jest prowokacja (licznik bez zmian); drzemki kursor nie przerywa
      if (!napping && !wakeWanted) {
        wakeWanted = true;
        clock.wake();
      }
      return;
    }
    if (!alive || !jumpReady || reacting || jumpWanted) return;
    const now = clock.now();
    if (now - lastProvocation < PROVOCATION.gapMs) return;
    if (now - Math.max(lastProvocation, lastReaction) > PROVOCATION.windowMs) provocations = 0;
    lastProvocation = now;
    jumpWanted = PROVOCATION.reactions[provocations]!;
    provocations = (provocations + 1) % PROVOCATION.reactions.length;
    remember();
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
    // stan z pamięci: czynność rozpoczęta wcześniej (np. na innej podstronie) albo sen z nudów pod nieobecność
    const pending = recall(jumpReady);
    remember();
    const now = clock.now();
    const due: Record<Action, number> = { blink: now + interval.blink(), ear: now + interval.ear(), yawn: now + interval.yawn() };
    // odstęp po każdym ruchu: nic nie nakłada się ani nie następuje tuż po sobie (także zaległe zdarzenia)
    const breather = () => {
      const after = clock.now() + random(900, 1600);
      for (const action of Object.keys(due) as Action[]) due[action] = Math.max(due[action], after);
    };
    if (pending) {
      await react(pending);
      breather();
    }
    while (alive) {
      // Noir: zasypia (klatki autora), zaległa zaczepka przepada
      if (sleepWanted && jumpReady) {
        sleepWanted = false;
        jumpWanted = null;
        await react({ name: 'sleep', since: clock.now() });
        breather();
        continue;
      }
      if (jumpWanted) {
        const reaction = jumpWanted;
        jumpWanted = null;
        await react(reaction);
        if (reaction === 'yawn' || reaction === 'nap') due.yawn = clock.now() + interval.yawn(); // bez drugiego ziewnięcia tuż po nim
        breather();
        continue;
      }
      const [next, when] = (Object.entries(due) as [Action, number][]).reduce((a, b) => (b[1] < a[1] ? b : a));
      // zasypianie po sleepAfter bez interakcji — tylko z arkuszem klatek (przy myszy, którą da się kota obudzić)
      const sleepAt = jumpReady ? lastInteraction + sleepAfter : Infinity;
      if (sleepAt <= when) {
        resting = true;
        const woken = await clock.until(sleepAt);
        resting = false;
        if (!alive) return;
        // przerwane albo w międzyczasie była interakcja (kursor nadal przy kocie): nie zasypia
        if (woken || inZone || clock.now() < lastInteraction + sleepAfter) continue;
        // od tamtej chwili, także gdy zegar się spóźnił (karta w tle) — ale nie wcześniej, niż kot mógł zasnąć
        await react({ name: 'sleep', since: Math.max(lastInteraction + sleepAfter, jumpReadyAt) });
        breather();
        continue;
      }
      resting = true;
      const woken = await clock.until(when);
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
  /** Koniec bieżącego życia (pamięć bez zmian). */
  function halt() {
    wanted = false;
    alive = false;
    jumpWanted = null;
    clock.wake();
  }
  /**
   * Kot nieruchomieje: warstwy znikają, widać obraz statyczny bieżącego motywu. Czynność w toku przepada — kot leży
   * w spoczynku, a w Noir (z klatkami snu) śpi, jak na obrazie statycznym.
   */
  function stop() {
    halt();
    showJump(null);
    delete root.dataset.zywy;
    current = night() && sheetAllowed ? asleep(clock.now()) : null;
    remember();
  }
  /** Warstwy gotowe (pierwsze pokazanie za nami) — od tej chwili kot reaguje na zmiany motywu i preferencji. */
  let ready = false;
  /** W Noir bez klatek snu (bez myszy) kot leży nieruchomo na obrazie statycznym (śpi). */
  const still = () => night() && !sheetAllowed;
  /** Warstwy na wierzchu i życie — w tym samym zadaniu, więc pierwsza klatka jest gotowa przed odświeżeniem obrazu. */
  function wakeUp() {
    if (!ready || calm.matches || still()) return;
    root.dataset.zywy = '';
    start();
  }
  calm.addEventListener('change', () => (calm.matches ? stop() : wakeUp()));

  // Zmiana motywu (przełącznik, inna karta): do Noir — zasypia albo (bez myszy) nieruchomieje; z Noir — budzi się.
  let wasNight = night();
  new MutationObserver(() => {
    const dark = night();
    if (dark === wasNight) return;
    wasNight = dark;
    if (!ready || calm.matches) return;
    if (!sheetAllowed) return dark ? stop() : wakeUp();
    if (dark) {
      if (sleeping) return;
      sleepWanted = true;
      void loadJump();
      if (resting) clock.wake();
    } else {
      sleepWanted = false;
      // jak przy kursorze: śpiący kot się budzi; drzemki po zaczepkach nic nie przerywa
      if (sleeping && !napping && !wakeWanted) {
        wakeWanted = true;
        clock.wake();
      }
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // Czas płynie także w karcie w tle; po powrocie karty kot od razu nadrabia (przeglądarka przytrzymuje wtedy zegary).
  document.addEventListener('visibilitychange', () => (document.hidden ? remember() : clock.poke()));
  // Przed wyjściem ze strony stan trafia do pamięci. Strona przywrócona z pamięci podręcznej przeglądarki („wstecz”):
  // w międzyczasie kot mógł żyć na innej podstronie — życie od nowa, ze stanu w pamięci.
  addEventListener('pagehide', remember);
  addEventListener('pageshow', (event) => {
    if (!event.persisted || !wanted) return;
    halt();
    start();
  });

  // Warstwy pokazujemy dopiero po wczytaniu arkusza — do tego czasu statyczny regał (wyglądają identycznie). Gdy kot
  // wraca w trakcie czynności z klatek autora, także po wczytaniu ich arkusza: od razu z klatką, która wypada teraz
  // (życie rusza w tym samym zadaniu, przed odświeżeniem obrazu).
  const pending = recall(sheetAllowed);
  remember();
  const early = pending && usesSheet(pending) ? loadJump() : null;
  Promise.all([Promise.all([shelf, body, head].map((img) => img.decode())), early])
    .then(() => {
      ready = true;
      wasNight = night();
      wakeUp();
      document.documentElement.removeAttribute(WAIT);
      if (early) return;
      if ('requestIdleCallback' in window) requestIdleCallback(loadJump, { timeout: 2000 });
      else setTimeout(loadJump, 300);
    })
    .catch(() => {
      scene.remove();
      document.documentElement.removeAttribute(WAIT);
    });
}
