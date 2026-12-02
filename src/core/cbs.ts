import { CBS_FUELS, type CbsFile, type Milli } from "./types.js";

/**
 * Het landelijke daggemiddelde uit CBS-tabel 80416ned ("Pompprijzen motorbrandstoffen; brandstofsoort,
 * per dag"), via OData `TypedDataSet`.
 *
 * ⚠️ De kolomnamen (`BenzineEuro95_1`, `Diesel_2`, `Lpg_3`) en de vorm van `Perioden` (`"20251201"`)
 * zijn uit het hoofd en niet gemeten. Daarom zoekt `parseCbs` de kolommen op een deel van de naam en
 * niet op de exacte sleutel: het achtervoegsel `_1`/`_2` verschuift bij het CBS als er een kolom
 * bijkomt. Vindt hij geen enkele brandstofkolom, dan is dat een fout met de sleutels die er wél
 * zijn erbij — een stille lege reeks zou in de app eruitzien als "het CBS loopt achter".
 */

/** In de volgorde van `CBS_FUELS` (EURO95, DIESEL, AUTOGAS). */
const COLUMN_PATTERNS: readonly RegExp[] = [/euro\s*_?95/i, /diesel/i, /lpg/i];

/** `"20251201"` of `"2025-12-01"` → `"2025-12-01"`; een week, maand of jaar (`"2025MM12"`) → `null`. */
export function cbsDate(period: unknown): string | null {
  if (typeof period !== "string") return null;
  const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(period.trim());
  return m === null ? null : `${m[1]}-${m[2]}-${m[3]}`;
}

/** De sleutel per CBS-brandstof, of `null`. Bij meer kandidaten wint de eerste. */
export function findCbsColumns(keys: readonly string[]): (string | null)[] {
  return COLUMN_PATTERNS.map((re) => keys.find((k) => re.test(k)) ?? null);
}

/** Euro per liter (`2.139`) → Milli, met dezelfde ruime grenzen als de ANWB-kant; anders 0. */
const toMilli = (v: unknown): Milli => {
  if (typeof v !== "number" || !Number.isFinite(v)) return 0;
  const m = Math.round(v * 1000);
  return m >= 300 && m <= 5000 ? m : 0;
};

/** Eén OData-pagina naar `CbsFile`. Gooit als er geen rijen of geen brandstofkolommen zijn. */
export function parseCbs(json: unknown): CbsFile {
  const rows = typeof json === "object" && json !== null ? (json as Record<string, unknown>)["value"] : undefined;
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("CBS: geen `value`-rijen in het antwoord");
  const first = rows.find((r) => typeof r === "object" && r !== null) as Record<string, unknown> | undefined;
  const keys = first === undefined ? [] : Object.keys(first);
  const columns = findCbsColumns(keys);
  if (columns.every((c) => c === null)) {
    throw new Error(`CBS: geen kolom voor Euro 95, diesel of LPG gevonden; sleutels: ${keys.join(", ")}`);
  }
  const periodKey = keys.find((k) => /^perioden$/i.test(k)) ?? "Perioden";

  const out: CbsFile = {};
  for (const row of rows) {
    if (typeof row !== "object" || row === null) continue;
    const r = row as Record<string, unknown>;
    const date = cbsDate(r[periodKey]);
    if (date === null) continue;
    const prices = columns.map((c) => (c === null ? 0 : toMilli(r[c])));
    if (prices.some((p) => p > 0)) out[date] = prices;
  }
  return out;
}

/**
 * Nieuwe CBS-dagen over de oude heen leggen: een dag die het CBS opnieuw levert, mag een correctie
 * zijn en wint. Sleutels gesorteerd, zodat `data/cbs.json` per run alleen onderaan groeit.
 */
export function mergeCbs(old: CbsFile, add: CbsFile): CbsFile {
  const all: CbsFile = { ...old, ...add };
  const out: CbsFile = {};
  for (const k of Object.keys(all).sort()) {
    const v = all[k];
    if (v !== undefined && v.length === CBS_FUELS.length) out[k] = v;
  }
  return out;
}
