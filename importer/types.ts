export type MediaKind = 'cover' | 'extra' | 'error' | 'skip';

export interface PlanMedia {
  key: string;
  name: string | null;
  sha: string;
  kind: MediaKind;
  page: string;
}

export interface PlanPost {
  id: string;
  timestamp: string;
  caption: string;
  /** review = opis staje się recenzją, errata = opis staje się komentarzem do błędu */
  role: 'review' | 'errata' | 'skip';
  media: PlanMedia[];
  /** Błędy rozpoznane w opisie (strona + komentarz) — łączone kolejno ze zdjęciami błędów. */
  errors?: { page: string; comment: string }[];
  /** Opis bez listy błędów i hashtagów — trafia do recenzji. */
  review?: string;
  /** Hashtagi z opisu posta. */
  tags?: string[];
  /** Ustawione, gdy post był już zaimportowany. */
  imported?: string;
}

export interface PlanGroup {
  id: string;
  approved: boolean;
  /** '' = nowy wpis; w przeciwnym razie adres istniejącego szkicu */
  target: string;
  appendText: boolean;
  title: string;
  authors: string[];
  publisher: string;
  translators: string[];
  isbn: string;
  year: string;
  posts: PlanPost[];
  flags: string[];
  /** Ręcznie poprawione przez autora — ponowne skanowanie tego nie nadpisze. */
  edited?: boolean;
}

export interface ImportPlan {
  createdAt: string;
  sources: string[];
  files: string[];
  warnings: string[];
  usedAi: boolean;
  groups: PlanGroup[];
  alreadyImported: number;
}

export interface ImportState {
  posts: Record<string, { slug: string; importedAt: string }>;
  media: Record<string, string>;
}
