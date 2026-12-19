/**
 * Motywy strony (docs/motywy.md): Klasyka (domyślny), Noir i Harlequin. Identyfikatory jak w paczce autora
 * (Ultras-dla-Claude-v2, kod/init.js): paper, night, pink. Wybór czytelnika pamięta localStorage `cu.theme.v1`
 * — zapis tylko po jawnym wyborze w przełączniku, bez identyfikatorów i bez śledzenia (docs/prywatnosc.md).
 * Bez zapisu (albo przy zablokowanej pamięci) zawsze Klasyka; bez przełączania według systemu czy pory dnia.
 */
export const THEMES = [
  { id: 'paper', name: 'Klasyka', label: 'Klasyka – jasny', color: '#102c29' },
  { id: 'night', name: 'Noir', label: 'Noir – ciemny', color: '#09161b' },
  { id: 'pink', name: 'Harlequin', label: 'Harlequin – różowy', color: '#751843' },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];
export const DEFAULT_THEME: ThemeId = 'paper';
export const THEME_KEY = 'cu.theme.v1';

export const isTheme = (value: unknown): value is ThemeId => THEMES.some(({ id }) => id === value);
export const themeOf = (id: ThemeId) => THEMES.find((theme) => theme.id === id)!;

/** Zapisany motyw albo domyślny (brak, uszkodzony zapis, inna wartość = Klasyka). */
export const readTheme = (raw: string | null | undefined): ThemeId => (isTheme(raw) ? raw : DEFAULT_THEME);

/**
 * Skrypt w <head> przed pierwszym malowaniem (Base.astro): `data-theme` na <html> z pamięci i kolor paska
 * przeglądarki (`<meta name="theme-color">`, musi stać wcześniej). Bez JavaScriptu atrybutu nie ma — CSS pokazuje
 * Klasykę, a przełącznik jest ukryty.
 */
export const themeInitScript = () =>
  `(function(){var t=${JSON.stringify(DEFAULT_THEME)},c=${JSON.stringify(Object.fromEntries(THEMES.map(({ id, color }) => [id, color])))};` +
  `try{var s=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(c.hasOwnProperty(s))t=s}catch(e){}` +
  `document.documentElement.setAttribute('data-theme',t);` +
  `var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',c[t])})()`;

/**
 * Warianty grafik spoza Klasyki (Noir, Harlequin) mają adres w `data-motyw-src` / `data-motyw-srcset`, a w `src`
 * przezroczysty piksel: bez JavaScriptu (zawsze Klasyka) nic z nich się nie pobiera, bo `loading="lazy"` działa tylko
 * z włączonym JS. Skrypt w miejscu, zaraz za grafikami (Header.astro, Footer.astro), przenosi adresy wariantów
 * bieżącego motywu na właściwe atrybuty (w nagłówku od razu, eager); pozostałe dostają adres dopiero przy zmianie
 * motywu albo przy pierwszym najechaniu na przełącznik (src/scripts/theme-switch.ts). Tylko tak ukryte warianty
 * na pewno się nie pobierają: Chrome pobiera ukryty obraz `lazy`, któremu skrypt nada adres przed pierwszym stylem.
 */
export const VARIANT_SRC = 'data-motyw-src';
export const VARIANT_SRCSET = 'data-motyw-srcset';
/** Przezroczysty piksel w `src` wariantu do czasu przeniesienia adresu (bez pobierania). */
export const VARIANT_PLACEHOLDER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
export const themeImagesScript = (eager: boolean) =>
  `(function(){var h=document.documentElement,` +
  `own=function(e){var w=e.closest('[data-motyw]'),t=h.getAttribute('data-theme')||${JSON.stringify(DEFAULT_THEME)};` +
  `return !!w&&(' '+w.getAttribute('data-motyw')+' ').indexOf(' '+t+' ')>=0},` +
  `go=function(e){if(!own(e))return;var s=e.getAttribute('${VARIANT_SRCSET}'),u=e.getAttribute('${VARIANT_SRC}');` +
  `if(s!==null){e.setAttribute('srcset',s);e.removeAttribute('${VARIANT_SRCSET}')}` +
  `if(u!==null){e.setAttribute('src',u);e.removeAttribute('${VARIANT_SRC}')}};` +
  `document.querySelectorAll('[${VARIANT_SRC}],[${VARIANT_SRCSET}]').forEach(function(e){` +
  `if(!own(e))return;var i=e.tagName==='IMG'?e:e.parentNode.querySelector('img');` +
  // w nagłówku od razu; niżej (stopka) dopiero w pobliżu ekranu, jak natywne lazy
  (eager
    ? `if(i)i.loading='eager';go(e)`
    : `if(!i||!('IntersectionObserver' in window))return go(e);` +
      `var o=new IntersectionObserver(function(r){if(r.some(function(x){return x.isIntersecting})){o.disconnect();go(e)}},{rootMargin:'800px'});o.observe(i)`) +
  `})})()`;
