# Decyzje projektowe i odstępstwa od DESIGN.md

Dokument referencyjny: `czytelniczy-ultras-visual/DESIGN.md`. Wzorzec: `references/homepage-desktop.png`.
Grafiki (postać, logotyp, stopka, ikony, favicon) pochodzą z pakietu bez zmian. Zostały jedynie zapisane jako bezstratne WebP (te same piksele, ok. 40% mniejsze pliki) w `src/assets/brand/`. Wymiary nagłówka i stopki odpowiadają mockupowi 1:1 (logo 563×160, postać 342×334 nachodząca na pasek nawigacji, scena stopki 835×194).

## Odstępstwa

| Element | Mockup / DESIGN.md | Implementacja | Uzasadnienie |
|---|---|---|---|
| Rok w napisie nad logotypem | „EST. 2026” | „EST. 2022” | Decyzja autora (2026-12-02): rok pierwszego posta na Instagramie (6 lipca 2022). Napis zmienia się w Ustawieniach. |
| Numery „#096” na zdjęciach | widoczne w mockupie głównym | brak | Wymóg briefu i DESIGN.md §6: żadnych etykiet na fotografiach. |
| Krój pikselowy | Pixelify Sans | **Tiny5** (OFL, polskie znaki) | Pixelify Sans w tych rozmiarach myli „C” z „O” i „Z” z „B” („CZYTAĆ” czytało się jak „OBYTAÓ”). DESIGN.md dopuszcza inny krój pikselowy z polskimi znakami. |
| Tytuły na kartach książek | pikselowe w mockupie głównym | Literata (szeryfowy) | DESIGN.md §3 i nowsze makiety: tytuły książek literackim krojem. Literatura pozostaje na pierwszym planie. Zmiana to jedna linia CSS (`.card__title`). |
| Oznaczenie bez danych o błędach | „LICZBA BŁĘDÓW: –” | „BRAK DANYCH” | Zgodnie z planszą systemu wizualnego (07). Zieleń tylko przy jawnym „czystym koncie”. |
| Strona „O Ultrasie” (DESIGN.md §9, `references/about-desktop.png`) | osobna podstrona z tekstem i postacią | brak strony, zakładki i linku w stopce; adres `/o-ultrasie/` prowadzi do strony 404 | Decyzja autora (2026-12-02): sekcja usunięta. Roboczy tekst (`src/data/o-ultrasie.md`) i link do materiału na YouTube (`youtubeUrl`) zniknęły razem z nią, są w historii Git. |
| Tło papieru | tekstura | jednolity kolor `--paper` | DESIGN.md dopuszcza zastąpienie tekstury kolorem. Ciemna tekstura w nagłówku jest zachowana. |
| Sortowanie, Archiwum | „Archiwum →” bez opisu | lista chronologiczna + statystyki autorów/wydawnictw; przełącznik „od najnowszych / od najstarszych” | Wymagania briefu (sortowanie chronologiczne, statystyki). |
| „Następna / Poprzednia lektura” na stronie książki | nieokreślone | „Następna” to kolejna lektura w kolejności listy „Lektury” (od najnowszej do najstarszej), przez całą kolekcję i wszystkie strony listy | Prośba autora (2026-12-01): wcześniej „Następna” prowadziła do nowszej książki, więc z pierwszej strony listy nie dało się przejść dalej. |
| Miniatury zdjęć w Erracie | całe zdjęcie w kadrze 4:3 | wycinek 4:3 wokół czerwonego zaznaczenia autora (`focus`, wykrywane automatycznie); bez zaznaczenia całe zdjęcie | Prośba autora (2026-12-01): wcześniej było widać tylko górę strony, a błąd bywa niżej. Plik zdjęcia bez zmian, po kliknięciu całe zdjęcie. |
| Errata na telefonie | nieokreślone | 1 kolumna poniżej 480 px | Czytelność zdjęć tekstu. |
| Katalog przy 320 px | 2 kolumny | 1 kolumna poniżej 340 px | DESIGN.md §5 dopuszcza 1 kolumnę przy bardzo małej szerokości. |
| Dymek na stronie głównej | tekst hasła | archiwalne nagranie w dymku: plakat, podgląd bez dźwięku po najechaniu, z dźwiękiem po kliknięciu ([nagranie-w-dymku.md](nagranie-w-dymku.md)) | Prośba autora (2026-11-30). Ramka, zaokrąglenie i ogonek dymku bez zmian. |
| Dymek na podstronach (także „Ja w mediach”) | tekst hasła w niższym nagłówku | bez dymku; w tym miejscu biblioteczka z Batmanem (wiersz niżej) | Decyzja autora (2026-12-01): nagranie tylko na stronie głównej. Wersja z mniejszym dymkiem na każdej stronie (commit ced6917) wyglądała słabo i została cofnięta. |
| Biblioteczka z Batmanem w nagłówku podstron | brak (puste miejsce na prawo od postaci); makieta autora `errata-batman-mockup.png` | regał z kotem autora po prawej, oparty o pasek nawigacji, prawa krawędź równo z linkiem IG; najwyżej 344 × 139 px (jak w makiecie przy 1440 px), węższy przy mniejszych ekranach (odstęp od postaci min. 40 px); od 1024 px, poniżej ukryty i niepobierany | Prośba autora (2026-12-02). Grafika autora bez przerysowania: bezstratny WebP, usunięta tylko oderwana ciemna kreska (1 × 5 px rysunku) za grzbietem kota. Rysunek to siatka 243 × 98 powiększona 2×, więc skalowanie bez wygładzania (`pixelated`), jak postać. Na wszystkich podstronach ze zwartym nagłówkiem (także książki, archiwum, wyszukiwarka, 404). |
| Dymek na stronie głównej poniżej 1024 px | „na mobile dymek może zniknąć” (tekst znikał poniżej 900 px) | brak dymku poniżej 1024 px; nagłówek jak w makiecie mobilnej, a w zakresie 900–1023 px postać po prawej jak na tablecie | Prośba autora (2026-11-30): nagranie to dodatek dla komputerów, a nagłówek na telefonie ma być zwarty. Nic z nagrania nie jest wtedy pobierane. |
| Pasek nawigacji: Lektury, Errata, Ja w mediach | Lektury, Errata, O Ultrasie; krój 23 px, duże odstępy | krój 20 px, mniejsze odstępy; na telefonie jeden rząd obok lupy (od 374 px w dół mniejszy krój) | „Ja w mediach” zamiast „O Ultrasie” (decyzje autora z 2026-12-01 i 2026-12-02). Od 1200 px postać nachodzi na pasek: przy kroju z makiety „Ja w mediach” wchodziłoby na nią przy 1200 px. |
| Podstrona „Ja w mediach” | makieta „Archiwum medialne Czytelniczego Ultrasa” | treść jak w makiecie; nagłówek niski jak na Erracie (bez dymku i bez paska statystyk) | Decyzja autora (2026-12-01): duży nagłówek z filmem i statystykami tylko w „Lekturach” (strona główna). |
| Nagłówek H1 „Ja w mediach” | gruba kursywa w stylu logotypu, podtytuł kursywą pikselową | Literata kursywą (`page__title--italic`), bez podtytułu | Ten sam styl co „Errata”; bez nowego kroju. |
| Napisy z makiety „Ja w mediach” | „MEDIA O NAS”, „Trafiliśmy…”, „NIEZALEŻNA SEKCJA…”, czas 4:27 | „JA W MEDIACH” (do 2026-12-02 „Media o mnie”, zmiana autora), bez podtytułu, „NIEZALEŻNA TRYBUNA…”, czas z pliku (3:36) | Teksty z polecenia autora; czas makiety był przykładowy. Adres `/media/` bez zmian, żeby nie psuć linków. Podtytuł („Trafiłem do telewizji, zanim jeszcze powstał ten blog.”) usunięty 2026-12-02: strona ma być archiwum kolejnych materiałów, a zdanie dotyczyło jednego. |
| Odtwarzacz „Ja w mediach” | szeroki kadr | proporcje pliku (4:3), natywne przyciski przeglądarki; miniatura z dymku (inne proporcje) z wąskimi czarnymi pasami u góry i u dołu | Bez przycinania i rozciągania obrazu. |
| Ikona telewizora | pikselowy telewizor w makiecie | narysowany na siatce 24 × 21 w kolorach z tokenów (`TvIcon.astro`) | W pakiecie graficznym nie ma takiej ikony. |
| Postać przy szerokości 1024–1199 px | 46% od lewej | tuż przy dymku; przy 1024–1079 px szerokość 236 px zamiast 262 px | Film potrzebuje więcej miejsca niż tekst; bez tego ramię postaci zasłaniałoby dymek albo książka nachodziłaby na logotyp. |

## Do decyzji autora

- **Prawa do nagrania w dymku.** Nagranie to materiał TVN („Pod napięciem”). DESIGN.md §9 zaleca link do materiału zamiast publikacji kadru bez potwierdzenia uprawnień. Plik `public/media/ultras-original.mp4` jest w publicznym repozytorium i na stronie od 2026-12-01. Pełna wersja (`public/media/ultras-full.mp4`, 3:36, podstrona „Ja w mediach”) też, od 2026-12-01.
- **Plakat nagrania** to kadr z 0,9 s filmu, odpowiadający zrzutowi z pakietu wizualnego. Własny zrzut możesz podmienić w `public/media/ultras-poster.webp`.
- **Hasło w dymku** („Książki trzeba czytać. Ale trzeba też myśleć.”) według DESIGN.md jest demonstracyjne, nie jest zweryfikowanym cytatem. Teraz go nie widać: na stronie głównej dymek odtwarza nagranie, a na pozostałych stronach dymku nie ma. Wraca tylko na stronie głównej, gdy brakuje plakatu. Można je zmienić w Ustawieniach.
- **Logo na dresie postaci** jest częścią oryginalnej grafiki i zostało zachowane bez zmian.
