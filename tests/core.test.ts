import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Marked } from 'marked';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { errata, publisherIndex, publisherKeys, stats, verdict } from '../core/catalog.ts';
import { CONSENT_DAYS, CONSENT_VERSION, analyticsCookies, cookieDomains, createConsent, readConsent } from '../core/consent.ts';
import { parseDocument, serializeDocument } from '../core/frontmatter.ts';
import { hasPrivateMetadata, processImage } from '../core/images.ts';
import { cropBox, findMarks } from '../core/marks.ts';
import {
  CAT,
  DISPLAY_HEIGHT,
  DISPLAY_WIDTH,
  FRAMES,
  FULL_CELLS,
  HAPS_CELLS,
  HAPS_SAME,
  HAPS_STEPS,
  HEAD,
  NAP_MS,
  SLEEP_AFTER_MS,
  SLEEP_CELLS,
  SLEEP_HOLD,
  SLEEP_STEPS,
  WAKE_STEPS,
  JUMP,
  JUMP_CELLS,
  JUMP_SAME,
  JUMP_SHEET,
  JUMP_STEPS,
  PHASE_TEMPO,
  PROVOCATION,
  SHEET,
  fullCell,
  hapsCell,
  headCell,
  isHapsRest,
  isJumpRest,
  isSleepRest,
  jumpCell,
  sleepCell,
  YAWN_STEPS,
  actEnd,
  actShots,
  freshLife,
  readMemory,
  settle,
  toMemory,
  type Life,
} from '../core/batman.ts';
import sleepManifest from '../src/assets/brand/batman-sen/animation.json';
import hapsManifest from '../src/assets/brand/batman-haps/animation.json';
import hideManifest from '../src/assets/brand/batman-skok/animation.json';
import { COVER_REGION, coverMask, coverText, drawable, normalize, rasterize, wraps } from '../core/cover.ts';
import { isInternalNavigation, pick } from '../src/scripts/cover-title.ts';
import { isValidIsbn } from '../core/isbn.ts';
import { formatDuration, isoDuration, readMp4Info } from '../core/mp4.ts';
import { parseMarc } from '../core/isbn-lookup.ts';
import { inside } from '../core/paths.ts';
import { count, FORMS, plural } from '../core/plural.ts';
import { storedBookSchema } from '../core/schema.ts';
import { slugify } from '../core/slug.ts';
import { ConflictError } from '../core/store.ts';
import { publicationIssues, validateSite } from '../core/validate.ts';
import { filterErrata } from '../src/lib/errata-filter.ts';
import { pageList } from '../src/lib/pagination.ts';
import { photo, tempStore, textPhoto } from './fixtures.ts';

describe('polszczyzna', () => {
  it('odmienia liczebniki', () => {
    const got = [0, 1, 2, 4, 5, 12, 14, 21, 22, 25, 101, 104, 112].map((n) => plural(n, FORMS.blad));
    expect(got).toEqual(['błędów', 'błąd', 'błędy', 'błędy', 'błędów', 'błędów', 'błędów', 'błędów', 'błędy', 'błędów', 'błędów', 'błędy', 'błędów']);
    expect(count(3, FORMS.wydawnictwo)).toBe('3 wydawnictwa');
  });
  it('tworzy adresy z polskich i obcych znaków', () => {
    expect(slugify('Zażółć GĘŚLĄ jaźń — Łódź!')).toBe('zazolc-gesla-jazn-lodz');
    expect(slugify('Szatańskie tango')).toBe('szatanskie-tango');
    expect(slugify('Linda Boström Knausgård')).toBe('linda-bostrom-knausgard');
    expect(slugify('???')).toBe('');
  });
});

describe('drobne funkcje', () => {
  it('sprawdza ISBN', () => {
    expect(isValidIsbn('978-83-08-06411-5')).toBe(true);
    expect(isValidIsbn('9788308064116')).toBe(false);
  });
  it('numeruje strony z wielokropkami', () => {
    expect(pageList(1, 8)).toEqual([1, 2, 3, 4, null, 8]);
    expect(pageList(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pageList(1, 1)).toEqual([1]);
  });
  it('czyta rekord MARC z Biblioteki Narodowej', () => {
    const result = parseMarc([
      { '100': { subfields: [{ a: 'Kowalska, Anna' }, { d: '(1970- )' }] } },
      { '245': { subfields: [{ a: 'Tytuł :' }, { b: 'podtytuł /' }] } },
      { '260': { subfields: [{ a: 'Kraków :' }, { b: 'Wydawnictwo Testowe,' }, { c: 'cop. 2018.' }] } },
      { '300': { subfields: [{ a: '382, [2] s. ;' }] } },
      { '700': { subfields: [{ a: 'Nowak, Jan' }, { e: 'Tłumaczenie' }] } },
      { '700': { subfields: [{ a: 'Lektor, Ewa' }, { e: 'Lektor' }] } },
    ]);
    expect(result).toMatchObject({ title: 'Tytuł: podtytuł', authors: ['Anna Kowalska'], translators: ['Jan Nowak'], publisher: 'Wydawnictwo Testowe', year: 2018, pages: 382 });
  });
  it('nie pozwala wyjść poza katalog', () => {
    expect(() => inside('/a/b', '../c')).toThrow();
    expect(() => inside('/a/b', '/etc/passwd')).toThrow();
    expect(() => inside('/a/b', '..')).toThrow();
    expect(inside('/a/b', 'c.webp')).toBe(path.resolve('/a/b/c.webp'));
  });
  it('liczy wydawnictwa katalogu do filtra lektur', () => {
    const ed = (id: string, publisher?: string) => ({ id, publisher, translators: [], errataStatus: 'unknown' as const });
    const books = [
      { editions: [ed('w1', 'Czarne')] },
      { editions: [ed('w1', 'Czarne'), ed('w2', 'czarne')] },
      { editions: [ed('w1', 'Świat Książki'), ed('w2', 'Znak')] },
      { editions: [ed('w1')] },
    ];
    expect(publisherIndex(books)).toEqual([
      { key: 'czarne', name: 'Czarne', count: 2 },
      { key: 'swiat-ksiazki', name: 'Świat Książki', count: 1 },
      { key: 'znak', name: 'Znak', count: 1 },
    ]);
    expect(publisherKeys(books[2]!)).toEqual(['swiat-ksiazki', 'znak']);
    expect(publisherKeys(books[3]!)).toEqual([]);
  });
  it('filtruje całą erratę, nie tylko stronę', () => {
    const items = Array.from({ length: 60 }, (_, i) => ({ title: `T${i}`, authors: [i % 2 ? 'A' : 'B'], publisher: 'W', category: i > 50 ? 'Skład' : 'Inne', date: '' }));
    const query = { typ: '', wydawnictwo: '', autor: '', ksiazka: '', sort: 'najnowsze' };
    expect(filterErrata([...items], { ...query, typ: 'Skład' })).toHaveLength(9);
    expect(filterErrata([...items], { ...query, autor: 'A' })).toHaveLength(30);
    expect(filterErrata([...items], { ...query, sort: 'najstarsze' })[0]!.title).toBe('T59');
  });
});

describe('treść', () => {
  it('zachowuje recenzję co do znaku', () => {
    const body = '„Cytat” -- i... trzy kropki\n\n- [link](https://example.com)\n\n---\n\ntytuł: nie jest nagłówkiem\n';
    const data = { id: 'b_1', title: 'Tytuł: z dwukropkiem', publishedAt: '2026-01-02', editions: [{ id: 'w1', isbn: '9788308064115' }] };
    const parsed = parseDocument(serializeDocument(data, body));
    expect(parsed.body).toBe(body);
    const book = storedBookSchema.parse(parsed.data);
    expect(book.publishedAt).toBe('2026-01-02');
    expect(book.editions[0]!.isbn).toBe('9788308064115');
    expect(new Marked().parse(parsed.body)).toContain('„Cytat” -- i... trzy kropki');
  });
  it('odrzuca złe daty i niebezpieczne nazwy plików', () => {
    expect(() => storedBookSchema.parse({ id: 'b', publishedAt: '2026-02-31' })).toThrow();
    expect(() => storedBookSchema.parse({ id: 'b', photos: [{ file: '../x.webp' }] })).toThrow();
    expect(() => storedBookSchema.parse({ id: 'b', photos: [{ file: './a/b.webp' }] })).toThrow();
  });
  it('wymaga tylko pól podstawowych; opcjonalne nie blokują', () => {
    const book = storedBookSchema.parse({ id: 'b', title: 'T', authors: ['A'], photos: [{ file: './a.webp', alt: 'x' }], editions: [{ id: 'w1' }] });
    expect(publicationIssues(book, 'tekst', []).filter((i) => i.level === 'error')).toEqual([]);
    const bad = storedBookSchema.parse({ id: 'b', editions: [{ id: 'w1', errataStatus: 'clean' }], errors: [{ id: 'e', edition: 'w2' }, { id: 'f', edition: 'w1', wrong: 'x' }] });
    const messages = publicationIssues(bad, '', []).map((i) => i.message).join(' ');
    for (const part of ['tytułu', 'autora', 'fotografii', 'nieistniejące wydanie', 'czyste konto']) expect(messages).toContain(part);
  });
  it('nie uznaje braku błędów za czyste konto', () => {
    const edition = { id: 'w1', translators: [], errataStatus: 'unknown' as const };
    expect(verdict({ errors: [], editions: [edition] }).kind).toBe('unknown');
    expect(verdict({ errors: [], editions: [{ ...edition, errataStatus: 'clean' }] }).kind).toBe('clean');
    expect(verdict({ errors: [1], editions: [edition] })).toEqual({ kind: 'errors', count: 1 });
  });
  it('liczy statystyki i erratę z rekordów', () => {
    const make = (slug: string, publisher: string, n: number, date: string) => ({
      slug,
      data: storedBookSchema.parse({ id: slug, title: slug, authors: ['A'], publishedAt: date, editions: [{ id: 'w1', publisher }], errors: Array.from({ length: n }, (_, i) => ({ id: `e${i}`, edition: 'w1', wrong: 'x', category: 'k' })) }),
    });
    const items = [make('stara', 'Czarne', 2, '2025-01-01'), make('nowa', 'czarne', 1, '2026-01-01')];
    expect(stats(items)).toMatchObject({ books: 2, errors: 3, publishers: 1 });
    expect(errata(items, [{ id: 'k', label: 'Kat' }]).map((e) => [e.slug, e.categoryLabel])).toEqual([['nowa', 'Kat'], ['stara', 'Kat'], ['stara', 'Kat']]);
  });
});

describe('zdjęcia', () => {
  it('usuwa EXIF z GPS, zmniejsza i zapisuje WebP bez przycinania', async () => {
    const input = await photo(1, 4000, 3000, true);
    expect(await hasPrivateMetadata(input)).toBe(true);
    const result = await processImage(input, 'cover');
    expect(await hasPrivateMetadata(result.data)).toBe(false);
    expect(result).toMatchObject({ width: 2400, height: 1800 });
    expect((await sharp(result.data).metadata()).format).toBe('webp');
    expect(result.filename).toMatch(/^foto-[0-9a-f]{12}\.webp$/);
  });
  it('odrzuca pliki, które nie są zdjęciami', async () => {
    await expect(processImage(Buffer.from('<svg onload="alert(1)"></svg>'), 'cover')).rejects.toThrow();
    await expect(processImage(Buffer.from('MZ program udający zdjęcie'), 'error')).rejects.toThrow();
  });
});

describe('magazyn wpisów', () => {
  it('prowadzi wpis przez szkic, publikację, kosz i przywrócenie', async () => {
    const { store, ws } = await tempStore();
    let entry = await store.create();
    expect(entry.slug).toMatch(/^szkic-/);
    const image = await store.addPhoto(entry.slug, await photo(2, 800, 1000, true), 'cover');
    await store.addPhoto(entry.slug, await photo(3), 'cover'); // wgrane, ale nieużyte
    await expect(store.save(entry.slug, entry.data, 'x', 'zła-rewizja')).rejects.toThrow(ConflictError);
    entry = await store.save(entry.slug, { ...entry.data, title: 'Łąka', authors: ['A'], photos: [{ file: image.file, alt: 'a', fit: 'auto' }] }, 'Recenzja', entry.revision);

    const published = await store.setStatus(entry.slug, 'published');
    expect(published).toMatchObject({ slug: 'laka', status: 'published' });
    expect(published.data.publishedAt).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect((await readdir(published.dir)).sort()).toEqual([image.file.slice(2), 'index.md'].sort());
    // Oryginał zostaje tylko w katalogu prywatnym.
    expect((await readdir(path.join(ws.dirs.originals, 'laka'))).length).toBe(2);
    expect((await validateSite(store)).filter((i) => i.level === 'error')).toEqual([]);

    // Zmiana tytułu nie zmienia adresu.
    await store.save('laka', { ...published.data, title: 'Zupełnie inny tytuł' }, 'Recenzja', published.revision);
    const draft = await store.setStatus('laka', 'draft');
    expect(draft.slug).toBe('laka');
    await expect(store.renameSlug('laka', 'nowy')).rejects.toThrow(/stały/);

    await store.remove('laka');
    expect(existsSync(path.join(ws.dirs.draft, 'laka'))).toBe(false);
    const [item] = await store.listTrash();
    expect((await store.restore(item!.name)).status).toBe('draft');
    await expect(store.get('../x')).rejects.toThrow();
  });

  it('wykrywa brakujące pliki i duplikaty adresów zdjęć', async () => {
    const { store, ws } = await tempStore();
    const make = async (title: string) => {
      const e = await store.create({ title, authors: ['A'] }, 'r');
      const image = await store.addPhoto(e.slug, await photo(5), 'cover');
      await store.save(e.slug, { ...e.data, photos: [{ file: image.file, alt: 'a', fit: 'auto' }] }, 'r');
      return (await store.setStatus(e.slug, 'published'));
    };
    await make('Jeden');
    const second = await make('Dwa');
    expect((await validateSite(store)).some((i) => i.message.includes('duplikat'))).toBe(true);
    await readFile(path.join(ws.dirs.published, 'dwa/index.md'), 'utf8');
    const { unlink } = await import('node:fs/promises');
    await unlink(path.join(second.dir, second.data.photos[0]!.file));
    expect((await validateSite(store)).some((i) => i.level === 'error' && i.message.includes('Brakuje pliku'))).toBe(true);
  });
});

describe('nagłówek MP4', () => {
  it('odczytuje czas trwania i wymiary obrazu bez ffprobe', () => {
    const info = readMp4Info('public/media/ultras-original.mp4');
    expect(info).toMatchObject({ width: 528, height: 358 });
    expect(Math.abs(info!.duration - 21.5)).toBeLessThan(0.1);
  });
  it('nie zgaduje przy braku pliku albo innym formacie', () => {
    expect(readMp4Info('public/media/nie-ma-takiego.mp4')).toBeUndefined();
    expect(readMp4Info('public/media/ultras-poster.webp')).toBeUndefined();
  });
  it('formatuje czas jak odtwarzacz', () => {
    expect([formatDuration(216.48), formatDuration(21.5), formatDuration(3725)]).toEqual(['3:36', '0:21', '1:02:05']);
    expect([isoDuration(216.48), isoDuration(3725)]).toEqual(['PT3M36S', 'PT1H2M5S']);
  });
});

describe('zaznaczenia błędów na zdjęciach', () => {
  it('znajduje czerwone podkreślenie i pomija duże czerwone plamy', async () => {
    // textPhoto(1): podkreślenie 320×10 px w punkcie (197, 201) na zdjęciu 1200×640
    const focus = await findMarks(await textPhoto(1));
    expect(focus).toBeDefined();
    expect(focus!.left).toBeCloseTo(197 / 1200, 2);
    expect(focus!.top).toBeCloseTo(201 / 640, 2);
    expect(focus!.width).toBeCloseTo(320 / 1200, 2);
    expect(focus!.left + focus!.width).toBeLessThanOrEqual(1);
    const blob = await sharp({ create: { width: 800, height: 1000, channels: 3, background: '#f4efe2' } })
      .composite([{ input: { create: { width: 300, height: 400, channels: 3, background: '#c4161c' } }, left: 250, top: 300 }])
      .png()
      .toBuffer();
    expect(await findMarks(blob)).toBeUndefined();
  });
  it('kadruje miniaturę wokół zaznaczenia, w granicach zdjęcia i w proporcjach 4:3', () => {
    const box = cropBox(1440, 1800, { left: 0.4, top: 0.9, width: 0.2, height: 0.01 });
    expect(box).toEqual({ left: 360, top: 1260, width: 720, height: 540 });
    const wide = cropBox(1000, 800, { left: 0, top: 0, width: 1, height: 0.02 });
    expect(wide.left).toBe(0);
    expect(wide.width / wide.height).toBeCloseTo(4 / 3, 2);
  });
  it('zapis wpisu dodaje obszar zaznaczenia tylko nowym zdjęciom błędów', async () => {
    const { store } = await tempStore();
    let entry = await store.create({ title: 'Próba' });
    const marked = await store.addPhoto(entry.slug, await textPhoto(2), 'error');
    const error = (file: string, id: string) => ({ id, edition: 'w1', photos: [{ file, alt: '', fit: 'auto' as const }] });
    entry = await store.save(entry.slug, { ...entry.data, errors: [error(marked.file, 'e_a')] }, '', entry.revision);
    expect(entry.data.errors[0]!.photos[0]!.focus).toBeDefined();
    // Usunięty ręcznie obszar przy istniejącym zdjęciu nie wraca przy kolejnym zapisie.
    const cleared = structuredClone(entry.data);
    delete cleared.errors[0]!.photos[0]!.focus;
    entry = await store.save(entry.slug, cleared, '', entry.revision);
    expect(entry.data.errors[0]!.photos[0]!.focus).toBeUndefined();
  });
});

describe('tytuł na okładce książki Ultrasa', async () => {
  const sprite = await sharp('src/assets/brand/ultras-reading.webp').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = coverMask(sprite.data, sprite.info.width);
  const lines = (title: string) => coverText(title, mask)?.lines ?? null;

  it('krótkie tytuły w całości, z podtytułem — sam tytuł główny', () => {
    expect(lines('Hyperion')).toEqual(['HYPERION']);
    expect(lines('Kocia filozofia. Sens życia według kotów')).toEqual(['KOCIA', 'FILOZOFIA']);
    expect(lines('Czarodziejska góra')).toEqual(['CZARODZIEJSKA', 'GÓRA']);
    expect(lines('Żądło')).toEqual(['ŻĄDŁO']);
    expect(lines('Urban. Biografia')).toEqual(['URBAN']);
  });

  it('za długi tytuł: pierwszy człon albo poza losowaniem', () => {
    expect(lines('Słuszny opór. Konstruktorzy bomb, rebelianci i legendarny proces')).toEqual(['SŁUSZNY', 'OPÓR']);
    expect(lines('Buddenbrookowie')).toBeNull();
    expect(lines('Diagnoza psychoanalityczna')).toBeNull();
  });

  it('nie dzieli słów i nie zostawia jednoliterowych słów na końcu linii', () => {
    for (const title of ['Witajcie w Ameryce', 'Król Warmii i Saturna', 'O mrówkach i dinozaurach', 'Lincoln w Bardo']) {
      const result = lines(title)!;
      expect(result.join(' ')).toBe(normalize(title));
      for (const line of result.slice(0, -1)) expect(line).not.toMatch(/(^|\s)\S$/u);
    }
    expect(wraps('A B C').every((option) => option.length <= 3)).toBe(true);
  });

  it('polskie znaki mają własne glify, obce tracą tylko znaki diakrytyczne', () => {
    expect(drawable('AĄBCĆDEĘFGHIJKLŁMNŃOÓPQRSŚTUVWXYZŹŻ0123456789.,:-?!()')).toBe(true);
    expect(normalize('Škvorecký – „Tchórze”')).toBe('SKVORECKY - "TCHÓRZE"');
  });

  it('cały napis leży na ciemnej okładce, w kremowej bitmapie o rozmiarze obszaru okładki', () => {
    const layout = coverText('Telegram konsula Blooda. Nixon', mask)!;
    const pixels = rasterize(layout);
    expect(pixels.length).toBe(COVER_REGION.width * COVER_REGION.height);
    let lit = 0;
    pixels.forEach((on, i) => {
      if (!on) return;
      lit++;
      expect(mask[i]).toBe(1);
    });
    expect(lit).toBeGreaterThan(100);
  });

  it('losowanie: za każdym razem, nigdy ta sama lektura co poprzednio', () => {
    const list = ['a', 'b', 'c'].map((slug) => ({ slug, title: slug, author: '', url: `/${slug}/`, image: `/${slug}.png` }));
    for (const r of [0, 0.34, 0.5, 0.67, 0.99]) expect(pick(list, 'b', () => r)!.slug).not.toBe('b');
    expect(pick(list, 'b', () => 0)!.slug).toBe('a');
    expect(pick(list, 'b', () => 0.99)!.slug).toBe('c');
    expect(pick(list, null, () => 0.5)!.slug).toBe('b');
    expect(pick(list, 'usunieta', () => 0.99)!.slug).toBe('c');
    expect(pick([list[0]!], 'a')!.slug).toBe('a');
    expect(pick([], 'b')).toBeUndefined();
    const origin = 'https://blog.example';
    expect(isInternalNavigation('navigate', `${origin}/errata/`, origin)).toBe(true);
    expect(isInternalNavigation('back_forward', '', origin)).toBe(true);
    expect(isInternalNavigation('reload', `${origin}/errata/`, origin)).toBe(false);
    expect(isInternalNavigation('navigate', '', origin)).toBe(false);
    expect(isInternalNavigation('navigate', 'https://instagram.com/', origin)).toBe(false);
    expect(isInternalNavigation(undefined, `${origin}/`, origin)).toBe(false);
  });
});

describe('Batman: arkusz animacji', () => {
  it('komórki mieszczą się w arkuszu i nie nachodzą na siebie; pliki mają wymiary układu', async () => {
    const boxes = [
      ...FULL_CELLS.map((name) => ({ ...fullCell(name), width: DISPLAY_WIDTH, height: DISPLAY_HEIGHT })),
      ...FRAMES.map((frame) => ({ ...headCell(frame), width: HEAD.width, height: HEAD.height })),
    ];
    for (const [i, a] of boxes.entries()) {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= SHEET.width && a.y + a.height <= SHEET.height).toBe(true);
      for (const b of boxes.slice(i + 1)) {
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
        expect(apart).toBe(true);
      }
    }
    // Granice komórek i obszaru głowy na wielokrotnościach 4 px: bloki kompresji WebP nie łączą sąsiednich komórek.
    for (const v of [HEAD.x, HEAD.y, HEAD.width, HEAD.height, DISPLAY_WIDTH, DISPLAY_HEIGHT]) expect(v % 4).toBe(0);
    for (const density of [1, 2]) {
      const meta = await sharp(`src/assets/brand/batman-${density}x.webp`).metadata();
      expect([meta.width, meta.height]).toEqual([SHEET.width * density, SHEET.height * density]);
    }
    expect(DISPLAY_WIDTH).toBe(232);
  });

  it('chowanie się: kroki = manifest autora (klatki 1–50 po kolei, jego czasy), trzy wychylenia przed jednym wyskokiem', () => {
    expect(Object.values(PHASE_TEMPO).every((tempo) => tempo === 1)).toBe(true); // domyślnie dokładnie czasy autora
    expect(JUMP_STEPS.map((step) => step.frame)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(JUMP_STEPS.map((step) => [step.ms, step.phase])).toEqual(hideManifest.timeline.map((s) => [s.duration_ms, s.phase]));
    expect(JUMP_STEPS.reduce((sum, step) => sum + step.ms, 0)).toBe(hideManifest.duration_ms);
    expect(hideManifest.duration_ms).toBe(16485);
    const phases = JUMP_STEPS.map((step) => step.phase).filter((phase, i, all) => phase !== all[i - 1]);
    expect(phases).toEqual(['descent', 'hidden', 'peek_1', 'hidden', 'peek_2_blink', 'hidden', 'peek_3_ear', 'hidden', 'return']);
    // początek i koniec to oryginał; powtórzenia wskazują wcześniejsze klatki
    expect(isJumpRest(JUMP_STEPS[0]!.frame) && isJumpRest(JUMP_STEPS.at(-1)!.frame)).toBe(true);
    expect(JUMP_STEPS.slice(1, -1).every((step) => !isJumpRest(step.frame))).toBe(true);
    for (const [copy, of] of Object.entries(JUMP_SAME)) expect(of).toBeLessThan(Number(copy));
    expect(JUMP_CELLS).toHaveLength(28);
    // kot w spoczynku (cel zaczepki) leży w obszarze zmian
    expect(CAT.x >= JUMP.x && CAT.y >= JUMP.y && CAT.x + CAT.width <= JUMP.x + JUMP.width && CAT.y + CAT.height <= JUMP.y + JUMP.height).toBe(true);
  });

  it('Haps: kroki = manifest autora (klatki 0–27 po kolei, jego czasy), dwa chwyty, początek i koniec = oryginał', () => {
    expect(HAPS_STEPS.map((step) => step.frame)).toEqual(Array.from({ length: 28 }, (_, i) => i));
    expect(HAPS_STEPS.map((step) => step.ms)).toEqual(hapsManifest.timeline.map((s) => s.duration_ms));
    expect(HAPS_STEPS.map((step) => step.ms)).toEqual(
      [160, 75, 95, 85, 95, 150, 105, 105, 140, 100, 65, 115, 115, 75, 70, 180, 100, 65, 115, 115, 75, 70, 160, 90, 85, 95, 75, 180],
    );
    expect(hapsManifest.duration_ms).toBe(2955);
    const phases = HAPS_STEPS.map((step) => step.phase).filter((phase, i, all) => phase !== all[i - 1]);
    expect(phases).toEqual(['przygotowanie', 'chwyt_1', 'chwyt_2', 'powrot']);
    expect(isHapsRest(HAPS_STEPS[0]!.frame) && isHapsRest(HAPS_STEPS.at(-1)!.frame)).toBe(true);
    expect(HAPS_STEPS.slice(1, -1).every((step) => !isHapsRest(step.frame))).toBe(true);
    for (const [copy, of] of Object.entries(HAPS_SAME)) expect(of).toBeLessThan(Number(copy));
    expect(HAPS_CELLS).toEqual([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12]);
    expect(PROVOCATION.reactions).toEqual(['haps', 'haps', 'hide', 'nap']);
  });

  it('zasypianie: manifest autora bez zmian — sleep 0–6, sen na 6, wake 6–0, idle = oryginał', () => {
    expect(SLEEP_STEPS.map((s) => [s.frame, s.ms])).toEqual(sleepManifest.sleep.map((s, i) => [i, s.duration_ms]));
    expect(SLEEP_STEPS.map((s) => s.ms)).toEqual([650, 170, 170, 170, 200, 200, 350]);
    expect(WAKE_STEPS.map((s) => [s.frame, s.ms])).toEqual([[6, 100], [5, 100], [4, 110], [3, 120], [2, 120], [1, 130], [0, 200]]);
    expect(SLEEP_HOLD).toBe(6);
    expect(isSleepRest(0) && !isSleepRest(6)).toBe(true);
    expect(SLEEP_CELLS).toEqual([1, 2, 3, 4, 5, 6]);
    expect(SLEEP_AFTER_MS).toEqual([45_000, 60_000]);
    expect(NAP_MS).toEqual([55_000, 65_000]);
  });

  it('chowanie się: komórki w arkuszu bez nakładania, obszar zmian w prostokącie regału', async () => {
    const boxes = [
      { x: 0, y: 0, width: DISPLAY_WIDTH, height: DISPLAY_HEIGHT },
      ...JUMP_CELLS.map((frame) => ({ ...jumpCell(frame), width: JUMP.width, height: JUMP.height })),
      ...HAPS_CELLS.map((frame) => ({ ...hapsCell(frame), width: JUMP.width, height: JUMP.height })),
      ...SLEEP_CELLS.map((frame) => ({ ...sleepCell(frame), width: JUMP.width, height: JUMP.height })),
    ];
    for (const [i, a] of boxes.entries()) {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= JUMP_SHEET.width && a.y + a.height <= JUMP_SHEET.height).toBe(true);
      for (const b of boxes.slice(i + 1)) {
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
      }
    }
    for (const v of [JUMP.x, JUMP.y, JUMP.width, JUMP.height]) expect(v % 4).toBe(0);
    expect(JUMP.x >= 0 && JUMP.y >= 0 && JUMP.x + JUMP.width <= DISPLAY_WIDTH && JUMP.y + JUMP.height <= DISPLAY_HEIGHT).toBe(true);
    expect(JUMP_STEPS.every(({ frame }) => isJumpRest(frame) || jumpCell(frame))).toBe(true);
    expect(HAPS_STEPS.every(({ frame }) => isHapsRest(frame) || hapsCell(frame))).toBe(true);
    for (const density of [1, 2]) {
      const meta = await sharp(`src/assets/brand/batman-skok-${density}x.webp`).metadata();
      expect([meta.width, meta.height]).toEqual([JUMP_SHEET.width * density, JUMP_SHEET.height * density]);
    }
  });
});

describe('Batman: czynności i pamięć między podstronami', () => {
  const t0 = Date.parse('2026-12-08T12:00:00Z');
  const s = 1000;
  const life = (patch: Partial<Life> = {}): Life => ({ ...freshLife(t0, 50 * s), ...patch });
  const sum = (ms: number[]) => ms.reduce((a, b) => a + b, 0);

  it('czynności = kadry z manifestów autora; koniec = początek + suma czasów, sen z nudów bez końca', () => {
    expect(actEnd({ name: 'haps', since: t0 })).toBe(t0 + 2955);
    expect(actEnd({ name: 'hide', since: t0 })).toBe(t0 + 16_485);
    expect(actEnd({ name: 'yawn', since: t0 })).toBe(t0 + 2400);
    expect(actEnd({ name: 'wake', since: t0 })).toBe(t0 + 880);
    expect(actEnd({ name: 'sleep', since: t0 })).toBe(Infinity);
    // drzemka: ziewnięcie, zasypianie, sen przez `nap` ms, obudzenie; na końcu oryginał
    const nap = actShots({ name: 'nap', since: t0, nap: 56 * s });
    expect(actEnd({ name: 'nap', since: t0, nap: 56 * s })).toBe(t0 + 2400 + 1910 + 56 * s + 880);
    expect(nap.slice(0, YAWN_STEPS.length)).toEqual(YAWN_STEPS.map(([head, ms]) => ({ head, ms })));
    expect(nap.filter((shot) => shot.ms === 56 * s)).toEqual([{ cell: sleepCell(SLEEP_HOLD), ms: 56 * s }]);
    expect(nap.at(-1)).toEqual({ cell: null, ms: 200 });
    // chowanie się: kadry autora po kolei, oryginał na początku i na końcu
    const hide = actShots({ name: 'hide', since: t0 });
    expect(hide.map((shot) => ('cell' in shot ? shot.cell : 'głowa'))).toEqual(JUMP_STEPS.map(({ frame }) => (isJumpRest(frame) ? null : jumpCell(frame))));
    expect(sum(hide.map((shot) => shot.ms))).toBe(16_485);
    expect(actShots({ name: 'sleep', since: t0 }).at(-1)).toEqual({ cell: sleepCell(SLEEP_HOLD), ms: Infinity });
  });

  it('zapis i odczyt: bez identyfikatorów; uszkodzony, z innej wersji albo z wartościami spoza zakresów = od nowa', () => {
    const hiding = life({ act: { name: 'hide', since: t0 }, provocations: 3, lastProvocation: t0 });
    const stored = JSON.stringify(toMemory(hiding, true));
    expect(Object.keys(JSON.parse(stored)).sort()).toEqual(
      ['act', 'away', 'lastInteraction', 'lastProvocation', 'lastReaction', 'provocations', 'sleepAfter', 'sleepAt', 'v'].sort(),
    );
    expect(readMemory(stored)).toEqual(hiding);
    const napping = life({ act: { name: 'nap', since: t0, nap: 60 * s } });
    expect(readMemory(JSON.stringify(toMemory(napping, true)))).toEqual(napping);
    const broken = (patch: object) => readMemory(JSON.stringify({ ...toMemory(hiding, true), ...patch }));
    for (const raw of [null, '', '{', '[]', '"x"', '42']) expect(readMemory(raw)).toBeNull();
    expect(broken({ v: 2 })).toBeNull();
    expect(broken({ act: { name: 'fly', since: t0 } })).toBeNull();
    expect(broken({ act: { name: 'nap', since: t0 } })).toBeNull(); // drzemka bez długości
    expect(broken({ act: { name: 'nap', since: t0, nap: 3_600_000 } })).toBeNull();
    expect(broken({ act: { name: 'hide', since: -1 } })).toBeNull();
    expect(broken({ provocations: 4 })).toBeNull();
    expect(broken({ sleepAfter: 5 * s })).toBeNull();
    expect(broken({ lastInteraction: 'wczoraj' })).toBeNull();
  });

  it('podpowiedź dla nagłówka: do kiedy czynność (null = sen do odwołania) i kiedy kot zaśnie (tylko z myszą)', () => {
    expect(toMemory(life(), true)).toMatchObject({ away: 0, sleepAt: t0 + 50 * s });
    expect(toMemory(life(), false)).toMatchObject({ away: 0, sleepAt: null });
    expect(toMemory(life({ act: { name: 'hide', since: t0 + 10 * s } }), true)).toMatchObject({ away: t0 + 26_485, sleepAt: t0 + 76_485 });
    expect(toMemory(life({ act: { name: 'sleep', since: t0 } }), true)).toMatchObject({ away: null, sleepAt: null });
  });

  it('pod nieobecność czas płynie: czynność trwa dalej, zakończona = spoczynek od jej końca, potem sen z nudów', () => {
    const hiding = life({ act: { name: 'hide', since: t0 }, provocations: 3, lastReaction: t0 - 5 * s });
    // w trakcie chowania się (16,5 s): czynność do dokończenia bez zmian
    expect(settle(hiding, t0 + 5 * s, true)).toEqual(hiding);
    // po końcu: kot w spoczynku od końca czynności — to ostatnia reakcja i interakcja (seria zaczepek liczy się od niej)
    const back = settle(hiding, t0 + 20 * s, true);
    expect(back).toEqual({ ...hiding, act: null, lastReaction: t0 + 16_485, lastInteraction: t0 + 16_485 });
    // 50 s bez interakcji po końcu: zasnął z nudów (od tamtej chwili), seria zaczepek od początku
    expect(settle(hiding, t0 + 16_485 + 50 * s, true)).toEqual({
      ...back,
      act: { name: 'sleep', since: t0 + 16_485 + 50 * s },
      provocations: 0,
    });
    // bez myszy (bez arkusza klatek) nie zasypia, a czynności z klatek autora nie da się pokazać — kończą się teraz
    expect(settle(life(), t0 + 600 * s, false).act).toBeNull();
    expect(settle(hiding, t0 + 5 * s, false)).toMatchObject({ act: null, lastReaction: t0 + 5 * s, lastInteraction: t0 + 5 * s });
    // sen z nudów trwa, dopóki kursor nie obudzi kota — także po godzinie
    const asleep = life({ act: { name: 'sleep', since: t0 } });
    expect(settle(asleep, t0 + 3600 * s, true)).toEqual(asleep);
    // drzemka kończy się sama: po niej spoczynek
    const nap = life({ act: { name: 'nap', since: t0, nap: 60 * s } });
    const napEnd = actEnd(nap.act!);
    expect(settle(nap, napEnd - 1, true).act).toEqual(nap.act);
    expect(settle(nap, napEnd + 10 * s, true)).toMatchObject({ act: null, lastInteraction: napEnd });
    // początek w przyszłości (przestawiony zegar): czynność kończy się teraz
    expect(settle(life({ act: { name: 'haps', since: t0 + 60 * s } }), t0 + s, true)).toMatchObject({ act: null, lastReaction: t0 + s });
    // bez czynności: sen z nudów dopiero po `sleepAfter` od ostatniej interakcji
    expect(settle(life(), t0 + 49 * s, true).act).toBeNull();
    expect(settle(life(), t0 + 51 * s, true).act).toEqual({ name: 'sleep', since: t0 + 50 * s });
  });
});

describe('zgoda na ciasteczka (baner, docs/prywatnosc.md)', () => {
  const now = new Date('2026-12-07T12:00:00Z');
  const day = 24 * 60 * 60 * 1000;
  const saved = (consent: object) => JSON.stringify(consent);

  it('zapis: wybór per kategoria, data i wersja konfiguracji, bez identyfikatorów', () => {
    expect(createConsent(true, now)).toEqual({ version: CONSENT_VERSION, date: '2026-12-07T12:00:00.000Z', statistics: true });
    expect(readConsent(saved(createConsent(false, now)), now)).toEqual(createConsent(false, now));
    expect(CONSENT_DAYS).toBe(365);
  });

  it('brak, uszkodzony zapis, inna wersja (zmiana kategorii) albo wygasła decyzja = pytamy od nowa', () => {
    expect(readConsent(null, now)).toBeNull();
    expect(readConsent('nie-json', now)).toBeNull();
    expect(readConsent('{"version":1}', now)).toBeNull();
    expect(readConsent(saved({ ...createConsent(true, now), statistics: 'tak' }), now)).toBeNull();
    expect(readConsent(saved({ ...createConsent(true, now), version: CONSENT_VERSION + 1 }), now)).toBeNull();
    expect(readConsent(saved({ ...createConsent(true, now), version: CONSENT_VERSION - 1 }), now)).toBeNull();
    expect(readConsent(saved(createConsent(true, new Date(now.getTime() - (CONSENT_DAYS - 1) * day))), now)?.statistics).toBe(true);
    expect(readConsent(saved(createConsent(true, new Date(now.getTime() - (CONSENT_DAYS + 1) * day))), now)).toBeNull();
    expect(readConsent(saved(createConsent(true, new Date(now.getTime() + 2 * day))), now)).toBeNull();
  });

  it('ciasteczka Google Analytics do usunięcia i domeny, na których mogły powstać', () => {
    expect(analyticsCookies('_ga=GA1.1.1.1; _ga_XHJ7T41ZPF=GS2.1; _gat=1; _gax=2; inne=_ga')).toEqual(['_ga', '_ga_XHJ7T41ZPF']);
    expect(analyticsCookies('')).toEqual([]);
    expect(cookieDomains('czytelniczyultras.pl')).toEqual(['', 'czytelniczyultras.pl']);
    expect(cookieDomains('www.czytelniczyultras.pl')).toEqual(['', 'www.czytelniczyultras.pl', 'czytelniczyultras.pl']);
    expect(cookieDomains('localhost')).toEqual(['']);
    expect(cookieDomains('127.0.0.1')).toEqual(['']);
  });
});
