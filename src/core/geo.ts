import { TILE_LAT, TILE_LON } from "./types.js";

/** Afstanden en kaartvakken. Puur; de native app rekent hetzelfde na met `contracts/vectors-v1.json`. */

const R_KM = 6371.0088;
const rad = (deg: number): number => (deg * Math.PI) / 180;

/** Afstand over de bol (haversine) in kilometers. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(a)));
}

export const tileY = (lat: number): number => Math.floor(lat / TILE_LAT);
export const tileX = (lon: number): number => Math.floor(lon / TILE_LON);

/** De sleutel van het kaartvak waar een punt in ligt: `<ty>_<tx>`. */
export const tileKey = (lat: number, lon: number): string => `${tileY(lat)}_${tileX(lon)}`;

/**
 * De vakken die de omhullende rechthoek van een cirkel raken, gesorteerd (eerst ty, dan tx).
 * Ruimer dan de cirkel zelf; de lezer filtert daarna op afstand.
 */
export function tilesAround(lat: number, lon: number, radiusKm: number): string[] {
  const dLat = radiusKm / 111.195; // km per breedtegraad bij R_KM
  const dLon = dLat / Math.max(0.01, Math.cos(rad(lat)));
  const keys: string[] = [];
  for (let ty = tileY(lat - dLat); ty <= tileY(lat + dLat); ty++) {
    for (let tx = tileX(lon - dLon); tx <= tileX(lon + dLon); tx++) keys.push(`${ty}_${tx}`);
  }
  return keys;
}
