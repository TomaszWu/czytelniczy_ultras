# Panel redakcyjny

Uruchomienie: `npm run editor` → http://127.0.0.1:4400

Panel działa wyłącznie na Twoim komputerze. Nie da się go otworzyć z innego urządzenia ani z internetu i nie jest częścią publikowanej strony.

## Lektury (lista)

- Filtry: wszystkie, szkice, opublikowane, archiwum.
- Wyszukiwanie po tytule, autorze, wydawnictwie i tagu (bez znaczenia, czy wpiszesz polskie znaki).
- Sortowanie: data publikacji, ostatnia edycja, tytuł, autor, liczba błędów.
- Oznaczenia: **Do sprawdzenia** (np. po imporcie) i **Niewysłane zmiany** (zmiany jeszcze nieopublikowane).
- Statystyki według autorów i wydawnictw (rozwijane na dole listy).

## Edycja wpisu

| Sekcja | Uwagi |
|---|---|
| Książka | Kilku autorów lub tagów rozdzielasz średnikiem. Data publikacji wpisu: pusta oznacza dzień publikacji. |
| Adres URL | Powstaje z tytułu. Możesz go zmienić tylko przed pierwszą publikacją. Później jest stały, żeby nie psuć linków (zmiana tytułu go nie zmienia). |
| Wydanie | Wydawnictwo, rok, tłumacz, ISBN, liczba stron. **+ Dodaj inne wydanie**, gdy błędy dotyczą różnych wydań. Każdy błąd wskazuje swoje wydanie. |
| Fotografie | Zob. [zdjecia.md](zdjecia.md). |
| Recenzja | Przyciski: pogrubienie (⌘B), kursywa (⌘I), nagłówek, śródtytuł, cytat, listy, link. Pusta linia zaczyna nowy akapit. Tekst jest zapisywany dokładnie tak, jak go wpiszesz. Długość dowolna. |
| Błędy | Zdjęcia, strona, kategoria, zapis w książce, poprawny zapis, komentarz. Wszystko opcjonalne, ale potrzebne jest zdjęcie albo opis. Kolejność zmieniasz przyciskami ↑/↓. |
| Kontrola | Lista problemów z ostatniego zapisu: czerwone blokują publikację, żółte są wskazówkami. |

Pozostałe działania: **Kopiuj skrót na Instagram**, **Kopiuj link** (wymaga adresu strony w Ustawieniach), **Eksportuj recenzję (.md)**, **Cofnij do szkicu**, **Archiwizuj**, **Usuń wpis**.

### Bezpieczeństwo pracy

- **Niezapisane zmiany:** pasek u góry pokazuje „● Niezapisane zmiany”. Przy próbie wyjścia panel zapyta o potwierdzenie.
- **Kopia robocza:** przeglądarka co chwilę zapisuje kopię formularza. Po awarii lub zamknięciu karty panel zaproponuje jej przywrócenie.
- **Konflikty:** jeśli plik wpisu zmienił się w międzyczasie (np. w drugiej karcie), panel nie nadpisze go i poprosi o odświeżenie.
- **Usuwanie:** usunięte wpisy i zdjęcia trafiają do **Kosza** (`content-private/trash/`), skąd można je przywrócić. Nic nie jest kasowane automatycznie.

## Podgląd

**Podgląd** uruchamia prawdziwą stronę, te same komponenty i style co w internecie, razem ze szkicami. Działa tylko na Twoim komputerze. Przełączniki **Komputer** i **Telefon (390 px)** pokazują obie wersje. Pierwsze uruchomienie trwa kilka sekund.

## Publikacja

Zob. [publikowanie.md](publikowanie.md).

## Ustawienia

- Adres opublikowanej strony (do linków i RSS), napisy w nagłówku, tekst w dymku, linki do Instagrama i materiału źródłowego.
  Dymek jest tylko na stronie głównej i odtwarza archiwalne nagranie; tekst w dymku pojawia się tam tylko, gdy brakuje plakatu. Zob. [nagranie-w-dymku.md](nagranie-w-dymku.md).
- **Kategorie błędów:** dodawanie, zmiana nazw, kolejność, usuwanie. Kategorii używanej przez jakiś błąd nie da się usunąć.
- **Strona „O Ultrasie”:** obecny tekst to wersja robocza z pakietu wizualnego. Przeczytaj go, popraw i zaznacz „Tekst sprawdzony”.

## Tryb demonstracyjny

`npm run demo`, a potem `npm run editor:demo`: przykładowe, zmyślone treści w katalogu `demo/`. Publikowanie jest wtedy wyłączone.
