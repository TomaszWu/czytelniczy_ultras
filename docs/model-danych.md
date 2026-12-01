# Model danych

Jedna książka (lektura) to jeden katalog. Definicja schematu: `core/schema.ts`.

```
src/content/books/szatanskie-tango/
  index.md                  # metadane (YAML) + recenzja (Markdown)
  foto-3fa2c9e1b0d4.webp    # fotografie książki
  blad-91be0c7d22aa.webp    # zdjęcia błędów
```

```yaml
---
id: b_k3m9q2x7vd            # stały identyfikator
title: Szatańskie tango
authors: [László Krasznahorkai]
tags: []
publishedAt: "2026-11-14"   # data wpisu (sortowanie)
readAt: "2026-10-30"        # opcjonalnie
urlLocked: true             # adres zamrożony po pierwszej publikacji
editions:                   # wydania — błędy wskazują konkretne wydanie
  - id: w1
    publisher: Czarne
    year: 2023
    translators: [Elżbieta Sobolewska]
    isbn: "9788381917592"
    pages: 296
    errataStatus: unknown   # clean = sprawdzone, brak błędów
photos:                     # pierwsze = główne
  - file: ./foto-3fa2c9e1b0d4.webp
    alt: Książka na tle maków
    fit: auto               # auto | contain | cover (kadr 3:4 na liście)
errors:
  - id: e_7wq2m0d9hk
    edition: w1
    photos:
      - file: ./blad-91be0c7d22aa.webp
        alt: ""
        focus:              # czerwone zaznaczenie na zdjęciu (ułamki 0–1), wykrywane automatycznie
          left: 0.31
          top: 0.62
          width: 0.4
          height: 0.01
    page: "57"
    category: literowka     # id z src/data/categories.yaml
    wrong: tylko kwesti czasu
    correct: tylko kwestii czasu
    comment: Brak jednej litery.
sources:                    # pochodzenie z importu (identyfikatory, bez danych osobowych)
  - { platform: instagram, id: ig_4f1c…, timestamp: 2024-01-10T12:00:00.000Z }
needsReview: []             # niepuste = wpis wymaga weryfikacji, publikacja zablokowana
---

Pełna recenzja w Markdown…
```

- **Autorzy, wydawnictwa, tłumacze** to tekst. Panel podpowiada wcześniej użyte nazwy, żeby zachować spójną pisownię. Listy i statystyki są liczone z wpisów.
- **Errata** (`/errata/`, `/errata.json`), **statystyki**, **archiwum**, **RSS**, **sitemap**, **indeks wyszukiwarki** i **obrazki Open Graph** są generowane przy każdym buildzie. Nie ma ich osobnych kopii.
- **Adresy:** `/ksiazki/<katalog>/`, a błąd to `/ksiazki/<katalog>/#blad-<id>`. Zmiana tytułu nie zmienia adresu.
- **Status** wynika z miejsca: `src/content/books` (opublikowane), `content-private/drafts` (szkice), `content-private/archive` (archiwum).
- **Ustawienia:** `src/data/settings.yaml`. **Kategorie:** `src/data/categories.yaml`. **O Ultrasie:** `src/data/o-ultrasie.md`.
