# Tankprijs

Een kleine app die snel opent en voor de tankstations in je buurt twee dingen toont: de **huidige
prijs** van je brandstof en het **prijsverloop over een jaar**, als grafiek per station.

**Status (2026-12-02):** de PWA is gebouwd en de bronnen zijn vanaf GitHub gecontroleerd, maar de
app is nog **niet live**: dat gebeurt zodra de branch `pwa` op `main` staat. Daarna staat hij op
https://abons.github.io/tankprijs/ en groeit de historie per station vanaf die dag. De Android-app staat als voorwerk in
`android/` en is nog niet gebouwd. Wat open staat, staat in [`todo.md`](todo.md).

## Wat het is

- **PWA** (ook voor iOS): één scherm met een grafiek van het gekozen station (1 maand, 3 maanden of
  1 jaar) en daaronder de stations in je buurt, goedkoopste bovenaan.
- **Native Android-app** (fase 2, `android/`): hetzelfde scherm, sneller open, met een widget.
- Brandstofsoort (standaard Euro 95), straal en buurt zijn instellingen op je eigen toestel.
- Geen account, geen login, geen tracking, geen backend, geen runtime-dependencies.

## Hoe de data werkt

- Een dagelijkse run op GitHub Actions (10:37 UTC, rond het middaguur) haalt de actuele prijzen per
  station op bij de ANWB en bewaart één meting per dag in `data/`.
- De bouwstap maakt daar per kaartvak en brandstof een bestand van met het laatste jaar. Die vorm
  is een contract tussen bouwstap, PWA en Android-app: [`contracts/data-v1.md`](contracts/data-v1.md).
- De historie groeit vanaf de eerste dag; tot die tijd toont de grafiek het landelijke
  daggemiddelde van het CBS als referentielijn.
- De ANWB-bron is geen officiële open API: het antwoord verbiedt herpubliceren zonder schriftelijke
  toestemming. Die vraagt de eigenaar zelf aan.

## Bouwen

Node 22.

```bash
npm ci
```

```bash
npm test
```

```bash
npm run demo
```

`npm run demo` bouwt de app met **verzonnen** prijzen in `build/` (de app toont dan een balk
"DEMO"); serveer die map met een statische server om het scherm te bekijken. `npm run build` bouwt
met de echte `data/` en geeft een lege publicatie zolang er niets verzameld is. `npm run collect`
draait de verzamelaar.

## Documenten

- [`CLAUDE.md`](CLAUDE.md): de staande regels voor wie aan de code werkt.
- [`design.md`](design.md): de keuzes en waarom.
- [`todo.md`](todo.md): alleen wat nog open is.
- [`plan.md`](plan.md): het oorspronkelijke plan, met het bronnenonderzoek en de risico's.
- [`android/README.md`](android/README.md) en [`android/todo.md`](android/todo.md): de Android-kant.

## Werkwijze

- Niet-code-wijzigingen (docs, plan, todo) mogen direct naar `main`, eventueel met een korte review.
- Code gaat via een branch.
