# Publikowanie, GitHub Pages i odzyskiwanie wersji

## Jak to działa

1. **Gotowe do publikacji** przenosi wpis ze szkiców do `src/content/books/`. Jest wtedy przygotowany, ale jeszcze nie jest w internecie.
2. Zakładka **Publikacja** pokazuje wszystkie niewysłane zmiany, wynik kontroli i (opcjonalnie) **Zbuduj próbnie**.
3. **Opublikuj**:
   1. sprawdza treść,
   2. buduje stronę tak samo jak GitHub,
   3. zapisuje zaznaczone zmiany w historii (commit),
   4. wysyła je do GitHub (push).
   Przed wykonaniem pokazuje podsumowanie i prosi o potwierdzenie.
4. GitHub Actions buduje stronę i publikuje ją na GitHub Pages (zwykle 1–3 minuty). Status: zakładka **Actions** w repozytorium.

Gdy coś się nie uda:
- **Build:** nic nie zostaje zapisane ani wysłane, a Twoje teksty i zdjęcia pozostają w plikach. Panel pokazuje komunikat i szczegóły techniczne.
- **Wysyłka (np. brak internetu):** zmiany są już zapisane lokalnie. Panel pokaże „niewysłane commity”, a kolejne **Opublikuj** je wyśle.

Panel nigdy sam niczego nie wysyła i nigdy nie używa „force push”.

## Pierwsze uruchomienie (jednorazowo)

1. W panelu: **Publikacja → Włącz historię zmian**. Utworzy lokalne repozytorium Git z pierwszym zapisem; nic nie trafia do internetu.
2. Na github.com utwórz **puste** repozytorium (np. `czytelniczy-ultras`), bez README.
3. W Terminalu, w folderze projektu:
   ```bash
   git remote add origin https://github.com/TWOJA-NAZWA/czytelniczy-ultras.git
   git push -u origin main
   ```
4. W repozytorium na GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
5. Po pierwszym przebiegu strona będzie pod adresem `https://TWOJA-NAZWA.github.io/NAZWA-REPOZYTORIUM/`. Wpisz go w panelu w **Ustawienia → Adres opublikowanej strony** (albo podepnij własną domenę — niżej).

Workflow (`.github/workflows/deploy.yml`):
1. instaluje zależności,
2. sprawdza treść i typy,
3. buduje stronę z indeksem wyszukiwarki,
4. publikuje.

Ścieżki do zasobów ustawia sam, także gdy strona działa w podkatalogu.

### Własna domena

Strona działa pod adresem **https://czytelniczyultras.pl** (repozytorium `TomaszWu/czytelniczy_ultras`).

1. **DNS u rejestratora domeny:**
   - cztery rekordy `A` dla domeny głównej (`@`): `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`;
   - opcjonalnie rekordy `AAAA`: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`;
   - rekord `CNAME` dla `www` → `tomaszwu.github.io`.
   Usuń wcześniejsze rekordy `A`/`AAAA`/`CNAME` ustawione przez rejestratora (np. stronę „domena zaparkowana”).
2. **GitHub:** Settings → Pages → Custom domain → `czytelniczyultras.pl` → Save. Gdy GitHub potwierdzi DNS i wystawi certyfikat (do ~24 h), zaznacz **Enforce HTTPS**.
3. **Ponowna publikacja:** Actions → ostatni przebieg → **Re-run all jobs** (albo dowolna nowa publikacja). Workflow pobiera adres z ustawień Pages, więc linki, RSS, mapa strony i obrazki Open Graph przełączą się na domenę same; stary adres `tomaszwu.github.io/czytelniczy_ultras/` przekierowuje na nową domenę.

Adres w panelu (**Ustawienia → Adres opublikowanej strony**, `siteUrl` w `src/data/settings.yaml`) jest ustawiony na `https://czytelniczyultras.pl`.

## Wycofanie i usuwanie

- **Cofnij do szkicu:** wpis znika ze strony po najbliższej publikacji. W zakładce Publikacja pojawi się jako „Wycofanie ze strony”.
- **Archiwizuj:** to samo, ale wpis trafia do archiwum, a nie do szkiców.
- **Usuń wpis:** trafia do kosza (`content-private/trash/`). Przywrócisz go w zakładce **Kosz**.

Uwaga: tekst raz opublikowany na GitHub zostaje w historii repozytorium, nawet po wycofaniu. Wpisów, które mają pozostać prywatne, nie publikuj.

## Odzyskiwanie poprzednich wersji (Git)

Każda publikacja to zapis w historii. W Terminalu, w folderze projektu:

```bash
# historia zmian jednego wpisu
git log --oneline -- src/content/books/szatanskie-tango

# podejrzyj recenzję z konkretnego zapisu
git show a1b2c3d:src/content/books/szatanskie-tango/index.md

# przywróć wpis do tamtej wersji (potem opublikuj z panelu)
git restore --source a1b2c3d -- src/content/books/szatanskie-tango
```

Historię możesz też przeglądać na github.com (przycisk **History** przy pliku).

**Kopia zapasowa szkiców:** szkice, oryginały zdjęć i dane importu (`content-private/`) celowo nie trafiają do Git. Obejmij folder projektu kopią zapasową, np. Time Machine.
