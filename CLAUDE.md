# Czytelniczy Ultras — instrukcje dla Claude Code

Blog literacki: statyczna strona Astro na GitHub Pages + lokalny panel redakcyjny + importer Instagrama.
Język interfejsu, treści i dokumentacji dla autora: **polski**.

## Zasady nadrzędne

- **Strona publiczna jest w pełni statyczna.** Żadnego backendu, bazy danych ani zewnętrznego API potrzebnego do wyświetlania.
- **Prywatne nigdy nie trafia do repozytorium ani do `dist/`:** `content-private/` (szkice, archiwum, kosz, oryginały zdjęć, dane importu), `demo/`, `*.zip`, `.env`, `czytelniczy-ultras-visual/references/`. Szkice ładuje wyłącznie podgląd panelu (`ULTRAS_PREVIEW=1`, tylko `astro dev`); `scripts/validate.ts` odmawia buildu w tym trybie i sprawdza, czy Git nie śledzi prywatnych ścieżek.
- **Tekst autora jest nienaruszalny.** Żadnego przepisywania przez AI; Markdown bez „inteligentnej” interpunkcji (`smartPunctuation: false` w `astro.config.mjs`). AI wolno użyć tylko opcjonalnie w imporcie (klasyfikacja zdjęć, przepisanie widocznych danych) i tylko po jawnym włączeniu.
- **Nie wymyślaj danych.** Brak metadanych = puste pole. Nie przypisuj prawdziwym książkom fikcyjnych błędów. Treści demonstracyjne tylko w `demo/` i wyraźnie oznaczone.
- **Operacje Git/publikacja tylko na wyraźne polecenie użytkownika.** Panel commituje wyłącznie ścieżki z `CONTENT_PATHS` (`core/git.ts`), nigdy `--force`.
- **Identyfikacja wizualna:** `czytelniczy-ultras-visual/DESIGN.md` jest dokumentem referencyjnym, `references/homepage-desktop.png` — zaakceptowanym wzorcem. Używaj oryginalnych assetów z `src/assets/brand/` (bezstratne kopie z pakietu); nie rysuj postaci/logo od nowa, nie nakładaj niczego na zdjęcia. Odstępstwa opisuj w `docs/decyzje-projektowe.md`.

## Architektura

- `core/schema.ts` — **jedyna** definicja modelu (zod). Używana przez Content Collections (`src/content.config.ts`, z `image()`), panel, importer i walidację. Zmiana modelu = zmiana tutaj + migracja istniejących plików.
- Wpis = katalog `<adres>/index.md` (frontmatter YAML + recenzja Markdown) + zdjęcia `.webp`. Status wynika z położenia: `src/content/books` (opublikowane), `content-private/drafts`, `content-private/archive`. Adres URL (= nazwa katalogu) zamraża się przy pierwszej publikacji (`urlLocked`).
- Błędy (`errors[]`) wskazują konkretne wydanie (`edition`). Errata, statystyki, RSS i indeks wyszukiwania są liczone z wpisów (`core/catalog.ts`) — nie duplikuj danych.
- `core/store.ts` — zapis atomowy, kontrola rewizji (konflikty), kosz zamiast kasowania, przetwarzanie zdjęć przy wgrywaniu (`core/images.ts`: obrót wg EXIF, usunięcie metadanych, WebP, bez przycinania). Nowe zdjęcia błędów dostają przy zapisie `focus` = obszar czerwonego zaznaczenia autora (`core/marks.ts`, bez AI); Errata pokazuje wycinek wokół niego (`src/lib/error-thumbs.ts`, endpoint `errata/kadry/[name].webp`), plik zdjęcia bez zmian. Uzupełnianie: `npm run photos:focus`.
- `editor/server/app.ts` — API panelu: tylko `127.0.0.1`, kontrola `Host`/`Origin`, token w nagłówku (CSRF) i ciasteczku (media), ścieżki przez `inside()`, kolejka zapisów. Klient (`editor/client`, Preact) budowany esbuildem w pamięci przy starcie.
- Podgląd w panelu = prawdziwy `astro dev` (port 4401) ze szkicami — te same komponenty co strona.
- `importer/` — czyta tylko `posts_*.json` i wskazane zdjęcia; stan w `content-private/import/state.json` + `sources[]` we wpisach (idempotencja); tworzy wyłącznie szkice z `needsReview`, które blokuje publikację do czasu weryfikacji; nigdy nie modyfikuje wpisów opublikowanych.
- Elementy obok postaci w nagłówku (`aside` w Header.astro): na stronie głównej dymek z nagraniem; na pozostałych stronach (nagłówek `compact`) dekoracje — regał z kotem autora, Batmanem, 20 px na prawo od postaci (od 1024 px) i stolik z herbatą 20 px na lewo od niej (od 1200 px). Pliki `src/assets/brand/regal-batman.webp` (dwie półki: najniższe piętro wycięte na prośbę autora), `stolik-herbata.webp` (bezstratne kopie plików autora przycięte do rysunku, tylko alfa ≥ 240 → 255), pomniejszane przy buildzie (`getImage`, 1×/2×). Poniżej progów nic i zero pobrań (`<picture>` z `media`).
- Postać (`.masthead__mascot`) to opakowanie: sprite + napis na okładce książki. Napis = tytuł losowej opublikowanej lektury jako bitmapa: font i układ w `core/cover.ts` (5 px, polskie znaki, obrót w siatce sprite'a, tylko tekst mieszczący się na ciemnej okładce — pełny tytuł główny, inaczej pierwszy człon, inaczej książka poza losowaniem), PNG-i przy buildzie (`src/pages/okladki/[slug].png.ts`, lista `okladki.json`, `src/lib/cover.ts`), losowanie przy każdym wczytaniu strony, bez powtórzenia poprzedniej lektury, w `src/scripts/cover-title.ts` (starter w Header.astro, tylko od 1024 px). Strona główna: link do lektury z podpowiedzią (tytuł, autor); podstrony: ten sam napis przygaszony, bez linku.
- Dymek w nagłówku = odtwarzacz nagrania, tylko na stronie głównej (nagłówek `home`) i tylko od 1024 px (poniżej: brak dymku i zero pobrań; próg w `media` w Header.astro i w global.css): `src/components/VideoSpeechBubble.astro` + `src/scripts/video-bubble.ts` (jawne stany idle/preview/playing/paused/static), pliki w `public/media/`, ścieżki w `settings.yaml` (`speechVideo`, `speechPoster`, `speechCaptions`). Opis: `docs/nagranie-w-dymku.md`, test: `npm run test:video`.
- Podstrona „Ja w mediach” (`src/pages/media.astro`, adres `/media/`, wspólny katalog z `public/media/`): pełne nagranie (`mediaVideo`) w natywnym `<video controls preload="none">`, miniatura = `speechPoster`, czas i proporcje z pliku (`core/mp4.ts`). Nagłówek zwarty jak na pozostałych podstronach; duży nagłówek (`home`: postać na pasku, dymek, statystyki) jest tylko na stronie głównej. Gdyby oba filmy były na jednej stronie, nie zagrają naraz: obie strony nasłuchują `play` w fazie capture (media.astro ↔ video-bubble.ts).
- Wszystkie linki wewnętrzne przez `href()` z `src/lib/site.ts` (GitHub Pages w podkatalogu: `BASE_PATH`, `SITE_URL` ustawiane w workflow).

## Praca z kodem

- Node 24+ (`.nvmrc`). Po zmianach: `npm run check`, a przy zmianach UI/panelu także `npm run test:e2e` i `npm run build:demo && npm run screenshots`.
- Astro 7: w środowisku agenta `astro dev/preview` same przechodzą w tło — w skryptach używaj `--ignore-lock` (por. `editor/server/preview.ts`, `scripts/screenshots.ts`); zatrzymanie: `npx astro preview stop` / `npx astro dev stop`.
- Polska odmiana liczebników: `core/plural.ts`. Adresy: `core/slug.ts` (obsługa „ł”).
- Krój pikselowy to Tiny5 (Pixelify Sans mylił C/O — zob. `docs/decyzje-projektowe.md`).
