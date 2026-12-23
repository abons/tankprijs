# Datacontract v1

De bouwstap publiceert de data op GitHub Pages onder `https://abons.github.io/tankprijs/data/`.
De PWA en de native Android-app lezen precies deze bestanden. De typen staan in
`src/core/types.ts`; dit bestand is de beschrijving in gewone taal. Een wijziging die een bestaande
lezer breekt, krijgt een nieuw versienummer (`v`) en een nieuw pad.

## Afspraken

- **Prijs**: geheel getal in duizendsten van een euro per eenheid (`2139` = € 2,139). `0` = geen
  prijs bekend.
- **Datum**: `jjjj-mm-dd`, de kalenderdag in `Europe/Amsterdam`.
- **Venster**: `n` opeenvolgende dagen vanaf `from`; index `0` is `from`, index `n-1` is de dag van
  de laatste verzameling. `n` is normaal 366.
- **Brandstofcodes**: `EURO95`, `EURO98`, `DIESEL`, `DIESEL_SPECIAL`, `AUTOGAS`, `CNG`.
- **Kaartvak**: `ty = floor(lat / 0.2)`, `tx = floor(lon / 0.3)`. Utrecht (52.09, 5.12) ligt in
  vak `260_17`.

## Bestanden

### `data/meta.json`

Het eerste en kleinste verzoek. Een lezer haalt de vakken alleen opnieuw op als `updated` nieuwer
is dan wat hij bewaard heeft (of, als hij wil, bij een latere `measuredAt`).

```json
{
  "v": 1,
  "updated": "2026-12-02",
  "from": "2025-12-02",
  "n": 366,
  "nat": { "EURO95": [2101, 2103, 0, "…"], "DIESEL": ["…"], "AUTOGAS": ["…"] }
}
```

- `nat`: landelijk daggemiddelde van het CBS, lengte `n`. Alleen voor `EURO95`, `DIESEL` en
  `AUTOGAS`; een brandstof zonder reeks ontbreekt. Het CBS loopt achter, dus de laatste dagen zijn `0`.
- `measuredAt` (optioneel): wanneer de prijzen van `updated` zijn opgehaald, ISO 8601 in UTC
  (`2026-12-21T19:56:44Z`). Elk vak van dezelfde publicatie draagt dezelfde waarde; verschilt die, dan
  is het vak van een andere meting van die dag.
- `demo` (optioneel, `true`): de data is verzonnen. Een lezer moet dat zichtbaar maken.

### `data/<FUEL>/<ty>_<tx>.json`

De stations in één kaartvak die in het venster minstens één prijs voor die brandstof hebben.
Een vak zonder zulke stations bestaat niet: een 404 betekent "leeg".

```json
{
  "v": 1,
  "from": "2025-12-02",
  "n": 366,
  "s": [
    { "id": "abc", "n": "Tango Utrecht", "a": "Voorbeeldweg 1", "c": "Utrecht",
      "lat": 52.0907, "lon": 5.1214, "p": [0, 0, 2099, 2089, "…"] }
  ]
}
```

- `p` heeft lengte `n` en is uitgelijnd op het venster.
- `from` en `n` zijn gelijk aan die in `meta.json` van dezelfde publicatie.

### `data/places.json`

Plaatsnaam met middelpunt, afgeleid van de plaatsen van de stations, gesorteerd op naam. Alleen
nodig als de gebruiker een buurt kiest.

```json
[["Amersfoort", 52.156, 5.387], ["Utrecht", 52.091, 5.122]]
```

## Voor een lezer

- **Stations binnen een straal**: bepaal de vakken die de omhullende rechthoek van de cirkel raken,
  haal die op, en filter op afstand (haversine, aardstraal 6371,0088 km). De rechthoek is
  `dLat = straal / 111.195` en `dLon = dLat / max(0.01, cos(lat))`; de vakken lopen van
  `floor((lat − dLat) / 0.2)` t/m `floor((lat + dLat) / 0.2)` en net zo voor de lengte, gesorteerd
  eerst op `ty`, dan op `tx`. De referentie is `src/core/geo.ts`.
- **Dubbele stations** uit overlappende verzoeken: het eerst gelezen exemplaar wint.
- **Huidige prijs**: de laatste waarde ongelijk aan `0` in de laatste 3 dagen van `p`; anders is er
  geen actuele prijs. Dat is gerekend vanaf `updated`, niet vanaf vandaag: valt de verzamelaar stil,
  dan ziet een lezer dat alleen aan de datum, en hoort hij die te tonen.
- **Lijn**: teken een lijn door de bekende punten en onderbreek hem als er tussen twee metingen
  meer dan 7 dagen zonder prijs liggen. Een losse meting blijft zichtbaar als punt.
- **Periodes**: 1M = 30, 3M = 90, 1J = 365 dagen, eindigend op de laatste dag van het venster.
- **Wanneer opnieuw ophalen**: als `updated` nieuwer is dan wat bewaard is, of als buurt, straal of
  brandstof veranderd zijn. Een tweede verzameling op dezelfde dag (handmatige start) verandert alleen
  `measuredAt`; de PWA haalt dan opnieuw op, de Android-app nog niet. Ga nooit terug in de tijd: een oudere `meta.json` (uit een cache)
  vervangt geen nieuwere bewaarde stand.
- **Lijn uit op datum, niet op index**: Pages bewaart bestanden tot 10 minuten, dus een nieuwe
  `meta.json` kan naast een vak van de vorige publicatie staan. Gebruik `from` van het vak zelf.
- **Ongeldige waarden**: een prijs die negatief of geen geheel getal is, telt als `0`; een station
  of landelijke reeks waarvan de lengte niet klopt met `n`, wordt overgeslagen.
- **Plaatsnamen** in `places.json` zijn niet uniek te maken op naam alleen: bij dubbele namen staat
  de dichtstbijzijnde andere plaats erbij, bijvoorbeeld `Hengelo (bij Borne)`. Schrijfwijzen die alleen
  in hoofdletters verschillen, zijn één plaats.
- Een **404 op een vak** is geen fout maar een leeg vak.
