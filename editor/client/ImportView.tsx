import { useEffect, useState } from 'preact/hooks';
import { count, FORMS } from '../../core/plural.ts';
import type { ImportPlan, MediaKind, PlanGroup, PlanPost } from '../../importer/types.ts';
import type { ApplyResult } from '../../importer/apply.ts';
import { api } from './api.ts';
import { dirtyGuard, Dropzone, Field, ListInput, useToast } from './ui.tsx';

const KINDS: [MediaKind, string][] = [['cover', 'Fotografia główna'], ['extra', 'Inne zdjęcie książki'], ['error', 'Błąd'], ['skip', 'Pomiń']];

interface Info {
  plan: ImportPlan | null;
  drafts: { slug: string; title: string }[];
  aiAvailable: boolean;
  progress: { running: boolean; done: number; total: number };
}

export function ImportView({ reload }: { reload: () => Promise<void> }) {
  const toast = useToast();
  const [info, setInfo] = useState<Info | null>(null);
  const [groups, setGroups] = useState<PlanGroup[]>([]);
  const [paths, setPaths] = useState('');
  const [ai, setAi] = useState(false);
  const [busy, setBusy] = useState('');
  const [dirty, setDirty] = useState(false);
  const [marked, setMarked] = useState<string[]>([]);
  const [results, setResults] = useState<{ dryRun: boolean; items: ApplyResult[]; report?: string } | null>(null);
  const [shown, setShown] = useState(30);
  dirtyGuard.dirty = dirty;

  const accept = (plan: ImportPlan | null) => {
    setGroups(plan?.groups ?? []);
    setInfo((i) => i && { ...i, plan });
    setDirty(false);
    setMarked([]);
  };

  useEffect(() => {
    api<Info>('GET', '/api/import').then((next) => {
      setInfo(next);
      setGroups(next.plan?.groups ?? []);
    }, (e) => toast(e.message, 'error'));
    return () => {
      dirtyGuard.dirty = false;
    };
  }, []);

  async function run(label: string, work: () => Promise<void>) {
    setBusy(label);
    try {
      await work();
    } catch (error) {
      toast((error as Error).message, 'error');
    }
    setBusy('');
  }

  const scan = () => run('Analizuję eksport…', async () => {
    if (ai && !confirm('Analiza AI wyśle zdjęcia i opisy postów do Anthropic i jest płatna. Kontynuować?')) return;
    const timer = setInterval(async () => {
      const { progress } = await api<Info>('GET', '/api/import').catch(() => ({ progress: null }) as any);
      if (progress?.running) setBusy(`Analizuję eksport… ${progress.done} / ${progress.total || '?'}`);
    }, 1000);
    try {
      const { plan } = await api('POST', '/api/import/scan', { paths: paths.split('\n'), ai });
      accept(plan);
      setResults(null);
    } finally {
      clearInterval(timer);
    }
  });

  const uploadZips = (files: File[]) => run('Wgrywam archiwum…', async () => {
    const added: string[] = [];
    for (const file of files) {
      const { path } = await api('POST', `/api/import/upload?name=${encodeURIComponent(file.name)}`, file);
      added.push(path);
    }
    setPaths((p) => [...p.split('\n').filter(Boolean), ...added].join('\n'));
    toast('Wgrano. Kliknij „Przeanalizuj”.');
  });

  const persist = async () => {
    const { plan } = await api('PUT', '/api/import/plan', { groups });
    accept(plan);
  };

  const apply = (dryRun: boolean) => run(dryRun ? 'Próbny import…' : 'Importuję…', async () => {
    const ids = groups.filter((g) => g.approved).map((g) => g.id);
    if (!ids.length) throw new Error('Najpierw zatwierdź co najmniej jedną pozycję.');
    if (!dryRun && !confirm(`Zaimportować ${ids.length} poz. jako prywatne szkice? Nic nie zostanie opublikowane.`)) return;
    await persist();
    const response = await api('POST', '/api/import/apply', { groupIds: ids, dryRun });
    setResults({ dryRun, items: response.results, report: response.reportFile });
    if (!dryRun) {
      accept(response.plan);
      await reload();
    }
  });

  const change = (id: string, patch: Partial<PlanGroup>) => {
    setGroups((list) => list.map((g) => (g.id === id ? { ...g, ...patch, edited: true } : g)));
    setDirty(true);
  };
  const changePost = (group: PlanGroup, postId: string, patch: (p: PlanPost) => Partial<PlanPost>) =>
    change(group.id, { posts: group.posts.map((p) => (p.id === postId ? { ...p, ...patch(p) } : p)) });

  function merge() {
    const chosen = groups.filter((g) => marked.includes(g.id));
    const target = chosen.find((g) => g.title) ?? chosen[0]!;
    const posts = chosen.flatMap((g) => g.posts).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    // Jedna książka = jedna fotografia główna; pozostałe stają się dodatkowymi zdjęciami.
    let cover = false;
    const combined = posts.map((p) => ({
      ...p,
      media: p.media.map((m) => {
        if (m.kind !== 'cover') return m;
        if (cover) return { ...m, kind: 'extra' as const };
        cover = true;
        return m;
      }),
    }));
    setGroups((list) => list.flatMap((g) => (g.id === target.id ? [{ ...target, posts: combined, edited: true, approved: false }] : marked.includes(g.id) ? [] : [g])));
    setMarked([]);
    setDirty(true);
  }

  function split(group: PlanGroup, post: PlanPost) {
    const own: PlanGroup = { ...group, id: `g_${post.id}_s`, title: '', authors: [], target: '', approved: false, posts: [post], flags: ['Pozycja wydzielona ręcznie — uzupełnij dane.'], edited: true };
    setGroups((list) => list.flatMap((g) => (g.id === group.id ? [{ ...g, posts: g.posts.filter((p) => p.id !== post.id), edited: true }, own] : [g])));
    setDirty(true);
  }

  if (!info) return <p class="muted">Wczytuję…</p>;
  const plan = info.plan;
  const approved = groups.filter((g) => g.approved).length;

  return (
    <>
      <h1>Import z Instagrama</h1>
      <section class="panel">
        <p>Wskaż oficjalny eksport danych z Meta w formacie <strong>JSON</strong>: plik ZIP (lub kilka) albo rozpakowany katalog. Czytane są tylko publikacje i ich zdjęcia — nie wiadomości ani listy obserwujących. Instrukcja: <code>docs/import-instagram.md</code>.</p>
        <Field label="Ścieżka na tym komputerze (jedna w wierszu)" hint="W Finderze: zaznacz plik i naciśnij ⌥⌘C, aby skopiować ścieżkę." wide>
          <textarea rows={2} value={paths} onInput={(e) => setPaths(e.currentTarget.value)} placeholder="/Users/…/Downloads/instagram-eksport.zip" />
        </Field>
        <Dropzone accept=".zip" onFiles={(f) => void uploadZips(f)} label="…albo przeciągnij tu plik ZIP (zostanie skopiowany do content-private/)" />
        <label class="check">
          <input type="checkbox" checked={ai} disabled={!info.aiAvailable} onChange={(e) => setAi(e.currentTarget.checked)} />
          Użyj analizy AI do rozpoznania zdjęć (płatne; zdjęcia i opisy trafią do Anthropic)
          {!info.aiAvailable && <small> — niedostępne: brak klucza w pliku .env. Działają reguły lokalne.</small>}
        </label>
        <button class="primary" disabled={!paths.trim() || Boolean(busy)} onClick={() => void scan()}>Przeanalizuj</button>
        {busy && <p role="status" class="notice">{busy}</p>}
      </section>

      {results && (
        <section class="panel">
          <h2>{results.dryRun ? 'Próbny import (nic nie zapisano)' : 'Wynik importu'}</h2>
          <ul>
            {results.items.map((r) => (
              <li>
                <strong>{r.title}</strong>: {results.dryRun ? `zostałoby: ${r.action}` : r.action} · zdjęcia: {r.photos}, błędy: {r.errors}
                {r.slug && !results.dryRun && <> · <a href={`#/wpis/${r.slug}`}>otwórz szkic</a></>}
                {r.notes.map((n) => <div class="muted">{n}</div>)}
              </li>
            ))}
          </ul>
          {results.report && <p>Raport zapisany w <code>{results.report}</code></p>}
        </section>
      )}

      {plan && (
        <>
          <p class="muted">
            Analiza z {new Date(plan.createdAt).toLocaleString('pl-PL')}. Do decyzji: {groups.length}. Wcześniej zaimportowane posty (pominięte): {plan.alreadyImported}.
            {plan.warnings.length > 0 && <> Ostrzeżeń z eksportu: {plan.warnings.length}.</>}
          </p>
          {plan.warnings.length > 0 && <details><summary>Ostrzeżenia</summary><ul>{plan.warnings.slice(0, 100).map((w) => <li>{w}</li>)}</ul></details>}
          <div class="bar">
            <strong>Zatwierdzone: {approved}</strong>
            <span class="spacer" />
            <button disabled={marked.length < 2} onClick={merge}>Połącz zaznaczone ({marked.length})</button>
            <button disabled={!dirty || Boolean(busy)} onClick={() => void run('Zapisuję poprawki…', persist)}>Zapisz poprawki</button>
            <button disabled={!approved || Boolean(busy)} onClick={() => void apply(true)}>Próbny import</button>
            <button class="primary" disabled={!approved || Boolean(busy)} onClick={() => void apply(false)}>Importuj zatwierdzone jako szkice</button>
          </div>
          {groups.slice(0, shown).map((group) => (
            <section key={group.id} class={group.approved ? 'panel approved' : 'panel'}>
              <div class="row">
                <label class="check"><input type="checkbox" checked={marked.includes(group.id)} onChange={(e) => setMarked((m) => (e.currentTarget.checked ? [...m, group.id] : m.filter((x) => x !== group.id)))} /> zaznacz do łączenia</label>
                <span class="spacer" />
                <span class="muted">{count(group.posts.length, FORMS.post)} · {group.posts[0]!.timestamp.slice(0, 10)}</span>
                <label class="check strong"><input type="checkbox" checked={group.approved} onChange={(e) => change(group.id, { approved: e.currentTarget.checked })} /> Zatwierdzam</label>
              </div>
              {group.flags.length > 0 && <ul class="issues">{group.flags.map((f) => <li class="warning">{f}</li>)}</ul>}
              <div class="grid">
                <Field label="Tytuł" wide><input value={group.title} onInput={(e) => change(group.id, { title: e.currentTarget.value })} /></Field>
                <Field label="Autor"><ListInput id={`ia-${group.id}`} value={group.authors} onChange={(authors) => change(group.id, { authors })} /></Field>
                <Field label="Wydawnictwo"><input value={group.publisher} onInput={(e) => change(group.id, { publisher: e.currentTarget.value })} /></Field>
                <Field label="Tłumacz"><ListInput id={`it-${group.id}`} value={group.translators} onChange={(translators) => change(group.id, { translators })} /></Field>
                <Field label="Rok wydania"><input value={group.year} onInput={(e) => change(group.id, { year: e.currentTarget.value })} /></Field>
                <Field label="ISBN"><input value={group.isbn} onInput={(e) => change(group.id, { isbn: e.currentTarget.value })} /></Field>
                <Field label="Dokąd zaimportować">
                  <select value={group.target} onChange={(e) => change(group.id, { target: e.currentTarget.value })}>
                    <option value="">Nowy szkic</option>
                    {group.target && !info.drafts.some((d) => d.slug === group.target) && <option value={group.target}>{group.target} (nie jest szkicem)</option>}
                    {info.drafts.map((d) => <option value={d.slug}>Dodaj do: {d.title || d.slug}</option>)}
                  </select>
                </Field>
                {group.target && (
                  <label class="check"><input type="checkbox" checked={group.appendText} onChange={(e) => change(group.id, { appendText: e.currentTarget.checked })} /> Dopisz opisy na końcu istniejącej recenzji</label>
                )}
              </div>
              {group.posts.map((post) => (
                <div class="post" key={post.id}>
                  <div class="row">
                    <strong>Post z {new Date(post.timestamp).toLocaleDateString('pl-PL')}</strong>
                    <select aria-label="Do czego użyć opisu" value={post.role} onChange={(e) => { const role = e.currentTarget.value as PlanPost['role']; changePost(group, post.id, () => ({ role })); }}>
                      <option value="review">Opis to recenzja</option>
                      <option value="errata">Opis to komentarz do błędu</option>
                      <option value="skip">Pomiń cały post</option>
                    </select>
                    {group.posts.length > 1 && <button onClick={() => split(group, post)}>Wydziel do osobnej pozycji</button>}
                  </div>
                  <ul class="thumbs">
                    {post.media.map((m) => (
                      <li key={m.key}>
                        {m.name ? <img src={`/import-media/${m.key}`} alt="Zdjęcie z posta" loading="lazy" /> : <span class="noimg">film lub brak pliku — pominięte</span>}
                        <select aria-label="Rodzaj zdjęcia" value={m.kind} disabled={!m.name} onChange={(e) => { const kind = e.currentTarget.value as MediaKind; changePost(group, post.id, (p) => ({ media: p.media.map((x) => (x.key === m.key ? { ...x, kind } : x)) })); }}>
                          {KINDS.map(([value, label]) => <option value={value}>{label}</option>)}
                        </select>
                        {m.kind === 'error' && (
                          <input aria-label="Numer strony" placeholder="strona" value={m.page} onInput={(e) => { const page = e.currentTarget.value; changePost(group, post.id, (p) => ({ media: p.media.map((x) => (x.key === m.key ? { ...x, page } : x)) })); }} />
                        )}
                      </li>
                    ))}
                  </ul>
                  {post.role === 'review' && (post.errors?.length ?? 0) > 0 && (
                    <div class="muted">
                      Błędy rozpoznane w opisie (trafią kolejno do zdjęć błędów):
                      <ol>{post.errors!.map((e) => <li>s. {e.page}{e.comment && ` — ${e.comment}`}</li>)}</ol>
                    </div>
                  )}
                  <details>
                    <summary>{post.caption.split('\n')[0]?.slice(0, 120) || '(post bez opisu)'}</summary>
                    <pre>{post.caption}</pre>
                  </details>
                </div>
              ))}
            </section>
          ))}
          {groups.length > shown && <button onClick={() => setShown((n) => n + 30)}>Pokaż kolejne ({groups.length - shown})</button>}
        </>
      )}
    </>
  );
}
