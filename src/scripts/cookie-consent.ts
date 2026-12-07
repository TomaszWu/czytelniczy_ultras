/**
 * Baner i panel zgody na ciasteczka (CookieConsent.astro, docs/prywatnosc.md).
 *
 * - Bez ważnej decyzji: baner. Google Analytics nie ładuje się wcale (tryb podstawowy) — dopiero po zgodzie na
 *   statystyki. Przewijanie, zamknięcie panelu, Escape i brak reakcji nie są zgodą.
 * - Decyzja per kategoria, z wersją konfiguracji i datą, w localStorage (`ultras:zgoda`, core/consent.ts); ważna
 *   12 miesięcy, na kolejnych podstronach baner już się nie pokazuje.
 * - „Ustawienia cookies” (stopka, /prywatnosc/) otwierają panel z zapisanym wyborem; brak decyzji = statystyki wyłączone.
 *   Anulowanie (×, Escape, „Wróć bez zapisywania”) nic nie zmienia: przy pierwszej wizycie wraca do banera,
 *   po otwarciu ze stopki zamyka panel. Fokus: do nagłówka panelu, po zamknięciu z powrotem do wywołującego elementu.
 * - Wycofanie zgody wyłącza Google Analytics na tej stronie (`ga-disable-…`) i usuwa jego ciasteczka; na każdej
 *   stronie bez zgody ciasteczka `_ga*` są usuwane (np. po wycofaniu w innej karcie albo po wygaśnięciu decyzji).
 */
import { CONSENT_DAYS, CONSENT_KEY, analyticsCookies, cookieDomains, createConsent, readConsent, type Consent } from '../../core/consent.ts';

type Pane = 'banner' | 'settings';
type GtagWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [disable: `ga-disable-${string}`]: boolean | undefined;
};

const root = document.querySelector<HTMLElement>('[data-consent]');
if (root) attach(root);

function attach(root: HTMLElement) {
  const id = root.dataset.analyticsId!;
  const panes = {
    banner: root.querySelector<HTMLElement>('[data-consent-pane="banner"]')!,
    settings: root.querySelector<HTMLElement>('[data-consent-pane="settings"]')!,
  };
  const title = root.querySelector<HTMLElement>('[data-consent-settings-title]')!;
  const statistics = root.querySelector<HTMLInputElement>('[data-consent-statistics]')!;
  const customize = root.querySelector<HTMLElement>('[data-consent-customize]')!;
  const openers = [...document.querySelectorAll<HTMLElement>('[data-consent-open]')];
  const gtagWindow = window as unknown as GtagWindow;

  let consent = load();
  /** Element, który otworzył panel (stopka, strona prywatności); null = baner pierwszej wizyty. */
  let opener: HTMLElement | null = null;
  let started = false;

  function load(): Consent | null {
    try {
      return readConsent(localStorage.getItem(CONSENT_KEY));
    } catch {
      return null;
    }
  }

  function store(value: Consent) {
    try {
      localStorage.setItem(CONSENT_KEY, JSON.stringify(value));
    } catch {
      // zablokowana pamięć: decyzja działa tylko na tej stronie, na następnej baner zapyta ponownie
    }
  }

  function startAnalytics() {
    gtagWindow[`ga-disable-${id}`] = false;
    if (started) return;
    started = true;
    gtagWindow.dataLayer = gtagWindow.dataLayer ?? [];
    // gtag.js wymaga obiektu `arguments`, nie tablicy.
    gtagWindow.gtag = function gtag() {
      gtagWindow.dataLayer!.push(arguments);
    };
    // Zgoda tylko na statystyki: nic reklamowego, bez sygnałów Google.
    gtagWindow.gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'granted',
    });
    // Ważność ciasteczek `_ga` i `_ga_…` = ważność decyzji (domyślnie 2 lata). Musi być przed 'js' — sprawdzone na
    // prawdziwym gtag.js: w 'config' jest pomijane, a 'set' po 'js' obejmuje tylko `_ga_…`.
    gtagWindow.gtag('set', { cookie_expires: CONSENT_DAYS * 24 * 60 * 60 });
    gtagWindow.gtag('js', new Date());
    gtagWindow.gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
    document.head.append(script);
  }

  function removeAnalyticsCookies() {
    for (const name of analyticsCookies(document.cookie)) {
      for (const domain of cookieDomains(location.hostname)) {
        document.cookie = `${name}=; Max-Age=0; Path=/${domain ? `; Domain=${domain}` : ''}`;
      }
    }
  }

  /** Włącza albo wyłącza statystyki zgodnie z bieżącą decyzją. */
  function apply() {
    if (consent?.statistics) return startAnalytics();
    if (started) gtagWindow[`ga-disable-${id}`] = true;
    removeAnalyticsCookies();
  }

  /** Miejsce pod panelem na dole strony (body::after), żeby dało się przewinąć do końca i nic nie zostało zasłonięte. */
  function reserveSpace() {
    const bottom = parseFloat(getComputedStyle(root).bottom) || 0;
    const space = root.hidden ? 0 : Math.ceil(root.getBoundingClientRect().height + bottom + 12);
    document.documentElement.style.setProperty('--consent-space', `${space}px`);
  }

  function show(pane: Pane | null) {
    root.hidden = pane === null;
    panes.banner.hidden = pane !== 'banner';
    panes.settings.hidden = pane !== 'settings';
    for (const element of openers) element.setAttribute('aria-expanded', String(pane === 'settings'));
    reserveSpace();
  }

  function openSettings(from: HTMLElement | null) {
    opener = from;
    statistics.checked = consent?.statistics ?? false;
    show('settings');
    title.focus();
  }

  /** ×, Escape, „Wróć bez zapisywania”: bez zmian w decyzji. */
  function cancel() {
    const back = opener;
    opener = null;
    show(consent ? null : 'banner');
    (back ?? customize).focus();
  }

  function decide(allowStatistics: boolean) {
    consent = createConsent(allowStatistics);
    store(consent);
    apply();
    const back = opener;
    opener = null;
    show(null);
    if (back) back.focus();
    else document.getElementById('tresc')?.focus({ preventScroll: true });
  }

  for (const button of root.querySelectorAll('[data-consent-accept]')) button.addEventListener('click', () => decide(true));
  for (const button of root.querySelectorAll('[data-consent-reject]')) button.addEventListener('click', () => decide(false));
  for (const button of root.querySelectorAll('[data-consent-cancel]')) button.addEventListener('click', cancel);
  root.querySelector('[data-consent-save]')!.addEventListener('click', () => decide(statistics.checked));
  customize.addEventListener('click', () => openSettings(null));

  // Odnośniki „Ustawienia cookies” prowadzą bez JS do /prywatnosc/#ustawienia; z JS otwierają panel jak przycisk.
  for (const element of openers) {
    element.setAttribute('role', 'button');
    element.setAttribute('aria-controls', root.id);
    element.setAttribute('aria-expanded', 'false');
    element.addEventListener('click', (event) => {
      event.preventDefault();
      openSettings(element);
    });
    element.addEventListener('keydown', (event) => {
      if (event.key !== ' ') return;
      event.preventDefault();
      openSettings(element);
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || panes.settings.hidden || event.defaultPrevented) return;
    event.preventDefault();
    cancel();
  });

  // Decyzja z innej karty: dostosuj statystyki i baner bez przeładowania.
  addEventListener('storage', (event) => {
    if (event.key !== CONSENT_KEY && event.key !== null) return;
    consent = load();
    apply();
    if (!consent && root.hidden) show('banner');
    else if (consent && !panes.banner.hidden) show(null);
  });

  new ResizeObserver(reserveSpace).observe(root);
  apply();
  show(consent ? null : 'banner');
}
