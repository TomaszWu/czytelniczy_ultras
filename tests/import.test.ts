import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Marked } from 'marked';
import { describe, expect, it } from 'vitest';
import { applyPlan } from '../importer/apply.ts';
import { captionToMarkdown, extract } from '../importer/extract.ts';
import { fixEncoding } from '../importer/parse.ts';
import { savePlan, scan } from '../importer/plan.ts';
import { instagramExport, mojibake, SECRET, tempStore } from './fixtures.ts';

async function allText(dir: string): Promise<string> {
  let out = '';
  for (const item of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (item.isFile() && /\.(md|json|yaml)$/.test(item.name)) out += await readFile(path.join(item.parentPath, item.name), 'utf8');
  }
  return out;
}

describe('rozpoznawanie opisu', () => {
  it('naprawia kodowanie Mety, a poprawnego tekstu nie rusza', () => {
    expect(fixEncoding(mojibake('Zażółć „gęślą” jaźń 📚'))).toBe('Zażółć „gęślą” jaźń 📚');
    expect(fixEncoding('Zażółć już poprawne')).toBe('Zażółć już poprawne');
    expect(fixEncoding('café')).toBe('café');
    expect(extract('Wydawnictwo Literackie').publisher).toBe('Wydawnictwo Literackie');
  });
  it('odczytuje tylko to, co jest w tekście', () => {
    expect(extract('Thomas Mann – „Buddenbrookowie”\nWydawnictwo Czytelnik, przełożyła Ewa Librowiczowa\nstr. 12')).toMatchObject({
      title: 'Buddenbrookowie', authors: ['Thomas Mann'], publisher: 'Czytelnik', translators: ['Ewa Librowiczowa'], pages: ['12'],
    });
    expect(extract('Świetna książka, polecam!')).toMatchObject({ title: '', authors: [], publisher: '', translators: [], isbn: '', year: '' });
  });
  it('zamienia opis na Markdown bez zmiany treści', () => {
    const caption = '# nie nagłówek\n1. nie lista\n*gwiazdki* <b>znaczniki</b> [x](y)\n\n- nie punkt\n#hashtag\n---';
    const html = new Marked().parse(captionToMarkdown(caption)) as string;
    const text = html.replace(/<br>/g, '\n').replace(/<\/?p>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    expect(html).not.toMatch(/<(h1|ul|ol|em|b|a|hr)\b/);
    expect(text.split('\n').map((l) => l.trim()).filter(Boolean)).toEqual(caption.split('\n').filter(Boolean));
  });
});

describe('import archiwum', () => {
  it('tworzy szkice, łączy posty i nie dubluje przy powtórzeniu', async () => {
    const { store, ws, root } = await tempStore();
    const zip = path.join(root, 'eksport.zip');
    await instagramExport(zip);

    const plan = await scan(store, [zip]);
    expect(plan.files).toEqual(['your_instagram_activity/content/posts_1.json']);
    expect(plan.warnings.join(' ')).toContain('Pominięto pozycję bez zdjęć lub daty');
    expect(plan.warnings.join(' ')).toContain('brak.jpg');
    const tower = plan.groups.find((g) => g.title === 'Wieża z próbek')!;
    expect(tower.posts).toHaveLength(2);
    expect(tower).toMatchObject({ authors: ['Zmyślona Autorka'], publisher: 'Testowe', translators: ['Jan Próbny'] });
    expect(tower.posts[0]!.media.map((m) => [m.kind, m.page])).toEqual([['cover', ''], ['error', '12'], ['error', '40']]);
    expect(tower.flags.join(' ')).toContain('według kolejności');
    expect(tower.posts[1]!).toMatchObject({ role: 'errata' });
    expect(tower.posts[1]!.media[0]).toMatchObject({ kind: 'error', page: '99' });

    const ids = plan.groups.map((g) => g.id);
    const dry = await applyPlan(store, plan, { groupIds: ids, dryRun: true });
    expect(dry.results.filter((r) => r.action === 'utworzono')).toHaveLength(3);
    expect((await store.list()).entries).toHaveLength(0);
    expect(existsSync(ws.dirs.originals)).toBe(false);

    await savePlan(store, plan);
    const first = await applyPlan(store, plan, { groupIds: ids });
    const { entries } = await store.list();
    expect(entries.every((e) => e.status === 'draft')).toBe(true);
    const book = entries.find((e) => e.data.title === 'Wieża z próbek')!;
    expect(book.data).toMatchObject({ publishedAt: '2024-01-10' });
    expect(book.data.createdAt).toBe('2024-01-10T12:00:00.000Z');
    expect(book.data.errors).toHaveLength(3);
    expect(book.data.errors[2]!.comment).toContain('Jeszcze jedna literówka');
    expect(book.data.sources).toHaveLength(2);
    expect(book.data.needsReview.length).toBeGreaterThan(0);
    expect(book.body).toContain('#książki \\*gwiazdki\\* zostają');
    expect(book.data.tags).toEqual(['książki']);
    // niekompletne dane: brak tytułu, nic nie zostało wymyślone
    expect(entries.filter((e) => !e.data.title)).toHaveLength(2);
    expect(first.reportFile && existsSync(first.reportFile)).toBe(true);
    expect(await allText(root)).not.toContain(SECRET);

    // ręczna poprawka
    await store.save(book.slug, { ...book.data, title: 'Poprawiony tytuł' }, 'Moja poprawiona recenzja');
    const again = await scan(store, [zip]);
    expect(again.groups.flatMap((g) => g.posts)).toHaveLength(0);
    expect(again.alreadyImported).toBe(4);
    await applyPlan(store, plan, { groupIds: ids }); // nawet ten sam plan drugi raz
    const after = await store.list();
    expect(after.entries).toHaveLength(3);
    expect(await store.get(book.slug)).toMatchObject({ body: 'Moja poprawiona recenzja\n', data: { title: 'Poprawiony tytuł' } });

    // utrata pliku stanu — identyfikatory zapisane we wpisach nadal chronią
    const { rm } = await import('node:fs/promises');
    await rm(path.join(ws.dirs.import, 'state.json'));
    expect((await scan(store, [zip])).groups).toHaveLength(0);

    // nowy eksport z dodatkowym postem
    const newer = path.join(root, 'nowszy.zip');
    await instagramExport(newer, { extraPost: true });
    const update = await scan(store, [newer]);
    expect(update.groups.map((g) => g.title)).toEqual(['Nowa rzecz']);
  });

  it('nie zmienia opublikowanego wpisu', async () => {
    const { store, root } = await tempStore();
    const zip = path.join(root, 'eksport.zip');
    await instagramExport(zip);
    const entry = await store.create({ title: 'Wieża z próbek', authors: ['Zmyślona Autorka'] }, 'moje');
    await store.setStatus(entry.slug, 'published');
    const plan = await scan(store, [zip]);
    const group = plan.groups.find((g) => g.target === entry.slug)!;
    const { results } = await applyPlan(store, plan, { groupIds: [group.id] });
    expect(results[0]!.action).toBe('pominięto');
    expect((await store.get(entry.slug)).data.errors).toHaveLength(0);
  });

  it('jasno odrzuca eksport HTML i zły plik', async () => {
    const { store, root } = await tempStore();
    const { writeFile, mkdir } = await import('node:fs/promises');
    await mkdir(path.join(root, 'html/your_instagram_activity/content'), { recursive: true });
    await writeFile(path.join(root, 'html/your_instagram_activity/content/posts_1.html'), '<html>');
    await expect(scan(store, [path.join(root, 'html')])).rejects.toThrow(/format JSON/);
    await writeFile(path.join(root, 'zly.zip'), 'to nie jest zip');
    await expect(scan(store, [path.join(root, 'zly.zip')])).rejects.toThrow(/archiwum/);
  });
});

describe('format opisów Czytelniczego Ultrasa', () => {
  it('rozdziela listę błędów, recenzję i hashtagi', async () => {
    const { splitCaption } = await import('../importer/extract.ts');
    const parts = splitCaption(
      'str. 31 - na początek: nawias z kosmosu\nStr. 27-28: „rok później”;\nstr. 32 oraz 36 : dwa długie słowa\nStr. 92 klasyczna literówka\n\nBardzo ciekawa książka, wypatrzone przez @kolega.\n#instabook #czytam\n@wydawnictwo.testowe #wydawnictwo',
    );
    expect(parts.errors).toEqual([
      { page: '31', comment: 'na początek: nawias z kosmosu' },
      { page: '27–28', comment: '„rok później”' },
      { page: '32, 36', comment: 'dwa długie słowa' },
      { page: '92', comment: 'klasyczna literówka' },
    ]);
    expect(parts.review).toBe('Bardzo ciekawa książka, wypatrzone przez @kolega.');
    expect(parts.handles).toEqual(['@wydawnictwo.testowe']);
    expect(parts.tags).toEqual(['instabook', 'czytam', 'wydawnictwo']);
    expect(splitCaption('Tekst #Książka.\n#książka #błędyWksiążkach').tags).toEqual(['Książka', 'błędyWksiążkach']);
    const listed = splitCaption('Strony:\n50: „dla dziewczyn w jej wieku”\n205: zjedzone „od”\n\nRecenzja.');
    expect(listed.errors.map((e) => e.page)).toEqual(['50', '205']);
    expect(listed.review).toBe('Recenzja.');
  });
});
