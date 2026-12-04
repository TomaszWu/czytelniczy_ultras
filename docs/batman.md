# Batman — żywy kot na regale

Kot autora (Devon Rex) leży na regale w zwartym nagłówku podstron (Errata, „Ja w mediach”, książki i pozostałe;
na stronie głównej jest dymek z nagraniem). Od 1024 px, po wczytaniu strony, kot mruga i rusza uszami.

## Pliki

| Plik | Co to jest |
|---|---|
| `src/assets/brand/regal-batman.webp` | Oryginał autora — **kopia zapasowa** i obraz statyczny. Nigdy nie jest zmieniany. |
| `scripts/batman.ts` (`npm run batman:frames`) | Generator: z oryginału wycina kota, odtwarza regał pod nim i robi klatki głowy. |
| `src/assets/brand/batman-1x.webp`, `batman-2x.webp` | Arkusze klatek w rozmiarze wyświetlania (1× i 2×), wynik generatora. |
| `core/batman.ts` | Układ arkusza i lista klatek — wspólne dla generatora, nagłówka i skryptu. |
| `src/scripts/batman.ts` | Animacja: mały automat stanów w TypeScripcie, bez bibliotek. |

Podgląd warstw i klatek w pełnej rozdzielczości (PNG): `npm run batman:frames -- --podglad <katalog>`.
Generator trzeba uruchomić ponownie po zmianie oryginału albo wysokości regału (`DISPLAY_HEIGHT`).

## Warstwy

Wszystkie pochodzą z pikseli oryginału:

1. **Regał bez kota** — książki, deski i aloes; miejsca zasłonięte przez kota odtworzone z sąsiednich pikseli
   tego samego regału (wierzch niebieskiej książki pod łapami z kolumny obok, deska pod brzuchem z odcinka deski
   między kotem a doniczką, odbijanego lustrzanie). Przy mruganiu i uszach widać z niego tylko tło za uszami;
   reszta przyda się, gdy kot zacznie schodzić z półki.
2. **Kot** — ciało (stałe) i klatka głowy z uszami (zmienna, obszar 72 × 56 px).

Arkusz jest wycinany dopiero po pomniejszeniu całego obrazu, tą samą drogą co obraz statyczny, więc w spoczynku
warstwy wyglądają **co do piksela** jak statyczny regał (sprawdza to `npm run test:video`). Podmiana obrazu
statycznego na warstwy jest niewidoczna.

## Klatki

Zmienione są tylko fragmenty niezbędne do ruchu; proporcje, umaszczenie, różowa skóra, duże uszy i turkusowe
oczy zostają z oryginału.

| Klatka | Jak powstała |
|---|---|
| `spoczynek` | oryginał |
| `mrugniecie-1`, `mrugniecie-2` | powieka do połowy i zamknięte oko: skóra w kolorach sierści tuż nad i pod okiem (w blokach jak piksele oryginału), brzeg powieki w kolorze konturu oka |
| `ucho-lewe-1/2`, `ucho-prawe-1/2` | ucho zgięte na zewnątrz o 6° i 13° — kąt rośnie od nasady do czubka, nasada zostaje przy głowie |

## Zachowanie

- Mruganie co 5–15 s (czasem podwójne albo powolne „kocie mrugnięcie”), ruch ucha co 10–30 s (czasem dwa razy).
- Zawsze jeden ruch naraz; po każdym co najmniej ok. 1 s przerwy. Kot się nie przesuwa — zmienia się tylko
  klatka głowy.
- Czas animacji stoi, gdy karta jest w tle albo regał poza ekranem.
- `prefers-reduced-motion: reduce`: statyczny regał, nic dodatkowego się nie pobiera; włączenie tej opcji
  w trakcie zatrzymuje kota w spoczynku.
- Poniżej 1024 px bez zmian: regału nie ma i nic się nie pobiera.

## Wydajność

- Do wczytania strony widać tylko dotychczasowy obraz statyczny (14 KB / 37 KB). Moduł (ok. 3 KB) i arkusz
  (29 KB przy 1×, 79 KB przy 2×) pobierają się po zdarzeniu `load`, w wolnej chwili przeglądarki, z niskim
  priorytetem — i tylko od 1024 px bez ograniczonego ruchu.
- Klatka to `object-position` w arkuszu; warstwy mają `contain: strict`. Nic nie zmienia układu strony ani
  wysokości nagłówka; regał nie przechwytuje kliknięć.

## W przygotowaniu

Autor (2026-12-04) przyjął mruganie i uszy; reszta wymaga dopracowania. Wersja robocza z chowaniem i ziewaniem
leży lokalnie, poza repozytorium: `content-private/warsztat/batman-pelna-wersja/`.

- **Chowanie za regał przy kursorze i zerkanie zza deski.** Zerkanie (nad deską tylko uszy i turkusowe oczy)
  autorowi się podoba. Słabe jest zejście i powrót: leżący kot po prostu zsuwał się za deskę i wysuwał zza niej.
  Kot najpierw podnosi się na przednich łapach i zeskakuje, a wracając, stawia łapy na desce i się podciąga.
- **Ziewanie.** Pyszczek dorysowany w blokach nie wyglądał dobrze.
- **Wstawanie, przeciąganie się i ponowne układanie.**

Tych póz nie da się uzyskać z pikseli leżącego kota bez rysowania go od nowa, a to zmieniłoby jego wygląd.
Potrzebne grafiki (PNG z przezroczystością, ten sam styl i siatka pikseli co oryginał, najlepiej na płótnie
oryginału 1317 × 794 z zapasem u góry, głowa taka jak teraz):

1. kot unosi przód na wyprostowanych przednich łapach, tył jeszcze leży (początek zeskoku i wstawania);
2. kot w skoku za regał — tułów pochylony w dół, za deską (wystarczy to, co widać nad deską);
3. powrót: przednie łapy oparte na krawędzi deski, nad nią głowa, reszta kota za regałem;
4. podciąganie: przód kota już na półce, zad jeszcze za deską;
5. ziewnięcie — sama głowa z otwartym pyszczkiem (kły, język), oczy zamknięte;
6. kot stoi na czterech łapach na książkach i desce;
7. przeciąganie przodem: przednie łapy wyciągnięte w lewo po niebieskiej książce, klatka piersiowa nisko,
   zad wysoko, ogon w górę (opcjonalnie też koci grzbiet wygięty w łuk);
8. pośrednia przy kładzeniu się (kot opuszcza zad, przednie łapy jeszcze wyprostowane).

Klatki 1–4 wystarczą do naturalnego chowania i powrotu, 5 — do ziewania, 1 + 6–8 — do wstawania i przeciągania.
