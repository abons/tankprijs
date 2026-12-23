/**
 * De gedeelde typen: wat in de repo staat (`data/`) en wat de bouwstap publiceert (`build/data/`).
 * De gepubliceerde vorm is een contract met de PWA én de native Android-app; de beschrijving in
 * gewone taal staat in `contracts/data-v1.md`. Wijzig hier niets zonder dat bestand en de
 * testvectoren in `contracts/` mee te nemen.
 */

/** De brandstofcodes van de ANWB, ook de mapnamen onder `build/data/`. Volgorde = volgorde in de keuzelijst. */
export const FUELS = ["EURO95", "EURO98", "DIESEL", "DIESEL_SPECIAL", "AUTOGAS", "CNG"] as const;
export type Fuel = (typeof FUELS)[number];

export const FUEL_LABEL: Record<Fuel, string> = {
  EURO95: "Euro 95",
  EURO98: "Euro 98",
  DIESEL: "Diesel",
  DIESEL_SPECIAL: "Premium diesel",
  AUTOGAS: "LPG",
  CNG: "CNG",
};

/** De brandstoffen waarvoor het CBS een landelijk daggemiddelde heeft. */
export const CBS_FUELS = ["EURO95", "DIESEL", "AUTOGAS"] as const satisfies readonly Fuel[];

/**
 * Een prijs is overal een geheel getal in duizendsten van een euro per eenheid (2139 = € 2,139).
 * `0` betekent "geen prijs bekend".
 */
export type Milli = number;

/** Kaartvak: 0,2° breedte bij 0,3° lengte. `ty = floor(lat / 0.2)`, `tx = floor(lon / 0.3)`. */
export const TILE_LAT = 0.2;
export const TILE_LON = 0.3;
/** Aantal dagen in het gepubliceerde venster (vandaag en de 365 dagen ervoor). */
export const WINDOW_DAYS = 366;

// ---------------------------------------------------------------------------------------------
// In de repo (gecommit door de verzamelaar)
// ---------------------------------------------------------------------------------------------

/** Eén regel in `data/stations.json`. De positie in de lijst is de index en verandert nooit. */
export interface Station {
  /** Het id van de ANWB. */
  id: string;
  /** Naam, bijvoorbeeld "Shell Utrecht". */
  n: string;
  /** Straat en huisnummer, of "". */
  a: string;
  /** Plaats, of "". */
  c: string;
  lat: number;
  lon: number;
}

/** `data/days/<jjjj-mm-dd>.json`: per brandstof een array uitgelijnd op de stationsindex. Korter dan de lijst mag (rest = 0). */
export type DayFile = Partial<Record<Fuel, Milli[]>>;

/** `data/cbs.json`: datum (jjjj-mm-dd) → prijzen in de volgorde van `CBS_FUELS`. */
export type CbsFile = Record<string, Milli[]>;

/** `data/times.json`: datum (jjjj-mm-dd) → wanneer het dagbestand is opgehaald (ISO 8601, UTC). */
export type TimesFile = Record<string, string>;

// ---------------------------------------------------------------------------------------------
// Gepubliceerd (build/data/, door de bouwstap; het contract)
// ---------------------------------------------------------------------------------------------

/** `data/meta.json` */
export interface Meta {
  /** Versie van dit contract. */
  v: 1;
  /** Datum van de laatste verzameling (jjjj-mm-dd, Europe/Amsterdam) = laatste dag van het venster. */
  updated: string;
  /** Wanneer de prijzen van `updated` zijn opgehaald (ISO 8601, UTC). Ontbreekt als dat niet bekend is. */
  measuredAt?: string;
  /** Eerste dag van het venster (jjjj-mm-dd). */
  from: string;
  /** Aantal dagen in het venster; index 0 = `from`, index n-1 = `updated`. */
  n: number;
  /** Landelijk daggemiddelde (CBS) per brandstof, lengte `n`, 0 = onbekend. Alleen `CBS_FUELS`. */
  nat: Partial<Record<Fuel, Milli[]>>;
  /** `true` als dit verzonnen demodata is; de app toont dan een duidelijke markering. */
  demo?: boolean;
}

/** Eén station in een kaartvak. */
export interface TileStation {
  id: string;
  n: string;
  a: string;
  c: string;
  lat: number;
  lon: number;
  /** Prijzen over het venster, lengte `n` van het vak, 0 = onbekend. */
  p: Milli[];
}

/** `data/<FUEL>/<ty>_<tx>.json`. Een vak zonder stations wordt niet gepubliceerd (404 = leeg). */
export interface Tile {
  v: 1;
  from: string;
  n: number;
  /** Als `meta.measuredAt`: van welke meting de prijzen in dit vak zijn. */
  measuredAt?: string;
  s: TileStation[];
}

/** `data/places.json`: `[plaatsnaam, lat, lon]`, gesorteerd op naam. */
export type Places = Array<[string, number, number]>;
