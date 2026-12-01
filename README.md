# Czytelniczy Ultras

Statyczny blog literacki (recenzje, autorskie fotografie książek, errata) z lokalnym panelem redakcyjnym.
Strona publiczna to czysty HTML na GitHub Pages — bez serwera, bazy danych i płatnych usług.

> **Dla autora:** zacznij od [docs/prowadzenie-bloga.md](docs/prowadzenie-bloga.md).

## Instalacja (jednorazowo)

Wymagane: [Node.js](https://nodejs.org) 24 lub nowszy, Git, Google Chrome (tylko do testów i zrzutów ekranu).

```bash
npm install
```

## Polecenia

| Polecenie | Co robi |
|---|---|
| `npm run editor` | Panel redakcyjny w przeglądarce (http://127.0.0.1:4400) |
| `npm run dev` | Podgląd strony na żywo (http://localhost:4321) |
| `npm run build` | Walidacja + build produkcyjny + indeks wyszukiwarki → `dist/` |
| `npm run preview` | Podgląd zbudowanej strony |
| `npm run validate` | Sprawdzenie treści (brakujące pliki, metadane EXIF, błędne odwołania, duplikaty) |
| `npm run check` | Typy TypeScript + testy jednostkowe + walidacja |
| `npm run test:e2e` | Pełny test procesu redakcyjnego w Chrome (na kopii projektu) |
| `npm run import:instagram -- <zip> [--dry-run] [--ai]` | Import historii z eksportu Meta (tworzy szkice) |
| `npm run optimize:images [-- --dry-run]` | Naprawa ręcznie dodanych zdjęć (EXIF, rozmiar, format) |
| `npm run photos:focus [-- --dry-run]` | Miejsce czerwonego zaznaczenia na zdjęciach błędów (miniatury w Erracie) |
| `npm run test:video` | Dymek z nagraniem na stronie głównej i podstrona „Media o mnie” w Chrome (najpierw `npm run build`) |
| `npm run screenshots` | Zrzuty ekranu zbudowanej strony (1440/1024/768/390/320 px) + kontrola przewijania |
| `npm run demo` / `dev:demo` / `editor:demo` / `build:demo` | Treści demonstracyjne w `demo/` (poza repozytorium) |

## Struktura

```
src/content/books/<adres>/      opublikowane wpisy: index.md + zdjęcia .webp   (w repozytorium)
src/data/                       ustawienia, kategorie błędów, strona „O Ultrasie” (w repozytorium)
public/media/                   nagrania i plakat: dymek na stronie głównej, pełne nagranie na /media/ (docs/nagranie-w-dymku.md)
content-private/                szkice, archiwum, kosz, oryginały zdjęć, import   (NIGDY w repozytorium)
src/                            strona Astro (komponenty, style, strony)
core/                           model danych, zapis plików, zdjęcia, walidacja — wspólne dla wszystkiego
editor/                         panel redakcyjny (serwer na localhost + interfejs Preact)
importer/                       import z Instagrama
scripts/  tests/                narzędzia CLI i testy
czytelniczy-ultras-visual/      pakiet wizualny (DESIGN.md, assety; references/ poza repozytorium)
docs/                           dokumentacja dla autora
```

## Dokumentacja

- [Prowadzenie bloga — od czego zacząć](docs/prowadzenie-bloga.md)
- [Panel redakcyjny](docs/panel-redakcyjny.md)
- [Zdjęcia](docs/zdjecia.md)
- [Publikowanie, GitHub Pages i odzyskiwanie wersji](docs/publikowanie.md)
- [Import z Instagrama](docs/import-instagram.md)
- [Model danych](docs/model-danych.md)
- [Nagrania: dymek na stronie głównej i „Media o mnie”](docs/nagranie-w-dymku.md)
- [Decyzje projektowe i odstępstwa od DESIGN.md](docs/decyzje-projektowe.md)
