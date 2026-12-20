# Todo

Alleen wat nog open is. De keuzes staan in `design.md`, de achtergrond in `plan.md`. De PWA is
gebouwd en met demodata gecontroleerd; de Android-kant heeft een eigen lijst in `android/todo.md`.

## Toestemming voor de bronnen (de eigenaar regelt dit zelf)

- [ ] **ANWB**: schriftelijke toestemming vragen. Het antwoord bevat een copyright-veld dat
      kopiëren, herpubliceren en verspreiden zonder die toestemming verbiedt. De verzamelaar draait
      intussen op verzoek van de eigenaar.
- [ ] **brandstof-zoeker.nl (N-ovate BV)**: toestemming of een export vragen voor het terugvullen
      van een jaar historie. `robots.txt` weert AI-crawlers; er zijn geen voorwaarden gepubliceerd.

## Prijs klopt niet met de pomp (2026-12-20)

- [ ] **Pompmeting afwachten (eigenaar)**: Tango Spijkenisse (Borgtweg 101, `appitup_7284`) toonde op
      2026-12-18 15:42 Euro 95 = 2,009; de app had 1,789 (dagbestand 17-12), de ANWB gaf op 12-19
      1,829. Als de eigenaar bij een pomp staat: prijs plus tijd van 2-3 stations doorgeven, dan
      naast de ANWB leggen op hetzelfde moment.
- [ ] De ANWB-bron is sinds 12-12 onbetrouwbaar: 1700-2400 stations per dag >0,15 verschil, Euro 95
      en diesel lopen uiteen (Berkman diesel 2,119 > Euro 95 1,879; Tamoil Euro 98 < Euro 95), geen
      dubbele prijzen per brandstof, geen tijdstempel per prijs. Dus geen parserfout. Opties:
      eerlijk labelen in de app ("ANWB-melding, kan afwijken"); stations met onmogelijke
      combinaties markeren; andere bron (Tango-eigen `/api/poi/locations` is een POST met
      onbekende velden, niet gedocumenteerd: eerst toestemming).
- [ ] Meetdatum/-tijd tonen in de app (`measuredAt` in het dagbestand of een apart metabestand: nieuw
      contractversienummer). GitHub-runs starten 4-17 uur na de cron (12-18: 16:28 UTC), dus de
      "dagmeting" ligt op wisselende tijden.
- [ ] Twee runs op één dag overschrijven elkaar (4, 8, 16 dec): laatste wint. Zie ook de zwakke
      plekken hieronder.

## Bronnen (gecontroleerd op 2026-12-02, zie `plan.md` → Proef)

- [ ] Eén keer nagaan of ANWB-id's over dagen gelijk blijven (twee dagbestanden naast elkaar leggen).
- [ ] De ANWB liep bij twee van de drie vergeleken stations een prijswijziging achter op
      brandstof-zoeker. Na een paar weken bekijken hoe vaak de dagmeting een dag naijlt.

## Livegang

- [ ] De live pagina zelf openen: de cloudsessie zag de deploy slagen (2026-12-02, met 3882
      stations en 593 kaartvakken) maar kon `abons.github.io` niet bereiken.
- [ ] De eerste geplande run (10:37 UTC) bekijken: komt er een tweede dagbestand en een deploy?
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
