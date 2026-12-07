/**
 * Zgoda na ciasteczka (docs/prywatnosc.md): zapis decyzji, jej ważność i ciasteczka Google Analytics do usunięcia.
 * Czysty TS — używa go skrypt banera (src/scripts/cookie-consent.ts) i testy.
 *
 * Decyzja leży w localStorage (`ultras:zgoda`): wersja konfiguracji zgód, data wyboru i osobno każda opcjonalna
 * kategoria (dziś tylko statystyki). Bez identyfikatorów. Nieczytelna, z innej wersji albo starsza niż 12 miesięcy
 * = brak decyzji, czyli znów baner, a opcjonalne usługi wyłączone.
 */

/** Wersja konfiguracji zgód. Podnieś przy zmianie kategorii lub usług — wcześniejsze decyzje tracą ważność. */
export const CONSENT_VERSION = 1;
export const CONSENT_KEY = 'ultras:zgoda';
/** Ważność decyzji (zgody i odmowy) i ciasteczek Google Analytics (`cookie_expires`; domyślnie Google daje 2 lata). */
export const CONSENT_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface Consent {
  /** Wersja konfiguracji zgód, przy której zapadła decyzja. */
  version: number;
  /** Data wyboru (ISO 8601). */
  date: string;
  /** Statystyki odwiedzin (Google Analytics). */
  statistics: boolean;
}

export function createConsent(statistics: boolean, now = new Date()): Consent {
  return { version: CONSENT_VERSION, date: now.toISOString(), statistics };
}

/** Zapisana decyzja, jeśli jest poprawna, w bieżącej wersji i wciąż ważna; inaczej `null` (= pytamy od nowa). */
export function readConsent(raw: string | null, now = new Date()): Consent | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  const { version, date, statistics } = value as Record<string, unknown>;
  if (version !== CONSENT_VERSION || typeof date !== 'string' || typeof statistics !== 'boolean') return null;
  const age = now.getTime() - Date.parse(date);
  // Data z przyszłości (ponad dobę) też jest podejrzana — wtedy pytamy jeszcze raz.
  if (!(age > -DAY_MS && age <= CONSENT_DAYS * DAY_MS)) return null;
  return { version, date, statistics };
}

/** Nazwy ciasteczek Google Analytics 4 (`_ga`, `_ga_<identyfikator>`) z `document.cookie`. */
export function analyticsCookies(cookies: string): string[] {
  return cookies
    .split(';')
    .map((pair) => pair.split('=')[0]!.trim())
    .filter((name) => name === '_ga' || name.startsWith('_ga_'));
}

/**
 * Domeny, na których mogło zostać ustawione ciasteczko: bez atrybutu `domain` ('') i każda domena nadrzędna poza
 * samą końcówką (Google Analytics wybiera najwyższą możliwą, np. `czytelniczyultras.pl` dla `www.czytelniczyultras.pl`).
 */
export function cookieDomains(hostname: string): string[] {
  if (!hostname.includes('.') || /^[\d.]+$|:/.test(hostname)) return [''];
  const parts = hostname.split('.');
  return ['', ...parts.slice(0, -1).map((_, i) => parts.slice(i).join('.'))];
}
