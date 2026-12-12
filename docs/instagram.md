# Post na Instagram z bloga

Opublikowaną książkę możesz jednym kliknięciem w panelu wysłać na Instagram. Post zaprasza na bloga: recenzja i błędy zostają na stronie (decyzja z 2026-12-12).

Post wygląda tak:

- **zdjęcie:** fotografia główna książki w formacie 4:5 (1080 × 1350 px). Jest lekko przycięta, gdy znika najwyżej 15% zdjęcia, a inaczej pokazana w całości z marginesem w kolorze papieru. Plik we wpisie się nie zmienia.
- **opis:**

  ```
  Inwazja jaszczurów — Karel Čapek
  1 błąd w wydaniu Dwie Siostry 2025. Recenzja i errata na blogu:
  czytelniczyultras.pl/ksiazki/inwazja-jaszczurow (link w bio)

  #literaturaczeska #dwiesiostry #dystopia
  ```

  Druga linijka zależy od wpisu: „3 błędy w wydaniu …”, „Nie odnotowano błędów w wydaniu …” (tylko przy „czystym koncie”) albo samo „Recenzja na blogu:”. Hasztagi to tagi wpisu, a po nich stałe hasztagi z Ustawień panelu. Instagram przyjmuje najwyżej 5 hasztagów, więc nadmiarowe są pomijane, a panel o tym ostrzega.

Na Instagramie linki nie są klikalne ani w opisie, ani w komentarzach. Klikalny jest tylko link w bio, dlatego w profilu ustaw adres bloga.

Wpisów zaimportowanych z Instagrama nie da się wysłać, bo te posty już tam są.

## Jak wysłać post

1. Opublikuj wpis i wyślij zmiany na stronę (zakładka **Publikacja**). Po kilku minutach strona się zaktualizuje.
2. W panelu otwórz wpis i w sekcji **Pozostałe działania** kliknij **Post na Instagram**.
3. Sprawdź zdjęcie i opis. W sekcji **Wysyłka** musi być: „✓ Na stronie jest dokładnie ta wersja posta”.
4. Kliknij **Wyślij na Instagram** i potwierdź. Wysyłka trwa około minuty. Wynik i link do szczegółów pojawiają się w tym samym oknie.

Przycisk jest nieaktywny, gdy:
- wpis nie jest jeszcze na stronie albo masz w nim niewysłane zmiany (Instagram dostaje zawsze wersję ze strony),
- kontrola pokazuje problem do poprawienia,
- na komputerze nie działa GitHub CLI (`gh auth status` w Terminalu).

Ten sam post nie pójdzie drugi raz: przed wysyłką sprawdzane jest ostatnie 50 postów na Twoim koncie. Gdy chcesz go jednak powtórzyć, zaznacz „Wyślij, nawet jeśli identyczny post już jest na Instagramie”.

Bez panelu: na GitHubie wejdź w **Actions → Wysyłka na Instagram → Run workflow** i wpisz adres wpisu (np. `inwazja-jaszczurow`).

## Jednorazowa konfiguracja

Opis według dokumentacji Meta z grudnia 2026. Meta często zmienia nazwy przycisków, więc szukaj podobnych.

**A. Instagram (w aplikacji na telefonie)**
1. Profil → menu ☰ → **Typ konta i narzędzia** → **Przełącz na konto profesjonalne** → wybierz **Twórca**. To bezpłatne i odwracalne.
2. Profil → **Edytuj profil** → **Linki** → **Dodaj link zewnętrzny**: `https://czytelniczyultras.pl`.

**B. Meta for Developers (na komputerze, <https://developers.facebook.com/apps>)**
1. Zaloguj się kontem Facebooka (aplikacja deweloperska musi mieć właściciela na Facebooku) i zarejestruj się jako deweloper, jeśli strona o to poprosi.
2. **Create App** → przypadek użycia **Other** → **Next** → typ **Business** → **Next** → nazwa (np. „Czytelniczy Ultras”) i e-mail → **Create app**. Gdy pojawi się pytanie o portfolio biznesowe (business portfolio), utwórz je albo wybierz istniejące. Bez portfolio nie pojawi się potrzebna zakładka. Można je też podpiąć później w **App settings → Basic**.
3. Dodaj produkt Instagram: **Use cases → Manage messaging & content on Instagram → Customize** i wybierz **API setup with Unified login**.
4. **Krok 1: Configure your app** → **Create new configuration** → **Use this configuration**. W **Redirect URL** wpisz `https://czytelniczyultras.pl/` → **Save**. Uprawnienia przez **Edit permissions**: potrzebne są `instagram_basic` i `instagram_content_publish`, reklamowe (`ads_*`) i wiadomości możesz odznaczyć, jeśli się da. W podglądzie konfiguracji sprawdź, czy token wygasa i po jakim czasie.
5. **Krok 2: Generate access tokens** → **Add account** → wpisz nazwę konta `czytelniczy_ultras` (zaproszenie jako **Instagram Tester**).
6. Przyjmij zaproszenie na Instagramie **w przeglądarce** (instagram.com): **Ustawienia → Uprawnienia witryny → Aplikacje i witryny → Zaproszenia testerów → Akceptuj**.
7. Wróć do Meta for Developers → przy koncie **Generate token** → zaloguj się i zatwierdź → **skopiuj token**. Pokazuje się tylko raz.

Aplikacja zostaje w trybie deweloperskim. To wystarcza do publikowania na własne konto, bez weryfikacji przez Meta.

**C. GitHub (<https://github.com/TomaszWu/czytelniczy_ultras/settings/secrets/actions>)**
1. **Settings → Secrets and variables → Actions → New repository secret**.
2. Name: `INSTAGRAM_TOKEN`, Secret: wklejony token → **Add secret**.

Token nie trafia do plików projektu ani do panelu.

**D. Komputer:** GitHub CLI jest już zainstalowany i zalogowany (`gh auth status`).

### Odnawianie tokenu

Czy i kiedy token wygasa, zależy od konfiguracji (widać to w podglądzie z kroku B4). Gdy wysyłka zakończy się komunikatem „Token Instagrama wygasł”, wygeneruj nowy (krok B7) i podmień sekret `INSTAGRAM_TOKEN` (krok C).

## Jak to działa (dla programisty)

- `core/instagram.ts`: składanie posta (`buildPost`, bez AI) i zdjęcia JPEG (`renderInstagramImage`, kadr 4:5 w `instagramCrop`).
- Strona przy buildzie wystawia `/instagram/<adres>.json` (opis, zdjęcie, problemy) i `/instagram/<adres>/1.jpg`. Pliki są tylko dla wpisów spoza importu (`src/lib/instagram.ts`, `src/pages/instagram/`) i są wyłączone w `robots.txt`.
- `.github/workflows/instagram.yml` (tylko `workflow_dispatch`, nazwa przebiegu „Instagram: <adres>”) uruchamia `scripts/instagram-send.ts` samym Node, bez zależności. Skrypt pobiera JSON z opublikowanej strony, sprawdza duplikaty i publikuje przez Instagram API z Unified Login (`graph.facebook.com`, konto z `/me/assigned_instagram_accounts`; wersja w `INSTAGRAM_API_VERSION`, domyślnie v27.0 — nowe aplikacje Meta nie mogą już używać logowania przez Instagram). Niczego nie zapisuje w repozytorium.
- Panel (`editor/server/instagram.ts`, `editor/client/InstagramPost.tsx`) pokazuje podgląd liczony z plików lokalnych i porównuje go z JSON-em na stronie. Wysyłkę uruchamia przez `gh workflow run`, a stan bierze z `gh run list`. Panel nie zna tokenu.
- Stałe hasztagi: `instagramHashtags` w `src/data/settings.yaml` (Ustawienia panelu).
