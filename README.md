# PostPyro

Sociálna sieť na zdieľanie fotografií a videí z ohňostrojových predstavení. Jeden kód pre web, Windows, Android a iOS.

- **Aplikácia:** React, TypeScript, Vite (`src/`)
- **Databáza, účty, médiá:** Supabase (`supabase/migrations/`)
- **Windows:** Electron (`electron/`), **Android a iOS:** Capacitor (`android/`, `ios/`)
- **Zostavenie a vydania:** GitHub Actions (`.github/workflows/`)

## Prvé spustenie

Poradie je dôležité.

1. **Databáza.** Aplikácia je napojená na projekt Supabase `ssozwidlntwyjydcwzkd`, v ktorom je databáza už pripravená. Iba ak by ste zakladali ďalší projekt, spustite v jeho *SQL Editore* postupne súbory `001_postpyro.sql`, `002_owner.sql`, `003_admin_reporters.sql` a `004_admin_code.sql` z priečinka `supabase/migrations/` a zmeňte adresu a verejný kľúč v `src/lib/config.ts`.
2. **Adresy.** *Authentication → URL Configuration*: ako *Site URL* aj medzi *Redirect URLs* pridajte `https://erixccc28575.github.io/PostPyro/`.
3. **E-maily.** Vstavané odosielanie Supabase je určené len na skúšanie a má veľmi nízky limit. Na potvrdenie registrácie a obnovu hesla nastavte vlastný SMTP server v nastaveniach e-mailov v *Authentication*.
4. **Web.** V GitHube *Settings → Pages → Source* zvoľte **GitHub Actions**. Urobte to ešte pred zlúčením do `main`, inak sa web zobrazí prázdny.
5. **Správca.** Zaregistrujte sa v aplikácii a v *SQL Editore* spustite:
   `update pp_profiles set role = 'owner' where username = 'vase_meno';`
   Správa je na adrese `…/PostPyro/admin.html`; v ponuke aplikácie na ňu nie je odkaz. Otvorí ju iba majiteľ (Owner) po zadaní kódu, ktorý si pri prvom otvorení sám nastaví. Zabudnutý kód zruší príkaz `delete from pp_admin_code;` v *SQL Editore*, potom sa nastaví nový. Rolu Admin tam dáva kamarátom: môžu iba nahlasovať a ich nahlásenia mu prídu ako upozornenie.

## Podpis Android aplikácie

Bez kľúča sa zostaví iba skúšobné APK, ktoré sa nezverejní. Kľúč vytvorte raz a dobre zálohujte: bez neho sa nainštalovaná aplikácia nedá aktualizovať.

Na Windowse otvorte PowerShell a spustite:

    irm https://raw.githubusercontent.com/erixccc28575/PostPyro/main/scripts/android-key.ps1 | iex

Skript vytvorí kľúč v priečinku *Dokumenty\PostPyro-kluc* a prevedie vás vložením do GitHubu. Na inom systéme:

    keytool -genkeypair -v -keystore postpyro.jks -alias postpyro -keyalg RSA -keysize 4096 -validity 10000
    base64 -w0 postpyro.jks

V GitHube *Settings → Secrets and variables → Actions* pridajte:

| Názov | Hodnota |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | kľúč prevedený na text (base64) |
| `ANDROID_KEYSTORE_PASSWORD` | heslo kľúča |

## Nová verzia

1. Do `CHANGELOG.md` pridajte časť `## 1.0.1` so zoznamom zmien a rovnakú verziu do `src/lib/history.ts` v štyroch jazykoch, zobrazuje sa v Nastaveniach.
2. V `package.json` zvýšte `version`.
3. Zmenu dostaňte do `main`. GitHub Actions zostaví balíky a zverejní ich v *Releases*; stránka `download.html` ich ukáže sama.

Účty aj nastavenia pri aktualizácii zostanú. Windows si novú verziu stiahne a ponúkne inštaláciu, Android otvorí stránku na stiahnutie, web sa obnoví.

## Inštalácia

- **Windows:** stiahnite `PostPyro-Setup.exe` a spustite ho. Inštalátor nie je podpísaný plateným certifikátom, preto Windows môže zobraziť varovanie SmartScreen.
- **Android:** stiahnite `PostPyro.apk`, otvorte ho a povoľte inštaláciu z daného zdroja.
- **iOS:** vyžaduje účet Apple Developer. Na Macu spustite `npm run ios:sync`, otvorte `ios/App/App.xcodeproj` v Xcode, zvoľte svoj tím a cez *Product → Archive* nahrajte aplikáciu do TestFlightu. Odkaz potom doplňte do `IOS_URL` v `src/download.tsx`.

## Vývoj a testy

Treba Node 24.

    npm ci
    npm run dev

Testy bežia proti miestnej databáze a skutočnej prihlasovacej službe Supabase, nikdy nie proti živým dátam. Treba Docker, `psql`, `ffmpeg` a Playwright; presný postup je v `.github/workflows/ci.yml`.

## Obmedzenia, o ktorých treba vedieť

- **Vek:** hranicu 16 rokov kontroluje server, dátum však uvádza používateľ sám. Nie je to zákonné overenie veku; ak ho potrebujete, treba externú službu.
- **Médiá:** kto pozná presnú adresu súboru, otvorí ho aj bez prihlásenia.
- **Videá:** nahrávajú sa v pôvodnom formáte bez prevodu. Niektoré videá z iPhonu (HEVC) sa na iných zariadeniach nemusia prehrať.
- **Účty a texty pravidiel** pred ostrým spustením skontrolujte s niekým, kto rozumie ochrane osobných údajov.
