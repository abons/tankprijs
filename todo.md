# Todo

Alleen wat nog open is. Het volledige plan met de dataopzet en de achtergrond staat in `plan.md`.
Er is nog niets gebouwd.

## Eerst: bronnen verifiëren (lokaal, de cloudsessie mocht deze hosts niet bereiken)

- [ ] ANWB-eindpunt aanroepen
      (`https://api.anwb.nl/routing/points-of-interest/v3/all?type-filter=FUEL_STATION&bounding-box-filter=50.7,3.3,53.6,7.3`)
      en vastleggen: werkt het zonder sleutel, hoeveel stations, eenheid van `value`, vorm en
      stabiliteit van `id` (twee aanroepen vergelijken), en of er een tijdstempel per prijs is.
- [ ] Eén echt ANWB-antwoord (ingekort) bewaren als testfixture.
- [ ] Veldnamen van CBS-tabel 80416ned controleren
      (`https://opendata.cbs.nl/ODataApi/odata/80416ned/TypedDataSet`).
- [ ] Gebruiksvoorwaarden van de ANWB nalezen op geautomatiseerd ophalen en aan de eigenaar melden.
- [ ] Wijkt een bron af van `plan.md`, dan eerst het plan bijwerken.

## Open besluiten van de eigenaar

- [ ] Buurt kiezen via GPS-knop en plaatsnaam (voorstel in `plan.md`), of anders.
- [ ] Tijdstip van de dagelijkse meting (voorstel: rond het middaguur).
- [ ] Plan op `main` zetten: `plan.md` en dit bestand staan nu op de branch `plan`.

## Fase 1 — PWA

- [ ] Projectskelet naar het model van `abons/e-charge`: `package.json`, `tsconfig.json`,
      `scripts/build.mjs`, Pages-workflow, en de docs `README.md`, `CLAUDE.md`, `design.md`.
- [ ] Pure modules met tests in `src/core/`: ANWB-antwoord inlezen, stationslijst en dagbestand,
      kaartvakken, afstand, datums in `Europe/Amsterdam`, grafiek als SVG.
- [ ] Verzamelaar `scripts/collect.mjs` en de dagelijkse workflow (verzamelen, committen, bouwen en
      deployen in één run). Eén keer met de hand draaien en het eerste dagbestand bekijken.
- [ ] Scherm: kopregel, grafiek met 1M / 3M / 1J en CBS-referentielijn, lijst van stations,
      instellingen in een dialoog.
- [ ] Snel openen: service worker voor de shell, laatst getoonde set uit `localStorage` direct
      tekenen, daarna pas `meta.json` en kaartvakken ophalen.
- [ ] Manifest en iconen.
- [ ] Controle in een echte browser op telefoonbreedte: eerste bezoek, offline openen, buurt zonder
      stations, station zonder prijs vandaag, grafiek met maar een paar dagen data.
- [ ] Repo-instelling: Settings → Pages → Source = "GitHub Actions".
- [ ] Live testen op Android en iOS (toevoegen aan beginscherm).
- [ ] Nagaan of de dagelijkse commit van de bot voorkomt dat GitHub de geplande workflow na
      60 dagen uitschakelt.

## Fase 2 — native Android (pas als de PWA live is en de verzamelaar een paar weken draait)

- [ ] Bestandsindeling van de data vastleggen als contract met testvectoren, zoals `contracts/` in
      `abons/wordguesser-src`.
- [ ] App naar het model van `wordguesser-src`: pure Kotlin, alleen het framework, UI in code,
      geen runtime-dependencies.
- [ ] Zelfde scherm als de PWA: grafiek op een `Canvas`, lijst, instellingen in `SharedPreferences`,
      eerst tekenen uit lokale cache.
- [ ] Widget op het beginscherm met de goedkoopste prijs in de buurt.
- [ ] Koude start meten met `am start -S -W` en vergelijken met de PWA.
