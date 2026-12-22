import { FUELS, type Fuel, type Milli, type Station } from "./types.js";

/**
 * Het antwoord van het ANWB-eindpunt voor tankstations inlezen.
 *
 * ⚠️ De vorm komt uit de broncode van Pumperly (`src/scrapers/netherlands.ts`), niet uit een eigen
 * meting: de cloudsessie kon `api.anwb.nl` niet bereiken. Daarom wordt hier niets vertrouwd. Een
 * ontbrekend veld kost één station of één prijs, nooit de hele run, en alles wat wegvalt wordt
 * geteld — zodat de verzamelaar aan de tellingen kan zien of het antwoord nog lijkt op wat we
 * verwachten (`plausible`), in plaats van stil een dag vol nullen te committen.
 */

/** Nederland, ruim: de bounding box van het verzoek. */
export const NL_BOX = { south: 50.7, west: 3.3, north: 53.6, east: 7.3 } as const;

/**
 * Een prijs per liter (of kg, CNG) buiten dit bereik is geen prijs maar een fout of een andere eenheid.
 * Ruim gekozen: LPG en CNG zitten rond € 1, Euro 98 rond € 2,30. Komt `value` ooit in centen
 * (`213.9`), dan valt alles hierbuiten en ziet `plausible` een antwoord zonder prijzen.
 */
export const MIN_MILLI = 300;
export const MAX_MILLI = 5000;

/** Een station zoals de ANWB het vandaag meldt: de vaste gegevens plus de prijzen van nu. */
export interface AnwbStation extends Station {
  prices: Partial<Record<Fuel, Milli>>;
}

export interface AnwbCounts {
  /** Regels in `value`. */
  rows: number;
  /** Bruikbare Nederlandse stations (ook zonder prijs). */
  stations: number;
  /** Daarvan met minstens één geldige prijs. */
  withPrice: number;
  /** Geldige prijzen in totaal. */
  prices: number;
  /** Prijzen die wegvielen: buiten het bereik, geen getal, geen euro, of een onbekende brandstof. */
  skippedPrices: number;
  /** Stations buiten Nederland (landcode of coördinaten). */
  foreign: number;
  /** Regels zonder bruikbaar id of coördinaten, of met een id dat al voorkwam. */
  invalid: number;
}

export interface AnwbResult {
  stations: AnwbStation[];
  counts: AnwbCounts;
}

const isFuel = (s: unknown): s is Fuel => typeof s === "string" && (FUELS as readonly string[]).includes(s);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const obj = (v: unknown): Record<string, unknown> | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
/** Vijf decimalen is ±1 m; meer maakt `stations.json` alleen langer. */
const round5 = (x: number): number => Math.round(x * 1e5) / 1e5;

export const inNl = (lat: number, lon: number): boolean =>
  lat >= NL_BOX.south && lat <= NL_BOX.north && lon >= NL_BOX.west && lon <= NL_BOX.east;

/** Het hele antwoord. Gooit nooit; een onbruikbaar antwoord geeft nul stations, en dat ziet `plausible`. */
export function parseAnwb(json: unknown): AnwbResult {
  const counts: AnwbCounts = { rows: 0, stations: 0, withPrice: 0, prices: 0, skippedPrices: 0, foreign: 0, invalid: 0 };
  const stations: AnwbStation[] = [];
  const list = obj(json)?.["value"];
  if (!Array.isArray(list)) return { stations, counts };
  const seen = new Set<string>();

  for (const row of list) {
    counts.rows++;
    const r = obj(row);
    const id = typeof r?.["id"] === "number" ? String(r["id"]) : str(r?.["id"]);
    const coords = obj(r?.["coordinates"]);
    const lat = num(coords?.["latitude"]);
    const lon = num(coords?.["longitude"]);
    if (r === null || id === "" || lat === null || lon === null || seen.has(id)) {
      counts.invalid++;
      continue;
    }
    const address = obj(r["address"]);
    // Alleen als het veld er is: zonder adres beslissen de coördinaten.
    const iso3 = str(address?.["iso3CountryCode"]);
    if ((iso3 !== "" && iso3.toUpperCase() !== "NLD") || !inNl(lat, lon)) {
      counts.foreign++;
      continue;
    }
    seen.add(id);

    const prices: Partial<Record<Fuel, Milli>> = {};
    const rawPrices = r["prices"];
    for (const p of Array.isArray(rawPrices) ? rawPrices : []) {
      const q = obj(p);
      const fuel = q?.["fuelType"];
      const value = num(q?.["value"]);
      const currency = str(q?.["currency"]);
      const milli = value === null ? 0 : Math.round(value * 1000);
      if (!isFuel(fuel) || (currency !== "" && currency.toUpperCase() !== "EUR") || milli < MIN_MILLI || milli > MAX_MILLI) {
        counts.skippedPrices++;
        continue;
      }
      if (prices[fuel] === undefined) counts.prices++;
      prices[fuel] = milli;
    }

    const hasPrice = Object.keys(prices).length > 0;
    counts.stations++;
    if (hasPrice) counts.withPrice++;
    stations.push({
      id,
      n: str(r["title"]),
      a: str(address?.["streetAddress"]),
      c: str(address?.["city"]),
      lat: round5(lat),
      lon: round5(lon),
      prices,
    });
  }
  return { stations, counts };
}

/** Bij een lege stationslijst moet de eerste run minstens zoveel stations met een prijs opleveren. */
export const MIN_FIRST_RUN = 1000;

/**
 * Lijkt dit antwoord op een echte dag? `null` als ja, anders de reden (in het Nederlands, voor het log).
 * De maat is het aantal stations *met een prijs*: een ANWB die wel stations maar geen prijzen meer
 * geeft (of prijzen in een andere eenheid) zou anders een dag vol nullen opleveren.
 */
export function implausible(counts: AnwbCounts, knownStations: number, unknownStations = 0): string | null {
  // Nieuwe id's voor bestaande stations zouden de alleen-aanvullen-lijst verdubbelen.
  if (knownStations > 0 && unknownStations > counts.stations / 2) {
    return `${unknownStations} van de ${counts.stations} stations hebben een onbekend id (zijn de id's gewisseld?)`;
  }
  if (knownStations === 0 && counts.withPrice < MIN_FIRST_RUN) {
    return `maar ${counts.withPrice} stations met een prijs bij een lege stationslijst (minimaal ${MIN_FIRST_RUN})`;
  }
  if (counts.withPrice < knownStations / 2) {
    return `maar ${counts.withPrice} stations met een prijs, minder dan de helft van de ${knownStations} bekende`;
  }
  return null;
}
