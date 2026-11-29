import { count, FORMS } from '../../core/plural.ts';

interface Result {
  url: string;
  excerpt: string;
  meta: { title?: string; author?: string; image?: string };
}

const root = document.querySelector<HTMLElement>('[data-search]')!;
const form = root.querySelector('form')!;
const input = root.querySelector('input')!;
const status = root.querySelector<HTMLElement>('.search__status')!;
const list = root.querySelector('ol')!;
const more = root.querySelector<HTMLButtonElement>('.search__more')!;
const STEP = 10;

let engine: Promise<any> | undefined;
let pending: { data(): Promise<Result> }[] = [];
let run = 0;

const load = () => (engine ??= import(/* @vite-ignore */ root.dataset.bundle!));

function render(result: Result) {
  const li = document.createElement('li');
  const link = document.createElement('a');
  link.href = result.url;
  if (result.meta.image) {
    const img = document.createElement('img');
    img.src = result.meta.image;
    img.alt = '';
    img.loading = 'lazy';
    link.append(img);
  }
  const text = document.createElement('span');
  const title = document.createElement('strong');
  title.textContent = result.meta.title ?? result.url;
  const author = document.createElement('em');
  author.textContent = result.meta.author ?? '';
  const excerpt = document.createElement('span');
  // Pagefind zwraca bezpieczny fragment HTML (tylko znaczniki <mark>).
  excerpt.innerHTML = result.excerpt;
  text.append(title, author, excerpt);
  link.append(text);
  li.append(link);
  return li;
}

async function showMore(id: number) {
  const batch = await Promise.all(pending.splice(0, STEP).map((r) => r.data()));
  if (id !== run) return;
  list.append(...batch.map(render));
  more.hidden = pending.length === 0;
}

async function search(term: string) {
  const id = ++run;
  if (!term) {
    list.replaceChildren();
    status.textContent = '';
    more.hidden = true;
    return;
  }
  try {
    const pagefind = await load();
    const found = await pagefind.debouncedSearch(term, {}, 200);
    if (!found || id !== run) return;
    pending = [...found.results];
    list.replaceChildren();
    status.textContent = pending.length ? count(pending.length, FORMS.wynik) : 'Nic nie znaleziono.';
    await showMore(id);
  } catch {
    engine = undefined;
    status.textContent = 'Indeks wyszukiwania powstaje podczas budowania strony (npm run build, potem npm run preview).';
  }
}

input.addEventListener('input', () => {
  const url = new URL(location.href);
  if (input.value) url.searchParams.set('q', input.value);
  else url.searchParams.delete('q');
  history.replaceState(null, '', url);
  void search(input.value.trim());
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  void search(input.value.trim());
});
more.addEventListener('click', () => void showMore(run));

input.value = new URLSearchParams(location.search).get('q') ?? '';
if (input.value) void search(input.value.trim());
else input.focus();
