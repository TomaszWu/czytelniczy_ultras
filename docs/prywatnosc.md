# Prywatność i zgoda na ciasteczka

Strona ma statystyki odwiedzin (Google Analytics 4, `analyticsId` w `src/data/settings.yaml`), więc pyta o zgodę.
Baner i panel ustawień są zrobione według projektu autora (paczka `ultras-cookies-dla-claude.zip`: prototyp, mockupy
i ikona; kopia w `content-private/warsztat/cookies-audyt/paczka/`, polecenie w `PROMPT-DLA-CLAUDE.md` i
`../instrukcja.md`). Google Analytics ładuje się dopiero po zgodzie. Bez `analyticsId` strona nie ma banera, a w
stopce zamiast „Ustawień cookies” jest „Prywatność”.

## Co strona zapisuje i z czym się łączy (2026-12-07)

| Mechanizm | Na stronie | Zgoda |
|---|---|---|
| `ultras:zgoda` (localStorage) | decyzja w sprawie ciasteczek: wybór per kategoria, data, wersja konfiguracji; bez identyfikatorów; 12 miesięcy | niezbędne |
| `ultras:okladka` (sessionStorage) | adres lektury na okładce w nagłówku, tylko od 1024 px; znika z kartą | niezbędne |
| `ultras:batman` (sessionStorage) | stan kota na regale: czynność z jej początkiem, seria zaczepek, ostatnia interakcja (`core/batman.ts`: `Memory`); bez identyfikatorów; tylko od 1024 px bez ograniczonego ruchu; znika z kartą (od 2026-12-08) | niezbędne |
| `cu.theme.v1` (localStorage) | wybrany motyw strony: `paper`, `night` albo `pink` (`docs/motywy.md`); zapis dopiero po wyborze w przełączniku; bez identyfikatorów; zostaje do zmiany motywu albo usunięcia danych strony (od 2026-12-19) | niezbędne (zapis na wyraźne żądanie użytkownika) |
| `_ga`, `_ga_<identyfikator>` (ciasteczka) | Google Analytics 4, tylko po zgodzie; 12 miesięcy | **wymagana** |
| Połączenia z Google | `www.googletagmanager.com` (gtag.js) i `region1.google-analytics.com` (trafienia), tylko po zgodzie | **wymagana** |
| Inne ciasteczka, IndexedDB, Cache Storage, service worker | brak; serwer (GitHub Pages) nie wysyła `Set-Cookie` | — |
| Nagrania, kroje pisma, wyszukiwarka | własne pliki z tej samej domeny; Pagefind przeszukuje indeks w przeglądarce | — |
| Osadzenia, piksele, reklamy | brak | — |
| Hosting | GitHub Pages zapisuje adres IP odwiedzających ze względów bezpieczeństwa ([„Data collection”](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages)) | — (w polityce pominięte, zob. niżej) |
| Linki do Instagrama i innych serwisów | zwykłe odnośniki; połączenie dopiero po kliknięciu | — |
| Panel redakcyjny | ciasteczko z tokenem, ale wyłącznie lokalnie (`127.0.0.1`) | — |

## Jak działa zgoda

- **Pliki.** `src/components/CookieConsent.astro` to jeden komponent z dwoma stanami (baner, panel). Jest renderowany
  tylko przy `analyticsId` i nigdy w podglądzie panelu redakcyjnego. Zachowanie: `src/scripts/cookie-consent.ts`.
  Zapis decyzji: `core/consent.ts` (testy w `tests/core.test.ts`). Style: sekcja „Zgoda na ciasteczka” w `global.css`.
  Ikona: `src/assets/brand/ciasteczko.svg`, plik autora bez zmian.
- **Pierwsza wizyta.** Widać baner, statystyki są wyłączone, nic się nie ładuje. Przewijanie, przejście na inną stronę,
  zamknięcie panelu, Escape i brak reakcji nie są zgodą.
- **Decyzja.** „Tylko niezbędne”, „Akceptuję wszystkie” albo „Zapisz mój wybór” w panelu. Zapis w `ultras:zgoda`:
  `{ version, date, statistics }`. Na kolejnych stronach banera już nie ma.
- **Nieważna decyzja = brak decyzji, czyli znów baner.** Dotyczy to zapisu nieczytelnego, z inną `CONSENT_VERSION`
  albo starszego niż 12 miesięcy (`CONSENT_DAYS`). Podniesienie `CONSENT_VERSION` przy zmianie kategorii lub usług to
  migracja: wszyscy dostają pytanie od nowa.
- **Panel.** Otwiera się z banera („Dostosuj ustawienia”), ze stopki („Ustawienia cookies”) i z polityki
  („zmień ustawienia ciasteczek”). Pokazuje zapisany wybór; bez decyzji statystyki są wyłączone. ×, Escape i „Wróć bez
  zapisywania” anulują zmiany: przy pierwszej wizycie wracają do banera, po otwarciu ze stopki zamykają panel i
  zostawiają poprzednią decyzję.
- **Fokus.** Baner stoi w kodzie przed „Przejdź do treści”, więc klawiatura trafia na niego najpierw. Otwarcie panelu
  przenosi fokus na jego nagłówek, a zamknięcie oddaje go elementowi, który panel otworzył. Po decyzji z banera fokus
  przechodzi do treści.
- **Bez JavaScriptu** banera nie ma, a Google Analytics się nie ładuje. „Ustawienia cookies” prowadzą wtedy do
  `/prywatnosc/#ustawienia`.
- **Decyzja w innej karcie** (zdarzenie `storage`) od razu włącza lub wyłącza statystyki i chowa baner.
- **Wygląd.** Panel nie zaciemnia strony. Pod otwartym panelem `body` dostaje dolny margines (`--consent-space`), żeby
  koniec strony dało się przewinąć ponad panel.

## Google Analytics

Polecenia gtag idą w tej kolejności, dopiero po zgodzie (tryb podstawowy, *basic consent mode*):

1. `consent default`: `ad_storage`, `ad_user_data` i `ad_personalization` mają `denied`, `analytics_storage` ma
   `granted`.
2. `set { cookie_expires: 12 miesięcy }`.
3. `js`.
4. `config` z `allow_google_signals: false` i `allow_ad_personalization_signals: false`.

Potem ładuje się gtag.js. Ważność ciasteczek musi być ustawiona przez `set` przed `js`: w `config` gtag ją pomija,
a `set` po `js` obejmuje tylko `_ga_…`. Sprawdzone na prawdziwym gtag.js skryptem
`content-private/warsztat/cookies-audyt/gtag-ciasteczka.mts`.

**Wycofanie zgody** ustawia `window['ga-disable-<id>'] = true` i usuwa `_ga` i `_ga_*` z bieżącej domeny i domen
nadrzędnych. Ciasteczka `_ga*` są usuwane także na każdej stronie bez zgody, np. po wycofaniu w innej karcie albo po
wygaśnięciu decyzji.

**Próba z prawdziwym gtag.js (2026-12-07,** `content-private/warsztat/cookies-audyt/gtag-proba.mts`**).** Trafienia
były przechwytywane lokalnie i nie trafiały do Google.

- Przed zgodą: zero połączeń poza stronę.
- Po zgodzie: gtag.js, `page_view` i `scroll`. Ciasteczka `_ga` i `_ga_…` na 365 dni. W trafieniach `npa=1` i
  `gcs=G101`, czyli tylko statystyki.
- Po wycofaniu, mimo wymuszonego zdarzenia i przewijania: zero trafień i zero ciasteczek.
- Na kolejnej stronie gtag.js się nie ładuje.
- Zastrzeżenie: gtag wysyła zdarzenia paczkami z opóźnieniem ok. 5 s. Zdarzenie zebrane tuż przed wycofaniem (np.
  `page_view`) może więc wyjść chwilę po nim. To dane sprzed wycofania, zebrane za zgodą.

## Polityka prywatności (`/prywatnosc/`)

`src/pages/prywatnosc.astro` ma dwa warianty: ze statystykami albo bez nich. Wariant ze statystykami zawiera
**tylko informacje wymagane prawem** (RODO art. 13, Prawo komunikacji elektronicznej) i warunkami Google Analytics
(odnośnik „Jak Google używa danych…”) — decyzja autora 2026-12-07:

- administrator i kontakt (`privacyController`, `privacyEmail` w ustawieniach panelu; puste = „autor bloga” i
  Instagram, co nie wystarcza — RODO wymaga tożsamości i danych kontaktowych administratora);
- Google Analytics: cel, krótko zakres zbieranych danych, okres przechowywania, odbiorca Google Ireland Limited,
  transfer do Google LLC (EU-U.S. Data Privacy Framework), odnośnik wymagany warunkami Google Analytics;
- ciasteczka `_ga` i `_ga_<identyfikator>`: cel i ważność;
- podstawa prawna (zgoda), dobrowolność i skutek jej braku, wycofanie (`#ustawienia`, odnośnik otwiera panel),
  prawa i skarga do Prezesa UODO.

Celowo pominięte, bo prawo ich nie wymaga: zapisy niezbędne w przeglądarce (`ultras:zgoda`, `ultras:okladka`,
`ultras:batman`, `cu.theme.v1`),
hosting w GitHub Pages i adresy IP w jego logach, kroje pisma, nagrania i wyszukiwarka, linki do innych serwisów,
szczegóły konfiguracji Google Analytics (wyłączone reklamy i sygnały, brak zapisu IP w UE). Nie dopisywać ich bez
decyzji autora. Wariant bez statystyk (bez `analyticsId`) opisuje stronę bez ciasteczek i nie był skracany.

„2 miesiące” przechowywania szczegółowych danych to domyślne ustawienie usługi GA4 (Administracja → Ustawienia danych
→ Przechowywanie danych). Po zmianie na 14 miesięcy trzeba poprawić politykę i „Szczegóły” w panelu.

## Testy

- `tests/core.test.ts` sprawdza zapis decyzji: wersję, datę, ważność, migrację, ciasteczka do usunięcia i domeny.
- `npm run test:video`, krok „zgoda” (gtag.js podmieniony na atrapę, która zapisuje `_ga` jak prawdziwy):
  - pierwsza wizyta na desktopie i telefonie: położenie, równorzędne przyciski, bez poziomego przewijania;
  - przewijanie i przejście dalej to nie zgoda;
  - „Tylko niezbędne” i przejście całej strony (nagrania, wyszukiwarka, książka): zero ciasteczek i połączeń z innymi
    serwisami;
  - „Akceptuję wszystkie”: kolejność i treść poleceń gtag, statystyki na każdej stronie i po odświeżeniu;
  - klawiatura i anulowanie;
  - „Szczegóły”, indywidualny wybór, stopka;
  - wycofanie;
  - inna karta, `prefers-reduced-motion`, niski ekran, strona bez JavaScriptu.
- Pozostałe kroki `test:video` startują z zapisaną odmową, bez banera.

## Gdy dojdzie coś nowego

Na przykład osadzone filmy, inne statystyki albo fonty z CDN. Wtedy:

1. Nowa kategoria w panelu z „Szczegółami” (usługa, dostawca, cel, okres przechowywania, odnośniki) i pole w
   `Consent`.
2. Podniesienie `CONSENT_VERSION`.
3. Usługa rusza dopiero po zgodzie. Osadzenia dostają placeholder w stylu strony z przyciskiem zmiany ustawień,
   zgodnie z projektem autora.
4. Polityka i krok „zgoda” w teście.

## Historia

- **2026-12-06, audyt.** Strona nie miała ciasteczek, `localStorage`, statystyk, osadzeń ani połączeń z innymi
  serwisami. Banera nie wdrożono, bo instrukcja autora mówiła, że bez mechanizmów wymagających zgody baner jest zbędny.
- **2026-12-07.** Autor dodał Google Analytics (commit 32b51da). Tag ładował się od razu w `<head>` każdej strony.
  Teraz ładuje go dopiero zgoda w banerze i panelu.
- **2026-12-07, później.** Polityka skrócona do informacji wymaganych prawem (decyzja autora); dopisana
  dobrowolność zgody (RODO art. 13 ust. 2 lit. e).
- **2026-12-08.** Kot na regale pamięta swój stan między podstronami (`ultras:batman` w sessionStorage, decyzja
  autora). Ten sam rodzaj zapisu co `ultras:okladka`; w wariancie polityki bez statystyk dopisany obok niego.
- **2026-12-19.** Motywy strony (`docs/motywy.md`): wybór motywu w localStorage `cu.theme.v1`, zapisywany tylko po
  wyborze w przełączniku, bez identyfikatorów; bez wyboru nic się nie zapisuje. Zgoda, kategorie i `CONSENT_VERSION`
  bez zmian, bo to nie jest nowa usługa ani kategoria. W polityce ze statystykami pominięty jak inne zapisy niezbędne
  (decyzja autora z 2026-12-07); w wariancie bez statystyk dopisany.
