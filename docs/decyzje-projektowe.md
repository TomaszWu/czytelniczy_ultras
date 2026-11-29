# Decyzje projektowe i odstępstwa od DESIGN.md

Dokument referencyjny: `czytelniczy-ultras-visual/DESIGN.md`. Wzorzec: `references/homepage-desktop.png`.
Grafiki (postać, logotyp, stopka, ikony, favicon) pochodzą z pakietu bez zmian. Zostały jedynie zapisane jako bezstratne WebP (te same piksele, ok. 40% mniejsze pliki) w `src/assets/brand/`. Wymiary nagłówka i stopki odpowiadają mockupowi 1:1 (logo 563×160, postać 342×334 nachodząca na pasek nawigacji, scena stopki 835×194).

## Odstępstwa

| Element | Mockup / DESIGN.md | Implementacja | Uzasadnienie |
|---|---|---|---|
| Numery „#096” na zdjęciach | widoczne w mockupie głównym | brak | Wymóg briefu i DESIGN.md §6: żadnych etykiet na fotografiach. |
| Krój pikselowy | Pixelify Sans | **Tiny5** (OFL, polskie znaki) | Pixelify Sans w tych rozmiarach myli „C” z „O” i „Z” z „B” („CZYTAĆ” czytało się jak „OBYTAÓ”). DESIGN.md dopuszcza inny krój pikselowy z polskimi znakami. |
| Tytuły na kartach książek | pikselowe w mockupie głównym | Literata (szeryfowy) | DESIGN.md §3 i nowsze makiety: tytuły książek literackim krojem. Literatura pozostaje na pierwszym planie. Zmiana to jedna linia CSS (`.card__title`). |
| Oznaczenie bez danych o błędach | „LICZBA BŁĘDÓW: –” | „BRAK DANYCH” | Zgodnie z planszą systemu wizualnego (07). Zieleń tylko przy jawnym „czystym koncie”. |
| Kadr TV na stronie O Ultrasie | w makiecie | tylko link do materiału | DESIGN.md §9: brak potwierdzonych praw do publikacji kadru. |
| Tło papieru | tekstura | jednolity kolor `--paper` | DESIGN.md dopuszcza zastąpienie tekstury kolorem. Ciemna tekstura w nagłówku jest zachowana. |
| Sortowanie, Archiwum | „Archiwum →” bez opisu | lista chronologiczna + statystyki autorów/wydawnictw; przełącznik „od najnowszych / od najstarszych” | Wymagania briefu (sortowanie chronologiczne, statystyki). |
| Errata na telefonie | nieokreślone | 1 kolumna poniżej 480 px | Czytelność zdjęć tekstu. |
| Katalog przy 320 px | 2 kolumny | 1 kolumna poniżej 340 px | DESIGN.md §5 dopuszcza 1 kolumnę przy bardzo małej szerokości. |

## Do decyzji autora

- **Hasło w dymku** („Książki trzeba czytać. Ale trzeba też myśleć.”) według DESIGN.md jest demonstracyjne, nie jest zweryfikowanym cytatem. Można je zmienić w Ustawieniach.
- **Tekst „O Ultrasie”** to wersja robocza z makiety. Wymaga Twojej akceptacji (Ustawienia → „Tekst sprawdzony”).
- **„EST. 2026”** pochodzi z mockupu. Można to zmienić w Ustawieniach.
- **Logo na dresie postaci** jest częścią oryginalnej grafiki i zostało zachowane bez zmian.
