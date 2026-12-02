import { addDays } from "./dates.js";
import { tileKey } from "./geo.js";
import {
  CBS_FUELS,
  FUELS,
  WINDOW_DAYS,
  type CbsFile,
  type DayFile,
  type Fuel,
  type Meta,
  type Milli,
  type Places,
  type Station,
  type Tile,
} from "./types.js";

/**
 * Van wat in de repo staat (`data/`) naar wat gepubliceerd wordt (`build/data/`, `contracts/data-v1.md`).
 * Puur: de bestanden lezen en schrijven doet `scripts/publish-data.mjs`.
 */

/** De dagen van het venster dat eindigt op [updated], oudste eerst. */
export function windowDates(updated: string, n: number = WINDOW_DAYS): string[] {
  const from = addDays(updated, -(n - 1));
  return Array.from({ length: n }, (_, k) => addDays(from, k));
}

/** Een prijs uit een bestand op schijf: alles wat geen positief geheel getal is, telt als "geen prijs". */
const milli = (v: unknown): Milli => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : 0);

/** `meta.json`. Een CBS-brandstof zonder één bekende dag in het venster ontbreekt in `nat`. */
export function buildMeta(updated: string, cbs: CbsFile, n: number = WINDOW_DAYS): Meta {
  const dates = windowDates(updated, n);
  const nat: Partial<Record<Fuel, Milli[]>> = {};
  CBS_FUELS.forEach((fuel, k) => {
    const series = dates.map((d) => milli(cbs[d]?.[k]));
    if (series.some((p) => p > 0)) nat[fuel] = series;
  });
  return { v: 1, updated, from: dates[0] ?? updated, n, nat };
}

/**
 * Alle kaartvakken, met als sleutel het pad onder `data/`: `"EURO95/260_17"`.
 * [days] hoeft niet compleet te zijn: een ontbrekende dag (de verzamelaar draaide niet) is een rij
 * nullen, net als een dagbestand dat korter is dan de stationslijst (stations van na die dag).
 * Een station zonder één prijs in het venster blijft weg, en een vak zonder stations bestaat niet.
 * De volgorde in een vak is die van de stationslijst, zodat dezelfde data dezelfde bytes geeft.
 */
export function buildTiles(
  stations: readonly Station[],
  days: Readonly<Record<string, DayFile | undefined>>,
  updated: string,
  n: number = WINDOW_DAYS,
): Map<string, Tile> {
  const dates = windowDates(updated, n);
  const from = dates[0] ?? updated;
  const tiles = new Map<string, Tile>();
  for (const fuel of FUELS) {
    const rows = dates.map((d) => days[d]?.[fuel]);
    if (rows.every((r) => r === undefined)) continue;
    stations.forEach((s, i) => {
      const p = rows.map((r) => milli(r?.[i]));
      if (!p.some((x) => x > 0)) return;
      const key = `${fuel}/${tileKey(s.lat, s.lon)}`;
      let tile = tiles.get(key);
      if (tile === undefined) tiles.set(key, (tile = { v: 1, from, n, s: [] }));
      tile.s.push({ id: s.id, n: s.n, a: s.a, c: s.c, lat: s.lat, lon: s.lon, p });
    });
  }
  return tiles;
}

/**
 * `places.json`: per plaatsnaam het gemiddelde van de coördinaten van zijn stations, op 3 decimalen
 * (±100 m, genoeg voor een buurt), gesorteerd op naam zoals een Nederlandse lezer verwacht.
 * ⚠️ De naam alleen is de sleutel: twee plaatsen met dezelfde naam (Hengelo in Gelderland en in
 * Overijssel) worden één punt ertussenin. Het contract heeft (nog) geen veld om ze te onderscheiden.
 */
export function buildPlaces(stations: readonly Station[]): Places {
  const sums = new Map<string, { lat: number; lon: number; k: number }>();
  for (const s of stations) {
    const name = s.c.trim();
    if (name === "") continue;
    const acc = sums.get(name) ?? { lat: 0, lon: 0, k: 0 };
    acc.lat += s.lat;
    acc.lon += s.lon;
    acc.k++;
    sums.set(name, acc);
  }
  const r3 = (x: number): number => Math.round(x * 1000) / 1000;
  return [...sums]
    .map(([name, a]): [string, number, number] => [name, r3(a.lat / a.k), r3(a.lon / a.k)])
    .sort((x, y) => x[0].localeCompare(y[0], "nl"));
}
