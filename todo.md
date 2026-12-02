# Todo

Alleen wat nog open is. De keuzes staan in `design.md`, de achtergrond in `plan.md`. De PWA is
gebouwd en met demodata gecontroleerd; de Android-kant heeft een eigen lijst in `android/todo.md`.

## Vóór livegang: bronnen verifiëren (de cloudsessie kon deze hosts niet bereiken)

- [ ] ANWB-eindpunt aanroepen
      (`https://api.anwb.nl/routing/points-of-interest/v3/all?type-filter=FUEL_STATION&bounding-box-filter=50.7,3.3,53.6,7.3`)
      en vastleggen: werkt het zonder sleutel, hoeveel stations met een prijs, de eenheid van
      `value`, en of de id's (vorm `appitup_2913`) tussen twee aanroepen gelijk blijven.
- [ ] `npm run collect` één keer lokaal draaien tegen de echte bron en het dagbestand bekijken.
      Klopt de vorm niet met `src/core/anwb.ts`, pas dan de parser en de fixture aan.
- [ ] De drempels van het vangnet in `src/core/anwb.ts` ijken op het echte aantal (nu een gok:
      minstens 1000 stations met een prijs bij de eerste run).
- [ ] Eén echt, ingekort ANWB-antwoord als fixture naast de verzonnen fixture zetten.
- [ ] Veldnamen en periodeformaat van CBS-tabel 80416ned controleren
      (`https://opendata.cbs.nl/ODataApi/odata/80416ned/TypedDataSet`); `src/core/cbs.ts` zoekt de
      kolommen op naam.
- [ ] **Besluit van de eigenaar:** de gebruiksvoorwaarden van de ANWB nalezen op geautomatiseerd
      ophalen en publiceren, en beslissen of de verzamelaar live mag.

## Livegang

- [ ] De branch `pwa` naar `main` (review door de eigenaar); de push start de workflow.
- [ ] Eerste run bekijken: komt er een commit in `data/`, slaagt de deploy, staat de app op
      `https://abons.github.io/tankprijs/`? Mag de bot naar `main` pushen (Settings → Actions →
      General → Workflow permissions)?
- [ ] Op Android en iOS: openen, buurt kiezen, toevoegen aan het beginscherm, offline openen.
- [ ] Opentijd meten op een echte telefoon (de 44 ms is een desktop tegen localhost).
- [ ] Nagaan of de dagelijkse commit van de bot voorkomt dat GitHub de geplande workflow na
      60 dagen uitschakelt.

## Historie terugvullen (onderzoek, zie `plan.md` → Bronnenonderzoek)

- [ ] De prompt in `docs/prompt-historie-zoeken.md` draaien in een sessie met een echte browser:
      bevestigen of brandstof-zoeker.nl een jaargrafiek per station heeft waarvan de data op te
      halen is, en wat de voorwaarden zijn. Daarna bordertanker.nl en pompwijzer.nl.
- [ ] **Besluit van de eigenaar** na die uitkomst: terugvullen of niet. Zo ja: teruggevulde punten
      als waarneming uit een andere bron markeren (vraagt een uitbreiding van het datacontract).

## Bekende zwakke plekken

- [ ] De testvectoren voor `tilesAround` vangen een verkeerde constante niet (met 100 in plaats
      van 111,195 km per graad slagen ze nog). Een vector toevoegen op een vakgrens.
- [ ] Het automatisch opnieuw proberen bij het `online`-event werkte in twee testruns niet; de knop
      "Opnieuw proberen" wel. Uitzoeken op een echt toestel.
- [ ] `places.json` komt bij het allereerste bezoek niet in de service-worker-cache.
- [ ] Twee verschillen tussen PWA en Android (sorteren bij gelijke prijs en afstand; de plaatsnaam
      na "Gebruik mijn locatie"): gelijktrekken en in het contract of de vectoren vastleggen.
- [ ] Plaatsnamen met wisselende hoofdletters in de bron zouden dubbel in `places.json` komen;
      bekijken zodra er echte data is.
- [ ] De workflow commit de dagmeting vóór de tests draaien: bij rode tests staat de data wel op
      `main`, maar is er geen deploy. Zo bedoeld; bevestigen bij de eerste storing.

## Fase 2 — native Android

- [ ] Zie `android/todo.md`. Eerste punt daar: er is nog nooit een `gradlew` gedraaid.
