import { api, type AppState } from './api.ts';
import { useToast } from './ui.tsx';

export function TrashView({ state, reload }: { state: AppState; reload: () => Promise<void> }) {
  const toast = useToast();
  async function restore(name: string) {
    try {
      const { slug } = await api('POST', '/api/trash/restore', { name });
      await reload();
      location.hash = `#/wpis/${slug}`;
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  }
  return (
    <>
      <h1>Kosz</h1>
      <p class="muted">Usunięte wpisy i zdjęcia leżą w <code>content-private/trash/</code>. Nic nie jest kasowane automatycznie. Przywrócony wpis wraca jako szkic.</p>
      {!state.trash.length && <p class="muted">Kosz nie zawiera wpisów.</p>}
      <ul class="list">
        {state.trash.map((item) => (
          <li class="row panel" key={item.name}>
            <strong>{item.slug}</strong>
            <span class="muted">usunięto {item.deletedAt.slice(0, 10)}</span>
            <span class="spacer" />
            <button onClick={() => void restore(item.name)}>Przywróć</button>
          </li>
        ))}
      </ul>
    </>
  );
}
