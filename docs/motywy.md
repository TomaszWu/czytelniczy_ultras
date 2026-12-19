# Motywy strony: Klasyka, Noir, Harlequin

Przełącznik trzech motywów według paczki autora `Ultras-dla-Claude-v2.zip` (polecenie, makiety, sceny, warstwy, kod
przełącznika i ikony; rozpakowana lokalnie w `content-private/warsztat/motywy/pakiet/`, poza repozytorium). Motywy
zmieniają barwy i warianty ilustracji. Typografia, układ, proporcje, funkcje, animacje, treści i mechanizm zgody
zostają bez zmian. Wdrożenie z 2026-12-19. Odstępstwa od makiet opisuje `docs/decyzje-projektowe.md`
(wiersz „Motywy”). Paczka `Ultras-dla-Claude-v4.zip` (ten sam dzień, rozpakowana w
`content-private/warsztat/motywy/pakiet-v4/`) zmienia tylko stopki Klasyki i Harlequina: osiedle przechodzi płynnie
w barwę stopki (sekcja „Stopka”). Reszta paczki jest identyczna z v2.

| Motyw | `data-theme` | Nagłówek | Stolik | Batman | Stopka |
|---|---|---|---|---|---|
| **Klasyka** (domyślny) | `paper` | butelkowa zieleń #102C29 z teksturą obecnego nagłówka, oryginalne logo | lemoniada z cytryną i słomką, bez pary | odpoczywa (oryginał) | osiedle za dnia, płynnie przechodzi w granat stopki |
| **Noir** | `night` | obecny nocny nagłówek | herbata z parą (animacja) | śpi | nocne osiedle z oświetlonymi oknami (obecna scena) |
| **Harlequin** | `pink` | gradient #751843 → #D64A88, gwiazdki z makiety (od 1024 px), różowe litery logo, umięśniony Ultras w różowo-białej kominiarce | kieliszek wina i świeca z migoczącym płomieniem | oryginalne barwy | różowo-fioletowy zachód, płynnie przechodzi w śliwkę stopki |

## Mechanizm

- **Atrybut `data-theme` na `<html>`.** Ustawia go zwykły skrypt w `<head>` (`themeInitScript` z `core/theme.ts`,
  wstawiany w `src/layouts/Base.astro`), zanim przeglądarka cokolwiek namaluje. Ustawia też `<meta name="theme-color">`
  (pasek przeglądarki na telefonie). Bez mignięcia i bez przesunięć: wszystkie warianty grafik mają te same wymiary.
- **Pamięć.** `localStorage` `cu.theme.v1` (`THEME_KEY`): `paper`, `night` albo `pink`. Zapis tylko po jawnym
  wyborze w przełączniku. Inna wartość albo jej brak oznacza Klasykę. Przy zablokowanej pamięci motyw zmienia się
  w bieżącym widoku, bez błędów. Motyw zmieniony w innej karcie (zdarzenie `storage`) albo na innej stronie
  (powrót „wstecz” z pamięci podręcznej, `pageshow`) przełącza się od razu i tutaj.
- **Bez automatycznego przełączania.** `prefers-color-scheme` niczego nie zmienia. Nie ma śledzenia ani nowych
  usług; zgoda i statystyki bez zmian (`docs/prywatnosc.md`).
- **Bez JavaScriptu** strona jest w Klasyce, a przełącznik jest ukryty.

## Barwy

Tokeny w `src/styles/global.css` (początek pliku): `:root, [data-theme='paper']` (Klasyka, także bez JS),
`[data-theme='night']`, `[data-theme='pink']`. Kolory z polecenia autora i z jego `kod/themes.css`. Obramowania paska
i przycisków zmierzono na makietach.

| Token | Klasyka | Noir | Harlequin | Gdzie |
|---|---|---|---|---|
| `--page` | #EDEBDD | #122127 | #FFD0E3 | tło treści |
| `--ink` | #191B18 | #EEEBDC | #36182B | tekst |
| `--text-muted` | #52564D | #B3C5C6 | #70425A | metadane, opisy |
| `--link` | #27499F | #A8C4FF | #88204B | linki |
| `--quote` | #18614E | #94D9B6 | #883357 | cytaty |
| `--nav` | #3456B3 | #253E80 | #B62863 | pasek nawigacji (u góry `--nav-top`, u dołu `--nav-edge`) |
| `--footer` | #16394F | #0D171D | #5F143D | stopka |
| `--focus` | #284AA4 | #A5DBFF | #83234E | obwódka fokusu |

Ciemne panele (pasek statystyk, baner i panel zgody, lista wydawnictw, dymek z nagraniem, podpowiedź na okładce,
menu przełącznika) są ciemne we wszystkich motywach. Zmienia się tylko ich akcent (`--accent`): zielony w Klasyce
i Noir, różowy w Harlequinie. Stała paleta z DESIGN.md (`--night`, `--paper`, `--cobalt`…) została dla ikony
telewizora (`TvIcon.astro`), która nie zmienia barw. Zdjęcia i okładki nie mają filtrów. Tekstowe oznaczenia błędów
zostają. Kontrast treści, okruszków, nawigacji, aktywnej zakładki, stopki i nadtytułu nagłówka wynosi we wszystkich
motywach co najmniej 4,5 : 1 (sprawdza go `npm run test:themes`). Wyjątek: hasło pod logo w Harlequinie. Na jasnym,
dolnym końcu gradientu ma ok. 3,4 : 1, więc dostało pikselowy cień 1 px w barwie stopki (#5F143D).

## Warianty grafik

Każdy wariant ma `data-motyw` z listą motywów, np. `data-motyw="paper night"`. Reguła na początku `global.css`
pokazuje tylko wariant bieżącego motywu, a pozostałe dostają `display: none`.

**Pobieranie.** Ukryte warianty nie mogą się pobierać, także bez JavaScriptu. Dlatego:
- warianty spoza Klasyki (różowe logo i postać, stopki Noir i Harlequin) mają w `src` przezroczysty piksel, a adres
  w `data-motyw-src`;
- dekoracje (`<picture>` stolika, pary, płomienia i regału) mają adres w `data-motyw-srcset` we wszystkich motywach,
  także w Klasyce. Na skrypcie przed regałem parser czeka na arkusz stylów, a skaner wstępny przeglądarki pobrałby
  wtedy ukryty wariant `<picture>` mimo `loading="lazy"`. Bez JavaScriptu Klasykę daje `<noscript>`, a warianty dla
  skryptu (`motyw-js`) są ukryte;
- skrypt w miejscu (`themeImagesScript` z `core/theme.ts`, zaraz za nagłówkiem i za sceną stopki) przenosi adresy
  **tylko bieżącego motywu**. W nagłówku robi to od razu (eager), w stopce dopiero w pobliżu ekranu
  (IntersectionObserver). Chrome pobiera ukryty obraz `lazy`, któremu skrypt nada adres przed pierwszym stylem,
  więc adres dostaje tylko wariant widoczny;
- logo i postać Klasyki/Noir mają zwykłe `src` (główny obraz strony, pobierany od razu, bez czekania na skrypt).
  W Harlequinie pobierają się więc też ukryte (156 KB w pomiarze z 2026-12-19). To świadomy koszt: w motywie
  domyślnym główny obraz nie może czekać na skrypt.

**Zmiana motywu** (`src/scripts/theme-switch.ts`): najpierw adresy i dekodowanie grafik wybranego motywu (najwyżej
0,6 s), potem `data-theme`, żeby nic nie zostało na chwilę puste. Przy pierwszym najechaniu albo fokusie przełącznika
grafiki pozostałych motywów pobierają się w tle, żeby kolejne przełączenia były natychmiastowe.

## Grafiki (`src/assets/brand/motywy/`)

Wszystkie z pikseli autora: oryginałów ze strony, makiet, scen i warstw z paczki. Nic nie jest generowane od nowa ani
dorysowane. Przygotowały je prywatne skrypty `content-private/warsztat/motywy/skrypty/*.mts` (uruchamiane
`npx tsx …` z katalogu projektu; wynik trafia tutaj, podglądy do `content-private/warsztat/motywy/podglad/`). Alfa
jest zero-jedynkowa, krawędzie schodkowe, bez rozmycia.

| Plik | Skąd | Skrypt |
|---|---|---|
| `logo-litery.webp` | oryginalne logo bez dwóch starych pasków (litery bez zmian) | `logo.mts` |
| `logo-litery-pink.webp` | te same litery w barwach makiety Harlequin (kremowe → #FFE7E4, zielone → róż według jasności) | `logo.mts` |
| `paski-{paper,night,pink}.svg` | trzy ukośne paski: mapa pikseli z makiet (prostokąty w siatce logo 390 × 110,8), tło `.masthead__logo::before` | `paski.mts`, `logo.mts` |
| `tekstura-klasyka.png` | obecna tekstura nagłówka przesunięta do średniej #102C29 | `naglowki.mts` |
| `iskry-pink.svg` | gwiazdki z makiety Harlequin (piksele #FFBACB poza elementami), 1440 × 188 | `naglowki.mts` |
| `ultras-reading-pink.webp` | zaakceptowana, przerysowana sylwetka z `zrodla/Harlequin-sylwetki.png` (tors, ramiona, szyja kominiarki, serce; równe powiększenie bez zmiany proporcji, dopasowane po głowie i książce) w siatce sprite'a oryginału 342 × 334. Głowa, oczy, książka i dłoń to piksele oryginału, zielona część kominiarki → róż makiety. Okładka pusta jak w oryginale (tytuł nakłada strona) | `ultras-pink.mts` |
| `stolik-{paper,night,pink}-1x/2x.webp` | Noir = obecny stolik; Klasyka = obecny stolik, w miejscu kubka szklanka lemoniady z tacką, słomką i cytryną z makiety (`sceny/Klasyka-stolik.png`); Harlequin = warstwa `warstwy/Harlequin-Stolik.png`. Szklanka i stolik Harlequina są w paczce tylko w 1×, więc w 2× to powiększenie ×2 bez wygładzania | `stoliki.mts` |
| `para-1x/2x.webp`, `plomien-1x/2x.webp`, `stoliki.json` | para wydzielona ze stolika Noir; płomień świecy z warstwy Harlequin (3 klatki: oryginał, czubek przesunięty o piksel, bez czubka); położenia | `stoliki.mts` |
| `stopka-paper.webp`, `stopka-pink.webp` | sceny `sceny/*-osiedle.png` z makiet (820 × 194, skala 1:1), w wymiarach obecnej sceny 835 × 194. Dwie rzeczy wtopione w makietę robi na stronie CSS, więc je cofnięto: pas w barwie strony nad stopką → przezroczysty (głowa zostaje) i wygaszenie prawej krawędzi w barwę stopki → odwrócone. Brakujące kolumny do 835 to powtórzona ostatnia kolumna (na stronie pod maską stopki). Wiersze przesunięte o 2 w górę, więc głowa wystaje ponad krawędź tak jak w makiecie. Źródło: sceny z paczki v2, bo sceny v4 mają wtopione długie przejście. Przejście robi na stronie CSS (sekcja „Stopka”) | `stopki.mts` |
| `stopka-night.webp` | obecna scena `footer-scene.webp` (oryginał bez zmian). W kopii oczyszczone kontury głowy nad stopką i usunięty szary pas w pierwszym wierszu nieba (na ciemnej stronie był kreską nad stopką; w makiecie Noir go nie ma) | `stopki.mts` |

Kontury głowy w stopkach (`stopki.mts`, `contour`): nad krawędzią stopki zostaje czapka z obrysem grubości 1 px.
Ciemny prostokąt nad czapką (resztka nocnego nieba z oryginału), grubsze ciemne resztki i zabłąkane piksele są
usunięte. W Klasyce ten sam obrys 1 px jest także w scenie, wzdłuż czapki (na jasnym niebie było tam do 6 px ciemnej
obwódki). W Noir zmieniło się 219 pikseli nad krawędzią i jeden wiersz nieba. Szary pas po dawnym przejściu do
jasnej strony (782 piksele poza głową) dostał piksele nieba z wiersza niżej, tak jak w makiecie.

Regał z Batmanem: obrazy statyczne `src/assets/brand/batman-regal-1x/2x.webp` (Klasyka i Harlequin) i
`batman-regal-sen-1x/2x.webp` (Noir, śpiący kot) robi generator `npm run batman:frames` (`scripts/batman.ts`)
ze zdekodowanych arkuszy animacji. Dzięki temu warstwy animacji są z nimi identyczne co do piksela
(`docs/batman.md`).

## Stopka

W Klasyce i Harlequinie osiedle przechodzi płynnie w barwę stopki (#16394F, #5F143D), jak w makietach v4. Robi to
gradient z paczki (`kod/stopka.css`: te same progi i krycia) na surowej scenie, jako `.footer__scene::after`
w `global.css`:

- tylko w układzie z linkami obok ilustracji (od 760 px) i tylko pod krawędzią stopki (od 18. wiersza sceny), więc
  nie zachodzi na wystającą głowę, teksty ani linki. W Noir nie ma przejścia (jak dotąd, tylko maska sceny);
- przy scenie 835 px (od ok. 1335 px szerokości) dokładnie jak w makiecie 1440: Klasyka od 485 do 786 px, Harlequin
  od 522 do 812 px. Na zrzucie strony różnica w strefie przejścia wynosi najwyżej 3 poziomy jasności;
- węższa scena jest przycięta z prawej, więc przejście idzie z jej prawą krawędzią (kończy się 49 px, w Harlequinie
  23 px przed nią, jak w makiecie). Zaczyna się jednak najwcześniej 330 px od lewej, za postacią (Klasyka do 295 px,
  Harlequin do 308 px), i trwa co najmniej 60 px. Na przykład przy 1024 px w Klasyce biegnie od 330 do 475 px;
- scena ma zawsze co najmniej 340 px (`.footer__text`: `max-width: calc(100% - 340px)`), żeby postać była cała.
  Przy 760–859 px linki stopki przechodzą wtedy do drugiego wiersza. Wcześniej (od dodania „Ustawień cookies”)
  scena miała przy 768 px tylko 268 px i maska ucinała bark postaci we wszystkich motywach;
- na telefonie (linki pod ilustracją, do 759 px) nie ma poziomego wygaszenia: surowa scena (645 × 150) sięga za
  krawędź ekranu. Tylko gdy ekran jest od niej szerszy (646–759 px, np. tablet w pionie), widać jej koniec. Jasne
  niebo Klasyki i Harlequinu przechodzi wtedy w barwę stopki na ostatnich 40 px, zamiast urywać się ostrą krawędzią;
- w tym układzie stopka zaczyna się 4 px wcześniej, a zawartość zostaje na miejscu (`margin-top: 14px` i
  `padding-top: 4px`). Pomniejszona scena ma nad niebem 14 px przezroczystego pasa, a nie 18 px, więc tło stopki
  zaczynało się 4 px pod niebem. Za końcem sceny (646–759 px, także przy powiększeniu 200%) był schodek w barwie
  strony. Na telefonie scena zakrywa całą szerokość, więc tam nic się nie zmienia (w Noir tło stopki zaczyna się
  1 px nad niebem, jak na komputerze).

Sceny `sceny/*-osiedle.png` z v4 mają to przejście wtopione, więc ich nie używamy: przejście byłoby podwójne, a na
telefonie go nie chcemy. Poza przejściem są identyczne ze scenami v2 (różnica do 2,8 poziomu, z zaokrągleń), co
sprawdza prywatny skrypt `content-private/warsztat/motywy/skrypty/stopki-v4.mts`.

## Przełącznik

`src/components/ThemeSwitch.astro` (znaczniki, ikony z `kod/icons/*.svg` bez zmian) i
`src/scripts/theme-switch.ts` (zachowanie). Leży w pasku nawigacji tuż przed lupą
(`<div class="mainnav__theme" data-cu-slot>` w `Header.astro`).

- **Tryb według miejsca w pasku** (container query na `data-cu-slot`, który zajmuje wolną szerokość między
  zakładkami a lupą):
  - od 132 px: trzy kwadratowe klawisze (słońce, księżyc z gwiazdą, serce), pole 44 × 44, płytka 36 × 36, ikona
    26 × 26, ostre rogi, odstęp od lupy do 10 px. Aktywny klawisz jest wciśnięty i ma kreskę pod spodem. Nazwa
    motywu pokazuje się przy najechaniu kursorem i przy fokusie z klawiatury. Po kliknięciu nie zostaje, zawsze
    widać najwyżej jedną;
  - poniżej 132 px (na telefonie): jeden przycisk 44 × 44 z ikoną bieżącego motywu i strzałką. Otwiera pionowe menu
    z nazwami (KLASYKA / NOIR / HARLEQUIN) w stylu banera zgody, ze znacznikiem ✓ przy bieżącym.
- **Natywna grupa radio** (`fieldset` + `legend`): Tab wchodzi do grupy na bieżący motyw, strzałki zmieniają motyw,
  Tab wychodzi dalej. W menu: Enter i spacja na motywie, wybór kursorem lub dotykiem, Escape (fokus wraca na
  przycisk), klik poza menu i wyjście fokusu zamykają je. Strzałki zmieniają motyw bez zamykania. Zmiana szerokości
  do trybu pełnego też zamyka menu. Dotknięcie nazwy nie zabiera fokusu (`mousedown` z `preventDefault`),
  bo inaczej menu zamknęłoby się przed wyborem.
- Stan aktywny wynika z `data-theme` na `<html>`, a nie z zaznaczenia, więc jest właściwy od pierwszego malowania.
- Na telefonach do 389 px zakładki są ciaśniejsze (odstępy, światło liter), a przy aktywnej zakładce nie ma znacznika
  ▶ (wyróżnia ją nadal tło). Inaczej przycisk 44 px nie zmieściłby się przy 320 px. Wszystkie zakładki i lupa
  zostają, bez obcinania i poziomego przewijania.

## Animacje

- **Para nad herbatą** (Noir): warstwa z pikseli stolika unosi się o 4 px skokami po pikselu i zanika, 3,4 s.
- **Płomień świecy** (Harlequin): trzy klatki z pikseli warstwy autora, krótkie mignięcia w cyklu 2,9 s.
- W Klasyce lemoniada, bez pary.
- **Batman w Noir śpi** (`docs/batman.md`, „Motyw Noir”): obraz statyczny to klatka autora `sleep_hold`.
  Kursor budzi kota jak zwykle, a potem kot zasypia sam. Przełączenie na Noir usypia go (klatki zasypiania autora),
  powrót do Klasyki lub Harlequina budzi.
- Przy `prefers-reduced-motion: reduce` nic się nie rusza (reguła na końcu `global.css`, a Batman jest statyczny).
- Na małych ekranach jak dotąd: najpierw znika stolik (poniżej 1200 px), potem regał (poniżej 1024 px). W stopce
  głowa wystaje ponad krawędź we wszystkich motywach.

## Testy

`npm run test:themes` (`tests/themes.ts`, na zbudowanej stronie, najpierw `npm run build`) sprawdza:
- bez JavaScriptu: Klasyka, przełącznik ukryty, zero pobrań innych wariantów;
- domyślną Klasykę, także przy ciemnym motywie systemu;
- motyw przed pierwszym malowaniem (jedna zmiana `data-theme` przed `<body>`, `theme-color`, `color-scheme`);
- złą wartość i zablokowaną pamięć;
- klawisze (wymiary, położenie, nazwa przy najechaniu i fokusie z klawiatury — najwyżej jedna, po kliknięciu nie
  zostaje; kursor, Tab, strzałki), pamięć, drugą kartę
  i przeładowanie;
- menu na telefonie (320 i 390 px): dotyk, Enter, spacja, strzałki, Escape, klik poza, zmianę rozmiaru;
- 320/390/768/1024/1440 px we wszystkich motywach: bez poziomego przewijania, tryb według miejsca, ten sam układ;
- zmianę w trakcie czytania (to samo miejsce w recenzji);
- warianty grafik (widoczny i pobierany tylko bieżący), parę i płomień, Batmana w Noir i kontrast;
- przejście w stopce (390, 768, 1024 i 1440 px): w Klasyce i Harlequinie od 760 px, bez zmiany pikseli postaci
  (do 330 px) i głowy nad krawędzią, za przejściem barwa stopki, scena co najmniej 340 px; na telefonie bez
  wygaszenia; w Noir bez przejścia.

Pozostałe testy (`test:video`, `test:e2e`, `test:filter`) działają na motywie domyślnym.

## Nowy motyw albo zmiana

1. Wpis w `THEMES` (`core/theme.ts`: identyfikator, nazwa, etykieta, barwa paska przeglądarki).
2. Blok tokenów `[data-theme='…']` w `global.css` i wiersz w regule wariantów.
3. Ikona i klawisz w `ThemeSwitch.astro` (stan aktywny w CSS według `data-theme`).
4. Warianty grafik z `data-motyw` (te same wymiary) i ich listy w `Header.astro` i `Footer.astro`.
5. `tests/themes.ts`: barwy tła, lista wariantów, oczekiwane animacje.
