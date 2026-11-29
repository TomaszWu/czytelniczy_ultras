# Import z Instagrama

## 1. Pobierz eksport z Meta

Instagram → **Ustawienia → Centrum kont → Twoje informacje i uprawnienia → Pobierz swoje informacje**.
Wybierz konto, opcję **Niektóre informacje → Treści (posty)**, format **JSON**, jakość multimediów **wysoka** i zakres **Cały czas**.
Meta przyśle link do pliku ZIP. Przy dużych kontach może to być kilka plików; wskaż wszystkie.

Importer czyta tylko plik z publikacjami (np. `your_instagram_activity/content/posts_1.json`) i zdjęcia, do których się on odwołuje. Wiadomości, obserwujący i inne dane z archiwum nie są nawet otwierane. Archiwum nie trafia do repozytorium (`*.zip` jest wykluczony), a skopiowane przez panel ZIP-y leżą w `content-private/import/uploads/`.

## 2. Import w panelu (zalecany)

1. `npm run editor` → **Import**.
2. Wklej ścieżkę do ZIP-a lub rozpakowanego folderu albo przeciągnij ZIP. Kliknij **Przeanalizuj**.
3. Każda propozycja to jedna książka. Dla każdej:
   - popraw tytuł, autora, wydawnictwo, tłumacza, rok i ISBN (wykryte tylko wtedy, gdy były wprost w opisie),
   - sprawdź rodzaj każdego zdjęcia: *Fotografia główna*, *Inne zdjęcie książki*, *Błąd* (z numerem strony) lub *Pomiń*,
   - wybierz, czym jest opis posta: *recenzją* czy *komentarzem do błędu*,
   - **Połącz zaznaczone**, gdy kilka postów dotyczy jednej książki; **Wydziel do osobnej pozycji**, gdy coś połączyło się błędnie,
   - wybierz miejsce importu: nowy szkic albo dodanie do istniejącego szkicu,
   - zaznacz **Zatwierdzam**.
4. **Zapisz poprawki**: zostaną zachowane także po ponownej analizie.
5. **Próbny import** pokaże, co się stanie, niczego nie zapisując.
6. **Importuj zatwierdzone jako szkice**. Raport trafi do `content-private/import/raport-*.md`.

## 3. Po imporcie

Zaimportowane wpisy są **szkicami z oznaczeniem „Do sprawdzenia”**. Opublikujesz je dopiero po przejrzeniu i kliknięciu **Sprawdzone — usuń oznaczenia**. Nic nie jest publikowane automatycznie.

Zachowywane są:
- daty publikacji postów,
- oryginalne opisy: tekst bez zmian, jedynie zabezpieczony przed przypadkowym formatowaniem Markdown,
- grupowanie zdjęć z karuzel,
- identyfikatory źródłowych postów (pole `sources`).

## Ponowne uruchomienie

Import można powtarzać, np. z nowszym eksportem. Posty już zaimportowane są pomijane: rozpoznaje je identyfikator, zawartość zdjęć, a nawet pole `sources` we wpisach, jeśli zgubisz plik stanu. Ręczne poprawki w szkicach nie są nadpisywane, a do istniejącego szkicu dodawane są tylko nowe zdjęcia i błędy. **Wpisy opublikowane nigdy nie są zmieniane przez import**; najpierw cofnij taki wpis do szkicu.

## Wersja w Terminalu

```bash
npm run import:instagram -- ~/Downloads/instagram.zip --dry-run   # tylko raport
npm run import:instagram -- ~/Downloads/instagram.zip             # import wszystkiego jako szkice
```

## Opcjonalna analiza AI

Domyślnie rodzaj zdjęć rozpoznają lokalne reguły: jasny kadr z tekstem to błąd, kolorowa fotografia to książka. Dokładniejsza jest analiza AI (Claude):

1. Skopiuj `.env.example` jako `.env` i wpisz klucz `ANTHROPIC_API_KEY`. Plik `.env` nie trafia do repozytorium.
2. W panelu zaznacz **Użyj analizy AI** albo dodaj `--ai` w Terminalu.

Uwaga: zdjęcia (pomniejszone, bez metadanych) i opisy postów są wtedy wysyłane do Anthropic, a usługa jest płatna. AI tylko klasyfikuje zdjęcia i przepisuje to, co jest widoczne. Nie pisze recenzji i nie uzupełnia brakujących danych.

## Problemy

- *„To eksport w formacie HTML”*: pobierz dane ponownie w formacie JSON.
- *„Nie znaleziono pliku z publikacjami”*: eksport nie zawiera postów (zaznacz „Treści”) albo to inny typ archiwum.
- Brakujące zdjęcia i filmy są pomijane i wymienione w ostrzeżeniach. Strona obsługuje tylko zdjęcia.
