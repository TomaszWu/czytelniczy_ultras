/** Odczyt publikacji z eksportu Meta (JSON). Format bywa różny — parser jest tolerancyjny. */
import { createHash } from 'node:crypto';
import type { Source } from './source.ts';

export interface RawPost {
  id: string;
  timestamp: string;
  caption: string;
  media: { uri: string; name: string | null; video: boolean }[];
}

const POSTS_RE = /(^|\/)(content|media)\/posts(_\d+)?\.json$|(^|\/)posts_\d+\.json$/;
const LEGACY_RE = /(^|\/)media\.json$/;
const VIDEO_RE = /\.(mp4|mov|webm|m4v)$/i;

/** Meta zapisuje UTF-8 jako ciąg znaków Latin-1 („Ä…” zamiast „ą”). Naprawiamy tylko pewne przypadki. */
export function fixEncoding(text: string): string {
  // eslint-disable-next-line no-control-regex
  if (!/[\u0080-ÿ]/.test(text) || /[^\u0000-ÿ]/.test(text)) return text;
  const fixed = Buffer.from(text, 'latin1').toString('utf8');
  return fixed.includes('�') ? text : fixed;
}

export function findMedia(names: string[], uri: string): string | null {
  const clean = uri.replace(/^\.?\//, '');
  return names.find((n) => n === clean || n.endsWith(`/${clean}`)) ?? null;
}

function postId(timestamp: number, uri: string): string {
  return `ig_${createHash('sha256').update(`${timestamp}|${uri.split('/').pop()}`).digest('hex').slice(0, 16)}`;
}

export async function readPosts(source: Source): Promise<{ posts: RawPost[]; files: string[]; warnings: string[] }> {
  const warnings: string[] = [];
  let files = source.names.filter((n) => POSTS_RE.test(n)).sort();
  // Nowsze eksporty mają obok posts_1.json także posts.json z „etykietami” — z GPS, nazwą urządzenia
  // i folderami telefonu. Nie czytamy go, jeśli jest plik w zwykłym formacie.
  const numbered = files.filter((n) => /posts_\d+\.json$/.test(n));
  if (numbered.length) files = numbered;
  const legacy = !files.length;
  if (legacy) files = source.names.filter((n) => LEGACY_RE.test(n)).sort();
  if (!files.length) {
    if (source.names.some((n) => /posts(_\d+)?\.html$/.test(n))) {
      throw new Error('To eksport w formacie HTML. W Meta pobierz dane ponownie, wybierając format JSON.');
    }
    throw new Error('Nie znaleziono pliku z publikacjami (np. your_instagram_activity/content/posts_1.json).');
  }

  const posts = new Map<string, RawPost>();
  for (const file of files) {
    let data: any;
    try {
      data = JSON.parse((await source.read(file)).toString('utf8'));
    } catch (error) {
      warnings.push(`Nie udało się odczytać ${file}: ${(error as Error).message}`);
      continue;
    }
    const items: any[] = legacy
      ? (data.photos ?? []).map((p: any) => ({
          creation_timestamp: Math.floor(Date.parse(p.taken_at) / 1000),
          title: p.caption,
          media: [{ uri: p.path }],
        }))
      : Array.isArray(data)
        ? data
        : (data.posts ?? data.ig_posts ?? (data.media ? [data] : []));
    if (!items.length) warnings.push(`Plik ${file} nie zawiera publikacji w rozpoznawanym układzie.`);

    for (const item of items) {
      if (Array.isArray(item?.label_values)) continue; // format „etykiet” — bez plików zdjęć, z danymi prywatnymi
      const media: any[] = Array.isArray(item?.media) ? item.media.filter((m: any) => typeof m?.uri === 'string') : [];
      const seconds = Number(item?.creation_timestamp ?? media[0]?.creation_timestamp);
      if (!media.length || !Number.isFinite(seconds) || seconds <= 0) {
        warnings.push('Pominięto pozycję bez zdjęć lub daty.');
        continue;
      }
      const caption = fixEncoding(String(item.title || media[0].title || ''));
      const id = postId(seconds, media[0].uri);
      posts.set(id, {
        id,
        timestamp: new Date(seconds * 1000).toISOString(),
        caption,
        media: media.map((m) => {
          const name = findMedia(source.names, m.uri);
          if (!name) warnings.push(`Brak pliku zdjęcia w eksporcie: ${m.uri}`);
          return { uri: m.uri, name, video: VIDEO_RE.test(m.uri) };
        }),
      });
    }
  }
  return { posts: [...posts.values()].sort((a, b) => a.timestamp.localeCompare(b.timestamp)), files, warnings };
}
