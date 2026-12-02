import type { AnwbStation } from "./anwb.js";
import { FUELS, type DayFile, type Station } from "./types.js";

/**
 * De stationslijst in `data/stations.json` en het dagbestand dat erop uitgelijnd is.
 *
 * De positie in de lijst is de index van het station in elk dagbestand dat ooit gecommit is. Een
 * verwijderd of verschoven station zou dus de hele historie van alle stations erna aan het verkeerde
 * station hangen. Daarom: alleen achteraan toevoegen. Naam, adres en plaats mogen op hun plek
 * bijgewerkt worden (een station dat van merk wisselt, blijft hetzelfde station); de coördinaten niet,
 * want het plan noemt alleen naam en adres, en een verschoven punt is eerder een fout dan een verhuizing.
 */

export interface MergeResult {
  stations: Station[];
  added: number;
  /** Bestaande stations waarvan naam, adres of plaats veranderde. */
  updated: number;
}

export function mergeStations(known: readonly Station[], found: readonly Station[]): MergeResult {
  const stations = known.map((s) => ({ ...s }));
  const index = new Map(stations.map((s, i) => [s.id, i]));
  let added = 0;
  let updated = 0;
  for (const f of found) {
    const i = index.get(f.id);
    const s = i === undefined ? undefined : stations[i];
    if (s === undefined) {
      index.set(f.id, stations.length);
      stations.push({ id: f.id, n: f.n, a: f.a, c: f.c, lat: f.lat, lon: f.lon });
      added++;
    } else {
      // Een leeg veld in het antwoord wist geen bekende waarde: liever oud dan niets.
      const n = f.n || s.n;
      const a = f.a || s.a;
      const c = f.c || s.c;
      if (n !== s.n || a !== s.a || c !== s.c) {
        Object.assign(s, { n, a, c });
        updated++;
      }
    }
  }
  return { stations, added, updated };
}

/**
 * Het dagbestand: per brandstof een array zo lang als de lijst, 0 voor een station zonder prijs
 * vandaag. Een brandstof die bij geen enkel station voorkomt, ontbreekt.
 * Verwacht dat elk station in [found] al in [stations] staat (eerst `mergeStations`).
 */
export function makeDayFile(stations: readonly Station[], found: readonly AnwbStation[]): DayFile {
  const index = new Map(stations.map((s, i) => [s.id, i]));
  const day: DayFile = {};
  for (const f of found) {
    const i = index.get(f.id);
    if (i === undefined) continue;
    for (const fuel of FUELS) {
      const price = f.prices[fuel];
      if (price === undefined || price <= 0) continue;
      const row = (day[fuel] ??= new Array<number>(stations.length).fill(0));
      row[i] = price;
    }
  }
  // Vaste volgorde van de sleutels, zodat twee runs op dezelfde dag dezelfde bytes geven.
  const ordered: DayFile = {};
  for (const fuel of FUELS) if (day[fuel] !== undefined) ordered[fuel] = day[fuel];
  return ordered;
}
