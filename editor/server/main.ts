/** npm run editor — lokalny panel redakcyjny (tylko na tym komputerze). */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { workspace } from '../../core/paths.ts';
import { createEditor } from './app.ts';
import { buildClient } from './bundle.ts';

if (existsSync('.env')) process.loadEnvFile('.env');

const ws = workspace();
if (!existsSync(path.join(ws.root, 'astro.config.mjs'))) {
  console.error('Uruchom panel w katalogu projektu: npm run editor');
  process.exit(1);
}
const port = Number(process.env.ULTRAS_EDITOR_PORT) || 4400;
const editor = createEditor({ ws, port, previewPort: Number(process.env.ULTRAS_PREVIEW_PORT) || port + 1, client: await buildClient(ws.root) });

editor.server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${port} jest zajęty — czy panel już działa?` : error.message);
  process.exit(1);
});

// Wyłącznie localhost: panel nie jest dostępny z sieci.
editor.server.listen(port, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${port}/`;
  console.log(`\n  Panel redakcyjny: ${url}${ws.demo ? '  (tryb demonstracyjny)' : ''}\n  Zakończ: Ctrl+C\n`);
  if (process.platform === 'darwin' && !process.env.ULTRAS_NO_OPEN) spawn('open', [url], { stdio: 'ignore' }).unref();
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    editor.close();
    process.exit(0);
  });
}
process.on('exit', () => editor.close());
