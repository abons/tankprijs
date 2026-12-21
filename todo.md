# Todo

Alleen wat nog open is. De keuzes staan in `design.md`, de achtergrond in `plan.md`. De PWA is
gebouwd en met demodata gecontroleerd; de Android-kant heeft een eigen lijst in `android/todo.md`.

## Hier begint de volgende sessie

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
- [ ] Plaatsnamen met wisselende hoofdletters in de bron staan dubbel in de live `places.json`
      (gezien 2026-12-21: "Wijk bij Duurstede" en "Wijk Bij Duurstede").

## Openstaand

## Bronnen (gecontroleerd op 2026-12-02, zie `plan.md` → Proef)

- [ ] De ANWB liep bij twee van de drie vergeleken stations een prijswijziging achter op
      brandstof-zoeker. Na een paar weken bekijken hoe vaak de dagmeting een dag naijlt.

## Livegang

- [ ] Op Android en iOS: openen, buurt kiezen, toevoegen aan het beginscherm, offline openen.
- [ ] Opentijd meten op een echte telefoon (de 44 ms is een desktop tegen localhost).
- [ ] Nagaan of de dagelijkse commit van de bot voorkomt dat GitHub de geplande workflow na
      60 dagen uitschakelt.

## Historie terugvullen (alleen als de eigenaar erom vraagt; er wordt geen toestemming gevraagd)

- [ ] Eenmalig script dat de stationspagina's van brandstof-zoeker.nl langzaam ophaalt,
      `window.graphSettings` inleest en stations koppelt op postcode, huisnummer en coördinaten
      binnen 100 m.
- [ ] Datacontract uitbreiden zodat teruggevulde punten als waarneming uit een andere bron
      herkenbaar zijn, en het gat van 24-08 t/m 28-10-2026 als gat getoond wordt.

## Bekende zwakke plekken

- [ ] Uit de review: het vangnet laat een antwoord met net meer dan de helft van de stations door,
      en een tweede run op dezelfde dag kan daarmee een volledige meting overschrijven. Overwegen:
      een dagbestand alleen vervangen door een voller antwoord. Twee runs op één dag kwamen al voor
      (4, 8 en 16 dec): de laatste wint.
- [ ] Uit de review: bij een volledige wissel van ANWB-id's verdubbelt de stationslijst op dag één
      en blokkeert het vangnet daarna elke run.
- [ ] De testvectoren voor `tilesAround` vangen een verkeerde constante niet (met 100 in plaats
      van 111,195 km per graad slagen ze nog). Een vector toevoegen op een vakgrens.
- [ ] Het automatisch opnieuw proberen bij het `online`-event werkte in twee testruns niet; de knop
      "Opnieuw proberen" wel. Uitzoeken op een echt toestel.
- [ ] `places.json` komt bij het allereerste bezoek niet in de service-worker-cache.

## Fase 2 — native Android

- [ ] Zie `android/todo.md`. Eerste punt daar: er is nog nooit een `gradlew` gedraaid.
