import { addDays } from "./dates.js";
import { distanceKm, tileKey } from "./geo.js";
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
export function buildMeta(updated: string, cbs: CbsFile, n: number = WINDOW_DAYS, measuredAt?: string): Meta {
  const dates = windowDates(updated, n);
  const nat: Partial<Record<Fuel, Milli[]>> = {};
  CBS_FUELS.forEach((fuel, k) => {
    const series = dates.map((d) => milli(cbs[d]?.[k]));
    if (series.some((p) => p > 0)) nat[fuel] = series;
  });
  return { v: 1, updated, ...(measuredAt === undefined ? {} : { measuredAt }), from: dates[0] ?? updated, n, nat };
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
  measuredAt?: string,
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
      if (tile === undefined) tiles.set(key, (tile = { v: 1, from, n, ...(measuredAt === undefined ? {} : { measuredAt }), s: [] }));
      tile.s.push({ id: s.id, n: s.n, a: s.a, c: s.c, lat: s.lat, lon: s.lon, p });
    });
  }
  return tiles;
}

/** Stations met dezelfde plaatsnaam die verder dan dit uit elkaar liggen, zijn twee plaatsen. */
const SAME_PLACE_KM = 15;

/**
 * `places.json`: per plaats het gemiddelde van de coördinaten van zijn stations, op 3 decimalen
 * (±100 m, genoeg voor een buurt), gesorteerd op naam zoals een Nederlandse lezer verwacht.
 *
 * De naam alleen is geen sleutel: Nederland heeft dubbele plaatsnamen (Hengelo in Gelderland en in
 * Overijssel), en één gemiddelde zou een punt ertussenin geven waar niemand woont. Stations met
 * dezelfde naam worden daarom op afstand gegroepeerd; zijn er meer groepen, dan krijgt elke de
 * dichtstbijzijnde andere plaats erbij: "Hengelo (bij Borne)". De vorm van het contract blijft
 * `[naam, lat, lon]`.
 */
export function buildPlaces(stations: readonly Station[]): Places {
  interface Cluster { name: string; lat0: number; lon0: number; lat: number; lon: number; k: number }
  const byName = new Map<string, Cluster[]>();
  // De bron schrijft dezelfde plaats niet altijd met dezelfde hoofdletters ("Wijk Bij Duurstede"):
  // groeperen zonder hoofdletters, tonen in de meest voorkomende schrijfwijze.
  const key = (name: string): string => name.toLocaleLowerCase("nl");
  const spellings = new Map<string, Map<string, number>>();
  for (const s of stations) {
    const name = s.c.trim();
    if (name === "") continue;
    const seen = spellings.get(key(name)) ?? new Map<string, number>();
    spellings.set(key(name), seen.set(name, (seen.get(name) ?? 0) + 1));
    const clusters = byName.get(key(name)) ?? [];
    byName.set(key(name), clusters);
    const hit = clusters.find((c) => distanceKm(c.lat0, c.lon0, s.lat, s.lon) <= SAME_PLACE_KM);
    if (hit !== undefined) {
      hit.lat += s.lat;
      hit.lon += s.lon;
      hit.k++;
    } else {
      clusters.push({ name, lat0: s.lat, lon0: s.lon, lat: s.lat, lon: s.lon, k: 1 });
    }
  }
  // Bij gelijke stand wint de schrijfwijze met de minste hoofdletters.
  const capitals = (name: string): number => name.length - name.replace(/\p{Lu}/gu, "").length;
  const spelled = (k: string): string =>
    [...(spellings.get(k) ?? [])].sort((x, y) => y[1] - x[1] || capitals(x[0]) - capitals(y[0]))[0]?.[0] ?? k;
  const all = [...byName].flatMap(([k, clusters]) =>
    clusters.map((c) => ({ name: spelled(k), lat: c.lat / c.k, lon: c.lon / c.k })),
  );
  const r3 = (x: number): number => Math.round(x * 1000) / 1000;
  return all
    .map((c): [string, number, number] => {
      let label = c.name;
      if ((byName.get(key(c.name))?.length ?? 1) > 1) {
        let near: string | null = null;
        let best = Infinity;
        for (const o of all) {
          if (o.name === c.name) continue;
          const d = distanceKm(c.lat, c.lon, o.lat, o.lon);
          if (d < best) {
            best = d;
            near = o.name;
          }
        }
        if (near !== null) label = `${c.name} (bij ${near})`;
      }
      return [label, r3(c.lat), r3(c.lon)];
    })
    .sort((x, y) => x[0].localeCompare(y[0], "nl") || x[1] - y[1]);
}
