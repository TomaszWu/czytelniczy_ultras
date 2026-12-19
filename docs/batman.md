# Batman — żywy kot na regale

Kot autora (Devon Rex) leży na regale w zwartym nagłówku podstron (Errata, „Ja w mediach”, książki i pozostałe;
na stronie głównej jest dymek z nagraniem). Od 1024 px, po wczytaniu strony, kot mruga, rusza uszami, od czasu
do czasu ziewa, a zaczepiany kursorem reaguje: przy pierwszym i drugim wejściu kursora na kota „Haps” (unosi zad i dwa
razy próbuje złapać kursor łapą), przy trzecim ucieka za regał, trzy razy się wychyla i wraca na półkę, przy czwartym
ziewa i od razu zasypia na ok. minutę (wtedy kursor go nie budzi, budzi się sam). Zasypia też sam po 45–60 s bez interakcji i śpi, dopóki kursor się do niego nie zbliży.
Żyje dalej także wtedy, gdy go nie widać, i pamięta swój stan między podstronami (niżej: „Pamięć między podstronami”).
W motywie Noir śpi (niżej: „Motyw Noir”; motywy: `docs/motywy.md`).

## Pliki

| Plik | Co to jest |
|---|---|
| `src/assets/brand/regal-batman.webp` | Oryginał autora — **kopia zapasowa** i wejście generatora. Nigdy nie jest zmieniany. |
| `src/assets/brand/batman-regal-1x.webp`, `batman-regal-2x.webp` | Obraz statyczny (Klasyka, Harlequin): kot w spoczynku, złożony przez generator z arkusza `batman-1x/2x`. |
| `src/assets/brand/batman-regal-sen-1x.webp`, `batman-regal-sen-2x.webp` | Obraz statyczny w Noir: śpiący kot (klatka autora `sleep_hold`), złożony z arkusza `batman-skok-1x/2x`. |
| `src/assets/brand/batman-ziewanie/faza-01…06.webp` | Twarz z klatek ziewnięcia z odchyleniem głowy, złożonych z referencji autora (wycinek, niżej). |
| `src/assets/brand/batman-skok/klatka-02…49.webp` | Obszar kota z klatek chowania się za regał (28 różnych z 50; wycinek, niżej). |
| `src/assets/brand/batman-skok/animation.json` | Manifest autora bez zmian: kolejność klatek, czasy, etapy. Skrypt czyta go wprost. |
| `src/assets/brand/batman-haps/klatka-01…12.webp` | Obszar kota z klatek „Haps” (11 różnych z 28; wycinek, niżej). |
| `src/assets/brand/batman-sen/klatka-01…06.webp` | Obszar kota z klatek zasypiania (klatka 0 = oryginał; wycinek, niżej). |
| `src/assets/brand/batman-sen/animation.json` | Manifest zasypiania autora bez zmian: `sleep`, `sleep_hold`, `wake`, `idle`. |
| `src/assets/brand/batman-haps/animation.json` | Manifest „Haps”: kolejność i czasy z animowanego WebP autora, nazwy klatek z jego planszy. |
| `scripts/batman.ts` (`npm run batman:frames`) | Generator: z oryginału wycina kota, odtwarza regał pod nim, robi klatki głowy. |
| `src/assets/brand/batman-1x.webp`, `batman-2x.webp` | Arkusze klatek w rozmiarze wyświetlania (1× i 2×), wynik generatora. |
| `src/assets/brand/batman-skok-1x.webp`, `batman-skok-2x.webp` | Arkusze chowania się i „Haps”: tło regału bez obszaru kota i kadr każdej różnej klatki autora. |
| `core/batman.ts` | Układ arkuszy, lista klatek, kroki chowania się (z manifestu), tempo etapów, zaczepka, czynności kota (`actShots`, `actEnd`) i pamięć między podstronami (`Memory`, `settle`) — wspólne dla generatora, nagłówka i skryptu. |
| `src/scripts/batman.ts` | Animacja: mały automat stanów w TypeScripcie, bez bibliotek. |
| `src/components/Header.astro` | Regał (warianty motywów z `data-motyw`), starter modułu i skrypt przed regałem, który ukrywa obraz statyczny, gdy kot wraca w trakcie czynności albo śpi. |

Podgląd warstw i klatek w pełnej rozdzielczości (PNG): `npm run batman:frames -- --podglad <katalog>`.
Generator trzeba uruchomić ponownie po zmianie oryginału, klatek ziewnięcia lub chowania się albo wysokości regału
(`DISPLAY_HEIGHT`).

## Warstwy

Wszystkie pochodzą z pikseli oryginału (i klatek autora):

1. **Regał bez kota** — książki, deski i aloes; miejsca zasłonięte przez kota odtworzone z sąsiednich pikseli
   tego samego regału (wierzch niebieskiej książki pod łapami z kolumny obok, deska pod brzuchem z odcinka deski
   między kotem a doniczką, odbijanego lustrzanie). Przy obecnych ruchach widać z niego tylko tło za uszami;
   reszta przyda się, gdy kot zacznie schodzić z półki.
2. **Kot** — ciało (stałe) i klatka głowy z uszami (zmienna, obszar 72 × 56 px).

Arkusz jest wycinany dopiero po pomniejszeniu całego obrazu. Obraz statyczny (`batman-regal-*`) generator składa
z tych samych, zdekodowanych arkuszy (bezstratny WebP), więc w spoczynku warstwy wyglądają **co do piksela** jak
statyczny regał. Sprawdza to `npm run test:video`, a dla śpiącego kota w Noir — `npm run test:themes`. Podmiana obrazu
statycznego na warstwy jest niewidoczna. Generator sprawdza też, że każda klatka różni się od spoczynku tylko
w obszarze głowy.

**Kontury (2026-12-19).** Oryginał i klatki autora mają wokół rysunku półprzezroczystą ciemną poświatę, resztkę tła,
na którym powstały. Na ciemnym nagłówku była niewidoczna, ale na różowym (Harlequin) dawała brudne obwódki uszu,
grzbietu i liści. Dlatego alfa jest zero-jedynkowa: przed pomniejszeniem i po nim piksel co najmniej w połowie kryjący
zostaje w całości, a reszta znika. Barwy się nie zmieniają (bez progowania kolorów), a krawędzie zostają schodkowe,
bez rozmycia. Ten sam krok przechodzi oryginał i każda klatka.

## Klatki

| Klatka | Jak powstała |
|---|---|
| `spoczynek` | oryginał |
| `mrugniecie-1`, `mrugniecie-2` | powieka do połowy i zamknięte oko: skóra w kolorach sierści tuż nad i pod okiem (w blokach jak piksele oryginału), brzeg powieki w kolorze konturu oka |
| `ucho-lewe-1/2`, `ucho-prawe-1/2` | ucho zgięte na zewnątrz o 6° i 13° — kąt rośnie od nasady do czubka, nasada zostaje przy głowie |
| `ziewniecie-1` … `ziewniecie-6` | twarz z referencji autora na oryginalnej głowie (niżej) |

### Ziewnięcie z odchyleniem głowy — z referencji autora

Autor przekazał 6 referencji ruchu i mimiki (archiwum `batman-ziewanie-odchylenie-glowy-referencje.zip`,
2026-12-04; nie trafia do repozytorium, rozpakowane w `content-private/warsztat/batman-ziewanie-odchylenie/pakiet/`).
To nie są gotowe klatki: cała scena jest wygenerowana od nowa (1615 × 974, inna skala, jaśniejsza i gładsza
sierść, nieco inne uszy, twarz o innych proporcjach — oczy i nos wyżej, broda niżej). Zgodnie z instrukcją autora
z referencji przeniesiona jest tylko twarz, na oryginał:

- **dopasowanie** — referencja nałożona na oryginał (skala i przesunięcie wyznaczone na dolnej półce, potem twarz
  dopasowana do twarzy oryginału);
- **co się zmienia** — w klatkach 1 i 6 tylko oczy (dokładnie w miejscu oczu oryginału; pod spodem oczy oryginału
  zamalowane sierścią z sąsiednich wierszy), w 2 oczy, nos i pyszczek, w 3–5 cała twarz z obrysem i otwartą
  paszczą — tak, jak leży w referencji względem głowy, czyli wyżej: głowa się unosi i odchyla, a żuchwa opada;
- **co zostaje z oryginału** — uszy (kształt, wielkość, położenie — nic ich nie przycina), czubek głowy, łapy,
  tułów, ogon, regał, książki i roślina;
- **wygląd** — sierść we wklejonej części dostaje odcienie sierści twarzy oryginału (dopasowanie histogramów)
  i blokową fakturę pixel artu (bloki 7 px), a brzegi wklejki kolor otaczającej sierści; kontury, oczy, język i kły
  zostają z referencji.

Skrypt składający klatki: `content-private/warsztat/batman-ziewanie-odchylenie/sklad.mts` (tam też gotowe klatki
w pełnej rozdzielczości i podgląd GIF). Poza obszarem x 380–578, y 108–304 klatki są bajt w bajt identyczne
z oryginałem, więc w repozytorium leży tylko ten wycinek (bezstratny WebP z dokładnymi pikselami, ok. 40 KB na
klatkę; `FACE` w `scripts/batman.ts`); oryginał + wycinek = gotowa klatka (sprawdzone piksel w piksel).

| Klatka | Faza | Czas (autor) |
|---|---|---|
| `ziewniecie-1` | lekko przymruża turkusowe oczy | 200 ms |
| `ziewniecie-2` | uchyla pyszczek, unosi nos | 250 ms |
| `ziewniecie-3` | odchyla głowę, zamyka oczy, szerzej otwiera szczękę | 300 ms |
| `ziewniecie-4` | pełne ziewnięcie: różowy język, cztery drobne kły | 850 ms |
| `ziewniecie-5` | zamyka pyszczek, opuszcza głowę | 350 ms |
| `ziewniecie-6` | rozluźnia twarz, oczy jeszcze zamknięte | 450 ms |
| `spoczynek` | powrót — dokładnie oryginał | |

Razem 2,4 s. Bez klatek pośrednich: klatki autora z jego czasami. Poprzednia wersja (6 klatek narysowanych przez
autora na oryginale, bez odchylenia głowy) jest w historii Git (commit 27b1148).

### Chowanie się za regał — gotowe klatki autora

Pakiet autora `batman-skoki-kolejnosc-dla-claude.zip` (2026-12-05; nie trafia do repozytorium, rozpakowany lokalnie
w `content-private/warsztat/batman-skoki-kolejnosc/pakiet/` razem z jego instrukcją `DLA_CLAUDE.md`, podglądem
`PODGLAD.html` i GIF-ami): 50 klatek — pełne sceny 1317 × 794 — ponumerowanych w kolejności odtwarzania i manifest
`animation.json` z czasem i etapem każdej klatki (razem 16 485 ms). Zgodnie z instrukcją autora klatki trafiają na
stronę bez zmian: bez skalowania kota, dorysowywania, nowych pozycji i klatek pośrednich; GIF z pakietu nie jest
używany (służy tylko jako podgląd).

- Klatki 1 i 50 to oryginał (sprawdzone piksel w piksel). Powtórzenia — te same obrazy — są w `JUMP_SAME`:
  ukrycie 10 = 18 = 30 = 42; drugie i trzecie wychylenie zaczyna się i kończy tymi samymi klatkami co pierwsze
  (19–21 = 31–33 = 11–13, 27–29 = 39–41 = 15–17); patrzenie 14 = 22 = 26 = 34 = 38; mrugnięcie 25 = 23.
  Różnych obrazów z kotem w ruchu jest 28.
- Poza obszarem kota (x 308–1164, y 0–415) klatki są identyczne z oryginałem, z wyjątkiem niewidocznego szumu
  przezroczystości: piksele z alfą ≤ 2/255 oraz, w klatkach 4–6 i 35–37, półprzezroczysta obwódka rysunku
  nałożona dwa razy (ta sama barwa, większa alfa; w rozmiarze wyświetlania różnica rzędu kilku poziomów jasności
  na krawędziach książek i rośliny). Tego szumu nie przenosimy — tam zostaje oryginał, czyli klatka 1 autora.
- W repozytorium leży wycinek obszaru kota z każdej z 28 różnych klatek (`klatka-NN.webp`, numery jak w pakiecie;
  bezstratny WebP z dokładnymi pikselami, razem 3,9 MB, tylko dla generatora) i manifest bez zmian
  (`animation.json`). Oryginał + wycinek = klatka autora (sprawdzone przy eksporcie dla każdej klatki; skrypt
  `content-private/warsztat/batman-skoki-kolejnosc/eksport.mts`).

Na stronie chowanie się ma osobny arkusz: tło (oryginał bez obszaru `JUMP`) i kadr `JUMP` (156 × 76 px od x = 52,
y = 0) każdej różnej klatki, pomniejszone tą samą drogą co obraz statyczny — nic nie jest skalowane w CSS.
Generator sprawdza, że poza tym obszarem pomniejszona klatka jest identyczna z oryginałem. Na czas animacji zwykłe
warstwy (regał, ciało, głowa) są ukryte, a tło i kadr bieżącej klatki dają razem całą klatkę autora; po klatce 50
wracają zwykłe warstwy — dokładnie oryginał.

Kolejność i czasy skrypt bierze wprost z manifestu (`JUMP_STEPS` w `core/batman.ts`). Etapy (`phase`):

| Etap | Klatki | Co się dzieje | Czas |
|---|---|---|---|
| `descent` — zeskok | 1–9 | 1 = oryginał; podnosi się, wchodzi przodem za regał, tył i ogon znikają za blatem | 1070 ms |
| `hidden` — ukrycie | 10 | całkiem schowany | 2400 ms |
| `peek_1` — 1. wychylenie | 11–17 | uszy, głowa, patrzy (14: 1,5 s), chowa się | 2120 ms |
| `hidden` | 18 | | 1300 ms |
| `peek_2_blink` — 2. wychylenie | 19–29 | wychyla się, patrzy, mruga (23–25), patrzy, chowa się | 2205 ms |
| `hidden` | 30 | | 1600 ms |
| `peek_3_ear` — 3. wychylenie | 31–41 | wychyla się, patrzy, rusza uchem (35–37), patrzy, chowa się | 2445 ms |
| `hidden` | 42 | | 1900 ms |
| `return` — wyskok i lądowanie | 43–50 | wybicie zza regału, skok, przednie łapy na niebieskiej książce, układa się; 50 = oryginał | 1445 ms |

Tempo etapów można zmienić w `PHASE_TEMPO` (`core/batman.ts`: mnożnik czasów z manifestu, domyślnie 1 = czasy
autora); kolejności klatek nie zmienia nic poza manifestem. Poprzednia wersja (32 klatki z pakietu
`batman-skoki-materialy-claude.zip` z powiększanym kotem) jest w historii Git (commit 417a175).

### „Haps” — gotowe klatki autora

Źródło: animowany WebP autora `batman-haps-final.webp` (2026-12-06; 28 klatek, pełne sceny 1317 × 794, zapisane
bezstratnie, z czasem każdej klatki) i jego plansza `batman-haps-final-klatki.png` z nazwą i czasem każdej klatki.
Oba pliki leżą lokalnie w `content-private/warsztat/batman-haps/pakiet/` (nie trafiają do repozytorium). Paczki
`batman-haps-final-dla-claude.zip` (klatki PNG, `animation.json`, `DLA_CLAUDE.md`), o której mówiła instrukcja,
nie było na dysku — klatki 00–27 pochodzą z tego WebP bez zmiany pikseli, a manifest `animation.json` jest z niego
spisany: kolejność i czasy z pliku, nazwy z planszy (zgodne z czasami w pliku co do milisekundy). Klatki nie są
skalowane, poprawiane ani przenikane; nie ma klatek pośrednich.

- Klatki 0 i 27 to oryginał (różnią się tylko niewidocznym kolorem pod pełną przezroczystością). Powtórzenia są
  w `HAPS_SAME`: gotowość 8 = czajenie 5 = przerwy 15 i 22; drugi chwyt 16–21 = pierwszy (9–14); cofnięcie
  i podkurczenie łapy = wyciągnięcie i uniesienie (13 = 10, 14 = 9); powrót 23–26 = przygotowanie od końca (4–1).
  Różnych obrazów jest 11.
- Poza sylwetką kota klatki są identyczne z oryginałem — książki, deska i roślina się nie ruszają (sprawdzone na
  wszystkich klatkach). W repozytorium leży wycinek x 340–1051, y 0–423 każdej z 11 różnych klatek
  (`klatka-NN.webp`, numery jak w pliku autora, bezstratny WebP). Oryginał + wycinek = klatka autora (eksport
  i kontrola: `content-private/warsztat/batman-haps/eksport.mts`).
- Na stronie: kadry w tym samym arkuszu co chowanie się (za jego klatkami), ta sama warstwa i ten sam kadr `JUMP`.

| Etap (`phase`) | Klatki | Co się dzieje | Czas |
|---|---|---|---|
| `przygotowanie` | 0–8 | 0 = oryginał; opuszcza głowę, rozwija ogon, unosi zad, czai się, kołysze, gotowość | 1010 ms |
| `chwyt_1` | 9–15 | unosi łapę, wyciąga, sięga, zagarnia, cofa, podkurcza; przerwa | 720 ms |
| `chwyt_2` | 16–22 | drugi chwyt jak pierwszy; przerwa | 700 ms |
| `powrot` | 23–27 | opuszcza zad, ugina tylne łapy, zawija ogon, wraca głową; 27 = oryginał | 525 ms |

Razem 2955 ms.

### Zasypianie — gotowe klatki autora

Pakiet autora `batman-zasypianie-dla-claude.zip` (2026-12-06; rozpakowany lokalnie w
`content-private/warsztat/batman-zasypianie/pakiet/` z instrukcją `DLA_CLAUDE.md` i podglądami): 7 klatek PNG
(pełne sceny 1317 × 794) i manifest `animation.json` — skopiowany do repozytorium bez zmian i czytany wprost
(`SLEEP_STEPS`, `WAKE_STEPS`, `SLEEP_HOLD` w `core/batman.ts`).

- Klatka 0 to oryginał (piksel w piksel). Klatki 1–6 różnią się od niego tylko głową i przednimi łapami
  (x 375–718, y 0–350); w repozytorium leży ich wycinek (ten sam obszar co „Haps”, bezstratny WebP; eksport
  i kontrola „oryginał + wycinek = klatka”: `content-private/warsztat/batman-zasypianie/eksport.mts`).
- `sleep` (0–6: 650/170/170/170/200/200/350 ms) raz, potem kot stoi na klatce 6 (`sleep_hold`) bez zapętlania
  i bez innych ruchów; na zbliżenie kursora `wake` (6–0: 100/100/110/120/120/130/200 ms) i oryginał (`idle`).
- Kadry w tym samym arkuszu co chowanie się i „Haps” (za nimi). Bez napisów „Zzz” ani innych efektów.

## Zachowanie

- Mruganie co 5–15 s (czasem podwójne albo powolne „kocie mrugnięcie”), ruch ucha co 10–30 s (czasem dwa razy),
  ziewnięcie co 30–90 s.
- Zaczepka kursorem (`PROVOCATION` w `core/batman.ts`). Prowokacja to wejście kursora myszy na kota (obszar `CAT`
  z marginesem 8 px); następna liczy się dopiero po odsunięciu kursora i ponownym wejściu (osobne wejścia dzieli
  co najmniej 0,3 s). Reakcje po kolei (decyzja autora 2026-12-06): 1. i 2. — „Haps” (3 s), 3. — ucieczka za regał
  (16,5 s), 4. — ziewnięcie (2,4 s) i od razu drzemka (`nap`): zasypia i śpi 55–65 s
  (`NAP_MS`; poprawka autora 2026-12-06 — wcześniej zasypiał dopiero na 5. zaczepkę i budził się przy następnym
  zbliżeniu, więc „na sekundę zasypiał i znowu atakował”); drzemki kursor nie przerywa, kot budzi się sam; potem
  licznik od zera i znów „Haps”. Seria przepada, gdy kolejna prowokacja
  nie nastąpi w 10 s od końca poprzedniej reakcji. Po ziewnięciu na zaczepkę losowe ziewnięcie odsuwa się
  o kolejne 30–90 s. Każda animacja odtwarza się raz, w całości;
  wejścia kursora w trakcie się nie liczą i niczego nie restartują. Jeśli kot akurat mruga albo ziewa, reakcja
  zaczyna się po tym ruchu; w trakcie nie ma innych ruchów kota. Tylko precyzyjny kursor (mysz) — bez niego arkusz klatek
  w ogóle się nie pobiera.
- Zasypianie: samo, po 45–60 s (losowo; `SLEEP_AFTER_MS`) bez interakcji z kotem — interakcja to kursor przy kocie
  (obszar zaczepki) i każda reakcja; z kursorem przy kocie nie zasypia. Albo jako drzemka po ziewnięciu na 4. zaczepkę (wyżej). Sen z nudów trwa bez
  zapętlania i bez innych ruchów (nie mruga, nie ziewa), także po powrocie do karty, aż kursor wejdzie na kota —
  wtedy się budzi i wraca do oryginału. Obudzenie nie jest prowokacją, a po śnie seria zaczepek zaczyna się od nowa.
  Kursor, który wszedł na kota w trakcie zasypiania, budzi go zaraz po zaśnięciu. Tylko przy myszy (bez niej
  arkusza nie ma, a śpiącego kota nie dałoby się obudzić).
- Zawsze jeden ruch naraz (ziewnięcie nigdy w trakcie mrugania ani ruchu ucha, „Haps” ani chowania się); po każdym
  co najmniej ok. 1 s przerwy. Poza „Haps” i chowaniem się kot się nie przesuwa — zmienia się tylko klatka głowy.
- Czas płynie zawsze — także w karcie w tle, z regałem poza ekranem i na innych stronach (niżej). Do 2026-12-08
  stał, a przerwana animacja wracała od razu do oryginału.
- `prefers-reduced-motion: reduce`: statyczny regał, nic dodatkowego się nie pobiera; włączenie tej opcji
  w trakcie zatrzymuje kota w spoczynku (czynność w toku przepada).
- Poniżej 1024 px bez zmian: regału nie ma i nic się nie pobiera.

## Motyw Noir

Polecenie autora (2026-12-19): w Noir „Batman śpi albo ma półprzymknięte oczy”. Półprzymkniętych oczu nie ma
w klatkach autora, więc kot śpi na jego klatce `sleep_hold` z pakietu zasypiania.

- **Obraz statyczny** w Noir to śpiący kot (`batman-regal-sen-*`). Widać go do wczytania modułu, przy ograniczonym
  ruchu i na ekranach dotykowych od 1024 px. Bez JavaScriptu strona jest w Klasyce.
- **Z myszą** kot w Noir bez zapisanego stanu (pierwsze wejście w karcie albo stan wygasły) zaczyna od snu. Wraca
  z innej podstrony obudzony albo w trakcie czynności? Wtedy ją kontynuuje, a skrypt przed regałem ukrywa obraz
  statyczny ze śpiącym kotem do pierwszej właściwej klatki. Kursor budzi go jak zwykle (obudzenie to nie prowokacja),
  a potem kot żyje normalnie i po 45–60 s bez interakcji znów zasypia sam. Zaczepki, drzemka i pamięć między
  podstronami działają jak w innych motywach.
- **Zmiana motywu:** przejście do Noir usypia czuwającego kota (klatki zasypiania autora, gdy tylko skończy bieżący
  ruch). Przejście z Noir do Klasyki albo Harlequina budzi go (klatki obudzenia), chyba że trwa drzemka po 4. zaczepce.
  Bez myszy (dotyk, brak arkusza klatek) w Noir kot jest po prostu obrazem statycznym, a w innych motywach żyje jak
  dotąd. Przy ograniczonym ruchu zawsze statyczny.
- Kod: `src/scripts/batman.ts` (`night()`, `asleep()`, `sleepWanted`, obserwator `data-theme`) i skrypt przed regałem
  w `Header.astro` (w Noir ukrywa obraz statyczny, gdy pamięć mówi, że kot nie śpi, i jest mysz).

## Pamięć między podstronami

Prośba autora (2026-12-08): kot „schował się, ja przychodzę na główną stronę, potem wracam, on wykonał tę akcję
w tle”. Kot żyje dalej także wtedy, gdy go nie widać.

- **Pamięć w karcie przeglądarki.** sessionStorage `ultras:batman` (`Memory` w `core/batman.ts`): czynność w toku
  z jej początkiem (ms epoki, `Date.now()`) i — przy drzemce — długością snu, seria zaczepek (ile było, ostatnia
  prowokacja, koniec ostatniej reakcji), ostatnia interakcja i czas do zaśnięcia z nudów. Bez identyfikatorów, znika
  po zamknięciu karty (`docs/prywatnosc.md`). Zapis przy każdej czynności i zaczepce, przy ukryciu karty i przy
  wyjściu ze strony (`pagehide`). Uszkodzony zapis albo inna wersja (`MEMORY_VERSION`) = kot od nowa.
- **Czynności** (`actShots`, `actEnd`) to przebiegi o stałym czasie, według manifestów autora: „Haps” 2955 ms,
  chowanie się 16 485 ms, drzemka (ziewnięcie, zasypianie, sen 55–65 s, obudzenie), obudzenie 880 ms; sen z nudów
  trwa do zbliżenia kursora. Klatka „na teraz” wynika z początku czynności; skrypt pomija klatki, które już minęły.
- **Powrót na stronę** (kolejna podstrona, odświeżenie, „wstecz”) — `settle` liczy, co działo się pod nieobecność:
  - czynność w toku trwa dalej od klatki, która wypada teraz: np. po 5 s kot jest jeszcze za regałem i za chwilę się
    wychyli, a po pół minucie leży już na półce;
  - po zakończonej czynności kot był w spoczynku (jej koniec to ostatnia reakcja i interakcja);
  - po 45–60 s bez interakcji kot zasnął z nudów — po powrocie od razu śpi, bez ponownego zasypiania; budzi go kursor;
  - seria zaczepek trwa: dwa „Haps” na jednej podstronie, trzecia zaczepka na innej = chowanie się (seria przepada
    po 10 s bez prowokacji, jak dotąd).
  Strona przywrócona z pamięci podręcznej przeglądarki („wstecz”, `pageshow` z `persisted`) wczytuje stan od nowa,
  bo kot mógł w tym czasie żyć na innej podstronie.
- **Bez mignięcia.** Gdy kot wraca w trakcie czynności albo śpi, skrypt w `Header.astro` — zwykły, tuż przed regałem,
  więc zanim przeglądarka go pokaże — ustawia na `<html>` atrybut `data-batman-czeka` (podpowiedź w pamięci: `away`,
  `sleepAt`). Obraz statyczny z leżącym kotem jest wtedy ukryty, moduł ładuje się od razu (nie po wczytaniu strony)
  i razem z arkuszem klatek autora pokazuje od razu klatkę, która wypada teraz — w tym samym zadaniu, przed
  odświeżeniem obrazu. Przez tę chwilę regału nie widać — w pomiarze lokalnym 0,05–0,1 s, mniej więcej tyle, ile
  zwykle wczytuje się sam obrazek regału (2026-12-08: przejście linkiem w trakcie chowania się, zero klatek obrazu
  z leżącym kotem). Gdyby moduł się nie wczytał, obraz statyczny wraca po 4 s. Kot w spoczynku: wszystko jak dotąd,
  obraz statyczny od początku.
- **Karta w tle.** Przeglądarka przytrzymuje wtedy zegary; po powrocie karty kot od razu nadrabia czas.
- **Testy:** `tests/core.test.ts` (czynności, zapis, `settle`) i krok „Batman — pamięć między podstronami”
  w `npm run test:video`.

## Wydajność

- Do wczytania strony widać tylko obraz statyczny (37 KB przy 1×, 112 KB przy 2×; do 2026-12-19 stratny,
  14 / 36 KB — teraz bezstratny, bo musi być identyczny z warstwami co do piksela i mieć czyste krawędzie). Pobiera
  się tylko wariant bieżącego motywu. Moduł (ok. 3 KB po kompresji, z manifestem autora) i arkusz
  (35 KB przy 1×, 91 KB przy 2×; wcześniej 42 / 115 KB) pobierają się po zdarzeniu `load`, w wolnej chwili przeglądarki,
  z niskim priorytetem — i tylko od 1024 px bez ograniczonego ruchu. Wszystkie klatki są w jednym arkuszu, wczytanym
  i zdekodowanym przed pierwszym ruchem — bez migotania.
- Arkusz chowania się, „Haps” i zasypiania (182 KB przy 1×, 478 KB przy 2×, wcześniej 225 / 613 KB; wszystkie klatki naraz) pobiera się w tle dopiero po ożyciu
  kota, w wolnej chwili przeglądarki i tylko przy precyzyjnym kursorze; animacja jest możliwa dopiero po jego
  zdekodowaniu — bez mignięć. Wyjątek: kot wraca na stronę w trakcie czynności albo śpi — wtedy moduł i oba arkusze
  od razu (zwykle z pamięci podręcznej przeglądarki), przed pokazaniem regału.
- Klatka to `object-position` w arkuszu; warstwy mają `contain: strict`. Nic nie zmienia układu strony ani
  wysokości nagłówka; regał nie przechwytuje kliknięć.

## W przygotowaniu

Wersje robocze leżą lokalnie, poza repozytorium, w `content-private/warsztat/` (pierwsza wersja z chowaniem
przez zsuwanie się za deskę, odrzucone próby ziewania, pakiety autora).

**Wstawanie i przeciąganie się** (bez chowania) wymagają nowych klatek autora — najlepiej tak jak chowanie się:
pełne sceny na oryginale (1317 × 794), reszta obrazu bez zmian: kot stoi na czterech łapach na książkach
i desce; przeciąganie przodem (przednie łapy wyciągnięte w lewo po niebieskiej książce, zad wysoko, ogon w górę,
opcjonalnie koci grzbiet); pośrednia przy kładzeniu się. Początek wstawania jest już w klatkach chowania się (2–3).
