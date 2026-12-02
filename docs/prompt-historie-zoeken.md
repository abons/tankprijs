# Prompt: prijshistorie per station zoeken met een echte browser

Voor een sessie met Claude in Chrome (of een andere agent met een gewone browser). De cloudsessie
van 2026-12-02 kon bijna geen site openen; wat zij vond staat in `plan.md` → *Bronnenonderzoek* en
is hieronder als startpunt verwerkt.

```text
Ik zoek een bron waarmee ik de PRIJSHISTORIE PER TANKSTATION in Nederland met terugwerkende
kracht kan vullen: liefst een jaar terug, per dag, minimaal voor Euro 95.

Context: ik bouw "Tankprijs" (github.com/abons/tankprijs), een app met per tankstation in de buurt
een grafiek van het prijsverloop over een jaar. Actuele prijzen haal ik dagelijks op bij een
niet-officieel ANWB-eindpunt
(https://api.anwb.nl/routing/points-of-interest/v3/all?type-filter=FUEL_STATION&bounding-box-filter=50.7,3.3,53.6,7.3).
Dat geeft geen historie en geen tijdstempel per prijs, dus de grafiek begint leeg. Stations
herken ik aan ANWB-id (vorm "appitup_2913"), naam, adres en coördinaten; een historiebron moet
daarop te koppelen zijn.

Een eerdere zoektocht zonder browser wees drie kandidaten aan, alleen uit zoekresultaten. Bevestig
of weerleg ze in deze volgorde:

1. brandstof-zoeker.nl. Stationspagina's zoals
   https://www.brandstof-zoeker.nl/station/tinq-groningen-bornholmstraat-10072/ zouden een
   prijsgrafiek van precies één jaar tonen, per brandstof. Open die pagina en een station in
   Utrecht en stel vast:
   - Staat de grafiek er, voor welke brandstoffen, en over welke periode?
   - Waar komt de grafiekdata vandaan: inline in de HTML, een JSON-verzoek, of een afbeelding?
     Bekijk de netwerkverzoeken en noteer de volledige URL, de parameters en de vorm van het
     antwoord.
   - Zijn het dagpunten of alleen prijswijzigingen? Tel de punten over het jaar.
   - Werkt GET https://www.brandstof-zoeker.nl/ajax/stations/?pageType=geo%2FpostalCode&type=euro95&latitude=52.0907&longitude=5.1214&radius=0.05
     en wat geeft het terug (ik verwacht naam, adres, postcode, coördinaten, prijs, datum en de
     slug van de stationspagina)?
   - Wat zeggen de gebruiksvoorwaarden en robots.txt over geautomatiseerd ophalen en hergebruik?
     Citeer de relevante zinnen.
2. bordertanker.nl, bijvoorbeeld https://bordertanker.nl/tankstation/tinq-bolsward : een lijst
   prijswijzigingen met datum en tijd per station. Hoe ver gaat die terug, is er een JSON-eindpunt,
   staan er coördinaten op de pagina, en wat zijn de voorwaarden?
3. pompwijzer.nl, bijvoorbeeld https://pompwijzer.nl/station/5386-tinq en https://pompwijzer.nl/about :
   een grafiek van 30 dagen en een API op api.pompwijzer.nl met een tijdstempel per prijs. Welk
   verzoek levert de historie van een station, en wat staat er over hergebruik?

Daarna, als er tijd over is:

4. Wayback Machine. Open deze en meld aantallen en datums:
   http://web.archive.org/cdx/search/cdx?url=brandstof-zoeker.nl/station/*&output=json&limit=200&collapse=urlkey
   http://web.archive.org/cdx/search/cdx?url=api.anwb.nl/routing/points-of-interest/*&output=json&limit=200
   http://web.archive.org/cdx/search/cdx?url=tankservice.app-it-up.com/*&output=json&limit=200&collapse=urlkey
5. Zoek ter plekke op Kaggle, Hugging Face datasets, Zenodo, data.4tu.nl en DANS op "tankstation",
   "brandstofprijzen" en "fuel prices Netherlands".
6. Andere sites met historie per station die je onderweg tegenkomt (zoek op "prijshistorie
   tankstation", "prijsverloop tankstation"), zoals tankstationprijzen.nl en tankslim.app.
7. De stand van het ACM-advies van 5 november 2026 over een meldplicht voor pompprijzen op acm.nl
   en rijksoverheid.nl: is er een wetsvoorstel, een tijdlijn of een geplande open API?

Regels:
- Alleen lezen. Log nergens in, maak geen accounts aan, vul geen formulieren in, koop niets en
  accepteer geen voorwaarden namens mij. Vraagt een site om inloggen of betalen, noteer dat en ga
  verder.
- Haal geen grote hoeveelheden data binnen: een paar proefverzoeken per site is genoeg om vast te
  stellen wat er is.
- Meld bij elk feit of je het zelf op de pagina of in het netwerkverzoek hebt gezien. Verzin geen
  bronnen, eindpunten of URL's. "Niets gevonden" is een geldige uitkomst, maar zeg er dan bij wat
  je precies hebt bekeken.

Rapporteer in het Nederlands:
1. Het antwoord in twee zinnen: is terugvullen per station haalbaar, en hoe zeker ben je.
2. De beste bronnen, gerangschikt: URL, eindpunt en vorm van het antwoord, dekking (stations,
   periode, frequentie, brandstoffen), koppelbaarheid aan ANWB-stations, en voorwaarden.
3. Afgevallen kandidaten met de reden, elk in één regel.
4. Wat je niet kon openen of waar een inlog voor stond.
5. Je aanbeveling.
```
