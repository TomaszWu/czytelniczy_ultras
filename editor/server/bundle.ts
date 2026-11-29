import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

/** Interfejs panelu budujemy w pamięci przy starcie — nic nie trafia na dysk ani do strony publicznej. */
export async function buildClient(root: string) {
  const result = await build({
    entryPoints: [path.join(root, 'editor/client/main.tsx')],
    bundle: true,
    write: false,
    format: 'esm',
    target: 'es2022',
    jsx: 'automatic',
    jsxImportSource: 'preact',
    minify: true,
    logLevel: 'error',
    absWorkingDir: root,
  });
  return { js: result.outputFiles[0]!.text, css: await readFile(path.join(root, 'editor/client/styles.css'), 'utf8') };
}
