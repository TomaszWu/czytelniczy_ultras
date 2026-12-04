# Batman — żywy kot na regale

Kot autora (Devon Rex) leży na regale w zwartym nagłówku podstron (Errata, „Ja w mediach”, książki i pozostałe;
na stronie głównej jest dymek z nagraniem). Od 1024 px, po wczytaniu strony, kot mruga, rusza uszami, od czasu
do czasu ziewa, a gdy kursor zbliży się do niego, czasem zeskakuje za regał, wychyla się, mruga i wraca.

## Pliki

| Plik | Co to jest |
|---|---|
| `src/assets/brand/regal-batman.webp` | Oryginał autora — **kopia zapasowa** i obraz statyczny. Nigdy nie jest zmieniany. |
| `src/assets/brand/batman-ziewanie/faza-01…06.webp` | Twarz z klatek ziewnięcia narysowanych przez autora (wycinek, niżej). |
| `src/assets/brand/batman-skok/klatka-01…30.webp` | Obszar kota z klatek skoku autora (27 różnych z 32; wycinek, niżej). |
| `scripts/batman.ts` (`npm run batman:frames`) | Generator: z oryginału wycina kota, odtwarza regał pod nim, robi klatki głowy. |
| `src/assets/brand/batman-1x.webp`, `batman-2x.webp` | Arkusze klatek w rozmiarze wyświetlania (1× i 2×), wynik generatora. |
| `src/assets/brand/batman-skok-1x.webp`, `batman-skok-2x.webp` | Arkusze skoku: tło regału bez obszaru kota i kadr kota z każdej klatki skoku. |
| `core/batman.ts` | Układ arkuszy, lista klatek, sekwencja i czasy skoku — wspólne dla generatora, nagłówka i skryptu. |
| `src/scripts/batman.ts` | Animacja: mały automat stanów w TypeScripcie, bez bibliotek. |

Podgląd warstw i klatek w pełnej rozdzielczości (PNG): `npm run batman:frames -- --podglad <katalog>`.
Generator trzeba uruchomić ponownie po zmianie oryginału, klatek ziewnięcia lub skoku albo wysokości regału
(`DISPLAY_HEIGHT`).

## Warstwy

Wszystkie pochodzą z pikseli oryginału (i klatek autora):

1. **Regał bez kota** — książki, deski i aloes; miejsca zasłonięte przez kota odtworzone z sąsiednich pikseli
   tego samego regału (wierzch niebieskiej książki pod łapami z kolumny obok, deska pod brzuchem z odcinka deski
   między kotem a doniczką, odbijanego lustrzanie). Przy obecnych ruchach widać z niego tylko tło za uszami;
   reszta przyda się, gdy kot zacznie schodzić z półki.
2. **Kot** — ciało (stałe) i klatka głowy z uszami (zmienna, obszar 72 × 56 px).

Arkusz jest wycinany dopiero po pomniejszeniu całego obrazu, tą samą drogą co obraz statyczny, więc w spoczynku
warstwy wyglądają **co do piksela** jak statyczny regał (sprawdza to `npm run test:video`). Podmiana obrazu
statycznego na warstwy jest niewidoczna. Generator sprawdza też, że każda klatka różni się od spoczynku tylko
w obszarze głowy.

## Klatki

| Klatka | Jak powstała |
|---|---|
| `spoczynek` | oryginał |
| `mrugniecie-1`, `mrugniecie-2` | powieka do połowy i zamknięte oko: skóra w kolorach sierści tuż nad i pod okiem (w blokach jak piksele oryginału), brzeg powieki w kolorze konturu oka |
| `ucho-lewe-1/2`, `ucho-prawe-1/2` | ucho zgięte na zewnątrz o 6° i 13° — kąt rośnie od nasady do czubka, nasada zostaje przy głowie |
| `ziewniecie-1` … `ziewniecie-6` | klatki autora, bez żadnych zmian |

### Ziewnięcie — klatki autora

Autor przygotował 6 klatek na oryginale (1317 × 794, archiwum `batman-ziewanie-6-klatek.zip`, 2026-12-04;
archiwum nie trafia do repozytorium). Poza twarzą (x 406–554, y 161–293) są bajt w bajt identyczne
z oryginałem, więc w repozytorium leży tylko wycinek z twarzą (x 400–559, y 155–299, bezstratny WebP z dokładnymi
pikselami, ok. 27 KB na klatkę). Generator wkleja go w oryginał i dostaje dokładnie dostarczoną klatkę — sprawdzone
przy imporcie piksel w piksel. Nowe klatki: zapisać wycinek tak samo (`FACE` w `scripts/batman.ts`).

| Klatka | Faza | Czas (instrukcja autora → na stronie) |
|---|---|---|
| `ziewniecie-1` | przymrużenie oczu | 180 → 240 ms |
| `ziewniecie-2` | początek ziewania | 200 → 220 ms |
| `ziewniecie-3` | otwieranie pyszczka | 250 → 260 ms |
| `ziewniecie-4` | pełne ziewnięcie | 650 → 800–950 ms (losowo) |
| `ziewniecie-5` | zamykanie pyszczka | 300 ms |
| `ziewniecie-6` | rozluźnienie | 350 → 420 ms |
| `spoczynek` | powrót — dokładnie oryginał | |

Razem ok. 2,3 s. Czasy autora były punktem wyjścia; po obejrzeniu w nagłówku: wolniejszy start, dłuższe
zatrzymanie w szczycie (nie zawsze tak samo długie) i spokojniejsze rozluźnienie.

### Skok za regał — klatki autora

Pakiet autora `batman-skoki-materialy-claude.zip` (2026-12-04; nie trafia do repozytorium, rozpakowany lokalnie
w `content-private/warsztat/batman-skoki/pakiet/` razem z jego instrukcją `IMPLEMENTACJA.md`): 32 klatki —
pełne sceny 1317 × 794 — i czasy w `animation.json` (razem 7370 ms ze spoczynkiem na początku i końcu).
Klatki 0 i 31 to oryginał; 16 = 14, 17 = 13, 21 = 9 (te same obrazy). Poza obszarem kota (x 382–1016, y 0–415)
każda klatka jest bajt w bajt identyczna z oryginałem, więc w repozytorium leży tylko ten wycinek (x 380–1019,
y 0–415, bezstratny WebP z dokładnymi pikselami) 27 różnych klatek — razem 2,2 MB, tylko dla generatora;
oryginał + wycinek = dostarczona klatka (sprawdzone przy imporcie dla wszystkich 30).

**Skala kota.** W klatkach z pakietu kot w ruchu był mniejszy niż kot leżący na regale i zmieniał rozmiar między
klatkami (autor: „jak się rusza, nagle się zmniejsza, a jak siada, znowu się powiększa”). Klatki złożono
z pomocniczych póz z pakietu (`sprites/pose-*.png`), narysowanych we wspólnej skali (rozstaw oczu ok. 54,8 px;
w oryginale 92,3 px), ale wklejonych w różnych powiększeniach (×1,18–1,63 zamiast ×1,69). Dopasowanie póz do
klatek (poza, obrót, skala) dało te powiększenia; generator (`normalizeCat` w `scripts/batman.ts`) powiększa
kota w każdej klatce ruchu równomiernie (proporcje bez zmian) do skali oryginału — o 3–43% zależnie od klatki —
wokół punktu na linii deski (y = 390), więc stopy i cięcie przez deskę zostają na miejscu. Wychylająca się głowa
(klatki 10–20) to oryginalna głowa i zostaje bez zmian. Kot w skali oryginału jest w ruchu wyższy niż regał:
klatki liczone są na płótnie z zapasem u góry (397 px oryginału = dokładnie 70 px CSS, pomniejsza się bajt
w bajt tak jak oryginał), a kot wystaje do 15 px ponad regał — w wolne miejsce nagłówka.

Na stronie skok ma osobny arkusz: tło (oryginał bez obszaru `JUMP`) i kadr `JUMP` (132 × 92 px od x = 60,
y = −16, czyli 16 px ponad regałem) każdej klatki; warstwy nie są przycinane do regału. Generator sprawdza, że poza tym obszarem pomniejszona klatka jest identyczna z oryginałem. Na czas
skoku zwykłe warstwy (regał, ciało, głowa) są ukryte, widać tło i kadr; po ostatniej klatce wracają — dokładnie
oryginał. Kolejność i czasy: `JUMP_STEPS` w `core/batman.ts` (przepisane z `animation.json`):

1. 0 (700 ms, spoczynek), 1–4: podnosi się i przygotowuje do skoku;
2. 5–8: zeskakuje, ciało stopniowo znika za blatem; 9: całkiem schowany (1050 ms);
3. 10–13: wychyla uszy i głowę; 14–17: przymyka oczy, mruga, otwiera, patrzy; 18–20: chowa się;
4. 21: znowu schowany (1050 ms);
5. 22–27: wybicie, wyciągnięte przednie łapy, skok, łapy w dół; 28–30: lądowanie i układanie się;
   31 (950 ms): spoczynek — oryginał.

## Zachowanie

- Mruganie co 5–15 s (czasem podwójne albo powolne „kocie mrugnięcie”), ruch ucha co 10–30 s (czasem dwa razy),
  ziewnięcie co 60–180 s.
- Skok za regał: gdy kursor myszy wejdzie w pobliże kota (jego obszar z marginesem 16 px), w 25% przypadków,
  najwyżej raz na 60 s (od końca poprzedniego skoku). Ruch kursora w tej strefie go nie restartuje. Jeśli kot
  akurat mruga albo ziewa, skok zaczyna się po tym ruchu. Tylko precyzyjny kursor (mysz), dopiero gdy arkusz
  skoku jest wczytany. Karta w tle albo nagłówek poza ekranem w trakcie skoku: od razu oryginał.
- Zawsze jeden ruch naraz (ziewnięcie nigdy w trakcie mrugania ani ruchu ucha); po każdym co najmniej ok. 1 s
  przerwy. Poza skokiem kot się nie przesuwa — zmienia się tylko klatka głowy.
- Czas animacji stoi, gdy karta jest w tle albo regał poza ekranem.
- `prefers-reduced-motion: reduce`: statyczny regał, nic dodatkowego się nie pobiera; włączenie tej opcji
  w trakcie zatrzymuje kota w spoczynku.
- Poniżej 1024 px bez zmian: regału nie ma i nic się nie pobiera.

## Wydajność

- Do wczytania strony widać tylko dotychczasowy obraz statyczny (14 KB / 37 KB). Moduł (ok. 4 KB) i arkusz
  (41 KB przy 1×, 115 KB przy 2×) pobierają się po zdarzeniu `load`, w wolnej chwili przeglądarki, z niskim
  priorytetem — i tylko od 1024 px bez ograniczonego ruchu. Wszystkie klatki są w jednym arkuszu, wczytanym
  i zdekodowanym przed pierwszym ruchem — bez migotania.
- Arkusz skoku (118 KB przy 1×, 324 KB przy 2×) pobiera się w tle dopiero po ożyciu kota, w wolnej chwili
  przeglądarki; skok jest możliwy dopiero po jego zdekodowaniu.
- Klatka to `object-position` w arkuszu; warstwy mają `contain: strict`. Nic nie zmienia układu strony ani
  wysokości nagłówka; regał nie przechwytuje kliknięć.

## W przygotowaniu

Wersje robocze leżą lokalnie, poza repozytorium, w `content-private/warsztat/` (pierwsza wersja z chowaniem
przez zsuwanie się za deskę, odrzucone próby ziewania, pakiety autora).

**Wstawanie i przeciąganie się** (bez chowania) wymagają nowych klatek autora — najlepiej tak jak skok:
pełne sceny na oryginale (1317 × 794), reszta obrazu bez zmian: kot stoi na czterech łapach na książkach
i desce; przeciąganie przodem (przednie łapy wyciągnięte w lewo po niebieskiej książce, zad wysoko, ogon w górę,
opcjonalnie koci grzbiet); pośrednia przy kładzeniu się. Początek wstawania jest już w klatkach skoku (1–4).
