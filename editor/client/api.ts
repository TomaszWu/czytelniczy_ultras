import type { Book, Category, Settings, Status } from '../../core/schema.ts';

const token = document.querySelector<HTMLMetaElement>('meta[name="ultras-token"]')!.content;

export async function api<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  const raw = body instanceof Blob;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        'x-ultras-token': token,
        ...(body !== undefined && { 'content-type': raw ? 'application/octet-stream' : 'application/json' }),
      },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
  } catch {
    throw new Error('Brak połączenia z panelem. Sprawdź, czy „npm run editor” nadal działa. Twój tekst jest zachowany w przeglądarce.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `Błąd ${response.status}`);
  return data as T;
}

export interface Summary {
  slug: string;
  status: Status;
  title: string;
  authors: string[];
  publishers: string[];
  tags: string[];
  publishedAt?: string;
  updatedAt?: string;
  cover?: string;
  errors: number;
  verdict: string;
  needsReview: boolean;
  dirty: boolean;
}

export interface Row {
  name: string;
  books: number;
  errors: number;
}

export interface AppState {
  demo: boolean;
  entries: Summary[];
  broken: { slug: string; status: Status; error: string }[];
  stats: { books: number; errors: number; publishers: number; byAuthor: Row[]; byPublisher: Row[] };
  categories: Category[];
  settings: Settings;
  trash: { name: string; slug: string; deletedAt: string }[];
  git: { repo: boolean; ahead: number; changes: { path: string }[]; remote?: boolean };
  known: { authors: string[]; publishers: string[]; translators: string[]; tags: string[] };
}

export interface Issue {
  level: 'error' | 'warning';
  slug?: string;
  message: string;
}

export interface Detail {
  slug: string;
  status: Status;
  data: Book;
  body: string;
  revision: string;
  issues: Issue[];
}

export const STATUS_LABEL: Record<Status, string> = { published: 'Opublikowany', draft: 'Szkic', archived: 'Archiwum' };
