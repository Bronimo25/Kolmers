# Kolmers · hjemme dashboard

Familietavle til tablet (og telefon) for familien Kolmers. Kører på **kolmers.bronimo.dk**.

## Faner

| Fane | Indhold |
|---|---|
| ☀️ **I dag** | Illustreret dagshoved (ugedag, dato, årstid, uge, vejr og tøjtip), dagens program, den rutine der er aktiv nu, dagens ret, "husk i dag" og månedens årshjul |
| 📅 **Kalender** | Dagvisning med familien side om side + **Fælles** og **Arbejde** (vagter), ugevisning (personer × dage), **Vagtplan** hvor man maler vagter ind med en "pensel" |
| ⭐ **Rutiner** | Korte rutiner pr. barn: morgen, efter skole og aften. Store knapper, fremskridt og konfetti. Nulstilles hver dag |
| ✅ **To do** | Husets opgaver med person, dato og gentagelse (fx skraldespand hver uge) |
| 🍽️ **Madplan** | Ugens retter med opskrift, forslag fra Claude, og indkøbsliste |
| 🗓️ **Årshjul** | Hvad skal huskes i hvilken måned (vinterdæk, forskudsopgørelse …) med flueben pr. år |
| 🐷 **Lommepenge** | Brugepenge og sparegris pr. barn, ugepenge med fast opsparings-procent, sparemål |
| ⚙️ **Indstillinger** | Login/deling, Face ID (passkeys), familien, vagttyper, kalender-links, vejr, voksen-kode, backup |

## Teknik

- Vite + React + TypeScript, ingen UI-biblioteker. Ren statisk side.
- **Lokal-først:** alt gemmes straks i `localStorage`, så tavlen virker uden net og uden login.
- **Supabase (projektet "smartfamilie")**: når tavlen er logget ind, spejles alt til tabellen `home_items` (én række pr. element) og deles live via realtime med andre enheder i familien.
  - Genbruger Smartfamilies `families`, `family_members`, `is_member()`, `create_family()`, `join_family()`.
  - Eksterne kalendere (Viggo, Google, Apple) ligger i `calendar_feeds` og hentes gennem den eksisterende edge function `calendar-feeds`. De er kun til info.
  - Madforslag: edge function `kolmers-madplan` (i `supabase/functions/`) kalder Claude. Kræver secret `KOLMERS_ANTHROPIC_API_KEY` i Supabase (egen nøgle; `ANTHROPIC_API_KEY` dér tilhører Bronimo/Smartfamilie). Loft pr. familie: `families.ai_monthly_cap` (standard 8 kald/md.).
- Vejr fra Open-Meteo (gratis, ingen nøgle).

## Hjælper (support)

En bruger kan få adgang til en anden families tavle uden at blive medlem eller vist som person (fx Rune, der hjælper Christina):
Indstillinger → Sky og deling → "Hjælp en anden familie" → familiekoden. Har man både sin egen familie og er hjælper et andet sted, skifter man under "Vis familie".
Familiens medlemmer ser hjælperne under Indstillinger og kan fjerne adgangen. Tabellen hedder `family_supporters`, og `is_member()` giver hjælpere samme adgang som medlemmer.

## Kør lokalt

```bash
npm install
npm run dev
```

## Udrulning (GitHub Pages)

1. GitHub → Settings → Pages → Source: **GitHub Actions**.
2. DNS hos bronimo.dk: `CNAME kolmers → bronimo25.github.io`.
3. `public/CNAME` indeholder allerede `kolmers.bronimo.dk`. Hvert push til `main` bygger og udgiver.
4. Supabase → Authentication → URL Configuration: tilføj `https://kolmers.bronimo.dk` under Redirect URLs (bruges til bekræftelses-mails og "glemt adgangskode").
5. Supabase → Authentication → **Passkeys**: slå "Enable Passkey authentication" til med
   - Relying Party Display Name: `Kolmers`
   - Relying Party ID: `kolmers.bronimo.dk`
   - Relying Party Origins: `https://kolmers.bronimo.dk`

   (Skift ikke RP ID senere: så holder de oprettede passkeys op med at virke.)

## Første opstart på tavlen

1. Åbn kolmers.bronimo.dk på tabletten → Del → "Føj til hjemmeskærm".
2. Familien (Christina, Mikkel, Andreas og Anton) er lagt ind på forhånd. Farver og emojis kan rettes under Indstillinger.
3. Login-siden: "Ny her? Opret konto" → bekræft e-mail → log ind → "Opret familie". Derefter tilbydes Face ID, så næste login sker med ansigtet. Familiekoden (under Indstillinger) bruges på telefonerne.
4. Tilføj kalender-links (Viggo m.fl.), vælg by til vejret og sæt evt. en voksen-kode.
