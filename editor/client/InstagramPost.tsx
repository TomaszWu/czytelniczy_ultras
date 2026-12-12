/** Okno „Post na Instagram”: podgląd opisu i zdjęć, stan wersji na stronie, wysyłka przez GitHub Action (docs/instagram.md). */
import { useEffect, useState } from 'preact/hooks';
import { api, type Issue } from './api.ts';
import { Issues, useToast } from './ui.tsx';

const LIMIT = 2200;

interface Run {
  status: string;
  conclusion: string;
  createdAt: string;
  url: string;
}

interface Preview {
  caption: string;
  address: string;
  hashtags: string[];
  images: { label: string; url: string }[];
  problems: Issue[];
  published: boolean;
  unsent: boolean;
  live?: { state: 'same' | 'different' | 'missing' | 'error'; message?: string };
  gh?: { ok: boolean; message?: string };
  runs: Run[];
}

const runLabel = (run: Run) =>
  run.status !== 'completed' ? '⏳ w toku' : run.conclusion === 'success' ? '✓ opublikowano' : run.conclusion === 'cancelled' ? 'anulowano' : '✗ nie udało się';

export function InstagramPost({ slug, onClose }: { slug: string; onClose: () => void }) {
  const toast = useToast();
  const [data, setData] = useState<Preview | null>(null);
  const [again, setAgain] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = () => api<Preview>('GET', `/api/entries/${slug}/instagram`).then(setData, (e) => toast(e.message, 'error'));
  useEffect(() => {
    void load();
  }, [slug]);

  // Po uruchomieniu wysyłki odświeżamy stan, dopóki przebieg trwa.
  const running = data?.runs.some((r) => r.status !== 'completed');
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => void load(), 8000);
    return () => clearTimeout(timer);
  }, [data]);

  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast('Skopiowano.'), () => toast('Przeglądarka zablokowała schowek.', 'error'));

  async function send() {
    if (!data) return;
    const sentBefore = data.runs.some((r) => r.conclusion === 'success');
    const question = `${sentBefore ? 'Ten wpis był już wysyłany na Instagram. ' : ''}Opublikować post na Instagramie? Zobaczą go Twoi obserwujący — cofnąć można tylko usuwając post w aplikacji.`;
    if (!confirm(question)) return;
    setBusy(true);
    try {
      await api('POST', `/api/entries/${slug}/instagram`, { again });
      toast('Wysyłka uruchomiona — zwykle trwa około minuty.');
      setTimeout(() => void load(), 4000);
    } catch (error) {
      toast((error as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const blocked = !data || !data.published || data.problems.some((p) => p.level === 'error') || data.live?.state !== 'same' || !data.gh?.ok || running;

  return (
    <div class="modal" role="dialog" aria-modal="true" aria-label="Post na Instagram">
      <div class="bar">
        <strong>Post na Instagram</strong>
        <span class="spacer" />
        <button onClick={() => void load()}>Odśwież</button>
        <button class="primary" autoFocus onClick={onClose}>Zamknij</button>
      </div>
      {!data ? (
        <p class="muted igpost">Składam post…</p>
      ) : (
        <div class="igpost">
          <section>
            <h2>Zdjęcie</h2>
            <p class="muted">Fotografia główna książki w formacie 4:5 — lekko przycięta (najwyżej 15%) albo cała z marginesem. Plik we wpisie się nie zmienia.</p>
            <ol class="thumbs igpost__images">
              {data.images.map((image) => (
                <li>
                  <img src={image.url} alt="" loading="lazy" />
                  <span class="muted">{image.label}</span>
                </li>
              ))}
            </ol>
          </section>

          <section>
            <h2>Opis</h2>
            <p class="muted">Recenzja i błędy zostają na blogu — opis zaprasza pod adres wpisu. Linki na Instagramie nie są klikalne, dlatego „link w bio”: ustaw w profilu adres bloga.</p>
            <p class={data.caption.length > LIMIT ? 'unsaved' : 'muted'}>{data.caption.length} / {LIMIT} znaków · hasztagi: {data.hashtags.length}</p>
            <pre class="igpost__text">{data.caption}</pre>
            <button onClick={() => void copy(data.caption)}>Kopiuj opis</button>
          </section>

          <section>
            <h2>Kontrola</h2>
            <Issues issues={data.problems} />
          </section>

          <section>
            <h2>Wysyłka</h2>
            {!data.published ? (
              <p class="notice warning">Na Instagram można wysłać tylko opublikowany wpis.</p>
            ) : (
              <>
                {data.unsent && <p class="notice warning">Masz zmiany, które nie są jeszcze na stronie. Instagram dostanie wersję ze strony — najpierw wyślij zmiany w zakładce „Publikacja”.</p>}
                {data.live?.state === 'same' && <p class="ok">✓ Na stronie jest dokładnie ta wersja posta.</p>}
                {data.live?.state === 'different' && <p class="notice warning">Wersja na stronie różni się od podglądu. Wyślij zmiany na stronę i poczekaj kilka minut na wdrożenie.</p>}
                {data.live && data.live.state !== 'same' && data.live.state !== 'different' && <p class="notice warning">{data.live.message}</p>}
                {data.gh && !data.gh.ok && <p class="notice error">{data.gh.message}</p>}
                {data.runs.length > 0 && (
                  <ul class="igpost__runs">
                    {data.runs.map((run) => (
                      <li>
                        {new Date(run.createdAt).toLocaleString('pl-PL')} — {runLabel(run)} · <a href={run.url} target="_blank" rel="noopener">szczegóły</a>
                      </li>
                    ))}
                  </ul>
                )}
                <label class="check">
                  <input type="checkbox" checked={again} onChange={(e) => setAgain(e.currentTarget.checked)} />
                  Wyślij, nawet jeśli identyczny post już jest na Instagramie
                </label>
                <div class="row">
                  <button class="primary" disabled={blocked || busy} onClick={() => void send()}>{busy ? 'Uruchamiam…' : running ? 'Wysyłka w toku…' : 'Wyślij na Instagram'}</button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
