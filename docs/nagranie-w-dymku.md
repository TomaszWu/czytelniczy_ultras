# Nagranie w dymku (strona główna)

Na stronie głównej, na ekranach **od 1024 px**, dymek obok Ultrasa jest odtwarzaczem archiwalnego nagrania telewizyjnego, od którego zaczął się projekt. To dodatek dla komputerów.

- **Telefon i tablet (poniżej 1024 px):** nagłówek jest bez dymku, jak w makiecie mobilnej: logo po lewej, postać po prawej. Plakat, film i skrypt odtwarzacza nie są wtedy w ogóle pobierane.
- **Pozostałe strony (także „Ja w mediach”):** dymku nie ma, ani filmu, ani tekstu (decyzja autora z 2026-12-01). Od 2026-12-02 obok postaci stoją dekoracje: regał z Batmanem (od 1024 px) i stolik z herbatą (od 1200 px); zob. [decyzje-projektowe.md](decyzje-projektowe.md). Na okładce książki Ultrasa jest tytuł losowej lektury — na stronie głównej jako link obok dymku (nie wpływa na nagranie).

Tekst z pola „Tekst w dymku” w Ustawieniach pojawia się tylko wtedy, gdy brakuje plakatu, i tylko na stronie głównej.

Dłuższa wersja nagrania jest na podstronie **Ja w mediach** (`/media/`), na wszystkich urządzeniach; zob. [niżej](#pełne-nagranie-podstrona-ja-w-mediach).

## Jak działa

| Sytuacja | Co widzi odwiedzający |
|---|---|
| Wejście na stronę | Plakat (kadr z nagrania) i mała pikselowa ikona ▶. Film nie jest pobierany. |
| Kursor myszy nad dymkiem | Film gra od początku **bez dźwięku**, z podpowiedzią „Kliknij, aby włączyć dźwięk”. |
| Kursor opuszcza dymek | Pauza, powrót na początek, znów plakat. |
| Kliknięcie | Film od początku **z dźwiękiem**. Gra dalej, nawet gdy kursor opuści dymek. Małe przyciski: pauza/wznowienie, wyciszenie, pełny ekran. Kliknięcie w obraz też wstrzymuje i wznawia. |
| Koniec nagrania | Plakat i ikona ▶. Nagranie się nie zapętla. |
| Zwężenie okna poniżej 1024 px | Film się zatrzymuje (także dźwięk) i zostaje zwolniony, a dymek znika. Po poszerzeniu okna dymek wraca z plakatem. |
| Ekran dotykowy od 1024 px (np. duży tablet) | Bez podglądu po „najechaniu”; dotknięcie odtwarza z dźwiękiem, a przyciski są stale widoczne. |
| Klawiatura | Tab → „Odtwórz nagranie z dźwiękiem” → Enter. Fokus przechodzi na „Wstrzymaj”; dalej Tab do „Wycisz” i „Pełny ekran”. |
| Ustawienie „ogranicz ruch” w systemie | Bez automatycznego podglądu po najechaniu; kliknięcie działa normalnie. |
| Przełączenie karty przeglądarki | Film się zatrzymuje. |
| Brak pliku filmu lub nieobsługiwany format | Sam plakat, bez przycisków i bez komunikatów o błędzie. |

Dźwięk nigdy nie włącza się bez kliknięcia. Zgodnie z regułami przeglądarek po najechaniu myszą gra wyłącznie wersja wyciszona.

## Pliki

| Plik | Ustawienie (`src/data/settings.yaml`) | Uwagi |
|---|---|---|
| `public/media/ultras-original.mp4` | `speechVideo` | MP4: H.264 + AAC. Obecny plik: 528×358, 21,5 s, ok. 1 MB, indeks na początku pliku (szybki start). |
| `public/media/ultras-poster.webp` | `speechPoster` | Kadr z 0,9 s nagrania, w proporcjach filmu. Wymiary plakatu wyznaczają proporcje dymku. |
| `public/media/ultras-original.vtt` | `speechCaptions` | Opcjonalne napisy WebVTT. Gdy plik istnieje, w dymku pojawia się przycisk „CC”. |

Ścieżki podaje się względem katalogu `public/`. Strona sama dopisuje podkatalog GitHub Pages. Dozwolone są tylko pliki lokalne (bez YouTube i adresów zewnętrznych).

Pliki są sprawdzane przy budowaniu strony:

- brak filmu: zostaje sam plakat;
- brak plakatu: wraca tekst z pola „Tekst w dymku”;
- brak napisów: nagranie bez napisów.

### Wymiana plakatu

Zapisz własny kadr jako `public/media/ultras-poster.webp`. Najlepiej w proporcjach filmu (528×358) i co najmniej tej szerokości.

### Napisy

Plik `public/media/ultras-original.vtt`, np.:

```
WEBVTT

00:00:01.000 --> 00:00:04.000
(dokładny tekst wypowiedzi)
```

Napisy muszą wiernie oddawać wypowiedź z nagrania. Nie ma ich w projekcie, bo nikt jeszcze nie spisał wypowiedzi.

### Przygotowanie innego filmu (opcjonalnie)

Obecny plik nie wymaga kompresji. Gdy podmienisz go na większy, zrób z niego lekką kopię. Oryginał zostaje nietknięty, a polecenie wymaga [FFmpeg](https://ffmpeg.org/), np. `brew install ffmpeg`:

```bash
ffmpeg -i "oryginal.mp4" \
  -vf "scale='min(640,iw)':-2" -c:v libx264 -crf 26 -preset slow -profile:v main -pix_fmt yuv420p \
  -c:a aac -b:a 96k -movflags +faststart \
  public/media/ultras-original.mp4

# plakat z wybranej chwili (tu 0,9 s)
ffmpeg -ss 0.9 -i public/media/ultras-original.mp4 -frames:v 1 -c:v libwebp -quality 82 public/media/ultras-poster.webp
```

## Pełne nagranie (podstrona „Ja w mediach”)

Podstrona `/media/` (zakładka **Ja w mediach**) pokazuje dłuższą wersję nagrania w zwykłym odtwarzaczu przeglądarki. Ma przyciski pauzy, głośności, przewijania, pełnego ekranu i obsługę klawiatury (spacja).

- **Start tylko po kliknięciu ▶.** Nic nie gra samo i nic nie dzieje się po najechaniu myszą. Film nie jest pobierany, dopóki ktoś go nie włączy.
- **Na każdym urządzeniu.** Na telefonie film zajmuje całą szerokość.
- **Niski nagłówek jak na Erracie**, bez dymku i bez paska statystyk. Krótki film jest tylko na stronie głównej. Gdyby kiedyś wrócił na tę podstronę, oba filmy i tak nie zagrają z dźwiękiem naraz: pełne nagranie zatrzymuje dymek (i wyłącza jego podgląd po najechaniu), a dymek z dźwiękiem zatrzymuje pełne nagranie.
- **Miniatura** jest ta sama co w dymku (`speechPoster`), bez osobnego pliku.
- **Czas w metryczce** („CZAS”) i proporcje odtwarzacza są odczytywane z pliku przy budowaniu strony. Po podmianie filmu zmienią się same.

| Plik | Ustawienie (`src/data/settings.yaml`) | Uwagi |
|---|---|---|
| `public/media/ultras-full.mp4` | `mediaVideo` | MP4: H.264 + AAC. Obecny plik: 320×240, 3:36, ok. 6,3 MB, indeks na początku pliku. |
| `public/media/ultras-full.vtt` | `mediaCaptions` | Opcjonalne napisy WebVTT (wtedy w odtwarzaczu pojawia się wybór napisów). |

Gdy pliku filmu brakuje, w ramce zostaje sama miniatura, a wiersz „CZAS” znika. Wystarczy dodać plik i opublikować stronę, bez zmian w kodzie.

Kod: [media.astro](../src/pages/media.astro) (strona), [TvIcon.astro](../src/components/TvIcon.astro) (pikselowy telewizor), [core/mp4.ts](../core/mp4.ts) (czas i wymiary z pliku), sekcja „Ja w mediach” w [global.css](../src/styles/global.css).

## Kontrola

```bash
npm run build && npm run test:video
```

Test w Chrome sprawdza:

- plakat i brak pobierania na starcie;
- podgląd bez dźwięku i powrót do plakatu, także przy szybkim najeżdżaniu;
- start z dźwiękiem od początku i dalsze granie po zjechaniu myszą;
- pauzę, wznowienie i wyciszanie;
- koniec nagrania;
- klawiaturę i „ogranicz ruch”;
- szerokości 320–1023 px: brak dymku, brak pobierania filmu, plakatu i modułu, zwarty nagłówek, brak poziomego przewijania;
- podstrony (także „Ja w mediach”): brak dymku i tekstu w nagłówku, krótkie nagranie nie jest pobierane;
- „Ja w mediach”: ta sama miniatura i rzeczywisty czas, brak pobierania i odtwarzania bez polecenia, start z klawiatury, wersję na telefon;
- zmianę szerokości okna w trakcie odtwarzania;
- brak pliku.

Próg 1024 px jest ustawiony w dwóch miejscach, które muszą się zgadzać:

- atrybut `media` w [Header.astro](../src/components/Header.astro);
- `@media (max-width: 1023px)` w sekcji „Dymek z nagraniem” w `global.css`.

Kod:

- [VideoSpeechBubble.astro](../src/components/VideoSpeechBubble.astro) — znaczniki;
- [video-bubble.ts](../src/scripts/video-bubble.ts) — logika;
- sekcja „Dymek z nagraniem” w [global.css](../src/styles/global.css) — wygląd i położenie (reguły `.top--compact` dotyczą podstron).
