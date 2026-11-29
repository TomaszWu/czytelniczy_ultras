/** Próbny build przed publikacją — ten sam, który wykona GitHub Actions. */
import { spawn } from 'node:child_process';
import path from 'node:path';

export interface BuildResult {
  ok: boolean;
  log: string;
}

export function runBuild(root: string): Promise<BuildResult> {
  return new Promise((resolve) => {
    const env = { ...process.env, PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ''}` };
    delete (env as Record<string, string | undefined>).ULTRAS_PREVIEW;
    const child = spawn('npm', ['run', 'build'], { cwd: root, env });
    let log = '';
    const collect = (chunk: Buffer) => (log = (log + chunk.toString()).slice(-20000));
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('error', (error) => resolve({ ok: false, log: error.message }));
    // eslint-disable-next-line no-control-regex
    child.on('close', (code) => resolve({ ok: code === 0, log: log.replace(/\x1b\[[0-9;]*m/g, '') }));
  });
}
