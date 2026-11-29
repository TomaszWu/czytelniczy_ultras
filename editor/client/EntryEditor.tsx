import { useEffect, useRef, useState } from 'preact/hooks';
import type { Book, BookError, Edition } from '../../core/schema.ts';
import type { IsbnResult } from '../../core/isbn-lookup.ts';
import { api, STATUS_LABEL, type AppState, type Detail } from './api.ts';
import { MarkdownEditor } from './MarkdownEditor.tsx';
import { Photos, upload } from './Photos.tsx';
import { dirtyGuard, Dropzone, Field, Issues, ListInput, move, useToast } from './ui.tsx';

const randomId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
const number = (v: string) => (v.trim() === '' ? undefined : Number(v));

interface Draft {
  data: Book;
  body: string;
}

const store = {
  read(key: string): (Draft & { at: string }) | null {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  },
  write(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* brak miejsca lub tryb prywatny */
    }
  },
  remove(key: string) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* j.w. */
    }
  },
};

export function EntryEditor({ slug, state, reload }: { slug: string; state: AppState; reload: () => Promise<void> }) {
  const toast = useToast();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [form, setForm] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [backup, setBackup] = useState<(Draft & { at: string }) | null>(null);
  const [preview, setPreview] = useState<{ url: string; width: 'desktop' | 'mobile'; key: number } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const saved = useRef('');

  const key = detail ? `ultras-backup-${detail.data.id}` : '';
  const dirty = Boolean(form) && JSON.stringify(form) !== saved.current;
  dirtyGuard.dirty = dirty;

  function load(next: Detail) {
    const draft = { data: next.data, body: next.body };
    saved.current = JSON.stringify(draft);
    setDetail(next);
    setForm(draft);
  }

  useEffect(() => {
    setDetail(null);
    setForm(null);
    api<Detail>('GET', `/api/entries/${slug}`).then(
      (next) => {
        load(next);
        const found = store.read(`ultras-backup-${next.data.id}`);
        setBackup(found && JSON.stringify({ data: found.data, body: found.body }) !== saved.current ? found : null);
      },
      (error) => toast(error.message, 'error'),
    );
    return () => {
      dirtyGuard.dirty = false;
    };
  }, [slug]);

  // Kopia robocza w przeglądarce chroni przed utratą tekstu (awaria, zamknięta karta).
  useEffect(() => {
    if (!form || !key || !dirty) return;
    const timer = setTimeout(() => store.write(key, { ...form, at: new Date().toISOString() }), 600);
    return () => clearTimeout(timer);
  }, [form]);

  async function save(): Promise<boolean> {
    if (!form || !detail) return false;
    setSaving(true);
    try {
      const next = await api<Detail>('PUT', `/api/entries/${slug}`, { ...form, revision: detail.revision });
      load(next);
      store.remove(key);
      setBackup(null);
      toast('Zapisano.');
      void reload();
      return true;
    } catch (error) {
      toast((error as Error).message, 'error');
      return false;
    } finally {
      setSaving(false);
    }
  }

  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        void saveRef.current();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  if (!form || !detail) return <p class="muted">Wczytuję…</p>;
  const { data } = form;
  const status = detail.status;

  const update = (change: (book: Book) => Partial<Book>) =>
    setForm((f) => f && { ...f, data: { ...f.data, ...change(f.data) } });
  const set = (change: Partial<Book>) => update(() => change);
  const setEdition = (id: string, change: Partial<Edition>) =>
    update((b) => ({ editions: b.editions.map((e) => (e.id === id ? { ...e, ...change } : e)) }));
  const setError = (id: string, change: (e: BookError) => Partial<BookError>) =>
    update((b) => ({ errors: b.errors.map((e) => (e.id === id ? { ...e, ...change(e) } : e)) }));
  const newError = (photos: BookError['photos'] = []): BookError => ({
    id: randomId('e'),
    edition: data.editions[0]?.id ?? 'w1',
    photos,
    page: undefined,
    category: undefined,
    wrong: undefined,
    correct: undefined,
    comment: undefined,
    addedAt: new Date().toLocaleDateString('sv-SE'),
  });

  async function act(run: () => Promise<void>) {
    try {
      await run();
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  }

  const changeStatus = (target: Detail['status'], question: string) =>
    act(async () => {
      if (dirty && !(await save())) return;
      if (!confirm(question)) return;
      const result = await api('POST', `/api/entries/${slug}/status`, { status: target });
      dirtyGuard.dirty = false;
      await reload();
      toast(target === 'published' ? 'Gotowe do publikacji. Teraz wyślij zmiany na stronę.' : 'Zmieniono status.');
      if (target === 'published') location.hash = '#/publikacja';
      else if (result.slug !== slug) location.hash = `#/wpis/${result.slug}`;
      else load(await api<Detail>('GET', `/api/entries/${result.slug}`));
    });

  const remove = () =>
    act(async () => {
      if (!confirm(`Usunąć wpis „${data.title || slug}”? Trafi do kosza, skąd można go przywrócić.`)) return;
      await api('DELETE', `/api/entries/${slug}`);
      store.remove(key);
      dirtyGuard.dirty = false;
      await reload();
      location.hash = '#/';
    });

  async function openPreview() {
    if (dirty && !(await save())) return;
    setPreviewBusy(true);
    await act(async () => {
      const { url } = await api('POST', '/api/preview', { slug });
      setPreview({ url, width: 'desktop', key: Date.now() });
    });
    setPreviewBusy(false);
  }

  const publicUrl = () => {
    const base = state.settings.siteUrl.replace(/\/?$/, '/');
    return state.settings.siteUrl ? `${base}ksiazki/${slug}/` : '';
  };
  const copy = (text: string, done: string) => navigator.clipboard.writeText(text).then(() => toast(done), () => toast('Przeglądarka zablokowała schowek.', 'error'));
  const copyLink = () => (publicUrl() ? copy(publicUrl(), 'Skopiowano link.') : toast('Najpierw wpisz adres strony w Ustawieniach.', 'error'));
  const copyExcerpt = () => {
    const plain = form.body.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s{0,3}(#{1,6}|>)\s+/gm, '').replace(/(\*\*|\*|__)/g, '').replace(/\\$/gm, '').replace(/\\(.)/g, '$1').trim();
    const short = plain.length > 600 ? `${plain.slice(0, plain.lastIndexOf(' ', 600))}…` : plain;
    void copy([`${data.authors.join(', ')} „${data.title}”`, short, publicUrl()].filter(Boolean).join('\n\n'), 'Skopiowano skrót na Instagram.');
  };
  const exportReview = () =>
    act(async () => {
      if (dirty && !(await save())) return;
      const { filename, content } = await api('GET', `/api/entries/${slug}/export`);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([content], { type: 'text/markdown' }));
      link.download = filename;
      link.click();
      URL.revokeObjectURL(link.href);
    });

  const lookup = (edition: Edition) =>
    act(async () => {
      const { results } = await api<{ results: IsbnResult[] }>('GET', `/api/isbn/${encodeURIComponent(edition.isbn ?? '')}`);
      if (!results.length) return toast('Nie znaleziono danych dla tego ISBN.', 'error');
      const found = results[0]!;
      // Uzupełniamy tylko puste pola i pytamy o zgodę — nic nie jest nadpisywane.
      const proposals: [string, string, () => void][] = [];
      const add = (empty: boolean, label: string, value: unknown, apply: () => void) => {
        if (empty && value) proposals.push([label, String(value), apply]);
      };
      add(!data.title, 'Tytuł', found.title, () => set({ title: found.title! }));
      add(!data.authors.length, 'Autor', found.authors?.join(', '), () => set({ authors: found.authors! }));
      add(!edition.publisher, 'Wydawnictwo', found.publisher, () => setEdition(edition.id, { publisher: found.publisher }));
      add(!edition.year, 'Rok', found.year, () => setEdition(edition.id, { year: found.year }));
      add(!edition.translators.length, 'Tłumacz', found.translators?.join(', '), () => setEdition(edition.id, { translators: found.translators! }));
      add(!edition.pages, 'Strony', found.pages, () => setEdition(edition.id, { pages: found.pages }));
      if (!proposals.length) return toast(`${found.source}: nie ma nic do uzupełnienia w pustych polach.`);
      if (confirm(`Źródło: ${found.source}\n\n${proposals.map(([l, v]) => `${l}: ${v}`).join('\n')}\n\nWpisać te dane do pustych pól? Sprawdź je przed publikacją.`)) {
        proposals.forEach(([, , apply]) => apply());
      }
    });

  async function errorsFromPhotos(files: File[]) {
    for (const file of files) {
      await act(async () => {
        const result = await upload(slug, file, 'error');
        update((b) => ({ errors: [...b.errors, newError([{ file: result.file, alt: '', fit: 'auto' }])] }));
      });
    }
  }

  return (
    <div class="editor">
      <div class="bar">
        <a href="#/">← Lista</a>
        <span class={`tag tag--${status}`}>{STATUS_LABEL[status]}</span>
        <span class={dirty ? 'unsaved' : 'muted'} role="status">{saving ? 'Zapisuję…' : dirty ? '● Niezapisane zmiany' : 'Wszystko zapisane'}</span>
        <span class="spacer" />
        <button class="primary" onClick={() => void save()} disabled={saving || !dirty}>{status === 'published' ? 'Zapisz zmiany' : 'Zapisz szkic'}</button>
        <button onClick={() => void openPreview()} disabled={previewBusy}>{previewBusy ? 'Uruchamiam podgląd…' : 'Podgląd'}</button>
        {status === 'draft' && <button class="primary" onClick={() => void changeStatus('published', 'Oznaczyć wpis jako gotowy do publikacji? Na stronie pojawi się dopiero po wysłaniu zmian w zakładce „Publikacja”.')}>Gotowe do publikacji</button>}
        {status === 'published' && <a class="button" href="#/publikacja">Wyślij na stronę</a>}
      </div>

      {backup && (
        <div class="notice warning row">
          <span>Jest niezapisana wersja z {new Date(backup.at).toLocaleString('pl-PL')}.</span>
          <button onClick={() => { setForm({ data: backup.data, body: backup.body }); setBackup(null); }}>Przywróć ją</button>
          <button onClick={() => { store.remove(key); setBackup(null); }}>Odrzuć</button>
        </div>
      )}

      <h1>{data.title || '(bez tytułu)'}</h1>

      {data.needsReview.length > 0 && (
        <div class="notice warning">
          <strong>Do sprawdzenia przed publikacją:</strong>
          <ul>{data.needsReview.map((n) => <li>{n}</li>)}</ul>
          <button onClick={() => confirm('Potwierdzasz, że dane i zdjęcia są sprawdzone?') && set({ needsReview: [] })}>Sprawdzone — usuń oznaczenia</button>
        </div>
      )}

      <section class="panel" aria-labelledby="s-book">
        <h2 id="s-book">Książka</h2>
        <div class="grid">
          <Field label="Tytuł" wide><input name="title" value={data.title} onInput={(e) => set({ title: e.currentTarget.value })} /></Field>
          <Field label="Autor" hint="Kilku autorów rozdziel średnikiem." wide>
            <ListInput id="d-authors" suggestions={state.known.authors} value={data.authors} onChange={(authors) => set({ authors })} />
          </Field>
          <Field label="Data publikacji wpisu" hint="Puste = dzień publikacji.">
            <input type="date" value={data.publishedAt ?? ''} onInput={(e) => set({ publishedAt: e.currentTarget.value || undefined })} />
          </Field>
          <Field label="Data przeczytania"><input type="date" value={data.readAt ?? ''} onInput={(e) => set({ readAt: e.currentTarget.value || undefined })} /></Field>
          <Field label="Tagi" hint="Opcjonalne, po średniku."><ListInput id="d-tags" suggestions={state.known.tags} value={data.tags} onChange={(tags) => set({ tags })} /></Field>
          <Field label="Adres URL" hint={data.urlLocked ? 'Stały od pierwszej publikacji.' : 'Można zmienić tylko przed pierwszą publikacją.'}>
            <span class="row">
              <code>/ksiazki/{slug}/</code>
              {!data.urlLocked && status !== 'published' && (
                <button type="button" onClick={() => void act(async () => {
                  if (dirty && !(await save())) return;
                  const wanted = prompt('Nowy adres (np. tytul-ksiazki)', slug);
                  if (!wanted) return;
                  const result = await api('POST', `/api/entries/${slug}/slug`, { slug: wanted });
                  await reload();
                  location.hash = `#/wpis/${result.slug}`;
                })}>Zmień</button>
              )}
            </span>
          </Field>
        </div>
      </section>

      <section class="panel" aria-labelledby="s-ed">
        <h2 id="s-ed">Wydanie</h2>
        <datalist id="d-publishers">{state.known.publishers.map((p) => <option value={p} />)}</datalist>
        {data.editions.map((edition, i) => (
          <fieldset key={edition.id}>
            {data.editions.length > 1 && <legend>Wydanie {i + 1}</legend>}
            <div class="grid">
              <Field label="Wydawnictwo"><input list="d-publishers" value={edition.publisher ?? ''} onInput={(e) => setEdition(edition.id, { publisher: e.currentTarget.value || undefined })} /></Field>
              <Field label="Rok wydania"><input type="number" min="1400" max="2200" value={edition.year ?? ''} onInput={(e) => setEdition(edition.id, { year: number(e.currentTarget.value) })} /></Field>
              <Field label="Tłumacz"><ListInput id={`d-tr-${edition.id}`} suggestions={state.known.translators} value={edition.translators} onChange={(translators) => setEdition(edition.id, { translators })} /></Field>
              <Field label="Liczba stron"><input type="number" min="1" value={edition.pages ?? ''} onInput={(e) => setEdition(edition.id, { pages: number(e.currentTarget.value) })} /></Field>
              <Field label="ISBN" hint="„Pobierz dane” wysyła sam numer do Biblioteki Narodowej / Open Library.">
                <span class="row">
                  <input value={edition.isbn ?? ''} onInput={(e) => setEdition(edition.id, { isbn: e.currentTarget.value || undefined })} />
                  <button type="button" disabled={!edition.isbn} onClick={() => void lookup(edition)}>Pobierz dane</button>
                </span>
              </Field>
              <label class="check">
                <input type="checkbox" checked={edition.errataStatus === 'clean'} disabled={data.errors.some((e) => e.edition === edition.id)} onChange={(e) => setEdition(edition.id, { errataStatus: e.currentTarget.checked ? 'clean' : 'unknown' })} />
                Sprawdzone — nie odnotowano błędów („czyste konto”)
              </label>
            </div>
            {data.editions.length > 1 && !data.errors.some((e) => e.edition === edition.id) && (
              <button type="button" class="danger" onClick={() => confirm('Usunąć to wydanie?') && update((b) => ({ editions: b.editions.filter((x) => x.id !== edition.id) }))}>Usuń wydanie</button>
            )}
          </fieldset>
        ))}
        <button type="button" onClick={() => update((b) => ({ editions: [...b.editions, { id: randomId('w'), publisher: undefined, year: undefined, translators: [], isbn: undefined, pages: undefined, errataStatus: 'unknown' }] }))}>+ Dodaj inne wydanie</button>
      </section>

      <section class="panel" aria-labelledby="s-ph">
        <h2 id="s-ph">Fotografie książki</h2>
        <p class="muted">Pierwsza fotografia jest główna. Kolejność zmienisz przeciągając lub strzałkami. Zdjęcia są automatycznie optymalizowane i pozbawiane danych o lokalizacji.</p>
        <Photos slug={slug} kind="cover" photos={data.photos} onChange={(change) => update((b) => ({ photos: change(b.photos) }))} />
      </section>

      <section class="panel" aria-labelledby="s-rev">
        <h2 id="s-rev">Recenzja</h2>
        <MarkdownEditor label="Treść recenzji" value={form.body} onChange={(body) => setForm((f) => f && { ...f, body })} />
      </section>

      <section class="panel" aria-labelledby="s-err">
        <h2 id="s-err">Znalezione błędy ({data.errors.length})</h2>
        {data.errors.map((error, i) => (
          <fieldset key={error.id} class="errorcard">
            <legend>Błąd {i + 1}</legend>
            <Photos slug={slug} kind="error" photos={error.photos} onChange={(change) => setError(error.id, (e) => ({ photos: change(e.photos) }))} />
            <div class="grid">
              <Field label="Numer strony"><input value={error.page ?? ''} onInput={(e) => { const v = e.currentTarget.value; setError(error.id, () => ({ page: v || undefined })); }} /></Field>
              <Field label="Kategoria">
                <select value={error.category ?? ''} onChange={(e) => { const v = e.currentTarget.value; setError(error.id, () => ({ category: v || undefined })); }}>
                  <option value="">— bez kategorii —</option>
                  {state.categories.map((c) => <option value={c.id}>{c.label}</option>)}
                </select>
              </Field>
              {data.editions.length > 1 && (
                <Field label="Wydanie">
                  <select value={error.edition} onChange={(e) => { const v = e.currentTarget.value; setError(error.id, () => ({ edition: v })); }}>
                    {data.editions.map((ed, j) => <option value={ed.id}>{[ed.publisher, ed.year].filter(Boolean).join(' ') || `Wydanie ${j + 1}`}</option>)}
                  </select>
                </Field>
              )}
              <Field label="Zapis w książce" wide><input value={error.wrong ?? ''} onInput={(e) => { const v = e.currentTarget.value; setError(error.id, () => ({ wrong: v || undefined })); }} /></Field>
              <Field label="Poprawnie" wide><input value={error.correct ?? ''} onInput={(e) => { const v = e.currentTarget.value; setError(error.id, () => ({ correct: v || undefined })); }} /></Field>
              <Field label="Komentarz" wide><textarea rows={3} value={error.comment ?? ''} onInput={(e) => { const v = e.currentTarget.value; setError(error.id, () => ({ comment: v || undefined })); }} /></Field>
            </div>
            <div class="row">
              <button type="button" disabled={i === 0} onClick={() => update((b) => ({ errors: move(b.errors, i, i - 1) }))}>↑ Wyżej</button>
              <button type="button" disabled={i === data.errors.length - 1} onClick={() => update((b) => ({ errors: move(b.errors, i, i + 1) }))}>↓ Niżej</button>
              <button type="button" class="danger" onClick={() => confirm(`Usunąć błąd ${i + 1}? Jego zdjęcia po zapisaniu trafią do kosza.`) && update((b) => ({ errors: b.errors.filter((x) => x.id !== error.id) }))}>Usuń błąd</button>
            </div>
          </fieldset>
        ))}
        <div class="row">
          <button type="button" class="primary" onClick={() => update((b) => ({ errors: [...b.errors, newError()], editions: b.editions.map((e, i) => (i === 0 ? { ...e, errataStatus: 'unknown' } : e)) }))}>+ Dodaj błąd</button>
        </div>
        <Dropzone onFiles={(files) => void errorsFromPhotos(files)} label="Szybko: upuść kilka zdjęć błędów — każde stanie się osobnym błędem" />
      </section>

      <section class="panel" aria-labelledby="s-check">
        <h2 id="s-check">Kontrola (stan z ostatniego zapisu)</h2>
        <Issues issues={detail.issues.map((i) => ({ ...i, slug: undefined }))} />
      </section>

      <section class="panel" aria-labelledby="s-act">
        <h2 id="s-act">Pozostałe działania</h2>
        <div class="row">
          <button onClick={copyExcerpt}>Kopiuj skrót na Instagram</button>
          <button onClick={() => void copyLink()}>Kopiuj link</button>
          <button onClick={() => void exportReview()}>Eksportuj recenzję (.md)</button>
          {status === 'published' && <button onClick={() => void changeStatus('draft', 'Cofnąć do szkicu? Wpis zniknie ze strony po wysłaniu zmian.')}>Cofnij do szkicu</button>}
          {status !== 'archived' && <button onClick={() => void changeStatus('archived', 'Przenieść do archiwum? Wpis nie będzie widoczny na stronie.')}>Archiwizuj</button>}
          {status === 'archived' && <button onClick={() => void changeStatus('draft', 'Przywrócić jako szkic?')}>Przywróć jako szkic</button>}
          <button class="danger" onClick={() => void remove()}>Usuń wpis</button>
        </div>
      </section>

      {preview && (
        <div class="modal" role="dialog" aria-modal="true" aria-label="Podgląd wpisu">
          <div class="bar">
            <strong>Podgląd — tak będzie wyglądać strona</strong>
            <span class="spacer" />
            <button aria-pressed={preview.width === 'desktop'} onClick={() => setPreview({ ...preview, width: 'desktop' })}>Komputer</button>
            <button aria-pressed={preview.width === 'mobile'} onClick={() => setPreview({ ...preview, width: 'mobile' })}>Telefon (390 px)</button>
            <button onClick={() => setPreview({ ...preview, key: Date.now() })}>Odśwież</button>
            <a class="button" href={preview.url} target="_blank" rel="noopener">W nowej karcie</a>
            <button class="primary" autoFocus onClick={() => setPreview(null)}>Zamknij</button>
          </div>
          <div class={`frame frame--${preview.width}`}>
            <iframe key={preview.key} src={preview.url} title="Podgląd strony książki" />
          </div>
        </div>
      )}
    </div>
  );
}
