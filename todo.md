# Todo

Alleen wat nog open is. De keuzes staan in `design.md`, de achtergrond in `plan.md`. De PWA is
gebouwd en met demodata gecontroleerd; de Android-kant heeft een eigen lijst in `android/todo.md`.

## Eerst: toestemming voor de bronnen (besluiten van de eigenaar, blokkeren livegang)

- [ ] **ANWB.** Het antwoord van het eindpunt bevat zelf een copyright-veld dat kopiëren,
      herpubliceren en verspreiden verbiedt zonder schriftelijke toestemming van de ANWB (gezien in
      de lokale sessie, 2026-12-02). De verzamelaar committen naar een publieke repo en publiceren
      op Pages valt daaronder. Kiezen: schriftelijke toestemming vragen, een andere bron voor de
      actuele prijs zoeken, of de app alleen voor eigen gebruik houden (private repo, geen
      publieke Pages). **Tot dit besluit de branch `pwa` niet naar `main`: die push start de
      dagelijkse verzamelaar.**
- [ ] **brandstof-zoeker.nl (N-ovate BV)** voor het terugvullen van een jaar historie: de data
      staat er (zie `plan.md` → Bronnenonderzoek), maar er zijn geen voorwaarden gepubliceerd en
      `robots.txt` weert AI-crawlers. Toestemming of een export vragen; zonder ja niet ophalen.

## Vóór livegang: bronnen verifiëren

- [ ] `npm run collect` één keer lokaal draaien tegen de echte ANWB en het dagbestand bekijken.
      Bekend uit de lokale sessie: het eindpunt werkt zonder sleutel, id's hebben de vorm
      `appitup_3553`, er is geen tijdstempel per prijs. Nog vastleggen: de eenheid van `value`, het
      aantal stations met een prijs, en of `src/core/anwb.ts` het copyright-veld en de rest van de
      echte vorm goed verwerkt.
- [ ] De drempels van het vangnet in `src/core/anwb.ts` ijken op het echte aantal (nu een gok:
      minstens 1000 stations met een prijs bij de eerste run; App-it-up noemt 3750 stations).
- [ ] Eén echt, ingekort ANWB-antwoord als fixture naast de verzonnen fixture zetten, alleen als de
      toestemming dat toelaat.
- [ ] Veldnamen en periodeformaat van CBS-tabel 80416ned controleren
      (`https://opendata.cbs.nl/ODataApi/odata/80416ned/TypedDataSet`); `src/core/cbs.ts` zoekt de
      kolommen op naam.

## Livegang

- [ ] De branch `pwa` naar `main` (review door de eigenaar); de push start de workflow.
- [ ] Eerste run bekijken: komt er een commit in `data/`, slaagt de deploy, staat de app op
      `https://abons.github.io/tankprijs/`? Mag de bot naar `main` pushen (Settings → Actions →
      General → Workflow permissions)?
- [ ] Op Android en iOS: openen, buurt kiezen, toevoegen aan het beginscherm, offline openen.
- [ ] Opentijd meten op een echte telefoon (de 44 ms is een desktop tegen localhost).
- [ ] Nagaan of de dagelijkse commit van de bot voorkomt dat GitHub de geplande workflow na
      60 dagen uitschakelt.

## Historie terugvullen (pas na toestemming, zie boven)

- [ ] Eenmalig script dat de stationspagina's van brandstof-zoeker.nl langzaam ophaalt,
      `window.graphSettings` inleest en stations koppelt op postcode, huisnummer en coördinaten
      binnen 100 m.
- [ ] Datacontract uitbreiden zodat teruggevulde punten als waarneming uit een andere bron
      herkenbaar zijn, en het gat van 24-08 t/m 28-10-2026 als gat getoond wordt.
- [ ] Optioneel: bordertanker.nl en pompwijzer.nl in een browser nalopen (tijdstempel per prijs),
      en een gratis sample bij xavvy aanvragen.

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
