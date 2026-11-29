/**
 * Operacje Git dla panelu. Żadna nie wykonuje się „sama”: wywołuje je tylko jawne kliknięcie.
 * Nigdy nie używamy --force; commit obejmuje wyłącznie wskazane ścieżki treści.
 */
import { execFile } from 'node:child_process';
import { realpath } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);

export interface Change {
  path: string;
  status: 'nowy' | 'zmieniony' | 'usunięty';
}

export interface GitState {
  repo: boolean;
  branch?: string;
  remote?: boolean;
  /** Commity zapisane lokalnie, ale jeszcze niewysłane. */
  ahead: number;
  changes: Change[];
}

export const CONTENT_PATHS = ['src/content/books', 'src/data'];

export function createGit(root: string) {
  const git = async (...args: string[]) => {
    const { stdout } = await run('git', args, {
      cwd: root,
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
      timeout: 120_000,
    });
    return stdout;
  };
  const tryGit = (...args: string[]) => git(...args).then((s) => s.trim(), () => undefined);

  async function isRepo(): Promise<boolean> {
    const top = await tryGit('rev-parse', '--show-toplevel');
    // Tylko repozytorium, którego korzeniem jest katalog projektu (nie np. katalog domowy).
    return Boolean(top) && (await realpath(top!)) === (await realpath(root));
  }

  async function changes(paths: string[] = []): Promise<Change[]> {
    const out = await git('status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames', '--', ...paths);
    return out
      .split('\0')
      .filter(Boolean)
      .map((line) => {
        const code = line.slice(0, 2);
        return {
          path: line.slice(3),
          status: code.includes('D') ? 'usunięty' : code.includes('?') || code.includes('A') ? 'nowy' : 'zmieniony',
        } satisfies Change;
      });
  }

  async function state(): Promise<GitState> {
    if (!(await isRepo())) return { repo: false, ahead: 0, changes: [] };
    const branch = await tryGit('branch', '--show-current');
    const remote = Boolean(await tryGit('remote'));
    const ahead = Number((await tryGit('rev-list', '--count', '@{u}..HEAD')) ?? (remote ? await tryGit('rev-list', '--count', 'HEAD') : 0)) || 0;
    return { repo: true, branch, remote, ahead, changes: await changes() };
  }

  async function init(): Promise<void> {
    if (await isRepo()) return;
    await git('init', '-b', 'main');
    await git('add', '-A');
    await git('commit', '-m', 'Pierwsza wersja serwisu');
  }

  async function commit(files: string[], message: string): Promise<string> {
    if (!files.length) throw new Error('Nie wybrano żadnych zmian.');
    if (files.some((f) => !CONTENT_PATHS.some((base) => f.startsWith(`${base}/`)) || f.includes('..'))) {
      throw new Error('Panel może zatwierdzać tylko pliki treści.');
    }
    await git('add', '-A', '--', ...files);
    await git('commit', '-m', message, '--', ...files);
    return (await git('rev-parse', '--short', 'HEAD')).trim();
  }

  async function push(): Promise<void> {
    const upstream = await tryGit('rev-parse', '--abbrev-ref', '@{u}');
    if (upstream) await git('push');
    else await git('push', '-u', 'origin', 'HEAD');
  }

  return { state, changes, init, commit, push, isRepo };
}

export function gitMessage(error: unknown): string {
  const e = error as { stderr?: string; message: string };
  return (e.stderr || e.message).trim();
}
