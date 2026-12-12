/**
 * Instagram w panelu (docs/instagram.md): podgląd posta, porównanie z wersją na opublikowanej stronie
 * i uruchomienie GitHub Action `instagram.yml` przez GitHub CLI (`gh`). Sam panel nie łączy się z Instagramem
 * i nie zna tokenu — ten jest tylko w sekretach repozytorium.
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { buildPost, type PublishedPost } from '../../core/instagram.ts';
import type { Settings } from '../../core/schema.ts';
import type { Entry } from '../../core/store.ts';

const run = promisify(execFile);
export const WORKFLOW = 'instagram.yml';

/** Panel bywa uruchamiany z Terminala bez pełnej ścieżki PATH — szukamy `gh` także w typowych miejscach. */
function ghBinary(): string {
  const candidates = [path.join(os.homedir(), '.local/bin/gh'), '/opt/homebrew/bin/gh', '/usr/local/bin/gh'];
  return candidates.find((c) => existsSync(c)) ?? 'gh';
}

export function createInstagram(root: string) {
  const gh = async (...args: string[]) =>
    (await run(ghBinary(), args, { cwd: root, timeout: 30_000, env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' } })).stdout;

  function post(entry: Entry, settings: Settings) {
    return buildPost(entry.data, entry.slug, settings.siteUrl, settings.instagramHashtags);
  }

  /** Co jest teraz na stronie: tego użyje GitHub Action. */
  async function live(slug: string, settings: Settings): Promise<{ state: 'missing' | 'error'; message: string } | { state: 'ok'; post: PublishedPost }> {
    if (!settings.siteUrl) return { state: 'error', message: 'Brak adresu strony w Ustawieniach.' };
    const url = new URL(`instagram/${slug}.json`, settings.siteUrl.replace(/\/?$/, '/'));
    try {
      const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
      if (response.status === 404) return { state: 'missing', message: 'Strona jeszcze nie ma tego posta — wyślij zmiany na stronę i poczekaj na wdrożenie.' };
      if (!response.ok) return { state: 'error', message: `Strona odpowiedziała HTTP ${response.status}.` };
      return { state: 'ok', post: (await response.json()) as PublishedPost };
    } catch {
      return { state: 'error', message: 'Nie udało się połączyć ze stroną — sprawdź internet.' };
    }
  }

  async function ghStatus(): Promise<{ ok: boolean; message?: string }> {
    try {
      await gh('auth', 'status');
      return { ok: true };
    } catch (error) {
      const missing = (error as NodeJS.ErrnoException).code === 'ENOENT';
      return { ok: false, message: missing ? 'Brak programu GitHub CLI (gh). Zainstaluj: brew install gh, potem gh auth login.' : 'GitHub CLI nie jest zalogowany: w Terminalu wpisz gh auth login.' };
    }
  }

  /** Ostatnie wysyłki tego wpisu (nazwa przebiegu „Instagram: <adres>”). */
  async function runs(slug: string) {
    try {
      const list = JSON.parse(await gh('run', 'list', '--workflow', WORKFLOW, '--limit', '30', '--json', 'displayTitle,status,conclusion,createdAt,url')) as {
        displayTitle: string;
        status: string;
        conclusion: string;
        createdAt: string;
        url: string;
      }[];
      return list.filter((r) => r.displayTitle === `Instagram: ${slug}`).slice(0, 5);
    } catch {
      return [];
    }
  }

  async function dispatch(slug: string, again: boolean) {
    await gh('workflow', 'run', WORKFLOW, '-f', `slug=${slug}`, '-f', `ponownie=${again}`);
  }

  return { post, live, ghStatus, runs, dispatch };
}

/** Lokalny podgląd i strona dają ten sam post? (Porównujemy opis i liczbę zdjęć.) */
export function samePost(local: ReturnType<typeof buildPost>, published: PublishedPost): boolean {
  return local.caption === published.caption && local.images.length === published.images.length;
}
