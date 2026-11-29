/** Podgląd to prawdziwa strona (te same komponenty i style) uruchomiona lokalnie ze szkicami. */
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

export function createPreview(root: string, port: number, demo: boolean) {
  let child: ChildProcess | null = null;
  let starting: Promise<string> | null = null;
  let log = '';
  const url = `http://127.0.0.1:${port}/`;

  async function start(): Promise<string> {
    if (child && child.exitCode === null) return starting ?? url;
    log = '';
    child = spawn(
      process.execPath,
      [path.join(root, 'node_modules/astro/bin/astro.mjs'), 'dev', '--host', '127.0.0.1', '--port', String(port), '--ignore-lock'],
      { cwd: root, env: { ...process.env, ULTRAS_PREVIEW: '1', BASE_PATH: '/', ...(demo && { ULTRAS_DEMO: '1' }) } },
    );
    const collect = (chunk: Buffer) => (log = (log + chunk.toString()).slice(-8000));
    child.stdout?.on('data', collect);
    child.stderr?.on('data', collect);
    starting = (async () => {
      for (let i = 0; i < 160; i++) {
        if (child!.exitCode !== null) throw new Error(`Nie udało się uruchomić podglądu:\n${log}`);
        if (await fetch(url).then(() => true, () => false)) return url;
        await new Promise((r) => setTimeout(r, 250));
      }
      throw new Error(`Podgląd nie odpowiada:\n${log}`);
    })().finally(() => (starting = null));
    return starting;
  }

  const stop = () => {
    child?.kill();
    child = null;
  };

  return { start, stop, url, log: () => log };
}
