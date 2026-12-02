# Tankprijs — plan voor een lokale sessie

Dit plan is opgesteld in een cloudsessie op 2026-12-02. **De PWA en het Android-voorwerk zijn
inmiddels gebouwd** (zie `README.md` en `todo.md`); het plan blijft de achtergrond bij de keuzes. Alles onder "Niet geverifieerd" moet de lokale
sessie eerst zelf controleren; de cloudsessie mocht de databronnen niet bereiken.

## Doel

Een app die **heel snel opent** en twee dingen toont voor de tankstations in de buurt van de
gebruiker:

1. de **huidige prijs** van de gekozen brandstof (standaard Euro 95);
2. het **prijsverloop over een jaar** per station, als grafiek zoals Pricewatch van Tweakers.

De brandstofsoort, de straal en de buurt zijn instellingen die lokaal op het toestel bewaard worden.
Geen account, geen login, geen backend, geen tracking.

## Besluiten van de eigenaar

- **Eerst een PWA** (zodat iOS hem kan gebruiken), **daarna een native Android-app** voor sneller
  openen. Beide lezen dezelfde data.
- Licht en snel, in de stijl van de bestaande apps:
  - `abons/e-charge` is het model voor de PWA: plain TypeScript + DOM, esbuild, `web/`-shell,
    pure modules in `src/core/` met tests, eigen SVG-grafiek (`src/core/chart.ts`), GitHub Pages
    via Actions, en de doc-split `README.md` / `CLAUDE.md` / `design.md` / `todo.md`.
  - `abons/wordguesser-src` is het model voor de native app: pure Kotlin, alleen het
    Android-framework, UI in code, geen runtime-dependencies. Gemeten koude start daar: ±220–250 ms.
  - `abons/Volleybal` is een voorbeeld van een PWA op externe data (Nevobo).
- **Niet-code-wijzigingen** (docs, plan, todo) mogen direct naar `main`, eventueel met een korte
  review. Code gaat via een branch.
- De repo is `abons/tankprijs`.
- **Buurt kiezen** (besloten 2026-12-02): één keer via de knop "Gebruik mijn locatie" of een
  plaatsnaam; de keuze wordt bewaard, zodat openen geen GPS-vraag kost.
- **Meetmoment** (besloten 2026-12-02): de dagelijkse meting draait rond het middaguur
  (`Europe/Amsterdam`).

## Het kernprobleem: jaarhistorie per station bestaat nergens

- Actuele prijzen per station zijn op te halen (ANWB, zie onder). **Historie per station niet.**
- De app moet die historie dus zelf opbouwen met een dagelijkse verzamelaar. De grafiek begint leeg
  en is pas na een jaar gevuld. Dit is aan de eigenaar gemeld.
- Een PWA of app kan dat niet zelf: die draait alleen als hij open is. De verzamelaar draait daarom
  op GitHub Actions.
- Overbrugging: het landelijke daggemiddelde van het CBS over het afgelopen jaar als grijze
  referentielijn in de grafiek (alleen Euro 95, diesel en LPG).
- "Dagprijs" betekent hier één meting per dag, rond het middaguur. Schommelingen binnen
  een dag zijn niet zichtbaar.

## Databronnen

### ANWB (actuele prijzen per station)

- `GET https://api.anwb.nl/routing/points-of-interest/v3/all?type-filter=FUEL_STATION&bounding-box-filter=<zuid>,<west>,<noord>,<oost>`
- Bounding box voor heel Nederland: `50.7,3.3,53.6,7.3`. Eén verzoek, geen sleutel.
- Vorm van het antwoord volgens de broncode van het open-source project Pumperly
  (`src/scrapers/netherlands.ts` in `GeiserX/Pumperly`):

  ```ts
  { value: Array<{
      id: string;
      coordinates: { latitude: number; longitude: number };
      title: string;
      address?: { streetAddress?: string; postalCode?: string; city?: string;
                  country?: string; iso3CountryCode?: string };
      prices?: Array<{ fuelType: string; value: number; currency: string }>;
  }> }
  ```

- Brandstofcodes: `EURO95`, `EURO98`, `DIESEL`, `DIESEL_SPECIAL`, `AUTOGAS`, `CNG`.
- Het antwoord bevat ook Belgische stations: filter op `iso3CountryCode === "NLD"` en op de
  bounding box.
- Dit is **geen officiële open API**. De ANWB kan hem zonder aankondiging wijzigen of afsluiten.
  De verzamelaar moet dan rood worden en niets overschrijven.

### CBS (landelijk daggemiddelde, referentielijn)

- StatLine-tabel **80416ned**, "Pompprijzen motorbrandstoffen; brandstofsoort, per dag", open data,
  CC-BY 4.0, wordt ongeveer wekelijks bijgewerkt en loopt dus achter.
- OData: `https://opendata.cbs.nl/ODataApi/odata/80416ned/TypedDataSet`.

### Niet geverifieerd — eerst controleren

De cloudsessie kon `api.anwb.nl` en `opendata.cbs.nl` niet bereiken. Een lokale sessie kan dat wel.

1. Roep het ANWB-eindpunt aan en leg vast: werkt het zonder sleutel, hoeveel stations komen terug,
   wat is de eenheid van `value` (verwacht: euro per liter, bijvoorbeeld `2.139`), hoe ziet `id`
   eruit (lengte, stabiel tussen twee aanroepen), en hoe vers zijn de prijzen (staat er een
   tijdstempel per prijs in het antwoord?).
2. Bewaar één echt antwoord (ingekort) als testfixture.
3. Controleer de veldnamen van CBS-tabel 80416ned (verwacht iets als `Perioden`,
   `BenzineEuro95_1`, `Diesel_2`, `Lpg_3`; dit is uit het hoofd en kan afwijken).
4. Lees de gebruiksvoorwaarden van de ANWB-site na op geautomatiseerd ophalen en meld de eigenaar
   wat daar staat. Eén verzoek per dag is licht, maar het besluit is aan hem.

### Bronnenonderzoek (2026-12-02)

Twee zoekrondes vanuit de cloudsessie (die bijna geen site kon openen) en daarna een lokale sessie
met een echte browser. Wat hieronder "gezien" heet, is in die browsersessie op de pagina of in een
netwerkverzoek waargenomen; de rest is afgeleid.

**Terugvullen per station kan grotendeels via brandstof-zoeker.nl (N-ovate BV), maar er is geen
toestemming.**

- Gezien op twee Utrechtse stationspagina's (`/station/<slug>-<id>/`): kop "Prijsgeschiedenis",
  "De prijsgrafiek loopt van 02 december 2025 tot en met 02 december 2026", met per prijs een bron
  (bijvoorbeeld "Bron: Tinq"). De homepage noemt 3910 stations.
- Er is geen API. De data staat inline in de pagina als `window.graphSettings`, één object per
  brandstof: `{id:"myChart_euro95", datalabels:["Euro 95","Adviesprijs"], labels:["2025-12-02",…],
  datasets:[["1.919",…],["2.185",…]]}`: dagprijzen als tekst, met de adviesprijs als tweede reeks.
- Dekking: 294 à 295 punten over 366 dagen. Gaten: 29-05 t/m 05-06, 05-06 t/m 07/08-06 en
  **24-08 t/m 28-10-2026 (65 dagen)**, bij beide stations gelijk (dat het voor de hele site geldt
  is afgeleid). Brandstoffen per station: Euro 95, diesel, LPG en/of Super plus.
- Koppelen: BP Cartesiusweg 140 ligt ±25 m van ANWB `appitup_3553`, met dezelfde prijs vandaag. Het
  id in de slug is niet het ANWB-id; koppelen op postcode, huisnummer en coördinaten binnen 100 m
  is afgeleid.
- Voorwaarden: er is geen voorwaarden-, disclaimer- of colofonpagina (404). `robots.txt` staat
  alles toe behalve `/ajax/`, maar **weert ClaudeBot, GPTBot, CCBot en andere AI-crawlers
  volledig**. De prijzen komen van de ketens, dus databankrecht kan spelen.
- Aanbevolen route: eerst toestemming of een export vragen aan N-ovate BV. Pas na een ja de
  stationspagina's één keer langzaam ophalen, `graphSettings` inlezen, koppelen, en het gat van
  24-08 t/m 28-10 zichtbaar laten.

**De ANWB verbiedt hergebruik in het antwoord zelf.**

- Gezien: het antwoord van het ANWB-eindpunt bevat een copyright-veld: "No material… may be …
  copied, … republished, … distributed … without the prior written approval of ANWB." Dat raakt de
  dagelijkse verzamelaar en de publicatie op GitHub Pages rechtstreeks.
- Het ANWB-id is het App-it-up-id: `appitup_3553` is id 3553 in
  `tankservice.app-it-up.com/Tankservice/v2/places?fmt=web&country=NL&fuel=euro95&lang=nl`
  (3750 stations, zonder prijzen). Per station bestaat ook
  `api.anwb.nl/routing/points-of-interest/v3/details/FUEL_STATION/<id>`. Geen van beide heeft een
  tijdstempel of historie.

**Afgevallen** (gezien, tenzij anders vermeld):

- ANWB en DirectLease/app-it-up in de Wayback Machine: 118 en 7 captures, geen stationsprijzen.
  DirectLease `/v1/places/{id}` geeft 401; in de popup staan prijzen als afbeelding.
- Tango en TinQ: alleen de actuele prijs. Tamoil en Argos: alleen een landelijke adviesprijs.
  Shell en Esso: geen prijzen in de stationszoeker. United Consumers: alleen kortingen.
- clever-tanken.de en mehr-tanken.de: geen Nederlandse stations. tankje.nl: geen historie.
- TomTom: niet in het gratis of PAYG-aanbod, geen historie gedocumenteerd. HERE, OPIS, Kalibrate:
  niets per Nederlands station gevonden. xavvy: Nederland genoemd, prijs en diepte op aanvraag.
- Kaggle, Hugging Face, Zenodo, data.overheid.nl en ±15 GitHub-repo's: geen archief per station.
- Niet geopend: tankplanner.nl (laadde niet), Circle K, bordertanker.nl en pompwijzer.nl (kwamen
  in de eerdere cloudronde als kandidaat naar voren en zijn niet in de browser nagelopen).

**ACM:** advies van 05-11-2026 (rapport ACM/26/202470): een verplichting om actuele prijsdata te
delen is "zinvol", kosteloos en realtime via een centrale partij aan "erkende informatiediensten".
Geen historie, open API, tijdlijn of wetsvoorstel genoemd; geen kabinetsreactie gevonden.

Wordt er teruggevuld, dan zijn die punten waarnemingen uit een andere bron: markeer ze zo in de
data en schaal nooit een landelijke reeks naar een station toe.

### Proef vanaf een GitHub-runner (2026-12-02, gemeten)

Een eenmalige workflow op de branch `probe` (`scripts/probe.mjs`) haalde de bronnen op.

- **ANWB**: 200 in 1,3 s, 9,8 MB, zonder sleutel. 7454 rijen, waarvan 3878 in Nederland (de rest
  België en Duitsland, met id's die met `xavvy_` beginnen; Nederland is `appitup_<nummer>`).
  `value` is euro per liter (bijvoorbeeld 2.099); er komen prijzen van 0 voor. De parser gaf
  3878 stations, 3859 met een prijs, 12.469 prijzen, 257 overgeslagen en geen onbruikbare rijen;
  het vangnet sloeg niet aan. Velden per station: `id`, `coordinates`, `title`, `address`, `type`,
  `prices` (met `fuelName`, `fuelType`, `value`, `currency`, `priceTier`), `openingHours`,
  `shopOpeningHours`. Het antwoord heeft een veld `copyright`.
- **CBS**: 200, 7632 dagen vanaf 2006-01-01, kolommen `Perioden` (`20261123`), `BenzineEuro95_1`,
  `Diesel_2`, `Lpg_3` in euro per liter. De laatste dag was 23 november: negen dagen achter.
- **brandstof-zoeker.nl**: drie stationspagina's gaven 200 (±54 kB elk, geen blokkade voor een
  runner). De grafiekdata staat inline als `myChart_<brandstof>.labels = [...]` en
  `.datasets = [[prijzen],[adviesprijs]]`. Per station 294 à 295 punten van 2025-12-02 t/m
  2026-12-02, met bij alle drie dezelfde gaten (29-05 t/m 05-06, tot 07/08-06, en 24-08 t/m 28-10).
  De prijs verandert op ±195 van de 294 dagen: het zijn echte dagwaarden. De pagina bevat ook
  postcode en coördinaten.
- **Dezelfde data als de ANWB? Zelfde prijzen, niet dezelfde stroom.** Bij BP Cartesiusweg
  (Utrecht) waren Euro 95, diesel en LPG om 13:05 exact gelijk aan de ANWB. Bij TinQ Atoomweg
  (Utrecht) en TinQ Bornholmstraat (Groningen) gaf de ANWB voor alle drie de brandstoffen precies
  de prijs die brandstof-zoeker voor **gisteren** toont; brandstof-zoeker stond al 1 à 2 cent
  lager. De ANWB loopt daar dus een prijswijziging achter. Drie stations is een kleine steekproef.

## Architectuur

```
GitHub Actions (dagelijks)            GitHub Pages                 Toestel
┌──────────────────────────┐   ┌───────────────────────┐   ┌──────────────────────┐
│ collect: ANWB + CBS      │   │ app-shell (PWA)       │   │ PWA (fase 1)         │
│  → data/days/<datum>.json│ → │ data/meta.json        │ → │ native app (fase 2)  │
│ build: kaartvakken       │   │ data/<FUEL>/<vak>.json│   │ tekent eerst uit     │
│ deploy                   │   │ data/places.json      │   │ lokale cache         │
└──────────────────────────┘   └───────────────────────┘   └──────────────────────┘
```

### Opslag in de repo (wat gecommit wordt)

Doel: de repo groeit weinig en elke dag is alleen een toevoeging.

- `data/stations.json`: lijst van stations, **alleen aanvullen**, de positie in de lijst is de
  index van het station en verandert nooit. Per station: id, naam, adres, plaats, lat, lon. Naam en
  adres mogen op hun plaats bijgewerkt worden.
- `data/days/<jjjj-mm-dd>.json`: per brandstofsoort één array met prijzen, uitgelijnd op die index.
  Prijs als geheel getal in duizendsten van een euro (`2139`), `0` = geen prijs. Naar schatting
  ±80 KB per dag.
- `data/cbs.json`: datum → landelijke prijzen, wordt aangevuld.
- De datum is de kalenderdag in `Europe/Amsterdam`.

### Wat de bouwstap publiceert (niet gecommit)

- `data/<FUEL>/<ty>_<tx>.json`: per kaartvak en brandstofsoort de stations in dat vak met hun
  prijzen over de laatste 366 dagen (`from`, `n`, en per station een array van `n` getallen).
  Voorstel vakgrootte: 0,2° breedte × 0,3° lengte (ongeveer 22 × 20 km), een straal van
  5 km raakt één tot vier vakken, 15 km hooguit negen (de lezer filtert daarna op afstand).
  Een station zonder één prijs in het venster blijft weg.
- `data/meta.json`: datum van de laatste verzameling, het venster, en de CBS-reeks per
  brandstofsoort uitgelijnd op hetzelfde venster. Dit is het eerste en kleinste verzoek van de app.
- `data/places.json`: plaatsnaam → middelpunt, afgeleid van de plaatsen van de stations. Hiermee
  kan de gebruiker een buurt kiezen zonder GPS en zonder externe geocoder. Wordt alleen opgehaald
  als de instellingen open gaan.

### Workflow

- Eén workflow met `push` op `main`, `workflow_dispatch` en een dagelijkse `schedule`.
- Bij `schedule`: verzamelen, committen naar `main`, daarna in dezelfde run testen, bouwen en
  deployen. Een push met de standaard-`GITHUB_TOKEN` start geen nieuwe workflow, dus de deploy moet
  in dezelfde run zitten.
- Rechten: `contents: write` voor de commit, `pages: write` en `id-token: write` voor de deploy.
- `concurrency`-groep zoals in e-charge (`cancel-in-progress: false`).
- Faalt het ophalen of komt er verdacht weinig terug (bijvoorbeeld minder dan de helft van het
  aantal bekende stations), dan schrijft de verzamelaar niets en wordt de run rood.
- Let op: GitHub schakelt geplande workflows uit na 60 dagen zonder activiteit in de repo.
  Controleer of de dagelijkse commit van de bot daarvoor als activiteit telt.

## Fase 1 — PWA

### Scherm (één scherm)

- **Kopregel** "Euro 95 · 5 km · Utrecht", tikken opent de instellingen.
- **Grafiek** van het gekozen station: prijsverloop als lijn, knoppen 1M / 3M / 1J (standaard 1J),
  CBS-gemiddelde als grijze referentielijn met legenda, labels op laagste en hoogste prijs,
  kruisdraad met uitlezing (datum, prijs) onder de vinger. Eén y-as, in euro's, niet vanaf nul.
  Het venster blijft de gekozen periode, ook als er nog weinig eigen data is: de lege ruimte is
  eerlijk en de CBS-lijn vult hem.
- **Lijst** van stations binnen de straal, goedkoopste bovenaan: naam, adres, afstand, prijs van
  vandaag. Tikken zet dat station in de grafiek. Een station zonder recente prijs staat onderaan.
- **Instellingen** in een `<dialog>`: brandstofsoort, straal, buurt (knop "Gebruik mijn locatie" of
  een plaatsnaam uit `places.json`). Alles in `localStorage`.
- Eerste keer openen zonder buurt: direct de buurtkeuze tonen.
- Dezelfde tokens als de zusters: `#121213` achtergrond, `#1c1c1d` kaart, `#2c2c2e` rand,
  `#7fd4a0` accent, `system-ui`, één telefoonkolom.

### Snel openen

- Service worker cache-first voor de shell, met de versie-stempel uit `scripts/build.mjs` van
  e-charge (inclusief de controle dat de stempel gelukt is) en `cache: "reload"` bij installeren.
- De app bewaart de laatst getoonde set (stations in de straal met hun reeksen) in `localStorage`
  en **tekent die meteen**, vóór enig netwerkverzoek.
- Daarna haalt hij `meta.json` op; alleen als de datum nieuwer is dan de bewaarde set, haalt hij
  de kaartvakken op en tekent opnieuw.
- Geen GPS-vraag bij openen: de buurt is bewaard. GPS alleen op de knop.
- Geen framework, geen grafiekbibliotheek, geen webfont.

### Pure modules met tests (`src/core/`)

- ANWB-antwoord inlezen en valideren (met de echte fixture uit de verificatiestap).
- Stationslijst aanvullen en dagbestand maken.
- Kaartvakken: sleutel van een punt, vakken rond een punt en straal, vakken bouwen uit dagbestanden.
- Afstand (haversine) en sorteren.
- Datums in `Europe/Amsterdam`, inclusief de wissel van zomer- en wintertijd.
- Grafiek: SVG-string plus schaalfuncties, zoals `priceChart` in e-charge.

### Stappen

1. Verificatie van de bronnen (zie "Niet geverifieerd"). Wijkt het formaat af, pas dan eerst dit
   plan aan.
2. Projectskelet naar e-charge: `package.json`, `tsconfig.json`, `scripts/build.mjs`, workflow,
   de vier docs.
3. Pure modules met tests.
4. Verzamelaar (`scripts/collect.mjs`) en de geplande workflow. Eén keer met de hand draaien en het
   eerste dagbestand bekijken.
5. Scherm, instellingen, service worker, manifest en iconen.
6. Controle in een echte browser op telefoonbreedte, ook: eerste bezoek, offline openen, een buurt
   zonder stations, een station zonder prijs vandaag, en een grafiek met maar een paar dagen data.
7. Repo-instelling: Settings → Pages → Source = "GitHub Actions". Daarna live testen op Android en
   iOS (toevoegen aan beginscherm).

## Fase 2 — native Android

- Naar het model van `wordguesser-src`: pure Kotlin, alleen het framework, UI in code, geen
  runtime-dependencies, kleine APK. Voorstel package: `com.hrbons.tankprijs`.
- Leest **dezelfde** bestanden van GitHub Pages (`meta.json`, kaartvakken, `places.json`). De
  bestandsindeling is daarmee een contract tussen de bouwstap, de PWA en de app: leg hem vast met
  testvectoren zoals `contracts/` in wordguesser-src, en wijzig hem alleen met een versienummer.
- Zelfde scherm: grafiek op een `Canvas`, lijst eronder, instellingen in `SharedPreferences`.
- Tekent eerst uit een lokale cache, ververst daarna.
- **Widget op het beginscherm** met de goedkoopste prijs in de buurt: de snelste vorm, want de app
  hoeft niet open. Verversen één keer per dag is genoeg.
- Rechten: `INTERNET`, en locatie alleen als de gebruiker op "Gebruik mijn locatie" tikt.
- Bouwen en meten op de machine van de eigenaar (Gradle, toestel of emulator), volgens de
  afspraken van de familie in `wordguesser-src/docs/afspraken.md`. Meet de koude start met
  `am start -S -W`, zoals in `docs/stand.md`.
- Begin hieraan pas als de PWA live is en de verzamelaar een paar weken zonder storing draait.

## Risico's

| Risico | Gevolg | Maatregel |
|---|---|---|
| ANWB sluit of wijzigt het eindpunt | geen nieuwe dagen | rode run, bestaande data blijft; bron wisselen is één module |
| Antwoord heeft een andere vorm dan Pumperly beschrijft | verzamelaar klopt niet | verificatiestap vóór het bouwen, echte fixture in de tests |
| Stations-id's zijn niet stabiel | historie per station breekt | in de verificatiestap twee aanroepen vergelijken; anders koppelen op positie en naam |
| Verzamelaar slaat dagen over | gaten in de grafiek | lijn doortrekken over korte gaten, breken bij lange |
| Repo groeit door dagbestanden | trage clone | compact formaat; na een jaar meten en zo nodig oude jaren archiveren |
| Geplande workflow wordt uitgeschakeld | stille stilstand | de app toont de datum van de laatste verzameling |

## Buiten het plan

- Prijzen buiten Nederland.
- Meldingen bij een prijsdaling.
- Meer dan één meting per dag.
- Routeplanning of navigatie naar een station.
