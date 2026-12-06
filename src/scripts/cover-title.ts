/**
 * Losowa lektura na okładce książki, którą trzyma Ultras (nagłówek). Moduł ładuje starter z Header.astro
 * dopiero od 1024 px — na telefonie nic się nie pobiera.
 *
 * - Lista (okladki.json) zawiera tylko opublikowane lektury, których tytuł mieści się na okładce;
 *   napisy to gotowe bitmapy z builda (src/pages/okladki/[slug].png.ts).
 * - Nowa lektura tylko po odświeżeniu strony albo wejściu na nią od nowa (adres wpisany, zakładka, link z innej
 *   witryny, nowa karta) — przy przechodzeniu między podstronami bloga linkami i wstecz/dalej zostaje ta sama
 *   (decyzja autora 2026-12-06). sessionStorage pamięta pokazaną lekturę: ją zostawiamy przy przejściu, a przy
 *   losowaniu pomijamy, żeby nie wypadła dwa razy z rzędu.
 * - Strona główna: okładka jest linkiem do lektury z podpowiedzią (tytuł, autor) po najechaniu i przy fokusie.
 *   Pozostałe strony: ten sam napis drobno i przygaszony, bez linku.
 */
export interface CoverBook {
  slug: string;
  title: string;
  author: string;
  url: string;
  image: string;
}

const KEY = 'ultras:okladka';

function remembered(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function remember(slug: string) {
  try {
    sessionStorage.setItem(KEY, slug);
  } catch {
    // tryb prywatny / zablokowana pamięć — wtedy powtórka bywa możliwa (ok. 1%)
  }
}

/** Losowa lektura, inna niż poprzednio pokazana (o ile jest z czego wybierać). */
export function pick(list: CoverBook[], previous: string | null, random = Math.random): CoverBook | undefined {
  const pool = list.length > 1 ? list.filter((book) => book.slug !== previous) : list;
  return pool[Math.floor(random() * pool.length)];
}

/** Czy to przejście w obrębie bloga (link z naszej strony albo wstecz/dalej), a nie odświeżenie lub wejście od nowa. */
export function isInternalNavigation(type: string | undefined, referrer: string, origin: string): boolean {
  if (type === 'back_forward') return true;
  if (type !== 'navigate' || !referrer) return false;
  try {
    return new URL(referrer).origin === origin;
  } catch {
    return false;
  }
}

export async function attach(root: HTMLElement): Promise<void> {
  const response = await fetch(root.dataset.coverSource!);
  if (!response.ok) return;
  const list = (await response.json()) as CoverBook[];
  const previous = remembered();
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const kept = isInternalNavigation(navigation?.type, document.referrer, location.origin) ? list.find((b) => b.slug === previous) : undefined;
  const book = kept ?? pick(list, previous);
  if (!book) return;
  remember(book.slug);

  for (const cover of root.querySelectorAll<HTMLElement>('[data-cover]')) {
    const image = cover.querySelector('img')!;
    if (cover instanceof HTMLAnchorElement) {
      cover.href = book.url;
      cover.setAttribute('aria-label', `Losowa lektura: ${book.title}${book.author ? ` — ${book.author}` : ''}`);
      cover.querySelector('[data-cover-title]')!.textContent = book.title;
      cover.querySelector('[data-cover-author]')!.textContent = book.author;
    }
    image.addEventListener('load', () => (cover.hidden = false), { once: true });
    image.src = book.image;
  }
}
