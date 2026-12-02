# Todo

Alleen wat nog open is. De keuzes staan in `design.md`, de achtergrond in `plan.md`. De PWA is
gebouwd en met demodata gecontroleerd; de Android-kant heeft een eigen lijst in `android/todo.md`.

## Toestemming voor de bronnen (de eigenaar regelt dit zelf)

- [ ] **ANWB**: schriftelijke toestemming vragen. Het antwoord bevat een copyright-veld dat
      kopiëren, herpubliceren en verspreiden zonder die toestemming verbiedt. De verzamelaar draait
      intussen op verzoek van de eigenaar.
- [ ] **brandstof-zoeker.nl (N-ovate BV)**: toestemming of een export vragen voor het terugvullen
      van een jaar historie. `robots.txt` weert AI-crawlers; er zijn geen voorwaarden gepubliceerd.

## Bronnen (gecontroleerd op 2026-12-02, zie `plan.md` → Proef)

- [ ] Eén keer nagaan of ANWB-id's over dagen gelijk blijven (twee dagbestanden naast elkaar leggen).
- [ ] De ANWB liep bij twee van de drie vergeleken stations een prijswijziging achter op
      brandstof-zoeker. Na een paar weken bekijken hoe vaak de dagmeting een dag naijlt.

## Livegang

- [ ] De branch `pwa` naar `main` zetten (de cloudsessie mocht dat niet zelf); de push start de
      deploy. Daarna de workflow `pages` één keer met de hand starten (Actions → pages → Run
      workflow) voor de eerste meting, anders komt die pas om 10:37 UTC.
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

- [ ] Uit de review (2026-12-02): een push naar `main` terwijl de dagelijkse run loopt, kan daarna
      een publicatie zonder de meting van die dag deployen (de historie blijft heel; de volgende
      run herstelt het). En een tweede wachtende run vervangt een eerdere wachtende run.
- [ ] Uit de review: het vangnet laat een antwoord met net meer dan de helft van de stations door,
      en een tweede run op dezelfde dag kan daarmee een volledige meting overschrijven. Overwegen:
      een dagbestand alleen vervangen door een voller antwoord.
- [ ] Uit de review: bij een volledige wissel van ANWB-id's verdubbelt de stationslijst op dag één
      en blokkeert het vangnet daarna elke run.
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
