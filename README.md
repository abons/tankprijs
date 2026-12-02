# Tankprijs

Een kleine app die snel opent en voor de tankstations in je buurt twee dingen toont: de **huidige
prijs** van je brandstof en het **prijsverloop over een jaar**, als grafiek per station.

**Status: nog niet gebouwd.** Deze repo bevat nu alleen het plan. Er is nog geen app en geen live
pagina.

## Wat het wordt

- **Eerst een PWA**, zodat hij ook op iOS werkt. **Daarna een native Android-app** voor sneller
  openen, met een widget op het beginscherm.
- Eén scherm: een grafiek van het gekozen station (1 maand, 3 maanden of 1 jaar) en daaronder de
  stations in je buurt, goedkoopste bovenaan.
- Brandstofsoort (standaard Euro 95), straal en buurt zijn instellingen op je eigen toestel.
- Geen account, geen login, geen tracking, geen backend.

## Hoe de data werkt

- Een dagelijkse run op GitHub Actions haalt de actuele prijzen per station op bij de ANWB en
  bewaart één meting per dag in deze repo.
- Jaarhistorie per station is nergens op te halen. De grafiek begint dus leeg en groeit vanaf de
  eerste dag; tot die tijd toont hij het landelijke daggemiddelde van het CBS als referentielijn.
- De ANWB-bron is geen officiële open API en kan zonder aankondiging stoppen.

## Documenten

- [`plan.md`](plan.md): het volledige plan, met dataopzet, architectuur, risico's en wat nog
  geverifieerd moet worden.
- [`todo.md`](todo.md): alleen wat nog open is, in de volgorde waarin het opgepakt wordt.

## Werkwijze

- Niet-code-wijzigingen (docs, plan, todo) mogen direct naar `main`, eventueel met een korte review.
- Code gaat via een branch.
