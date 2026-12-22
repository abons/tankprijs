import { FUELS, type Fuel, type Milli, type TileStation } from "./types.js";

/**
 * Wat de app tussen twee keer openen onthoudt: de instellingen en de laatst getoonde set stations.
 * Puur: hier komt een string uit localStorage binnen en gaat er een string uit. Alles wat binnenkomt
 * is verdacht (een oudere versie van de app, een halve schrijfactie, iemand die in de opslag heeft
 * zitten typen), dus elk veld wordt nagekeken en valt bij twijfel terug op de standaard. Een kapotte
 * opslag mag de app nooit wit laten openen.
 */

export const RADII = [2, 5, 10, 15] as const;
export type Radius = (typeof RADII)[number];
export const PERIODS = [30, 90, 365] as const;
export type Period = (typeof PERIODS)[number];

export interface Place {
  name: string;
  lat: number;
  lon: number;
}

export interface Settings {
  fuel: Fuel;
  radius: Radius;
  /** `null` tot de gebruiker één keer een buurt koos; daarna vraagt openen nooit meer om GPS. */
  place: Place | null;
  period: Period;
  /** Het id van het station in de grafiek, of `null` voor "het goedkoopste". */
  station: string | null;
}

export const DEFAULTS: Settings = { fuel: "EURO95", radius: 5, place: null, period: 365, station: null };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const isIso = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
/** Nederland ligt ruim binnen deze rechthoek; alles erbuiten is een kapotte of verzonnen waarde. */
const isLat = (v: unknown): v is number => typeof v === "number" && v > 40 && v < 60;
const isLon = (v: unknown): v is number => typeof v === "number" && v > -5 && v < 15;

function parseJson(raw: string | null): unknown {
  if (raw === null || raw === "") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function parsePlace(v: unknown): Place | null {
  if (!isObj(v) || !isLat(v.lat) || !isLon(v.lon)) return null;
  return { name: str(v.name).slice(0, 80) || "Mijn locatie", lat: v.lat, lon: v.lon };
}

/** Instellingen uit de opslag; elk veld dat niet klopt krijgt zijn standaardwaarde. */
export function parseSettings(raw: string | null): Settings {
  const v = parseJson(raw);
  if (!isObj(v)) return { ...DEFAULTS };
  return {
    fuel: FUELS.find((f) => f === v.fuel) ?? DEFAULTS.fuel,
    radius: RADII.find((r) => r === v.radius) ?? DEFAULTS.radius,
    place: parsePlace(v.place),
    period: PERIODS.find((p) => p === v.period) ?? DEFAULTS.period,
    station: typeof v.station === "string" && v.station !== "" ? v.station : null,
  };
}

export const serializeSettings = (s: Settings): string => JSON.stringify(s);

/**
 * Waar een bewaarde set bij hoort. Verandert brandstof, straal of buurt, dan is de set van iets
 * anders en mag hij niet getekend worden alsof het antwoord al binnen is.
 */
export const setKey = (s: Settings): string =>
  s.place === null ? "" : `${s.fuel}|${s.radius}|${s.place.lat.toFixed(4)}|${s.place.lon.toFixed(4)}`;

/** De laatst getoonde set: genoeg om het hele scherm te tekenen zonder netwerk. */
export interface SavedSet {
  /** `setKey` van de instellingen waarvoor hij is opgehaald. */
  key: string;
  /** Laatste dag van het venster (`meta.updated`). */
  updated: string;
  /** `meta.measuredAt`, als de publicatie dat had. */
  measuredAt?: string;
  from: string;
  n: number;
  /** Landelijke reeks voor deze brandstof, lengte `n`, of `null` als het CBS hem niet heeft. */
  nat: Milli[] | null;
  demo: boolean;
  /** Alleen de stations binnen de straal, elk met `p` van lengte `n`. */
  stations: TileStation[];
}

/** Versie van de opslagvorm hieronder; een andere versie wordt weggegooid, niet geraden. */
const SAVED_V = 1;

/**
 * De opslagvorm van een reeks: de nullen vooraan eraf (`o` = hoeveel) en de rest als verschillen
 * met de vorige dag in één tekst. Een pompprijs staat dagen stil of schuift een paar cent, dus bijna
 * elk verschil is één of twee tekens in plaats van vijf: een jaar van één station is ±1 kB in plaats
 * van ±2,5 kB, en in de eerste weken (bijna alles nul) vrijwel niets. Dat houdt ook een drukke buurt
 * met de grootste straal ver onder de grens van localStorage.
 */
export function packSeries(p: readonly Milli[]): { o: number; d: string } {
  let o = 0;
  while (o < p.length && !((p[o] ?? 0) > 0)) o++;
  const out: number[] = [];
  let prev = 0;
  for (let i = o; i < p.length; i++) {
    const v = Math.max(0, Math.round(p[i] ?? 0));
    out.push(v - prev);
    prev = v;
  }
  return { o, d: out.join(",") };
}

/** Terug naar een reeks van precies [n] lang; `null` als de tekst niet klopt. */
export function unpackSeries(o: unknown, d: unknown, n: number): Milli[] | null {
  if (typeof o !== "number" || !Number.isInteger(o) || o < 0 || o > n || typeof d !== "string") return null;
  const p = new Array<Milli>(n).fill(0);
  if (d === "") return p;
  const parts = d.split(",");
  if (o + parts.length > n) return null;
  let prev = 0;
  for (let i = 0; i < parts.length; i++) {
    if (!/^-?\d{1,6}$/.test(parts[i]!)) return null;
    prev += Number(parts[i]);
    if (prev < 0 || prev > 99_999) return null;
    p[o + i] = prev;
  }
  return p;
}

export function serializeSaved(s: SavedSet): string {
  return JSON.stringify({
    sv: SAVED_V,
    key: s.key,
    updated: s.updated,
    measuredAt: s.measuredAt,
    from: s.from,
    n: s.n,
    demo: s.demo,
    nat: s.nat === null ? null : packSeries(s.nat),
    s: s.stations.map((t) => ({ id: t.id, n: t.n, a: t.a, c: t.c, lat: t.lat, lon: t.lon, ...packSeries(t.p) })),
  });
}

/**
 * De bewaarde set, of `null` als er geen is of als hij niet te vertrouwen is. Eén kapot station
 * maakt de set niet waardeloos: dat station valt weg, de rest wordt getekend en de eerstvolgende
 * verversing zet hem recht.
 */
export function parseSaved(raw: string | null): SavedSet | null {
  const v = parseJson(raw);
  if (!isObj(v) || v.sv !== SAVED_V) return null;
  const n = v.n;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 800) return null;
  if (typeof v.key !== "string" || v.key === "" || !isIso(v.updated) || !isIso(v.from) || !Array.isArray(v.s)) return null;
  const nat = isObj(v.nat) ? unpackSeries(v.nat.o, v.nat.d, n) : null;
  const stations: TileStation[] = [];
  for (const t of v.s as unknown[]) {
    if (!isObj(t) || typeof t.id !== "string" || t.id === "" || !isLat(t.lat) || !isLon(t.lon)) continue;
    const p = unpackSeries(t.o, t.d, n);
    if (p === null) continue;
    stations.push({ id: t.id, n: str(t.n), a: str(t.a), c: str(t.c), lat: t.lat, lon: t.lon, p });
  }
  const measuredAt = str(v.measuredAt);
  return { key: v.key, updated: v.updated, ...(measuredAt === "" ? {} : { measuredAt }), from: v.from, n, nat, demo: v.demo === true, stations };
}
