/** Kalenderdagen als `jjjj-mm-dd`. De dag is die in Europe/Amsterdam; rekenen gebeurt in UTC, dus zonder zomertijd. */

const DAY_MS = 86_400_000;
const AMS = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" });

/** De kalenderdag in Nederland op tijdstip [ms]. */
export function amsterdamDate(ms: number): string {
  const parts = AMS.formatToParts(new Date(ms));
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Middernacht UTC van een `jjjj-mm-dd`; `NaN` als het geen geldige datum is. */
export function dayMs(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (m === null) return Number.NaN;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(ms).toISOString().slice(0, 10) === iso ? ms : Number.NaN;
}

export const addDays = (iso: string, k: number): string => new Date(dayMs(iso) + k * DAY_MS).toISOString().slice(0, 10);

/** Aantal dagen van [a] naar [b] (positief als b later is). */
export const dayDiff = (a: string, b: string): number => Math.round((dayMs(b) - dayMs(a)) / DAY_MS);

const CLOCK = new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Een ISO-tijdstip als "uu:mm" in Nederlandse tijd, of `null` als het geen tijdstip is. */
export function clockTime(iso: unknown): string | null {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso)) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : CLOCK.format(ms);
}
