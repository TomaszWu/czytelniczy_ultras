# Czytelniczy Ultras — dokumentacja wizualna

**Wersja 1.0 · pakiet dla Claude Code**

## Priorytet referencji

1. `references/homepage-desktop.png` — zaakceptowany, nienaruszony mockup, główne źródło tożsamości wizualnej.
2. `references/book-detail-desktop.png` — wcześniejsza koncepcja podstrony książki, zachowana jako referencja estetyczna.
3. `references/book-detail-desktop-long-review.png` — uzupełniająca makieta o poprawionym układzie długiej recenzji, bez przypisywania książce wymyślonych danych.
4. `references/errata-desktop.png`, `references/homepage-mobile.png`, `references/book-detail-mobile.png`, `references/about-desktop.png` — nowe makiety wykonane jako renderowane układy HTML/CSS z tymi samymi wyodrębnionymi grafikami.
5. `references/design-system.png` — plansza komponentów i proponowanych tokenów.
6. `references/alternatives/errata-art-direction.png` — koncepcja wygenerowana graficznie. Wyłącznie inspiracja układu; nie jest źródłem nowych assetów ani treści.

**Ważne:** wszystkie statystyki, dane wydawnicze, recenzje, cytaty, numery stron i błędy we wcześniejszych generowanych makietach są ilustracyjne i nie zostały zweryfikowane. Nie przenoś ich do serwisu. Nowsze makiety mają neutralne dane zastępcze lub wyraźne oznaczenia demonstracyjne. W makietach należy usunąć oznaczenia demonstracyjne dopiero po zastąpieniu treści autentycznymi materiałami. Wartości statystyk i liczby błędów obliczaj z rzeczywistych danych.

## 1. Kierunek artystyczny

Niezależny magazyn literacki prowadzony przez bohatera nieistniejącej polskiej gry 16-bitowej. Estetyka kibicowska, niebieski ortalion, zielono-biała kominiarka i otwarta książka. Retro identyfikacja w nagłówku, stopce i wybranych detalach; fotografia pozostaje naturalna, a typografia recenzji — literacka.

Nie reinterpretuj postaci i logotypu. Użyj dostarczonych grafik. Nie używaj pełnego mockupa jako tła strony. Nie generuj nowych wariantów bohatera bez akceptacji autora. Zachowaj surowość, proste linie i prostokątne komponenty. Unikaj gamingowego dashboardu, glassmorphism, dekoracyjnych gradientów i nadmiernych ramek.

## 2. Tokeny

```css
:root {
  --night: #101C20;
  --paper: #EEEBDD;
  --ink: #171B19;
  --cobalt: #3456B5;
  --crt-green: #83C69D;
  --deep-green: #205A48;
  --error: #B83232;
  --muted: #53605A;
  --line: #9B9E94;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
  --space-7: 48px;
  --content-max: 1250px;
  --radius: 0;
}
```

Paleta jest świadomie dobranym przybliżeniem kolorystyki zaakceptowanego mockupa. Nie zmieniaj barw samych assetów. Czerwień oznacza udokumentowane błędy, zieleń — potwierdzony brak odnotowanych błędów, neutralny kolor — brak danych. Nie traktuj braku materiałów jako dowodu bezbłędności wydania.

## 3. Typografia

- Logo: użyj `assets/logo.png` jako grafiki (alt: Czytelniczy Ultras); nie zastępuj go zwykłym fontem.
- Nagłówki retro i wybrane etykiety: Pixelify Sans lub inny dobrej jakości font pixelowy z polskimi znakami. Współczesny monospace jest dopuszczalnym zastępstwem, nie udawaj fontu pixelowego przez efekty CSS.
- Tytuły książek i tekst: Literata, alternatywnie Georgia, serif. W nowych makietach zastosowano dostępne lokalne fonty zastępcze Georgia i DejaVu Sans Mono; docelowe fonty należy dobrać i zweryfikować przed publikacją.
- Metadane, liczniki, nawigacja, przyciski: IBM Plex Mono, monospace.
- Recenzje 18–20 px na desktopie i 17–18 px na telefonie; interlinia 1.55–1.7; szerokość wiersza ok. 55–75 znaków.
- Tytuł książki desktop 48–64 px; mobile 34–42 px; tytuł karty desktop 20–24 px, mobile 17–20 px. Długie wyrazy nie mogą powodować poziomego przewijania.
- Metadane 11–14 px, z zachowaniem kontrastu i czytelności. Pixelowy font nie może dominować w tekście.
- Nie dołączono plików fontów. W implementacji pozyskaj fonty z licencjonowanego źródła i obsługą polskich znaków.

## 4. Użycie assetów

| Plik | Zastosowanie | Pochodzenie / ograniczenia |
|---|---|---|
| `assets/ultras-reading.png` | nagłówek, strona O Ultrasie | oryginalne RGB z mockupa, ręczna maska alfa; tułów ucięty tak jak w źródle |
| `assets/logo.png` | nagłówek, branding | wycięcie i maska barw z oryginalnego mockupa, usunięte odłączone artefakty |
| `assets/footer-scene.png` | preferowana, spójna ilustracja stopki | oryginalny fragment obejmujący postać i osiedle; przezroczystość nad tłem, bez napisu |
| `assets/ultras-back.png` | opcjonalny osobny element stopki | oryginalne piksele, ręczna maska; dół sylwetki ucięty |
| `assets/blockowisko.png` | opcjonalne dodatkowe tło stopki | tylko widoczny fragment panoramy na prawo od postaci; brak niewidocznych budynków |
| `assets/favicon.png` / `favicon-32.png` | favicon | kadr głowy wyciętej postaci, przeskalowany nearest-neighbor |
| `assets/icons/book.png`, `error.png`, `publishers.png` | panel statystyk | wycinki oryginalnych ikon z maską alfa |
| `assets/dark-texture.png`, `paper-texture.png` | opcjonalne subtelne tekstury | próbki tła z zaakceptowanego mockupa; można zastąpić jednolitym kolorem |

Piksele pozostawione w maskach alfa pochodzą z oryginalnego mockupa, bez nowej generacji postaci, logotypu lub osiedla. Niektóre krawędzie maski mogą wymagać kosmetycznego dopracowania. Grafiki mają rozdzielczość wynikającą ze źródła rastrowego. Nie rozciągaj ich niezależnie w osi X/Y, nie używaj filtrów upiększających. Dla pixel artu użyj `image-rendering: pixelated` przy powiększeniu. Nie udawaj, że wycięty fragment stanowi kompletną ilustrację, jeśli obiekt był zasłonięty lub ucięty w oryginale. W stopce preferuj `footer-scene.png`, zamiast sztucznie składać scenę z osobnych wycinków.

## 5. Layout i responsywność

- Desktop: treść maks. 1250 px; marginesy 32–40 px; 4 kolumny książek; odstęp 22–24 px.
- Tablet: 2–3 kolumny zależnie od szerokości; nie ściskaj tytułów i metadanych.
- Mobile: 2 kolumny książek, margines 16 px, odstęp 14 px. Przy bardzo małej szerokości dopuszczalna 1 kolumna. Makiety wykonano przy rzeczywistym viewporcie 390 px, z obrazem PNG 2x.
- Nagłówek: logotyp po lewej, czytający Ultras obok, dymek na desktopie. Na mobile dymek może zniknąć. Nagłówek podstron wyraźnie niższy niż na głównej.
- Nawigacja: kobaltowy pasek, aktywna pozycja kremowa z trójkątnym wskaźnikiem, wyszukiwarka po prawej. Elementy sterujące muszą być rzeczywistymi linkami/przyciskami, nie fragmentami obrazu.
- Panel statystyk: kompaktowy, 3 kolumny, ikona + liczba + krótka etykieta. Można zawinąć etykiety na telefonie.
- Stopka: ciemne tło, scena nocnego blokowiska, logotyp/tekst marki, podstawowa nawigacja, Instagram i RSS. Na mobile ilustracja nad tekstem.

## 6. Katalog lektur

Użyj pełnych autorskich zdjęć pionowych 3:4; tytuł, autor i oznaczenie liczby błędów wyłącznie pod zdjęciem. Bez nakładania etykiet, numerów, filtrów, efektu CRT lub gradientów. Przypadkowe formaty oryginalnych zdjęć obsłuż tak, by nie obcinać ważnych części kompozycji; preferuj 3:4, nie rozciągaj obrazów. Cała karta prowadzi do strony książki. Domyślnie 12 książek na stronę. Paginacja statyczna, klasyczne adresy URL, poprzednia/następna, numery i wielokropek.

## 7. Podstrona książki

Jedna strona to fotografia, metryczka konkretnego wydania, pełna autorska recenzja oraz galeria błędów. Na desktopie fotografia i metryczka po lewej, recenzja po prawej, galeria pod całością. Na mobile: autor, tytuł, fotografia, metryczka, pełny tekst, galeria, linki do sąsiednich lektur. Nie ustawiaj sztywnej wysokości recenzji; nie stosuj line-clamp, skrótów czy przycisków „czytaj więcej”. Przy bardzo długich tekstach kolumna rośnie naturalnie, zdjęcie pozostaje przy początku. Opcjonalnie link kotwicowy „Przejdź do błędów” dla długiej recenzji. W galerii zdjęcia z zachowaniem proporcji; dostępny lightbox umożliwia odczytanie tekstu. Błędy przypisuj wyłącznie do zweryfikowanego wydania.

## 8. Errata

Zbiorcze archiwum błędów generowane z rekordów książek, bez duplikowania danych. Kompaktowy nagłówek, wprowadzenie, licznik z danych, 4 filtry (typ, wydawnictwo, autor, książka) i sortowanie. Na telefonie 2 kolumny filtrów, z możliwością rozwinięcia na małych ekranach. W siatce zdjęcia zachowują oryginalne proporcje (`object-fit: contain`, jeśli konieczne); nigdy nie kadruj istotnej treści. Pozycja zawiera tytuł, autora, wydawnictwo, stronę, kategorię. Link prowadzi do odpowiedniego błędu na stronie książki. Preferowane 24 błędy na stronę. Filtry działają na całym zbiorze, nie tylko na bieżącej stronie. Wyświetlaj liczbę wyników po filtrowaniu; zapewnij stan pusty i wyczyszczenie filtrów.

## 9. O Ultrasie

Użyj istniejącej postaci z książką. Tekst genezy projektu wymaga autoryzacji przez autora. Materiał źródłowy: https://www.youtube.com/watch?v=ykU4Wq3GbQE. Instagram: https://www.instagram.com/czytelniczy_ultras/. Kadr w makiecie pochodzi ze zrzutu dostarczonego przez użytkownika; jest referencją, a nie potwierdzeniem prawa do publicznej publikacji. Preferuj link do materiału lub zatwierdzony embed zamiast publikacji kadru bez upewnienia się co do uprawnień. Nie wymyślaj biografii.

## 10. Treści przykładowe i QA

`references/sample-photos/` to materiały tylko do makiet: cztery kadry z przekazanego zrzutu Instagrama, wykadrowane do 3:4 w celu usunięcia elementów interfejsu; wygenerowane ilustracyjne zdjęcia fragmentów tekstu oraz kadr referencyjny filmu. Nie publikuj tych plików jako docelowej treści serwisu. Użyj oryginalnych fotografii i recenzji z rzeczywistego eksportu użytkownika. Ilustracyjne błędy nie są znaleziskami z wymienionych książek. Kwestia „Książki trzeba czytać. Ale trzeba też myśleć.” jest hasłem demonstracyjnym, nie zweryfikowanym cytatem.

Nowe makiety wyrenderowano w Chromium. Sprawdzono brak poziomego overflow i brak niedostępnych obrazów przy docelowych szerokościach 390, 1200 i 1440 px. To weryfikacja statycznych projektów wizualnych, nie test gotowej aplikacji, dostępności WCAG ani funkcjonalności filtrów. Przy implementacji przetestuj dodatkowo 320, 768, 1024 i 1440 px, nawigację klawiaturą, kontrast, lightbox, wszystkie stany filtrów i paginację. Użyj poprawnych linków i semantycznego HTML. Włącz prefers-reduced-motion. Statyczna architektura pozostaje zgodna z Astro i GitHub Pages.
