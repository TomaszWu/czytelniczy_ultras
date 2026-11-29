import { useEffect, useState } from 'preact/hooks';
import { api, type Issue } from './api.ts';
import { Issues, useToast } from './ui.tsx';

interface Overview {
  demo: boolean;
  git: { repo: boolean; branch?: string; remote?: boolean; ahead: number };
  groups: { key: string; label: string; files: { path: string; status: string }[] }[];
  other: string[];
  issues: Issue[];
}

const STAGES: Record<string, string> = {
  build: 'Strona nie zbudowała się, więc nic nie zostało opublikowane. Twoje teksty i zdjęcia są bezpieczne.',
  commit: 'Nie udało się zapisać zmian w historii. Treści pozostały w plikach.',
  push: 'Zmiany są zapisane na komputerze, ale nie udało się ich wysłać. Spróbuj „Wyślij” ponownie (sprawdź internet i logowanie do GitHub).',
};

export function PublishView({ reload }: { reload: () => Promise<void> }) {
  const toast = useToast();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [push, setPush] = useState(true);
  const [busy, setBusy] = useState('');
  const [failure, setFailure] = useState<{ title: string; log: string } | null>(null);

  const refresh = () => api<Overview>('GET', '/api/publish').then(setOverview, (e) => toast(e.message, 'error'));
  useEffect(() => void refresh(), []);

  if (!overview) return <p class="muted">Sprawdzam zmiany…</p>;
  const selected = overview.groups.filter((g) => !skipped.includes(g.key));
  const errors = overview.issues.filter((i) => i.level === 'error');
  const willPush = push && Boolean(overview.git.remote);
  const nothing = !selected.length && !(willPush && overview.git.ahead);

  async function run(label: string, work: () => Promise<void>) {
    setBusy(label);
    setFailure(null);
    try {
      await work();
    } catch (error) {
      setFailure({ title: (error as Error).message, log: '' });
    }
    setBusy('');
    await refresh();
    await reload();
  }

  const build = () => run('Buduję stronę (to może potrwać kilka minut)…', async () => {
    const result = await api('POST', '/api/build', {});
    if (result.ok) toast('Strona buduje się poprawnie.');
    else setFailure({ title: STAGES.build!, log: result.log });
  });

  const publish = () => {
    const summary = [
      ...selected.map((g) => `• ${g.label}`),
      '',
      willPush ? 'Zmiany zostaną WYSŁANE do GitHub i pojawią się w internecie.' : 'Zmiany zostaną zapisane tylko na tym komputerze (bez wysyłania).',
    ].join('\n');
    if (!confirm(`Opublikować?\n\n${summary}`)) return;
    void run('Sprawdzam, buduję i zapisuję…', async () => {
      const result = await api('POST', '/api/publish', { keys: selected.map((g) => g.key), message: message || selected.map((g) => g.label).join(', ').slice(0, 200), push: willPush });
      if (!result.ok) setFailure({ title: STAGES[result.stage] ?? 'Publikacja nie powiodła się.', log: result.log });
      else {
        setMessage('');
        toast(result.pushed ? 'Wysłano. Strona zaktualizuje się za kilka minut.' : 'Zapisano w historii na tym komputerze.');
      }
    });
  };

  return (
    <>
      <h1>Publikacja</h1>
      {overview.demo && <p class="notice warning">Tryb demonstracyjny — publikowanie jest wyłączone.</p>}
      {!overview.demo && !overview.git.repo && (
        <section class="panel">
          <p>Aby publikować i móc wracać do poprzednich wersji, projekt potrzebuje historii zmian (Git).</p>
          <button class="primary" onClick={() => confirm('Utworzyć lokalne repozytorium Git i pierwszy zapis? Nic nie zostanie wysłane do internetu.') && void run('Tworzę historię…', () => api('POST', '/api/git/init', {}))}>Włącz historię zmian</button>
        </section>
      )}

      <section class="panel">
        <h2>Kontrola treści</h2>
        <Issues issues={overview.issues} />
        <button disabled={Boolean(busy)} onClick={() => void build()}>Zbuduj próbnie</button>
      </section>

      {overview.git.repo && (
        <section class="panel">
          <h2>Zmiany do wysłania</h2>
          {!overview.groups.length && <p class="muted">Nie ma nowych zmian w treściach.</p>}
          <ul>
            {overview.groups.map((group) => (
              <li key={group.key}>
                <label class="check">
                  <input type="checkbox" checked={!skipped.includes(group.key)} onChange={(e) => setSkipped((s) => (e.currentTarget.checked ? s.filter((k) => k !== group.key) : [...s, group.key]))} />
                  <strong>{group.label}</strong>
                </label>
                <details><summary>Pliki ({group.files.length})</summary><ul>{group.files.map((f) => <li><code>{f.path}</code> — {f.status}</li>)}</ul></details>
              </li>
            ))}
          </ul>
          {overview.git.ahead > 0 && <p class="notice">Zapisane wcześniej, a niewysłane commity: {overview.git.ahead}.</p>}
          {overview.other.length > 0 && (
            <details><summary>Inne zmienione pliki projektu ({overview.other.length}) — panel ich nie wysyła</summary><ul>{overview.other.slice(0, 50).map((f) => <li><code>{f}</code></li>)}</ul></details>
          )}
          <label class="field field--wide"><span>Opis zmiany (zapisze się w historii)</span><input value={message} placeholder="np. Nowa recenzja" onInput={(e) => setMessage(e.currentTarget.value)} /></label>
          {overview.git.remote ? (
            <label class="check"><input type="checkbox" checked={push} onChange={(e) => setPush(e.currentTarget.checked)} /> Wyślij do GitHub (strona zaktualizuje się automatycznie)</label>
          ) : (
            <p class="notice warning">Nie podłączono jeszcze zdalnego repozytorium — zmiany zapiszą się tylko lokalnie. Jak je podłączyć: <code>docs/publikowanie.md</code>.</p>
          )}
          <button class="primary" disabled={Boolean(busy) || nothing || errors.length > 0} onClick={publish}>{willPush ? 'Opublikuj' : 'Zapisz w historii'}</button>
          {errors.length > 0 && <p class="muted">Najpierw popraw błędy wskazane wyżej.</p>}
        </section>
      )}

      {busy && <p class="notice" role="status">{busy}</p>}
      {failure && (
        <section class="panel notice error" role="alert">
          <p><strong>{failure.title}</strong></p>
          {failure.log && <details><summary>Szczegóły techniczne</summary><pre>{failure.log}</pre></details>}
        </section>
      )}
    </>
  );
}
