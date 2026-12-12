/** API panelu redakcyjnego. Wszystko dzieje się lokalnie, na plikach projektu. */
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import sharp from 'sharp';
import { stats, byNewest, verdict } from '../../core/catalog.ts';
import { serializeDocument } from '../../core/frontmatter.ts';
import { createGit, gitMessage, CONTENT_PATHS, type GitState } from '../../core/git.ts';
import { dHash, MAX_UPLOAD_BYTES, sha256 } from '../../core/images.ts';
import { lookupIsbn } from '../../core/isbn-lookup.ts';
import { inside, workspace, type Workspace } from '../../core/paths.ts';
import { storedBookSchema, type Book, type Status } from '../../core/schema.ts';
import { ConflictError, createStore, describeError, NotFoundError, STATUSES, type Entry } from '../../core/store.ts';
import { photoIndex, samePhoto, validateEntry, validateSite } from '../../core/validate.ts';
import { aiAvailable, createAiClassifier } from '../../importer/ai.ts';
import { applyPlan } from '../../importer/apply.ts';
import { loadPlan, savePlan, scan } from '../../importer/plan.ts';
import { openSource, type Source } from '../../importer/source.ts';
import type { ImportPlan, PlanGroup } from '../../importer/types.ts';
import { runBuild } from './build.ts';
import { createRouter, HttpError, readBody, readJson, send, sendJson } from './http.ts';
import { createInstagram, samePost } from './instagram.ts';
import { createPreview } from './preview.ts';
import { renderInstagramImage } from '../../core/instagram.ts';

const MAX_ZIP = 20 * 1024 ** 3;

export interface EditorOptions {
  ws?: Workspace;
  port: number;
  previewPort: number;
  client: { js: string; css: string };
}

export function createEditor({ ws = workspace(), port, previewPort, client }: EditorOptions) {
  const store = createStore(ws);
  const git = createGit(ws.root);
  const preview = createPreview(ws.root, previewPort, ws.demo);
  const instagram = createInstagram(ws.root);
  const token = randomBytes(24).toString('hex');
  const cookie = `ultras_${port}`;
  const router = createRouter();
  const progress = { running: false, done: 0, total: 0 };
  let publishing = false;
  let importSource: { key: string; source: Promise<Source> } | null = null;

  const sameToken = (value: string | undefined) =>
    Boolean(value) && value!.length === token.length && timingSafeEqual(Buffer.from(value!), Buffer.from(token));

  const gitState = (): Promise<GitState> =>
    ws.demo ? Promise.resolve({ repo: false, ahead: 0, changes: [] }) : git.state().catch(() => ({ repo: false, ahead: 0, changes: [] }));

  const slugOfChange = (file: string) => /^src\/content\/books\/([^/]+)\//.exec(file)?.[1];

  function summary(entry: Entry, changed: Set<string>) {
    const d = entry.data;
    return {
      slug: entry.slug,
      status: entry.status,
      title: d.title,
      authors: d.authors,
      publishers: d.editions.map((e) => e.publisher).filter(Boolean),
      tags: d.tags,
      publishedAt: d.publishedAt,
      updatedAt: d.updatedAt,
      cover: d.photos[0]?.file.slice(2),
      errors: d.errors.length,
      verdict: verdict(d).kind,
      needsReview: d.needsReview.length > 0,
      dirty: changed.has(entry.slug),
    };
  }

  // ---------- Wpisy ----------

  router.add('GET', '/api/state', async () => {
    const [{ entries, broken }, state, categories, settings, trash] = await Promise.all([
      store.list(),
      gitState(),
      store.categories(),
      store.settings(),
      store.listTrash(),
    ]);
    // Po usunięciu wpisu z publikacji jego pliki widnieją w Git jako „usunięte”.
    const changed = new Set(state.changes.map((c) => slugOfChange(c.path)).filter((s): s is string => Boolean(s)));
    const totals = stats(entries.filter((e) => e.status === 'published'));
    const unique = (values: (string | undefined)[]) => [...new Set(values.filter((v): v is string => Boolean(v)))].sort((a, b) => a.localeCompare(b, 'pl'));
    const editions = entries.flatMap((e) => e.data.editions);
    return {
      demo: ws.demo,
      entries: entries.sort(byNewest).map((e) => summary(e, changed)),
      broken,
      stats: totals,
      categories,
      settings,
      trash,
      git: state,
      known: {
        authors: unique(entries.flatMap((e) => e.data.authors)),
        publishers: unique(editions.map((e) => e.publisher)),
        translators: unique(editions.flatMap((e) => e.translators)),
        tags: unique(entries.flatMap((e) => e.data.tags)),
      },
    };
  });

  async function detail(slug: string) {
    const entry = await store.get(slug);
    return { slug: entry.slug, status: entry.status, data: entry.data, body: entry.body, revision: entry.revision, issues: await validateEntry(store, entry) };
  }

  router.add('GET', '/api/entries/:slug', ({ params }) => detail(params.slug!));

  router.add('POST', '/api/entries', async ({ req }) => {
    const { title } = await readJson<{ title?: string }>(req);
    const entry = await store.create({ title: title?.trim() ?? '' });
    return { slug: entry.slug };
  });

  router.add('PUT', '/api/entries/:slug', async ({ req, params }) => {
    const input = await readJson<{ data: Book; body: string; revision: string }>(req);
    const data = storedBookSchema.parse(input.data);
    const current = await store.get(params.slug!);
    for (const file of [...data.photos, ...data.errors.flatMap((e) => e.photos)].map((p) => p.file)) {
      if (!existsSync(inside(current.dir, file))) throw new HttpError(400, `Brakuje pliku ${file}. Wgraj zdjęcie ponownie.`);
    }
    if (current.status === 'published') {
      // Wpis opublikowany nie może zostać zapisany w stanie, który zepsułby build.
      const blocking = (await validateEntry(store, { ...current, data, body: input.body })).filter(
        (i) => i.level === 'error' && !i.message.startsWith('Zdjęcie'),
      );
      if (blocking.length) {
        throw new HttpError(422, `Ten wpis jest opublikowany, więc musi pozostać kompletny: ${blocking.map((i) => i.message).join(' ')}`);
      }
    }
    await store.save(params.slug!, data, String(input.body ?? ''), input.revision);
    return detail(params.slug!);
  });

  router.add('POST', '/api/entries/:slug/status', async ({ req, params }) => {
    const { status } = await readJson<{ status: Status }>(req);
    if (!STATUSES.includes(status)) throw new HttpError(400, 'Nieznany status.');
    const entry = await store.get(params.slug!);
    if (status === 'published') {
      const blocking = (await validateEntry(store, { ...entry, status: 'draft' })).filter((i) => i.level === 'error');
      if (blocking.length) throw new HttpError(422, blocking.map((i) => i.message).join(' '));
    }
    const moved = await store.setStatus(params.slug!, status);
    return { slug: moved.slug, status: moved.status };
  });

  router.add('POST', '/api/entries/:slug/slug', async ({ req, params }) => {
    const { slug } = await readJson<{ slug: string }>(req);
    return { slug: (await store.renameSlug(params.slug!, slug)).slug };
  });

  router.add('DELETE', '/api/entries/:slug', async ({ params }) => {
    await store.remove(params.slug!);
    return { ok: true };
  });

  router.add('POST', '/api/trash/restore', async ({ req }) => {
    const { name } = await readJson<{ name: string }>(req);
    return { slug: (await store.restore(name)).slug };
  });

  router.add('POST', '/api/entries/:slug/photos', async ({ req, params, url }) => {
    const kind = url.searchParams.get('kind') === 'error' ? 'error' : 'cover';
    const input = await readBody(req, MAX_UPLOAD_BYTES);
    let added;
    try {
      added = await store.addPhoto(params.slug!, input, kind);
    } catch (error) {
      if (error instanceof NotFoundError) throw error;
      throw new HttpError(400, (error as Error).message);
    }
    const mine = { sha: sha256(added.data), dhash: await dHash(added.data) };
    const { entries } = await store.list();
    const duplicates = (await photoIndex(store, entries))
      .filter((p) => samePhoto(p, mine) && !(p.slug === params.slug && `./${p.name}` === added.file))
      .map((p) => p.slug);
    return { file: added.file, width: added.width, height: added.height, duplicates: [...new Set(duplicates)] };
  });

  router.add('GET', '/media/:slug/:file', async ({ res, params, url }) => {
    const entry = await store.get(params.slug!);
    const file = inside(entry.dir, params.file!);
    if (!/\.(webp|avif|jpe?g|png)$/i.test(file) || !existsSync(file)) throw new HttpError(404, 'Nie ma takiego pliku.');
    const width = Number(url.searchParams.get('w'));
    const data = width
      ? await sharp(file).resize({ width: Math.min(width, 800), withoutEnlargement: true }).webp().toBuffer()
      : await readFile(file);
    send(res, 200, data, 'image/webp');
  });

  router.add('GET', '/api/entries/:slug/export', async ({ params }) => {
    const entry = await store.get(params.slug!);
    const d = entry.data;
    return {
      filename: `${entry.slug}.md`,
      content: serializeDocument({ title: d.title, authors: d.authors, publishedAt: d.publishedAt }, entry.body),
    };
  });

  // ---------- Instagram (docs/instagram.md) ----------

  router.add('GET', '/api/entries/:slug/instagram', async ({ params }) => {
    const [entry, settings, state] = await Promise.all([store.get(params.slug!), store.settings(), gitState()]);
    const post = instagram.post(entry, settings);
    const published = entry.status === 'published';
    const [live, gh, runs] = published && !ws.demo
      ? await Promise.all([instagram.live(entry.slug, settings), instagram.ghStatus(), instagram.runs(entry.slug)])
      : [undefined, undefined, []];
    const unsent = state.changes.some((c) => slugOfChange(c.path) === entry.slug) || state.ahead > 0;
    return {
      caption: post.caption,
      address: post.address,
      hashtags: post.hashtags,
      images: post.images.map((image, i) => ({ label: image.label, url: `/instagram-media/${entry.slug}/${i + 1}?r=${entry.revision}` })),
      problems: post.problems,
      published,
      unsent,
      live: live && (live.state === 'ok' ? { state: samePost(post, live.post) ? 'same' : 'different' } : live),
      gh,
      runs,
    };
  });

  router.add('GET', '/instagram-media/:slug/:n', async ({ res, params }) => {
    const [entry, settings] = await Promise.all([store.get(params.slug!), store.settings()]);
    const image = instagram.post(entry, settings).images[Number(params.n) - 1];
    if (!image) throw new HttpError(404, 'Nie ma takiego zdjęcia.');
    send(res, 200, await renderInstagramImage(inside(entry.dir, image.file), image.focus), 'image/jpeg');
  });

  router.add('POST', '/api/entries/:slug/instagram', async ({ req, params }) => {
    if (ws.demo) throw new HttpError(400, 'W trybie demonstracyjnym wysyłka jest wyłączona.');
    const { again } = await readJson<{ again?: boolean }>(req);
    const [entry, settings] = await Promise.all([store.get(params.slug!), store.settings()]);
    if (entry.status !== 'published') throw new HttpError(400, 'Na Instagram można wysłać tylko opublikowany wpis.');
    const post = instagram.post(entry, settings);
    const blocking = post.problems.filter((p) => p.level === 'error');
    if (blocking.length) throw new HttpError(422, blocking.map((p) => p.message).join(' '));
    const live = await instagram.live(entry.slug, settings);
    if (live.state !== 'ok') throw new HttpError(409, live.message);
    if (!samePost(post, live.post)) throw new HttpError(409, 'Wersja na stronie różni się od podglądu. Wyślij zmiany na stronę, poczekaj na wdrożenie i spróbuj ponownie.');
    const gh = await instagram.ghStatus();
    if (!gh.ok) throw new HttpError(400, gh.message!);
    try {
      await instagram.dispatch(entry.slug, Boolean(again));
    } catch (error) {
      throw new HttpError(500, `GitHub: ${gitMessage(error)}`);
    }
    return { ok: true };
  });

  router.add('GET', '/api/isbn/:isbn', async ({ params }) => {
    try {
      return { results: await lookupIsbn(params.isbn!) };
    } catch (error) {
      throw new HttpError(400, (error as Error).message);
    }
  });

  // ---------- Ustawienia ----------

  router.add('GET', '/api/settings', async () => ({
    settings: await store.settings(),
    categories: await store.categories(),
  }));

  router.add('PUT', '/api/settings', async ({ req }) => {
    const { settings } = await readJson<{ settings: Parameters<typeof store.saveSettings>[0] }>(req);
    return store.saveSettings(settings);
  });

  router.add('PUT', '/api/categories', async ({ req }) => {
    const { categories } = await readJson<{ categories: Parameters<typeof store.saveCategories>[0] }>(req);
    return store.saveCategories(categories);
  });

  // ---------- Podgląd ----------

  router.add('POST', '/api/preview', async ({ req }) => {
    const { slug } = await readJson<{ slug?: string }>(req);
    await mkdir(ws.dirs.draft, { recursive: true });
    await mkdir(ws.dirs.published, { recursive: true });
    const base = await preview.start();
    const url = slug ? `${base}ksiazki/${(await store.get(slug)).slug}/` : base;
    // Świeżo zapisany wpis pojawia się po chwili — czekamy, aż strona będzie gotowa.
    for (let i = 0; i < 60; i++) {
      if (await fetch(url).then((r) => r.ok, () => false)) return { url };
      await new Promise((r) => setTimeout(r, 250));
    }
    throw new HttpError(500, `Podgląd nie mógł wyrenderować strony.\n${preview.log().slice(-1500)}`);
  });

  // ---------- Publikacja (zawsze na wyraźne polecenie) ----------

  async function publishOverview() {
    const state = await gitState();
    const { entries } = await store.list(['published']);
    const titles = new Map(entries.map((e) => [e.slug, e.data.title]));
    const groups = new Map<string, { key: string; label: string; files: { path: string; status: string }[] }>();
    const other: string[] = [];
    for (const change of state.changes) {
      if (!CONTENT_PATHS.some((p) => change.path.startsWith(`${p}/`))) {
        other.push(change.path);
        continue;
      }
      const slug = slugOfChange(change.path);
      const key = slug ? `wpis:${slug}` : 'dane';
      const group = groups.get(key) ?? {
        key,
        label: slug
          ? titles.has(slug)
            ? `Książka: ${titles.get(slug)}`
            : `Wycofanie ze strony: ${slug}`
          : 'Ustawienia i kategorie',
        files: [],
      };
      group.files.push(change);
      groups.set(key, group);
    }
    return { demo: ws.demo, git: { ...state, changes: undefined }, groups: [...groups.values()], other, issues: await validateSite(store) };
  }

  router.add('GET', '/api/publish', () => publishOverview());

  router.add('POST', '/api/git/init', async () => {
    if (ws.demo) throw new HttpError(400, 'W trybie demonstracyjnym publikowanie jest wyłączone.');
    try {
      await git.init();
    } catch (error) {
      throw new HttpError(500, `Git: ${gitMessage(error)}`);
    }
    return { ok: true };
  });

  router.add('POST', '/api/build', async () => runBuild(ws.root));

  router.add('POST', '/api/publish', async ({ req }) => {
    const input = await readJson<{ keys: string[]; message: string; push: boolean }>(req);
    if (ws.demo) throw new HttpError(400, 'W trybie demonstracyjnym publikowanie jest wyłączone.');
    if (publishing) throw new HttpError(409, 'Publikacja już trwa.');
    publishing = true;
    try {
      const overview = await publishOverview();
      if (!overview.git.repo) throw new HttpError(400, 'Najpierw włącz historię zmian (Git).');
      const blocking = overview.issues.filter((i) => i.level === 'error');
      if (blocking.length) {
        throw new HttpError(422, `Popraw błędy przed publikacją: ${blocking.map((i) => `${i.slug ?? ''} ${i.message}`).join(' | ')}`);
      }
      const selected = overview.groups.filter((g) => input.keys.includes(g.key));
      // Zmienione dane wspólne (np. nowa kategoria) muszą trafić razem z wpisami.
      const data = overview.groups.find((g) => g.key === 'dane');
      if (data && selected.length && !selected.includes(data)) selected.push(data);
      const files = selected.flatMap((g) => g.files.map((f) => f.path));
      if (!files.length && !(input.push && overview.git.ahead)) throw new HttpError(400, 'Nie wybrano żadnych zmian.');

      let commit: string | undefined;
      if (files.length) {
        const build = await runBuild(ws.root);
        if (!build.ok) return { ok: false, stage: 'build', log: build.log };
        try {
          commit = await git.commit(files, input.message?.trim() || 'Aktualizacja treści');
        } catch (error) {
          return { ok: false, stage: 'commit', log: gitMessage(error) };
        }
      }
      if (input.push) {
        try {
          await git.push();
        } catch (error) {
          return { ok: false, stage: 'push', commit, log: gitMessage(error) };
        }
      }
      return { ok: true, commit, pushed: Boolean(input.push) };
    } finally {
      publishing = false;
    }
  });

  // ---------- Import z Instagrama ----------

  router.add('GET', '/api/import', async () => {
    const plan = await loadPlan(store);
    const drafts = (await store.list(['draft'])).entries.map((e) => ({ slug: e.slug, title: e.data.title }));
    return { plan, drafts, aiAvailable: aiAvailable(), progress };
  });

  router.add('POST', '/api/import/upload', async ({ req, url }) => {
    const name = path.basename(url.searchParams.get('name') ?? '').replace(/[^A-Za-z0-9._-]+/g, '_');
    if (!name.toLowerCase().endsWith('.zip')) throw new HttpError(400, 'Można wgrać tylko plik .zip.');
    const dir = path.join(ws.dirs.import, 'uploads');
    await mkdir(dir, { recursive: true });
    const target = inside(dir, name);
    let size = 0;
    const limit = new Transform({
      transform(chunk: Buffer, _, done) {
        size += chunk.length;
        done(size > MAX_ZIP ? new HttpError(413, 'Archiwum jest zbyt duże.') : null, chunk);
      },
    });
    try {
      await pipeline(req, limit, createWriteStream(target));
    } catch (error) {
      await rm(target, { force: true });
      throw error;
    }
    return { path: target };
  });

  router.add('POST', '/api/import/scan', async ({ req }) => {
    const input = await readJson<{ paths: string[]; ai: boolean }>(req);
    if (progress.running) throw new HttpError(409, 'Analiza już trwa.');
    const paths = (input.paths ?? []).map((p) => p.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    Object.assign(progress, { running: true, done: 0, total: 0 });
    try {
      for (const p of paths) await stat(p).catch(() => { throw new HttpError(400, `Nie znaleziono: ${p}`); });
      const ai = input.ai ? await createAiClassifier() : undefined;
      const plan = await scan(store, paths, { ai, onProgress: (done, total) => Object.assign(progress, { done, total }) });
      await savePlan(store, plan);
      closeImportSource();
      return { plan };
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(400, (error as Error).message);
    } finally {
      progress.running = false;
    }
  });

  /** Przyjmujemy od przeglądarki tylko pola edytowalne; nazwy plików pochodzą wyłącznie z planu na dysku. */
  function mergePlan(stored: ImportPlan, incoming: PlanGroup[]): ImportPlan {
    const posts = new Map(stored.groups.flatMap((g) => g.posts).map((p) => [p.id, p]));
    const text = (v: unknown) => String(v ?? '').slice(0, 500);
    const list = (v: unknown) => (Array.isArray(v) ? v.map(text).filter(Boolean) : []);
    const groups = incoming.map((group) => ({
      id: text(group.id),
      approved: Boolean(group.approved),
      target: text(group.target),
      appendText: Boolean(group.appendText),
      title: text(group.title),
      authors: list(group.authors),
      publisher: text(group.publisher),
      translators: list(group.translators),
      isbn: text(group.isbn),
      year: text(group.year),
      flags: list(group.flags),
      edited: Boolean(group.edited),
      posts: (group.posts ?? []).flatMap((incomingPost) => {
        const post = posts.get(incomingPost.id);
        if (!post) return [];
        posts.delete(incomingPost.id);
        const kinds = new Map(incomingPost.media.map((m) => [m.key, m]));
        return [{
          ...post,
          role: (['review', 'errata', 'skip'] as const).find((r) => r === incomingPost.role) ?? post.role,
          media: post.media.map((m) => {
            const change = kinds.get(m.key);
            const kind = (['cover', 'extra', 'error', 'skip'] as const).find((k) => k === change?.kind);
            return { ...m, kind: m.name && kind ? kind : m.kind, page: change ? text(change.page) : m.page };
          }),
        }];
      }),
    }));
    return { ...stored, groups: groups.filter((g) => g.posts.length) };
  }

  router.add('PUT', '/api/import/plan', async ({ req }) => {
    const { groups } = await readJson<{ groups: PlanGroup[] }>(req);
    const stored = await loadPlan(store);
    if (!stored) throw new HttpError(404, 'Najpierw przeanalizuj archiwum.');
    const plan = mergePlan(stored, groups);
    await savePlan(store, plan);
    return { plan };
  });

  router.add('POST', '/api/import/apply', async ({ req }) => {
    const { groupIds, dryRun } = await readJson<{ groupIds: string[]; dryRun: boolean }>(req);
    const plan = await loadPlan(store);
    if (!plan) throw new HttpError(404, 'Najpierw przeanalizuj archiwum.');
    const { results, reportFile } = await applyPlan(store, plan, { groupIds, dryRun });
    if (!dryRun) {
      const done = new Set(results.filter((r) => r.action !== 'pominięto').map((r) => r.group));
      plan.groups = plan.groups.filter((g) => !done.has(g.id));
      await savePlan(store, plan);
    }
    return { results, reportFile: reportFile && path.relative(ws.root, reportFile), plan };
  });

  function closeImportSource() {
    void importSource?.source.then((s) => s.close()).catch(() => {});
    importSource = null;
  }

  router.add('GET', '/import-media/:key', async ({ res, params }) => {
    const plan = await loadPlan(store);
    const media = plan?.groups.flatMap((g) => g.posts.flatMap((p) => p.media)).find((m) => m.key === params.key);
    if (!plan || !media?.name) throw new HttpError(404, 'Nie ma takiego zdjęcia.');
    const key = plan.sources.join('|');
    if (importSource?.key !== key) {
      closeImportSource();
      importSource = { key, source: openSource(plan.sources) };
    }
    let thumbnail: Buffer;
    try {
      const data = await (await importSource!.source).read(media.name);
      thumbnail = await sharp(data).rotate().resize(360, 360, { fit: 'inside' }).webp().toBuffer();
    } catch {
      throw new HttpError(404, 'Nie można wyświetlić tego pliku.');
    }
    send(res, 200, thumbnail, 'image/webp');
  });

  // ---------- Serwer HTTP ----------

  const page = `<!doctype html><html lang="pl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><meta name="ultras-token" content="${token}">
<title>Panel redakcyjny — Czytelniczy Ultras</title><link rel="stylesheet" href="/app.css"></head>
<body><div id="app"></div><script type="module" src="/app.js"></script></body></html>`;
  const csp = `default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-src http://127.0.0.1:${previewPort}; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`;

  // Operacje zapisu wykonujemy po kolei, żeby dwa żądania nie nadpisały sobie plików.
  let queue: Promise<unknown> = Promise.resolve();

  const server = createServer(async (req, res) => {
    try {
      const address = server.address();
      const actual = typeof address === 'object' && address ? address.port : port;
      const hosts = [`127.0.0.1:${actual}`, `localhost:${actual}`];
      // Ochrona przed DNS rebinding: obsługujemy wyłącznie adresy lokalne.
      if (!hosts.includes(req.headers.host ?? '')) throw new HttpError(403, 'Niedozwolony adres.');
      const origin = req.headers.origin;
      if (origin && !hosts.includes(origin.replace(/^http:\/\//, ''))) throw new HttpError(403, 'Niedozwolone źródło żądania.');
      const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
      const method = req.method ?? 'GET';

      if (method === 'GET' && url.pathname === '/') {
        return send(res, 200, page, 'text/html; charset=utf-8', {
          'content-security-policy': csp,
          'set-cookie': `${cookie}=${token}; HttpOnly; SameSite=Strict; Path=/`,
        });
      }
      if (method === 'GET' && url.pathname === '/favicon.ico') {
        return send(res, 200, await readFile(path.join(ws.root, 'public/favicon.png')), 'image/png');
      }
      if (method === 'GET' && url.pathname === '/app.js') return send(res, 200, client.js, 'text/javascript; charset=utf-8');
      if (method === 'GET' && url.pathname === '/app.css') return send(res, 200, client.css, 'text/css; charset=utf-8');

      const route = router.match(method, url.pathname);
      if (!route) throw new HttpError(404, 'Nie znaleziono.');
      if (url.pathname.startsWith('/api/')) {
        // Nagłówek z tokenem chroni przed żądaniami z innych stron (CSRF).
        if (!sameToken(req.headers['x-ultras-token'] as string | undefined)) {
          throw new HttpError(403, 'Sesja wygasła — odśwież stronę panelu.');
        }
      } else {
        const value = (req.headers.cookie ?? '').split('; ').find((c) => c.startsWith(`${cookie}=`))?.slice(cookie.length + 1);
        if (!sameToken(value)) throw new HttpError(403, 'Brak dostępu.');
      }

      const run = () => route.handler({ req, res, url, params: route.params });
      let result: unknown;
      const slow = /^\/api\/(publish|build|preview|import\/(scan|upload)|isbn|entries\/[^/]+\/instagram)/.test(url.pathname);
      if (method === 'GET' || slow) result = await run();
      else {
        const next = queue.then(run, run);
        queue = next.catch(() => {});
        result = await next;
      }
      if (!res.writableEnded) sendJson(res, 200, result);
    } catch (error) {
      const status =
        error instanceof HttpError ? error.status
        : error instanceof NotFoundError ? 404
        : error instanceof ConflictError ? 409
        : (error as Error).name === 'ZodError' ? 400
        : 500;
      if (status === 500) console.error(error);
      if (!res.headersSent) sendJson(res, status, { error: describeError(error) });
      else res.end();
    }
  });

  return {
    server,
    token,
    close() {
      preview.stop();
      closeImportSource();
      server.close();
    },
  };
}
