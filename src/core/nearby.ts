import { dayDiff } from "./dates.js";
import { distanceKm } from "./geo.js";
import { currentPrice } from "./price.js";
import type { Meta, Milli, Places, Tile, TileStation } from "./types.js";

/**
 * Van opgehaalde kaartvakken naar de lijst op het scherm, en van een getypte naam naar een plaats.
 * Puur: het ophalen zelf gebeurt in `main.ts`.
 */

/** Een station in de lijst: de gegevens uit het vak plus wat het scherm ervan toont. */
export interface Near extends TileStation {
  km: number;
  /** De huidige prijs, of 0 als er in de laatste dagen geen meting is. */
  price: Milli;
}

/**
 * Een reeks op het venster (`from`, `n`) leggen. Normaal is dat een kopie: een vak heeft hetzelfde
 * venster als `meta.json`. Maar vlak na een publicatie kan een lezer nieuwe meta naast een oud vak
 * krijgen (of andersom), en dan staat elke prijs een dag verschoven als je op index vertrouwt.
 * Daarom op datum: wat buiten het venster valt vervalt, wat ontbreekt is 0.
 */
export function alignSeries(p: readonly Milli[], tileFrom: string, from: string, n: number): Milli[] {
  const shift = dayDiff(from, tileFrom);
  const out = new Array<Milli>(n).fill(0);
  if (!Number.isFinite(shift)) return out;
  for (let i = 0; i < p.length; i++) {
    const j = i + shift;
    const v = p[i];
    if (j >= 0 && j < n && typeof v === "number" && v > 0) out[j] = v;
  }
  return out;
}

/** Goedkoopste eerst; zonder actuele prijs onderaan. Bij gelijke prijs de dichtstbijzijnde eerst. */
export function byPrice(a: Near, b: Near): number {
  if ((a.price > 0) !== (b.price > 0)) return a.price > 0 ? -1 : 1;
  return a.price - b.price || a.km - b.km || a.n.localeCompare(b.n) || (a.id < b.id ? -1 : 1);
}

/** Een station met afstand tot [lat],[lon] en zijn huidige prijs. */
export const withDistance = (s: TileStation, lat: number, lon: number): Near => ({
  ...s,
  km: distanceKm(lat, lon, s.lat, s.lon),
  price: currentPrice(s.p),
});

/**
 * De stations binnen [radiusKm] van het punt, gesorteerd voor de lijst. De vakken overlappen de
 * cirkel ruim en kunnen elkaar overlappen als een station bij een herindeling in twee vakken staat:
 * een id komt één keer in de lijst. Elke reeks komt uitgelijnd op het venster terug.
 */
export function nearby(tiles: readonly Tile[], lat: number, lon: number, radiusKm: number, from: string, n: number): Near[] {
  const seen = new Set<string>();
  const out: Near[] = [];
  for (const tile of tiles) {
    for (const s of tile.s) {
      if (seen.has(s.id)) continue;
      const km = distanceKm(lat, lon, s.lat, s.lon);
      if (!(km <= radiusKm)) continue;
      seen.add(s.id);
      const p = alignSeries(s.p, tile.from, from, n);
      out.push({ id: s.id, n: s.n, a: s.a, c: s.c, lat: s.lat, lon: s.lon, p, km, price: currentPrice(p) });
    }
  }
  return out.sort(byPrice);
}

/**
 * De plaats van het dichtstbijzijnde station met een plaatsnaam: zo heet de buurt na "Gebruik mijn
 * locatie". Kijkt naar alle stations in de vakken, niet alleen die binnen de straal, zodat ook een
 * plek zonder station vlakbij een naam krijgt. `null` als er niets te kiezen valt.
 */
export function nearestCity(tiles: readonly Tile[], lat: number, lon: number): string | null {
  let best: string | null = null;
  let bestKm = Infinity;
  for (const tile of tiles) {
    for (const s of tile.s) {
      if (s.c === "") continue;
      const km = distanceKm(lat, lon, s.lat, s.lon);
      if (km < bestKm) {
        bestKm = km;
        best = s.c;
      }
    }
  }
  return best;
}

/** Kleine letters en zonder accenten of leestekens: "'s-Hertogenbosch" vind je met "s hertogenbosch" en "Súdwest" met "sudwest". */
export const fold = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Plaatsen die bij de getypte tekst passen: eerst wie ermee begint, dan wie hem ergens bevat, elk in
 * de volgorde van het bestand (op naam). Hoofdletters en accenten tellen niet. Leeg bij lege invoer:
 * een lijst van alle plaatsen is geen hulp.
 */
export function searchPlaces(places: Places, query: string, limit = 6): Places {
  const q = fold(query);
  if (q === "") return [];
  const starts: Places = [];
  const contains: Places = [];
  for (const place of places) {
    const name = fold(place[0]);
    if (name.startsWith(q)) starts.push(place);
    else if (name.includes(q)) contains.push(place);
    if (starts.length >= limit) break;
  }
  return [...starts, ...contains].slice(0, limit);
}

/** `Places` uit het net: alleen regels van de vorm `[naam, lat, lon]` blijven over. */
export function parsePlaces(v: unknown): Places {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (r): r is [string, number, number] =>
      Array.isArray(r) && typeof r[0] === "string" && r[0] !== "" && typeof r[1] === "number" && typeof r[2] === "number",
  );
}

/** Een vak uit het net, of `null` als het de vorm niet heeft. Stations zonder bruikbare velden vallen weg. */
export function parseTile(v: unknown): Tile | null {
  if (typeof v !== "object" || v === null) return null;
  const t = v as Record<string, unknown>;
  if (typeof t.from !== "string" || typeof t.n !== "number" || !Array.isArray(t.s)) return null;
  const s: TileStation[] = [];
  for (const raw of t.s as unknown[]) {
    if (typeof raw !== "object" || raw === null) continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== "string" || r.id === "" || typeof r.lat !== "number" || typeof r.lon !== "number" || !Array.isArray(r.p)) continue;
    const text = (x: unknown): string => (typeof x === "string" ? x : "");
    s.push({ id: r.id, n: text(r.n), a: text(r.a), c: text(r.c), lat: r.lat, lon: r.lon, p: r.p as Milli[] });
  }
  return { v: 1, from: t.from, n: t.n, ...(typeof t.measuredAt === "string" ? { measuredAt: t.measuredAt } : {}), s };
}

/**
 * Of een vak van een andere meting van dezelfde dag is dan [meta] (bewaarde kopie, achterlopende CDN):
 * de einddatum is dan gelijk, alleen `measuredAt` verschilt.
 */
export const otherMeasurement = (tile: Tile, meta: Meta): boolean => tile.measuredAt !== meta.measuredAt;
