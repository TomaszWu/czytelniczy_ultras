/** Wspólne dane testowe: obrazy i syntetyczny eksport Instagrama (wszystko zmyślone). */
import { createWriteStream } from 'node:fs';
import { cp, mkdir, mkdtemp, readdir, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import yazl from 'yazl';
import { workspace } from '../core/paths.ts';
import { createStore } from '../core/store.ts';

const svg = (w: number, h: number, body: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);

/** Barwna „fotografia książki”; ziarno daje różne obrazy. */
export function photo(seed = 1, w = 900, h = 1200, exif = false): Promise<Buffer> {
  const color = (n: number) => `hsl(${(seed * 47 + n * 83) % 360},75%,40%)`;
  const shapes = Array.from({ length: 18 }, (_, i) => `<rect x="${(i * 131 + seed * 97) % w}" y="${(i * 211 + seed * 53) % h}" width="${90 + ((i * seed * 13) % 260)}" height="${60 + ((i * 29) % 240)}" fill="${color(i)}"/>`).join('');
  let image = sharp(svg(w, h, `<rect width="100%" height="100%" fill="${color(0)}"/>${shapes}`)).jpeg();
  if (exif) {
    image = image.withExif({
      IFD0: { Make: 'TestPhone', Copyright: 'sekret' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '52/1 13/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '21/1 0/1 0/1' },
    });
  }
  return image.toBuffer();
}

/** Jasne zbliżenie tekstu — jak zdjęcie błędu. */
export function textPhoto(seed = 1): Promise<Buffer> {
  const lines = Array.from({ length: 5 }, (_, i) => `<text x="60" y="${110 + i * 110}" font-size="52" font-family="Georgia" fill="#222">${'próbny tekst '.repeat(1 + ((seed + i) % 3))}${seed * 7 + i}</text>`).join('');
  const marks = `<rect x="${60 + ((seed * 137) % 600)}" y="${130 + ((seed * 71) % 420)}" width="320" height="10" fill="#b00"/>`;
  return sharp(svg(1200, 640, `<rect width="100%" height="100%" fill="#ece7da"/>${lines}${marks}`)).jpeg().toBuffer();
}

/** Meta zapisuje UTF-8 jako Latin-1. */
export const mojibake = (s: string) => Buffer.from(s, 'utf8').toString('latin1');

export const SECRET = 'TAJNA-WIADOMOSC-PRYWATNA';

export async function instagramExport(file: string, { extraPost = false } = {}) {
  const zip = new yazl.ZipFile();
  const at = (date: string) => Math.floor(Date.parse(date) / 1000);
  const media = 'media/posts/202401';
  const add = async (name: string, data: Promise<Buffer>) => zip.addBuffer(await data, `${media}/${name}`);
  await add('a.jpg', photo(11));
  await add('b.jpg', textPhoto(12));
  await add('c.jpg', textPhoto(13));
  await add('d.jpg', textPhoto(14));
  await add('e.jpg', photo(15));
  await add('f.jpg', photo(16));
  const item = (uri: string, ts: number, title = '') => ({ uri: `${media}/${uri}`, creation_timestamp: ts, title });
  const posts: unknown[] = [
    {
      // karuzela: recenzja z okładką i dwoma błędami
      creation_timestamp: at('2024-01-10T12:00:00Z'),
      title: mojibake('Zmyślona Autorka – „Wieża z próbek”\n\nWydawnictwo Testowe, przełożył Jan Próbny.\nBłędy na s. 12 i s. 40.\n\n#książki *gwiazdki* zostają'),
      media: [item('a.jpg', at('2024-01-10T12:00:00Z')), item('b.jpg', at('2024-01-10T12:00:00Z')), item('c.jpg', at('2024-01-10T12:00:00Z'))],
    },
    {
      // drugi post o tej samej książce: sam błąd, jedno zdjęcie (opis w media[0].title)
      media: [item('d.jpg', at('2024-02-01T09:00:00Z'), mojibake('Zmyślona Autorka – „Wieża z próbek”\nJeszcze jedna literówka, str. 99.'))],
    },
    // niekompletne dane: brak opisu, brakujący plik, film
    { creation_timestamp: at('2024-03-01T09:00:00Z'), media: [item('e.jpg', at('2024-03-01T09:00:00Z'))] },
    { creation_timestamp: at('2024-03-02T09:00:00Z'), title: 'Post z brakującym plikiem', media: [item('brak.jpg', at('2024-03-02T09:00:00Z')), item('klip.mp4', at('2024-03-02T09:00:00Z'))] },
    { title: 'bez zdjęć i daty' },
  ];
  zip.addBuffer(Buffer.from('nie-film'), `${media}/klip.mp4`);
  if (extraPost) posts.push({ creation_timestamp: at('2024-04-01T09:00:00Z'), title: mojibake('Inny Autor – „Nowa rzecz”'), media: [item('f.jpg', at('2024-04-01T09:00:00Z'))] });
  zip.addBuffer(Buffer.from(JSON.stringify(posts)), 'your_instagram_activity/content/posts_1.json');
  // Nowszy plik „etykiet” z danymi prywatnymi (GPS, urządzenie) — importer nie może go czytać.
  zip.addBuffer(Buffer.from(JSON.stringify([{ timestamp: 1, media: [], label_values: [{ label: 'Szerokość geograficzna', value: SECRET }] }])), 'your_instagram_activity/content/posts.json');
  zip.addBuffer(Buffer.from(JSON.stringify({ messages: [{ content: SECRET }] })), 'your_instagram_activity/messages/inbox/ktos/message_1.json');
  zip.addBuffer(Buffer.from(JSON.stringify([{ string_list_data: [{ value: SECRET }] }])), 'connections/followers_and_following/followers_1.json');
  zip.end();
  await mkdir(path.dirname(file), { recursive: true });
  await new Promise((resolve, reject) => zip.outputStream.pipe(createWriteStream(file)).on('close', resolve).on('error', reject));
}

export async function tempStore() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'ultras-test-'));
  const ws = workspace(root, false);
  await mkdir(ws.dirs.data, { recursive: true });
  for (const file of await readdir('src/data')) await cp(path.join('src/data', file), path.join(ws.dirs.data, file));
  await writeFile(path.join(root, '.keep'), '');
  return { root, ws, store: createStore(ws) };
}
