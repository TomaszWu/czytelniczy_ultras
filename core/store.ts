/** Odczyt i zapis wpisów na dysku. Status wpisu wynika z katalogu, w którym leży. */
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { z } from 'zod';
import { parseDocument, serializeDocument } from './frontmatter.ts';
import { newId } from './ids.ts';
import { sha256, processImage, type PhotoKind } from './images.ts';
import { findMarks } from './marks.ts';
import { inside, type Workspace } from './paths.ts';
import { categorySchema, settingsSchema, storedBookSchema, type Book, type Category, type Settings, type Status } from './schema.ts';
import { isSafeSlug, slugify, uniqueSlug } from './slug.ts';

export const STATUSES: Status[] = ['published', 'draft', 'archived'];

export interface Entry {
  slug: string;
  status: Status;
  dir: string;
  data: Book;
  body: string;
  /** Skrót zawartości pliku — chroni przed nadpisaniem zmian zrobionych w międzyczasie. */
  revision: string;
}

export interface BrokenEntry {
  slug: string;
  status: Status;
  error: string;
}

export class ConflictError extends Error {}
export class NotFoundError extends Error {}

export const today = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

export function describeError(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues.map((i) => `${i.path.join('.') || 'wpis'}: ${i.message}`).join('; ');
  }
  return error instanceof Error ? error.message : String(error);
}

export async function writeAtomic(file: string, content: string | Buffer): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, content);
  await rename(tmp, file);
}

export function referencedFiles(book: Book): string[] {
  return [...book.photos, ...book.errors.flatMap((e) => e.photos)].map((p) => p.file.replace(/^\.\//, ''));
}

/**
 * Nowe zdjęcia błędów dostają obszar czerwonego zaznaczenia autora (`focus`, core/marks.ts):
 * miniatura w Erracie pokazuje wtedy ten fragment. Zdjęcia już obecne we wpisie zostają bez zmian.
 */
async function markNewErrorPhotos(dir: string, before: Book, after: Book) {
  const known = new Set(referencedFiles(before));
  for (const photo of after.errors.flatMap((e) => e.photos)) {
    const name = photo.file.replace(/^\.\//, '');
    if (photo.focus !== undefined || known.has(name)) continue;
    const file = inside(dir, name);
    if (!existsSync(file)) continue;
    const focus = await findMarks(file).catch(() => undefined);
    if (focus) photo.focus = focus;
  }
}

export function createStore(ws: Workspace) {
  const entryDir = (status: Status, slug: string) => {
    if (!isSafeSlug(slug)) throw new Error(`Nieprawidłowy identyfikator wpisu: ${slug}`);
    return inside(ws.dirs[status], slug);
  };

  async function read(status: Status, slug: string): Promise<Entry> {
    const dir = entryDir(status, slug);
    const source = await readFile(path.join(dir, 'index.md'), 'utf8');
    const { data, body } = parseDocument(source);
    return { slug, status, dir, data: storedBookSchema.parse(data), body, revision: sha256(Buffer.from(source)) };
  }

  async function slugsIn(status: Status): Promise<string[]> {
    try {
      const items = await readdir(ws.dirs[status], { withFileTypes: true });
      return items.filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
  }

  async function list(statuses: Status[] = STATUSES): Promise<{ entries: Entry[]; broken: BrokenEntry[] }> {
    const entries: Entry[] = [];
    const broken: BrokenEntry[] = [];
    for (const status of statuses) {
      for (const slug of await slugsIn(status)) {
        try {
          entries.push(await read(status, slug));
        } catch (error) {
          broken.push({ slug, status, error: describeError(error) });
        }
      }
    }
    return { entries, broken };
  }

  async function takenSlugs(): Promise<Set<string>> {
    const all = await Promise.all(STATUSES.map(slugsIn));
    return new Set(all.flat());
  }

  async function locate(slug: string): Promise<Status> {
    for (const status of STATUSES) {
      if (existsSync(path.join(entryDir(status, slug), 'index.md'))) return status;
    }
    throw new NotFoundError(`Nie znaleziono wpisu „${slug}”.`);
  }

  async function get(slug: string): Promise<Entry> {
    return read(await locate(slug), slug);
  }

  async function write(status: Status, slug: string, data: Book, body: string): Promise<Entry> {
    const parsed = storedBookSchema.parse(data);
    await writeAtomic(path.join(entryDir(status, slug), 'index.md'), serializeDocument(parsed, body));
    return read(status, slug);
  }

  function blankBook(partial: Partial<Book> = {}): Book {
    const now = new Date().toISOString();
    return storedBookSchema.parse({
      id: newId('b'),
      createdAt: now,
      updatedAt: now,
      editions: [{ id: 'w1' }],
      ...partial,
    });
  }

  async function create(partial: Partial<Book> = {}, body = ''): Promise<Entry> {
    const book = blankBook(partial);
    const base = slugify(book.title) || `szkic-${book.id.slice(2, 8)}`;
    const slug = uniqueSlug(base, await takenSlugs());
    return write('draft', slug, book, body);
  }

  async function moveToTrash(source: string, label: string): Promise<string> {
    await mkdir(ws.dirs.trash, { recursive: true });
    const target = path.join(ws.dirs.trash, `${new Date().toISOString().replace(/[:.]/g, '-')}__${label}`);
    await rename(source, target);
    return target;
  }

  async function save(slug: string, data: Book, body: string, revision?: string): Promise<Entry> {
    const current = await get(slug);
    if (revision && revision !== current.revision) {
      throw new ConflictError('Ten wpis został w międzyczasie zmieniony (w innym oknie lub ręcznie). Odśwież go przed zapisem.');
    }
    const next = storedBookSchema.parse({
      ...data,
      id: current.data.id,
      createdAt: current.data.createdAt,
      urlLocked: current.data.urlLocked,
      sources: data.sources.length ? data.sources : current.data.sources,
      updatedAt: new Date().toISOString(),
    });
    await markNewErrorPhotos(current.dir, current.data, next);
    const saved = await write(current.status, slug, next, body);
    // Zdjęcia usunięte z wpisu trafiają do kosza (nie znikają bezpowrotnie).
    const kept = new Set(referencedFiles(next));
    for (const file of referencedFiles(current.data)) {
      const full = inside(current.dir, file);
      if (!kept.has(file) && existsSync(full)) await moveToTrash(full, `${slug}__${file}`);
    }
    return saved;
  }

  /** Zmiana adresu URL — dozwolona tylko, dopóki wpis nigdy nie był opublikowany. */
  async function renameSlug(slug: string, wanted: string): Promise<Entry> {
    const entry = await get(slug);
    if (entry.data.urlLocked || entry.status === 'published') {
      throw new Error('Adres opublikowanego wpisu jest stały, żeby nie psuć istniejących linków.');
    }
    const base = slugify(wanted);
    if (!base) throw new Error('Adres URL nie może być pusty.');
    if (base === slug) return entry;
    const next = uniqueSlug(base, await takenSlugs());
    await rename(entry.dir, entryDir(entry.status, next));
    await relocateOriginals(slug, next);
    return read(entry.status, next);
  }

  async function relocateOriginals(from: string, to: string) {
    const source = inside(ws.dirs.originals, from);
    if (existsSync(source)) await rename(source, inside(ws.dirs.originals, to)).catch(() => {});
  }

  async function setStatus(slug: string, target: Status): Promise<Entry> {
    let entry = await get(slug);
    if (entry.status === target) return entry;
    if (target === 'published' && slug.startsWith('szkic-') && entry.data.title && !entry.data.urlLocked) {
      entry = await renameSlug(slug, entry.data.title);
    }
    const data: Book = { ...entry.data, updatedAt: new Date().toISOString() };
    if (target === 'published') {
      data.publishedAt ??= today();
      data.urlLocked = true;
      // Przed publikacją usuwamy z katalogu pliki, do których nic się nie odwołuje.
      const used = new Set([...referencedFiles(data), 'index.md']);
      for (const file of await readdir(entry.dir)) {
        if (!used.has(file)) await moveToTrash(path.join(entry.dir, file), `${entry.slug}__${file}`);
      }
    }
    await write(entry.status, entry.slug, data, entry.body);
    await mkdir(ws.dirs[target], { recursive: true });
    await rename(entry.dir, entryDir(target, entry.slug));
    return read(target, entry.slug);
  }

  async function remove(slug: string): Promise<string> {
    const entry = await get(slug);
    return moveToTrash(entry.dir, `wpis__${slug}`);
  }

  async function listTrash() {
    try {
      const items = await readdir(ws.dirs.trash, { withFileTypes: true });
      return items
        .filter((d) => d.isDirectory() && d.name.includes('__wpis__'))
        .map((d) => ({ name: d.name, slug: d.name.split('__wpis__')[1]!, deletedAt: d.name.split('__')[0]! }))
        .sort((a, b) => b.name.localeCompare(a.name));
    } catch {
      return [];
    }
  }

  /** Przywrócone wpisy zawsze wracają jako szkice. */
  async function restore(name: string): Promise<Entry> {
    const item = (await listTrash()).find((t) => t.name === name);
    if (!item) throw new NotFoundError('Nie ma takiej pozycji w koszu.');
    const slug = uniqueSlug(item.slug, await takenSlugs());
    await mkdir(ws.dirs.draft, { recursive: true });
    await rename(inside(ws.dirs.trash, item.name), entryDir('draft', slug));
    return read('draft', slug);
  }

  /** Zapisuje zoptymalizowaną kopię w katalogu wpisu, a oryginał — prywatnie, poza repozytorium. */
  async function addPhoto(slug: string, input: Buffer, kind: PhotoKind) {
    const entry = await get(slug);
    const image = await processImage(input, kind);
    const target = inside(entry.dir, image.filename);
    if (!existsSync(target)) await writeAtomic(target, image.data);
    const original = inside(ws.dirs.originals, slug, `${image.sourceHash.slice(0, 12)}.${image.originalExt}`);
    if (!existsSync(original)) await writeAtomic(original, input);
    return { ...image, file: `./${image.filename}` };
  }

  async function categories(): Promise<Category[]> {
    try {
      const raw = parse(await readFile(path.join(ws.dirs.data, 'categories.yaml'), 'utf8')) ?? [];
      return z.array(categorySchema).parse(raw);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
  }

  async function saveCategories(next: Category[]): Promise<Category[]> {
    const parsed = z.array(categorySchema).parse(next);
    const ids = new Set(parsed.map((c) => c.id));
    if (ids.size !== parsed.length) throw new Error('Identyfikatory kategorii muszą być unikalne.');
    const { entries } = await list();
    const missing = entries.flatMap((e) => e.data.errors).find((e) => e.category && !ids.has(e.category));
    if (missing) throw new Error(`Kategoria „${missing.category}” jest używana — najpierw zmień ją w błędach.`);
    await writeAtomic(path.join(ws.dirs.data, 'categories.yaml'), stringify(parsed));
    return parsed;
  }

  async function settings(): Promise<Settings> {
    return settingsSchema.parse(parse(await readFile(path.join(ws.dirs.data, 'settings.yaml'), 'utf8')));
  }

  async function saveSettings(next: Settings): Promise<Settings> {
    const parsed = settingsSchema.parse(next);
    await writeAtomic(path.join(ws.dirs.data, 'settings.yaml'), stringify(parsed, { lineWidth: 0 }));
    return parsed;
  }

  return {
    ws, list, get, create, save, write, blankBook, setStatus, renameSlug, remove, restore, listTrash, addPhoto,
    categories, saveCategories, settings, saveSettings, takenSlugs, entryDir,
  };
}

export type Store = ReturnType<typeof createStore>;
