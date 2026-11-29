import { useState } from 'preact/hooks';
import { count, FORMS, plural } from '../../core/plural.ts';
import { api, STATUS_LABEL, type AppState, type Summary } from './api.ts';
import { media } from './Photos.tsx';
import { useToast } from './ui.tsx';

const collator = new Intl.Collator('pl', { numeric: true, sensitivity: 'base' });
const SORTS: Record<string, [string, (a: Summary, b: Summary) => number]> = {
  date: ['Data publikacji', (a, b) => (b.publishedAt ?? '9999').localeCompare(a.publishedAt ?? '9999')],
  updated: ['Ostatnio edytowane', (a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')],
  title: ['Tytuł', (a, b) => collator.compare(a.title, b.title)],
  author: ['Autor', (a, b) => collator.compare(a.authors[0] ?? '', b.authors[0] ?? '')],
  errors: ['Liczba błędów', (a, b) => b.errors - a.errors],
};
const FILTERS = [['all', 'Wszystkie'], ['draft', 'Szkice'], ['published', 'Opublikowane'], ['archived', 'Archiwum']] as const;
const fold = (s: string) => s.toLocaleLowerCase('pl').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');

const backups = () => {
  try {
    return Object.keys(localStorage).filter((k) => k.startsWith('ultras-backup-')).length;
  } catch {
    return 0;
  }
};

export function Dashboard({ state }: { state: AppState }) {
  const toast = useToast();
  const [filter, setFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('date');
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');

  const needle = fold(query.trim());
  const entries = state.entries
    .filter((e) => filter === 'all' || e.status === filter)
    .filter((e) => !needle || fold([e.title, ...e.authors, ...e.publishers, ...e.tags, e.slug].join(' ')).includes(needle))
    .sort(SORTS[sort]![1]);
  const amount = (status: string) => state.entries.filter((e) => status === 'all' || e.status === status).length;
  const changes = state.git.changes.filter((c) => /^src\/(content\/books|data)\//.test(c.path)).length;
  const unsaved = backups();

  async function create(event: Event) {
    event.preventDefault();
    try {
      const { slug } = await api('POST', '/api/entries', { title });
      location.hash = `#/wpis/${slug}`;
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  }

  return (
    <>
      <div class="head">
        <h1>Twoje lektury</h1>
        <div class="row">
          <button class="primary" onClick={() => setAdding(true)}>+ Dodaj książkę</button>
          <a class="button" href="#/import">Importuj z Instagrama</a>
        </div>
      </div>

      {adding && (
        <form class="panel row" onSubmit={create}>
          <label class="field field--wide">
            <span>Tytuł nowej książki (można uzupełnić później)</span>
            <input autoFocus value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
          </label>
          <button class="primary" type="submit">Utwórz szkic</button>
          <button type="button" onClick={() => setAdding(false)}>Anuluj</button>
        </form>
      )}

      {unsaved > 0 && (
        <p class="notice warning">
          W przeglądarce {unsaved === 1 ? 'jest niezapisana wersja jednego wpisu' : `są niezapisane wersje wpisów (${unsaved})`}. Otwórz wpis, aby ją przywrócić.
        </p>
      )}
      {(changes > 0 || state.git.ahead > 0) && (
        <p class="notice">
          {changes > 0 && <>Na stronę nie trafiły jeszcze: {count(changes, FORMS.zmiana)} w plikach. </>}
          {state.git.ahead > 0 && <>Zapisane w historii, ale niewysłane commity: {state.git.ahead}. </>}
          <a href="#/publikacja">Przejdź do publikacji →</a>
        </p>
      )}
      {!state.demo && !state.git.repo && (
        <p class="notice">Historia zmian (Git) nie jest jeszcze włączona. <a href="#/publikacja">Włącz ją przed pierwszą publikacją.</a></p>
      )}
      {state.broken.map((b) => (
        <p class="notice error">Nie można odczytać wpisu „{b.slug}” ({STATUS_LABEL[b.status]}): {b.error}</p>
      ))}

      <ul class="tiles">
        <li><strong>{state.stats.books}</strong> {plural(state.stats.books, ['opublikowana', 'opublikowane', 'opublikowanych'])}</li>
        <li><strong>{amount('draft')}</strong> {plural(amount('draft'), FORMS.szkic)}</li>
        <li><strong>{state.stats.errors}</strong> {plural(state.stats.errors, FORMS.blad)} w erracie</li>
        <li><strong>{state.stats.publishers}</strong> {plural(state.stats.publishers, FORMS.wydawnictwo)}</li>
      </ul>

      <div class="controls">
        <div class="tabs" role="group" aria-label="Filtr statusu">
          {FILTERS.map(([key, label]) => (
            <button aria-pressed={filter === key} onClick={() => setFilter(key)}>{label} ({amount(key)})</button>
          ))}
        </div>
        <input type="search" aria-label="Szukaj wpisów" placeholder="Szukaj: tytuł, autor, wydawnictwo, tag" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
        <select aria-label="Sortowanie" value={sort} onChange={(e) => setSort(e.currentTarget.value)}>
          {Object.entries(SORTS).map(([key, [label]]) => <option value={key}>{label}</option>)}
        </select>
      </div>

      <ul class="list">
        {entries.slice(0, 300).map((e) => (
          <li key={e.slug}>
            <a href={`#/wpis/${e.slug}`}>
              {e.cover ? <img src={media(e.slug, e.cover, 120)} alt="" loading="lazy" /> : <span class="noimg">brak zdjęcia</span>}
              <span class="list__text">
                <strong>{e.title || '(bez tytułu)'}</strong>
                <span>{e.authors.join(', ') || 'autor nieuzupełniony'}</span>
                <small>{e.publishedAt ?? 'bez daty'} · {count(e.errors, FORMS.blad)}</small>
              </span>
              <span class="list__tags">
                <span class={`tag tag--${e.status}`}>{STATUS_LABEL[e.status]}</span>
                {e.needsReview && <span class="tag tag--warn">Do sprawdzenia</span>}
                {e.dirty && <span class="tag tag--warn">Niewysłane zmiany</span>}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {!entries.length && <p class="muted">{state.entries.length ? 'Nic nie pasuje do wyszukiwania.' : 'Nie ma jeszcze żadnych wpisów.'}</p>}
      {entries.length > 300 && <p class="muted">Pokazano 300 z {entries.length}. Zawęź wyszukiwanie.</p>}

      {state.stats.books > 0 && (
        <details class="panel">
          <summary>Statystyki według autorów i wydawnictw</summary>
          <div class="columns">
            {([['Autorzy', state.stats.byAuthor], ['Wydawnictwa', state.stats.byPublisher]] as const).map(([label, rows]) => (
              <table>
                <thead><tr><th>{label}</th><th>Lektury</th><th>Błędy</th></tr></thead>
                <tbody>{rows.slice(0, 50).map((r) => <tr><td>{r.name}</td><td>{r.books}</td><td>{r.errors}</td></tr>)}</tbody>
              </table>
            ))}
          </div>
        </details>
      )}
    </>
  );
}
