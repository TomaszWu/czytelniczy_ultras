import { render } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { api, type AppState } from './api.ts';
import { Dashboard } from './Dashboard.tsx';
import { EntryEditor } from './EntryEditor.tsx';
import { ImportView } from './ImportView.tsx';
import { PublishView } from './PublishView.tsx';
import { SettingsView } from './SettingsView.tsx';
import { TrashView } from './TrashView.tsx';
import { dirtyGuard, Toast } from './ui.tsx';

const NAV = [
  ['#/', 'Lektury'],
  ['#/import', 'Import'],
  ['#/publikacja', 'Publikacja'],
  ['#/ustawienia', 'Ustawienia'],
  ['#/kosz', 'Kosz'],
] as const;

function useRoute() {
  const [route, setRoute] = useState(location.hash || '#/');
  const current = useRef(route);
  useEffect(() => {
    const onChange = () => {
      const next = location.hash || '#/';
      if (next === current.current) return;
      if (dirtyGuard.dirty && !confirm('Masz niezapisane zmiany. Opuścić ten widok? (Kopia robocza recenzji zostanie w przeglądarce.)')) {
        location.hash = current.current;
        return;
      }
      dirtyGuard.dirty = false;
      current.current = next;
      setRoute(next);
      scrollTo(0, 0);
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirtyGuard.dirty) e.preventDefault();
    };
    addEventListener('hashchange', onChange);
    addEventListener('beforeunload', onUnload);
    return () => {
      removeEventListener('hashchange', onChange);
      removeEventListener('beforeunload', onUnload);
    };
  }, []);
  return route;
}

function App() {
  const route = useRoute();
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState('');
  const [toasts, setToasts] = useState<{ id: number; message: string; kind: string }[]>([]);

  const toast = useCallback((message: string, kind: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 9000 : 3500);
  }, []);

  const reload = useCallback(async () => {
    try {
      setState(await api<AppState>('GET', '/api/state'));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => void reload(), [route]);

  const entry = /^#\/wpis\/([a-z0-9-]+)$/.exec(route)?.[1];
  let view;
  if (!state) view = <p class="muted">{error || 'Wczytuję…'}</p>;
  else if (entry) view = <EntryEditor key={entry} slug={entry} state={state} reload={reload} />;
  else if (route === '#/import') view = <ImportView reload={reload} />;
  else if (route === '#/publikacja') view = <PublishView reload={reload} />;
  else if (route === '#/ustawienia') view = <SettingsView reload={reload} />;
  else if (route === '#/kosz') view = <TrashView state={state} reload={reload} />;
  else view = <Dashboard state={state} />;

  return (
    <Toast.Provider value={toast}>
      <header class="top">
        <strong>Czytelniczy Ultras</strong>
        <span>panel redakcyjny{state?.demo ? ' · DEMO' : ''}</span>
        <nav>
          {NAV.map(([href, label]) => (
            <a href={href} aria-current={route === href ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
      </header>
      <main>
        {state && error && <p class="notice error">{error}</p>}
        {view}
      </main>
      <div class="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <p key={t.id} class={`toast toast--${t.kind}`}>{t.message}</p>
        ))}
      </div>
    </Toast.Provider>
  );
}

render(<App />, document.getElementById('app')!);
