# Zdjęcia

## Co dzieje się ze zdjęciem po wgraniu

1. Panel sprawdza, czy plik to naprawdę zdjęcie (JPG, PNG, WebP, AVIF, TIFF lub HEIC z iPhone'a) i czy ma najwyżej 40 MB.
2. Obraca je zgodnie z orientacją z aparatu.
3. **Usuwa wszystkie metadane**, w tym położenie GPS, model telefonu i datę.
4. Zmniejsza je bez przycinania (zachowuje kompozycję i proporcje): zdjęcia książek do 2400 px, zdjęcia błędów do 3200 px, żeby tekst dał się odczytać po powiększeniu.
5. Zapisuje kopię WebP we wpisie. Nazwę pliku tworzy z odcisku zawartości (np. `foto-3fa2c9e1b0d4.webp`), więc nazwa oryginału nie ma znaczenia.
6. **Oryginał** zostaje prywatnie w `content-private/originals/` i nigdy nie trafia do repozytorium.

Podczas budowania strona sama tworzy mniejsze wersje (miniatury, `srcset`), które ładują się dopiero przy przewijaniu.

## Fotografia główna i lista książek

- Pierwsze zdjęcie na liście jest główne. Użyj **Ustaw jako główną** albo przeciągnij zdjęcie.
- Na stronie głównej kadr ma proporcje 3:4. Ustawienie **Na liście**:
  - *automatycznie*: zdjęcia prawie 3:4 wypełniają kadr, inne są pokazane w całości,
  - *całe zdjęcie*: nigdy nie przycina,
  - *wypełnij kadr*: przycina brzegi.
- Na stronie książki zdjęcie zawsze jest pokazane w całości.

## Zdjęcia błędów i miniatury w Erracie

Zaznaczaj błąd na zdjęciu **na czerwono**: kreską, kółkiem albo czerwonym emoji. Przy zapisie wpisu (panel, import) program sam znajduje takie zaznaczenie i zapisuje jego miejsce przy zdjęciu (pole `focus`).

- Miniatura w Erracie pokazuje wtedy **fragment strony wokół zaznaczenia**, na tyle duży, żeby dało się przeczytać zdanie z błędem.
- Zdjęcie bez czerwonego zaznaczenia (ołówek, niebieskie numerki) jest w Erracie pokazane w całości.
- Plik zdjęcia się nie zmienia. Po kliknięciu i na stronie książki widać całe zdjęcie.
- Gdy miniatura pokazuje zły fragment, usuń pole `focus` przy tym zdjęciu w pliku wpisu: miniatura pokaże wtedy całe zdjęcie.
- Zdjęcia dodane ręcznie do folderu wpisu uzupełnisz poleceniem `npm run photos:focus`.

## Opisy alternatywne

Krótko opisz, co widać na zdjęciu, np. „Książka trzymana na tle maków”. Pomaga to osobom niewidomym. Brak opisu nie blokuje publikacji (strona użyje tytułu).

## Wymiana i usuwanie

**Podmień** zachowuje opis i miejsce zdjęcia. **Usuń** zdejmuje zdjęcie z wpisu, a po zapisaniu plik trafia do kosza.

## Duplikaty i problemy

- Panel ostrzega, gdy wgrasz zdjęcie, które już jest w jakimś wpisie (także po zmianie formatu lub kompresji).
- `npm run validate` wykrywa brakujące pliki, zbyt duże zdjęcia, metadane EXIF i duplikaty.
- Zdjęcie dodane ręcznie do folderu wpisu (z pominięciem panelu) naprawisz poleceniem `npm run optimize:images`.
