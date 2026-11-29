/**
 * Dostęp do eksportu Meta: katalog, plik ZIP lub kilka ZIP-ów (Meta dzieli duże eksporty).
 * Czytamy wyłącznie pliki wskazane przez importer — nigdy wiadomości ani listy obserwujących.
 */
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import yauzl from 'yauzl';

const MAX_ENTRY = 200 * 1024 * 1024;

export interface Source {
  names: string[];
  read(name: string): Promise<Buffer>;
  close(): void;
}

function openZip(file: string): Promise<Source> {
  return new Promise((resolve, reject) => {
    // yauzl sam odrzuca nazwy z „..” i ścieżki bezwzględne.
    yauzl.open(file, { lazyEntries: true, autoClose: false }, (error, zip) => {
      if (error) return reject(new Error(`Nie można otworzyć archiwum ${path.basename(file)}: ${error.message}`));
      const entries = new Map<string, yauzl.Entry>();
      zip.on('entry', (entry: yauzl.Entry) => {
        if (!entry.fileName.endsWith('/')) entries.set(entry.fileName, entry);
        zip.readEntry();
      });
      zip.on('error', (e) => reject(new Error(`Uszkodzone archiwum ${path.basename(file)}: ${e.message}`)));
      zip.on('end', () =>
        resolve({
          names: [...entries.keys()],
          close: () => zip.close(),
          read: (name) =>
            new Promise((ok, fail) => {
              const entry = entries.get(name);
              if (!entry) return fail(new Error(`Brak pliku w archiwum: ${name}`));
              if (entry.uncompressedSize > MAX_ENTRY) return fail(new Error(`Zbyt duży plik w archiwum: ${name}`));
              zip.openReadStream(entry, (e, stream) => {
                if (e) return fail(e);
                const chunks: Buffer[] = [];
                stream.on('data', (c: Buffer) => chunks.push(c));
                stream.on('error', fail);
                stream.on('end', () => ok(Buffer.concat(chunks)));
              });
            }),
        }),
      );
      zip.readEntry();
    });
  });
}

async function openDirectory(dir: string): Promise<Source> {
  const root = await realpath(dir);
  const names: string[] = [];
  const zips: string[] = [];
  async function walk(current: string, depth: number) {
    for (const item of await readdir(current, { withFileTypes: true })) {
      if (item.name.startsWith('.') || item.isSymbolicLink()) continue;
      const full = path.join(current, item.name);
      if (item.isDirectory() && depth < 8) await walk(full, depth + 1);
      else if (item.isFile()) {
        if (depth === 0 && item.name.toLowerCase().endsWith('.zip')) zips.push(full);
        else names.push(path.relative(root, full).split(path.sep).join('/'));
      }
    }
  }
  await walk(root, 0);
  const plain: Source = {
    names,
    close() {},
    async read(name) {
      const full = await realpath(path.join(root, name));
      if (!full.startsWith(root + path.sep)) throw new Error('Niedozwolona ścieżka w eksporcie');
      if ((await stat(full)).size > MAX_ENTRY) throw new Error(`Zbyt duży plik: ${name}`);
      return readFile(full);
    },
  };
  if (!zips.length) return plain;
  return combine([plain, ...(await Promise.all(zips.map(openZip)))]);
}

function combine(sources: Source[]): Source {
  const owner = new Map<string, Source>();
  for (const source of sources) for (const name of source.names) if (!owner.has(name)) owner.set(name, source);
  return {
    names: [...owner.keys()],
    read: (name) => {
      const source = owner.get(name);
      return source ? source.read(name) : Promise.reject(new Error(`Brak pliku: ${name}`));
    },
    close: () => sources.forEach((s) => s.close()),
  };
}

export async function openSource(paths: string[]): Promise<Source> {
  if (!paths.length) throw new Error('Nie wskazano archiwum ani katalogu.');
  const sources = await Promise.all(
    paths.map(async (p) => {
      const info = await stat(p).catch(() => {
        throw new Error(`Nie znaleziono: ${p}`);
      });
      if (info.isDirectory()) return openDirectory(p);
      if (!p.toLowerCase().endsWith('.zip')) throw new Error('Wskaż plik .zip albo rozpakowany katalog.');
      return openZip(p);
    }),
  );
  return sources.length === 1 ? sources[0]! : combine(sources);
}
