/**
 * Filtr „Wydawnictwa” w katalogu lektur (Catalog.astro + PublisherFilter.astro).
 * Stan w adresie: ?wydawnictwo=<klucz> (pushState — działa udostępnianie, odświeżenie, wstecz/dalej).
 * Karty wszystkich książek przychodzą jako gotowy HTML (lektury/karty/) dopiero przy pierwszym użyciu filtra;
 * bez filtra strona pokazuje swoje własne karty i paginację, jak bez JS.
 */
import { slugify } from '../../core/slug.ts';

const catalog = document.querySelector<HTMLElement>('[data-catalog]');
// Rozwijak siedzi w kafelku „wydawnictw” paska statystyk (Stats.astro), linijka aktywnego filtra — w katalogu.
const root = document.querySelector<HTMLElement>('[data-pfilter]');
const grid = catalog?.querySelector<HTMLUListElement>('[data-grid]');

if (catalog && root && grid) {
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const param = root.dataset.param!;
  const toggle = $<HTMLButtonElement>('[data-pfilter-toggle]');
  const panel = $('[data-pfilter-panel]');
  const search = $<HTMLInputElement>('[data-pfilter-search]');
  const none = $('[data-pfilter-none]');
  const list = $('[data-pfilter-list]');
  const active = catalog.querySelector<HTMLElement>('[data-pfilter-active]')!;
  const inBar = <T extends HTMLElement = HTMLElement>(selector: string) => active.querySelector<T>(selector)!;
  const options = [...root.querySelectorAll<HTMLLIElement>('[role="option"]')];
  const pagination = catalog.querySelector<HTMLElement>('[data-catalog-pagination]');
  const empty = catalog.querySelector<HTMLElement>('[data-pfilter-empty]');
  const sortLinks = [...catalog.querySelectorAll<HTMLAnchorElement>('.sort a')];
  const own = [...grid.children];
  const oldest = catalog.dataset.order === 'oldest';
  let cards: Promise<HTMLLIElement[]> | undefined;
  let current = '';
  let cursor: HTMLLIElement | undefined;
  let run = 0;

  const option = (key: string) => options.find((o) => o.dataset.value === key);
  const visible = () => options.filter((o) => !o.hidden);

  // ---------- rozwijak ----------

  function setCursor(next: HTMLLIElement | undefined, scroll = true) {
    cursor?.classList.remove('is-cursor');
    cursor = next;
    if (!next) return search.removeAttribute('aria-activedescendant');
    next.classList.add('is-cursor');
    search.setAttribute('aria-activedescendant', next.id);
    if (scroll) reveal(next);
  }

  /** Przewija tylko listę, nigdy stronę (scrollIntoView ruszyłby też okno). */
  function reveal(item: HTMLElement) {
    const top = item.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + item.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + item.offsetHeight - list.clientHeight;
  }

  function open() {
    if (!panel.hidden) return;
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    root!.classList.add('is-open');
    search.value = '';
    narrow();
    setCursor(option(current));
    // Na telefonie bez automatycznej klawiatury — lista jest od razu widoczna, pole czeka na dotknięcie.
    if (matchMedia('(pointer: fine)').matches) search.focus();
    else reveal(cursor ?? options[0]!);
  }

  function close(focusToggle = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    root!.classList.remove('is-open');
    setCursor(undefined);
    if (focusToggle) toggle.focus();
  }

  /** Wyszukiwanie bez wielkości liter i polskich znaków („swiat” znajduje „Świat Książki”). */
  function narrow() {
    const term = slugify(search.value);
    for (const o of options) o.hidden = Boolean(term) && (!o.dataset.value || !slugify(o.dataset.name!).includes(term));
    none.hidden = visible().length > 0;
    if (cursor?.hidden) setCursor(visible()[0]);
  }

  function move(step: number | 'first' | 'last') {
    const shown = visible();
    if (!shown.length) return;
    const at = cursor ? shown.indexOf(cursor) : -1;
    const next = step === 'first' ? 0 : step === 'last' ? shown.length - 1 : Math.min(shown.length - 1, Math.max(0, at + step));
    setCursor(shown[next]);
  }

  toggle.addEventListener('click', () => (panel.hidden ? open() : close()));
  toggle.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      open();
    }
  });
  search.addEventListener('input', () => {
    narrow();
    if (search.value) setCursor(visible()[0]);
  });
  search.addEventListener('keydown', (event) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => move(1),
      ArrowUp: () => move(-1),
      PageDown: () => move(8),
      PageUp: () => move(-8),
      Enter: () => cursor && pick(cursor.dataset.value!),
      Escape: () => close(true),
    };
    if (!search.value) Object.assign(keys, { Home: () => move('first'), End: () => move('last') });
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });
  for (const o of options) {
    o.addEventListener('click', () => pick(o.dataset.value!));
    o.addEventListener('pointermove', () => cursor !== o && setCursor(o, false));
  }
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.preventDefault();
      close(true);
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!root.contains(event.target as Node)) close();
  });
  // Kliknięcie w listę nie zabiera fokusu z pola wyszukiwania (inaczej przejąłby go <main tabindex="-1">).
  panel.addEventListener('mousedown', (event) => {
    if (event.target !== search) event.preventDefault();
  });
  root.addEventListener('focusout', (event) => {
    const next = event.relatedTarget as Node | null;
    if (next && !root.contains(next) && !next.contains(root)) close();
  });
  inBar('[data-pfilter-clear]').addEventListener('click', () => {
    pick('');
    toggle.focus({ preventScroll: true });
  });

  // ---------- filtrowanie ----------

  const load = () =>
    (cards ??= fetch(catalog.dataset.src!)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.text();
      })
      .then((html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const items = [...doc.querySelectorAll<HTMLLIElement>('[data-karty] > li')];
        return oldest ? items.reverse() : items;
      }));

  function pick(key: string) {
    close(document.activeElement === search);
    if (key === current) return;
    const url = new URL(location.href);
    if (key) url.searchParams.set(param, key);
    else url.searchParams.delete(param);
    history.pushState(null, '', url);
    void apply(key);
    // Na telefonie lista kart zaczyna się pod paskiem statystyk — pokaż ją po wyborze.
    if (catalog!.getBoundingClientRect().top > innerHeight * 0.6) {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      catalog!.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }
  }

  function linkSort(key: string) {
    for (const a of sortLinks) {
      const url = new URL(a.href);
      if (key) url.searchParams.set(param, key);
      else url.searchParams.delete(param);
      a.href = url.pathname + url.search;
    }
  }

  async function apply(key: string) {
    const id = ++run;
    const chosen = key ? option(key) : undefined;
    if (key && !chosen) {
      // Nieznane wydawnictwo w adresie (np. stary link) — pokazujemy wszystko i usuwamy parametr.
      const url = new URL(location.href);
      url.searchParams.delete(param);
      history.replaceState(null, '', url);
      key = '';
    }
    current = key;
    for (const o of options) o.setAttribute('aria-selected', String(o === (chosen ?? options[0])));
    root!.classList.toggle('is-active', Boolean(chosen));
    linkSort(key);

    if (!chosen) {
      active.hidden = true;
      grid!.replaceChildren(...own);
      if (pagination) pagination.hidden = false;
      if (empty) empty.hidden = true;
      document.documentElement.removeAttribute('data-pfilter-czeka');
      return;
    }

    inBar('[data-pfilter-name]').textContent = chosen.dataset.name!;
    inBar('[data-pfilter-count]').textContent = chosen.dataset.summary!;
    active.hidden = false;
    grid!.style.minHeight = `${grid!.offsetHeight}px`;
    grid!.setAttribute('aria-busy', 'true');
    let all: HTMLLIElement[];
    try {
      all = await load();
    } catch {
      cards = undefined;
      if (id !== run) return;
      inBar('[data-pfilter-count]').textContent = 'nie udało się wczytać listy — odśwież stronę';
      grid!.removeAttribute('aria-busy');
      grid!.style.minHeight = '';
      document.documentElement.removeAttribute('data-pfilter-czeka');
      return;
    }
    if (id !== run) return;
    const matching = all.filter((li) => li.dataset.wydawnictwa!.split(' ').includes(key));
    grid!.replaceChildren(...matching.map((li) => document.importNode(li, true)));
    if (pagination) pagination.hidden = true;
    if (empty) empty.hidden = matching.length > 0;
    grid!.removeAttribute('aria-busy');
    grid!.style.minHeight = '';
    document.documentElement.removeAttribute('data-pfilter-czeka');
  }

  addEventListener('popstate', () => void apply(new URLSearchParams(location.search).get(param) ?? ''));
  const initial = new URLSearchParams(location.search).get(param);
  if (initial) void apply(initial);
}
