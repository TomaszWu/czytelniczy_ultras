import { count, FORMS } from '../../core/plural.ts';
import type { ErrataItem } from '../lib/errata.ts';
import { filterErrata, type Query } from '../lib/errata-filter.ts';
import { pageList } from '../lib/pagination.ts';

const root = document.querySelector<HTMLElement>('[data-errata]');
const grid = root?.querySelector<HTMLUListElement>('[data-grid]');

if (root && grid) {
  const $ = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const filters = $<HTMLDetailsElement>('[data-filters]');
  const form = $<HTMLFormElement>('[data-filters] form');
  const sort = $<HTMLSelectElement>('select[name="sort"]');
  const template = $<HTMLTemplateElement>('[data-template]');
  const counter = $('[data-count]');
  const empty = $('[data-empty]');
  const staticPagination = $('[data-static-pagination]');
  const dynamicPagination = $('[data-dynamic-pagination]');
  const size = Number(root.dataset.size);
  const names = ['typ', 'wydawnictwo', 'autor', 'ksiazka'] as const;
  const select = (name: string) => form.elements.namedItem(name) as HTMLSelectElement;
  let page = 1;
  let data: Promise<ErrataItem[]> | undefined;

  filters.hidden = false;
  $('[data-sort]').hidden = false;
  if (matchMedia('(max-width: 560px)').matches) filters.open = false;

  const load = () =>
    (data ??= fetch(root.dataset.src!).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    }));

  const query = (): Query => ({
    typ: select('typ').value,
    wydawnictwo: select('wydawnictwo').value,
    autor: select('autor').value,
    ksiazka: select('ksiazka').value,
    sort: sort.value,
  });

  function card(item: ErrataItem): Element {
    const node = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
    const field = <T extends HTMLElement = HTMLElement>(name: string) => node.querySelector<T>(`[data-f="${name}"]`)!;
    const text = (name: string, value: string) => {
      const el = field(name);
      el.textContent = value;
      el.hidden = !value;
    };
    node.querySelector('a')!.href = item.url;
    const image = field<HTMLImageElement>('image');
    if (item.image) {
      image.width = item.image.width;
      image.height = item.image.height;
      image.alt = item.image.alt || `Błąd w książce „${item.title}”`;
      image.src = item.image.src;
      field('nophoto').hidden = true;
    } else {
      image.remove();
      field('nophoto').hidden = false;
    }
    text('title', item.title);
    text('authors', item.authors.join(', '));
    text('publisher', [item.publisher, item.year].filter(Boolean).join(' · '));
    text('comment', item.comment || item.wrong);
    text('category', item.category);
    text('page', item.page ? `s. ${item.page}` : '');
    return node;
  }

  function paginate(total: number) {
    const pages = Math.ceil(total / size);
    dynamicPagination.hidden = pages <= 1;
    const list = document.createElement('ul');
    const add = (label: string, target: number | null, extra: { current?: boolean; aria?: string; page?: boolean } = {}) => {
      const li = document.createElement('li');
      const el = document.createElement(target === null ? 'span' : 'button');
      if (extra.page) {
        const hidden = document.createElement('span');
        hidden.className = 'visually-hidden';
        hidden.textContent = 'Strona ';
        el.append(hidden);
      }
      el.append(label);
      if (el instanceof HTMLButtonElement) {
        el.type = 'button';
        el.addEventListener('click', () => {
          page = target!;
          void update(true);
        });
      } else el.className = 'pagination__gap';
      if (extra.current) el.setAttribute('aria-current', 'page');
      if (extra.aria) el.setAttribute('aria-label', extra.aria);
      li.append(el);
      list.append(li);
    };
    add('◀', page > 1 ? page - 1 : null, { aria: 'Poprzednia strona' });
    for (const n of pageList(page, pages)) {
      if (n === null) add('…', null);
      else add(String(n).padStart(2, '0'), n, { current: n === page, page: true });
    }
    add('▶', page < pages ? page + 1 : null, { aria: 'Następna strona' });
    dynamicPagination.replaceChildren(list);
  }

  async function update(scroll = false) {
    const q = query();
    let items: ErrataItem[];
    try {
      items = filterErrata([...(await load())], q);
    } catch {
      data = undefined;
      counter.textContent = 'Nie udało się wczytać archiwum. Odśwież stronę i spróbuj ponownie.';
      return;
    }
    page = Math.min(page, Math.max(1, Math.ceil(items.length / size)));
    grid!.replaceChildren(...items.slice((page - 1) * size, page * size).map(card));
    empty.hidden = items.length > 0;
    const active = names.some((n) => q[n]);
    counter.textContent = active ? `${count(items.length, FORMS.wynik)} po filtrowaniu` : '';
    staticPagination.hidden = true;
    paginate(items.length);

    const params = new URLSearchParams(Object.entries(q).filter(([k, v]) => v && !(k === 'sort' && v === 'najnowsze')));
    if (page > 1) params.set('strona', String(page));
    history.replaceState(null, '', params.size ? `?${params}` : location.pathname);
    if (scroll) {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      grid!.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }
  }

  const reset = () => {
    form.reset();
    sort.value = 'najnowsze';
    page = 1;
    void update();
  };
  form.addEventListener('change', () => {
    page = 1;
    void update();
  });
  form.addEventListener('reset', (event) => {
    event.preventDefault();
    names.forEach((n) => (select(n).value = ''));
    page = 1;
    void update();
  });
  sort.addEventListener('change', () => {
    page = 1;
    void update();
  });
  $('[data-clear]').addEventListener('click', reset);

  // Odtworzenie stanu z adresu (np. udostępniony link z filtrami).
  const params = new URLSearchParams(location.search);
  if (params.size) {
    names.forEach((n) => (select(n).value = params.get(n) ?? ''));
    sort.value = params.get('sort') ?? 'najnowsze';
    page = Math.max(1, Number(params.get('strona')) || Number(root.dataset.page) || 1);
    void update();
  }
}
