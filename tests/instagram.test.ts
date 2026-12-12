import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { buildPost, hashtag, IMAGE, instagramCrop, LIMITS, renderInstagramImage, summaryLine } from '../core/instagram.ts';
import { storedBookSchema } from '../core/schema.ts';
import { photo } from './fixtures.ts';

const book = (extra: Record<string, unknown> = {}) =>
  storedBookSchema.parse({
    id: 'b1',
    title: 'Inwazja jaszczurów',
    authors: ['Karel Čapek'],
    tags: ['literaturaczeska', 'dwiesiostry'],
    editions: [{ id: 'w1', publisher: 'Dwie Siostry', year: 2025 }],
    photos: [{ file: './foto-1.webp' }, { file: './foto-2.webp' }],
    errors: [{ id: 'e1', edition: 'w1', page: '242', photos: [{ file: './blad-1.webp' }] }],
    ...extra,
  });

describe('post na Instagram', () => {
  it('składa krótki opis z adresem wpisu i hasztagami, tylko z fotografią główną', () => {
    const post = buildPost(book(), 'inwazja-jaszczurow', 'https://czytelniczyultras.pl/', ['błędywksiążkach']);
    expect(post.caption).toBe(
      'Inwazja jaszczurów — Karel Čapek\n1 błąd w wydaniu Dwie Siostry 2025. Recenzja i errata na blogu:\nczytelniczyultras.pl/ksiazki/inwazja-jaszczurow (link w bio)\n\n#literaturaczeska #dwiesiostry #błędywksiążkach',
    );
    expect(post.images).toEqual([{ file: './foto-1.webp', label: 'Fotografia książki' }]);
    expect(post.problems).toEqual([]);
  });

  it('odmienia liczbę błędów i nie zgaduje wydania, gdy błędy dotyczą kilku', () => {
    const errors = [1, 2, 3, 4, 5].map((n) => ({ id: `e${n}`, edition: 'w1' }));
    expect(summaryLine(book({ errors }))).toBe('5 błędów w wydaniu Dwie Siostry 2025. Recenzja i errata na blogu:');
    expect(summaryLine(book({ errors: errors.slice(0, 2) }))).toBe('2 błędy w wydaniu Dwie Siostry 2025. Recenzja i errata na blogu:');
    const two = book({ editions: [{ id: 'w1', publisher: 'A' }, { id: 'w2', publisher: 'B' }], errors: [{ id: 'e1', edition: 'w1' }, { id: 'e2', edition: 'w2' }] });
    expect(summaryLine(two)).toBe('2 błędy. Recenzja i errata na blogu:');
  });

  it('bez błędów: czyste konto tylko po potwierdzeniu, inaczej sama recenzja', () => {
    expect(summaryLine(book({ errors: [] }))).toBe('Recenzja na blogu:');
    expect(summaryLine(book({ errors: [], editions: [{ id: 'w1', publisher: 'Driada', errataStatus: 'clean' }] }))).toBe(
      'Nie odnotowano błędów w wydaniu Driada. Recenzja na blogu:',
    );
  });

  it('hasztagi: bez „#”, spacji, powtórzeń; ponad limit — ostrzeżenie', () => {
    expect(hashtag('#czytam bo lubię!')).toBe('czytambolubię');
    const post = buildPost(book({ tags: ['a', 'B', 'b', 'c', 'd', 'e', 'f'] }), 'x', 'https://example.org', []);
    expect(post.hashtags).toEqual(['a', 'B', 'c', 'd', 'e']);
    expect(post.hashtags.length).toBe(LIMITS.hashtags);
    expect(post.problems).toEqual([expect.objectContaining({ level: 'warning', message: expect.stringContaining('#f') })]);
  });

  it('blokuje wpisy z importu, bez zdjęcia i bez adresu strony', () => {
    const imported = buildPost(book({ sources: [{ platform: 'instagram', id: 'ig_1' }] }), 'x', 'https://example.org');
    expect(imported.problems.map((p) => p.level)).toEqual(['error']);
    const bare = buildPost(book({ photos: [] }), 'x', '');
    expect(bare.images).toEqual([]);
    expect(bare.problems.filter((p) => p.level === 'error')).toHaveLength(2);
    expect(bare.caption).not.toContain('link w bio');
  });
});

describe('zdjęcie na Instagram', () => {
  it('3:4 przycina do 4:5 (mniej niż 15%), wokół zaznaczenia', () => {
    expect(instagramCrop(900, 1200)).toEqual({ left: 0, top: 38, width: 900, height: 1125 });
    expect(instagramCrop(900, 1200, { left: 0, top: 0.95, width: 1, height: 0.04 })).toEqual({ left: 0, top: 75, width: 900, height: 1125 });
  });

  it('zdjęcie poziome zostaje całe (z marginesem)', () => {
    expect(instagramCrop(1600, 1000)).toBeUndefined();
  });

  it('daje JPEG 1080 × 1350', async () => {
    const out = await renderInstagramImage(await photo(1, 900, 1200));
    expect(await sharp(out).metadata()).toMatchObject({ format: 'jpeg', width: IMAGE.width, height: IMAGE.height });
  });
});
