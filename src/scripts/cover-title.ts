/**
 * Losowa lektura na okładce książki, którą trzyma Ultras (nagłówek). Moduł ładuje starter z Header.astro
 * dopiero od 1024 px — na telefonie nic się nie pobiera.
 *
 * - Lista (okladki.json) zawiera tylko opublikowane lektury, których tytuł mieści się na okładce;
 *   napisy to gotowe bitmapy z builda (src/pages/okladki/[slug].png.ts).
 * - Losowanie przy każdym wczytaniu strony (decyzja autora); sessionStorage pamięta tylko poprzednio pokazaną
 *   lekturę, żeby nie wypadła dwa razy z rzędu.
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

export async function attach(root: HTMLElement): Promise<void> {
  const response = await fetch(root.dataset.coverSource!);
  if (!response.ok) return;
  const book = pick((await response.json()) as CoverBook[], remembered());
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
