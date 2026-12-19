/**
 * Przełącznik motywów (ThemeSwitch.astro, docs/motywy.md). Zmiana bez przeładowania i bez przesunięć: wszystkie
 * warianty grafik mają te same wymiary, więc zmienia się tylko `data-theme` na <html> (barwy w global.css, warianty
 * grafik z `data-motyw`). Grafiki wybranego motywu są pobierane i dekodowane przed przełączeniem (najdłużej 0,6 s),
 * żeby nic nie zostało na chwilę puste; przy pierwszym najechaniu albo fokusie przełącznika — w tle wszystkie.
 * Wybór trafia do localStorage `cu.theme.v1` (core/theme.ts); przy zablokowanej pamięci działa w bieżącym widoku.
 * Motyw zmieniony w innej karcie albo na innej stronie (powrót „wstecz” z pamięci podręcznej) — od razu i tutaj.
 *
 * Tryb zwarty (mniej niż 132 px w pasku, wybiera CSS): przycisk otwiera pionowy panel; wybór kursorem albo dotykiem,
 * Enter, spacja, Escape, kliknięcie poza panelem i wyjście fokusu zamykają go (Escape i wybór oddają fokus przyciskowi).
 */
import { THEME_KEY, VARIANT_SRC, VARIANT_SRCSET, isTheme, readTheme, themeOf, type ThemeId } from '../../core/theme.ts';

const html = document.documentElement;
export const currentTheme = (): ThemeId => readTheme(html.getAttribute('data-theme'));

/** Obrazy wariantów motywu (element z `data-motyw` albo obrazy w nim, np. <picture>). */
function images(theme: ThemeId | null) {
  return [...document.querySelectorAll<HTMLElement>('[data-motyw]')]
    .filter((el) => theme === null || el.dataset.motyw!.split(/\s+/).includes(theme))
    .flatMap((el) => (el instanceof HTMLImageElement ? [el] : [...el.querySelectorAll('img')]));
}

/** Adresy wariantów motywu (albo wszystkich, null) na właściwe atrybuty — core/theme.ts: themeImagesScript. */
function promote(theme: ThemeId | null) {
  for (const el of document.querySelectorAll(`[${VARIANT_SRC}], [${VARIANT_SRCSET}]`)) {
    const themes = el.closest<HTMLElement>('[data-motyw]')?.dataset.motyw?.split(/\s+/) ?? [];
    if (theme !== null && !themes.includes(theme)) continue;
    const srcset = el.getAttribute(VARIANT_SRCSET);
    const src = el.getAttribute(VARIANT_SRC);
    if (srcset !== null) el.setAttribute('srcset', srcset);
    if (src !== null) el.setAttribute('src', src);
    el.removeAttribute(VARIANT_SRCSET);
    el.removeAttribute(VARIANT_SRC);
  }
}

/** Pobranie (z pominięciem `loading="lazy"`) i dekodowanie grafik motywu; najdłużej `ms`. */
function ready(theme: ThemeId | null, ms = 600) {
  const list = images(theme);
  for (const img of list) img.loading = 'eager';
  promote(theme);
  const decoded = Promise.allSettled(list.map((img) => img.decode()));
  return Promise.race([decoded, new Promise((resolve) => setTimeout(resolve, ms))]);
}

function apply(theme: ThemeId) {
  if (html.getAttribute('data-theme') !== theme) html.setAttribute('data-theme', theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeOf(theme).color);
}

function save(theme: ThemeId) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // pamięć zablokowana: motyw tylko w bieżącym widoku
  }
}

function stored(): ThemeId | null {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null;
  }
}

export function attach(root: HTMLElement) {
  if (root.dataset.ready !== undefined) return;
  root.dataset.ready = '';
  const button = root.querySelector<HTMLButtonElement>('.cu-open')!;
  const panel = root.querySelector<HTMLFieldSetElement>('.cu-options')!;
  const radios = [...panel.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
  const compact = () => getComputedStyle(button).display !== 'none';
  const isOpen = () => root.classList.contains('is-open');

  /** Zaznaczenie i opis przycisku zgodnie z motywem strony. */
  function sync() {
    const theme = currentTheme();
    for (const radio of radios) radio.checked = radio.value === theme;
    button.setAttribute('aria-label', `Motyw strony: ${themeOf(theme).name}. Zmień motyw`);
  }
  sync();

  let choice = 0;
  async function choose(theme: ThemeId) {
    const mine = ++choice;
    save(theme);
    await ready(theme);
    if (mine !== choice) return; // w międzyczasie inny wybór
    apply(theme);
    sync();
  }

  function open() {
    root.classList.add('is-open');
    button.setAttribute('aria-expanded', 'true');
    (radios.find((radio) => radio.checked) ?? radios[0])!.focus();
  }
  function close(returnFocus: boolean) {
    if (!isOpen()) return;
    root.classList.remove('is-open');
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) button.focus();
  }

  button.addEventListener('click', () => (isOpen() ? close(true) : open()));
  panel.addEventListener('change', (event) => {
    const value = (event.target as HTMLInputElement).value;
    if (isTheme(value)) void choose(value);
  });
  // Wybór kursorem albo dotykiem zamyka panel (strzałki z klawiatury — nie: można przejrzeć motywy po kolei).
  panel.addEventListener('click', (event) => {
    if (compact() && event.detail > 0 && (event.target as Element).closest('label')) setTimeout(() => close(true));
  });
  root.addEventListener('keydown', (event) => {
    if (!compact() || !isOpen()) return;
    if (event.key === 'Escape' || ((event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLInputElement)) {
      event.preventDefault();
      close(true);
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (isOpen() && !root.contains(event.target as Node)) close(false);
  });
  // Dotknięcie albo klik w nazwę motywu nie zabiera fokusu z panelu (etykieta nie jest fokusowalna, a utrata fokusu
  // zamknęłaby panel przed wyborem); fokus poza panelem (np. Tab dalej) zamyka.
  panel.addEventListener('mousedown', (event) => {
    if (compact() && (event.target as Element).closest('label')) event.preventDefault();
  });
  root.addEventListener('focusout', (event) => {
    if (isOpen() && !root.contains(event.relatedTarget as Node | null)) close(false);
  });
  // Zmiana miejsca w pasku (obrót telefonu, okno): w trybie pełnym panelu nie ma.
  new ResizeObserver(() => {
    if (isOpen() && !compact()) close(false);
  }).observe(root.parentElement ?? root);

  // Zamiar zmiany motywu: grafiki pozostałych motywów w tle, żeby przełączenie było natychmiastowe.
  const warm = () => void ready(null, 0);
  root.addEventListener('pointerenter', warm, { once: true });
  root.addEventListener('focusin', warm, { once: true });

  // Motyw zmieniony gdzie indziej: w innej karcie albo — po powrocie z pamięci podręcznej przeglądarki — na innej stronie.
  const follow = (theme: ThemeId | null) => {
    if (!theme || theme === currentTheme()) return;
    void ready(theme).then(() => {
      apply(theme);
      sync();
    });
  };
  addEventListener('storage', (event) => {
    if (event.key === THEME_KEY) follow(isTheme(event.newValue) ? event.newValue : null);
  });
  addEventListener('pageshow', (event) => {
    if (event.persisted) follow(stored());
  });
}
