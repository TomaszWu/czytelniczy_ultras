# Nagranie w dymku (nagłówek strony)

Na każdej stronie, na ekranach **od 1024 px**, dymek obok Ultrasa jest odtwarzaczem archiwalnego nagrania telewizyjnego, od którego zaczął się projekt. To dodatek dla komputerów.

- **Strona główna:** duży dymek, jak w makiecie.
- **Podstrony:** nagłówek jest niższy, więc dymek jest mniejszy (190 px szerokości). Działa tak samo.
- **Telefon i tablet (poniżej 1024 px):** nagłówek jest bez dymku, jak w makiecie mobilnej: logo po lewej, postać po prawej. Plakat, film i skrypt odtwarzacza nie są wtedy w ogóle pobierane.

Tekst z pola „Tekst w dymku” w Ustawieniach pojawia się tylko wtedy, gdy brakuje plakatu.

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
- podstronę: mniejszy dymek mieści się w nagłówku, podgląd i odtwarzanie działają, a na telefonie nic nie jest pobierane;
- zmianę szerokości okna w trakcie odtwarzania;
- brak pliku.

Próg 1024 px jest ustawiony w dwóch miejscach, które muszą się zgadzać:

- atrybut `media` w [Header.astro](../src/components/Header.astro);
- `@media (max-width: 1023px)` w sekcji „Dymek z nagraniem” w `global.css`.

Kod:

- [VideoSpeechBubble.astro](../src/components/VideoSpeechBubble.astro) — znaczniki;
- [video-bubble.ts](../src/scripts/video-bubble.ts) — logika;
- sekcja „Dymek z nagraniem” w [global.css](../src/styles/global.css) — wygląd i położenie (reguły `.top--compact` dotyczą podstron).
