import type { Milli } from "./types.js";

/** Hoeveel dagen terug een prijs nog als "actueel" telt (contract: de laatste 3 dagen van het venster). */
export const FRESH_DAYS = 3;

/** De huidige prijs: de laatste waarde ongelijk aan 0 in de laatste 3 dagen van [p], anders 0. */
export function currentPrice(p: readonly Milli[]): Milli {
  for (let i = p.length - 1; i >= Math.max(0, p.length - FRESH_DAYS); i--) {
    const v = p[i] ?? 0;
    if (v > 0) return v;
  }
  return 0;
}

/** `2139` → `"2,139"`. Zonder euroteken; `"—"` voor 0. */
export const formatMilli = (m: Milli): string => (m > 0 ? (m / 1000).toFixed(3).replace(".", ",") : "—");
