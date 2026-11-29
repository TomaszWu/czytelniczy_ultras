import path from 'node:path';
import type { Status } from './schema.ts';

export interface Workspace {
  root: string;
  demo: boolean;
  dirs: Record<Status, string> & {
    trash: string;
    originals: string;
    import: string;
    cache: string;
    private: string;
    data: string;
  };
}

/** Tryb demonstracyjny trzyma przykładowe treści w osobnym katalogu `demo/`, który nie trafia do repozytorium. */
export function workspace(root = process.cwd(), demo = process.env.ULTRAS_DEMO === '1'): Workspace {
  const abs = path.resolve(root);
  const privateDir = path.join(abs, demo ? 'demo/private' : 'content-private');
  return {
    root: abs,
    demo,
    dirs: {
      published: path.join(abs, demo ? 'demo/books' : 'src/content/books'),
      draft: path.join(privateDir, 'drafts'),
      archived: path.join(privateDir, 'archive'),
      trash: path.join(privateDir, 'trash'),
      originals: path.join(privateDir, 'originals'),
      import: path.join(privateDir, 'import'),
      cache: path.join(privateDir, 'cache'),
      private: privateDir,
      data: path.join(abs, 'src/data'),
    },
  };
}

/** Zwraca ścieżkę wewnątrz `base` albo rzuca błąd (ochrona przed ../ i ścieżkami absolutnymi). */
export function inside(base: string, ...parts: string[]): string {
  const resolved = path.resolve(base, ...parts);
  const rel = path.relative(base, resolved);
  if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    throw new Error('Niedozwolona ścieżka pliku');
  }
  return resolved;
}
