import { addDays, dayMs } from "./dates.js";
import { formatMilli } from "./price.js";
import type { Milli } from "./types.js";

/**
 * De prijsgrafiek van één station: zijn dagprijzen als lijn, met het landelijke gemiddelde van het
 * CBS als dunne grijze lijn erachter. Puur: een SVG-string plus de schaal, zodat `main.ts` er een
 * vinger op kan leggen (kruisdraad en uitlezing) zonder zelf te rekenen.
 *
 * De x-as is altijd de gekozen periode, eindigend op de laatste dag van het venster, ook als het
 * station pas tien dagen gemeten wordt. De lege ruimte links is dan eerlijk (zo lang bestaat de
 * historie nog niet) en de CBS-lijn vult hem.
 *
 * Twee reeksen, dus een legenda (in de HTML) en twee kenmerken naast kleur: de stationslijn is dik
 * en draagt de stip en de labels, de referentie is dun en draagt niets.
 */

export const CHART_W = 340;
export const CHART_H = 190;
const PAD_L = 38;
const PAD_R = 14;
const PAD_T = 20;
const PAD_B = 24;
const PLOT_W = CHART_W - PAD_L - PAD_R;
const PLOT_H = CHART_H - PAD_T - PAD_B;

/** Het contract: de lijn loopt door over een gat van hoogstens 7 ontbrekende dagen en breekt bij meer. */
export const MAX_GAP_DAYS = 7;

const ACCENT = "#7fd4a0";
const REF = "#8a8a8a";
const CARD = "#1c1c1d";
const GRID = "#2c2c2e";
const MUTED = "#9a9a9a";
/** Tekst in de grafiek krijgt een rand in de kaartkleur, zodat de lijn eronder hem niet doorstreept. */
const HALO = `fill="#eee" stroke="${CARD}" stroke-width="3" paint-order="stroke"`;

const WEEKDAYS = ["zo", "ma", "di", "wo", "do", "vr", "za"] as const;
const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"] as const;

/** `2026-12-02` → "di 2 dec", met [year] "di 2 dec '26" (kort: de uitlezing moet op één regel van een smal scherm passen). Eigen tabellen: overal dezelfde tekst, ook in de tests. */
export function dayLabel(iso: string, year = false): string {
  const ms = dayMs(iso);
  if (Number.isNaN(ms)) return "";
  const d = new Date(ms);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year ? ` '${String(d.getUTCFullYear()).slice(2)}` : ""}`;
}

export interface ChartInput {
  /** Het venster van de data: [n] dagen vanaf [from]. */
  from: string;
  n: number;
  /** De reeks van het gekozen station, uitgelijnd op het venster; 0 = geen meting. */
  p: readonly Milli[];
  /** De landelijke reeks, of `null` voor een brandstof zonder. */
  nat: readonly Milli[] | null;
  /** De periode in dagen; de x-as loopt van zoveel dagen vóór de laatste dag tot de laatste dag. */
  days: number;
  /** Voor het tekstalternatief, bijvoorbeeld "Tango Utrecht, Euro 95". */
  label: string;
}

export interface PriceChart {
  svg: string;
  /** De indexen in het venster die in beeld zijn; `i0` is nooit kleiner dan 0. */
  i0: number;
  i1: number;
  /** Van viewBox-x naar de dichtstbijzijnde dag in beeld. */
  indexAt(viewX: number): number;
  x(i: number): number;
  y(milli: Milli): number;
  /** Aantal metingen van het station in beeld. */
  count: number;
  /** Index van de eerste en de laatste meting van het station in beeld, of -1. */
  first: number;
  last: number;
  /** De metingen beslaan zo weinig van de as dat de labels zijn weggelaten; een kortere periode toont ze wel. */
  cramped: boolean;
  /** Hetzelfde als de grafiek, in één zin: het tekstalternatief. */
  summary: string;
}

const f = (n: number): string => n.toFixed(1);
const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
const val = (p: readonly Milli[], i: number): Milli => {
  const v = p[i];
  return typeof v === "number" && v > 0 ? v : 0;
};

/**
 * De y-as voor waarden tussen [lo] en [hi] (duizendsten): niet vanaf nul, want een cent verschil op
 * twee euro is wat je wilt zien, maar ook niet zo strak dat een vlakke week eruitziet als een
 * bergrit. Minstens 6 cent hoog, boven en onder lucht voor de labels van hoogste en laagste prijs,
 * en de kleinste nette stap die hoogstens zeven vakken geeft.
 */
export function yAxis(lo: number, hi: number): { min: number; max: number; step: number } {
  const span = Math.max(hi - lo, 60);
  const mid = (hi + lo) / 2;
  for (const step of [10, 20, 50, 100, 200, 500, 1000, 2000, 5000]) {
    const min = Math.max(0, Math.floor((mid - span * 0.64) / step) * step);
    const max = Math.ceil((mid + span * 0.64) / step) * step;
    if ((max - min) / step <= 7) return { min, max, step };
  }
  return { min: 0, max: Math.ceil(hi / 10_000) * 10_000 + 10_000, step: 10_000 };
}

/**
 * De lijn door de bekende punten van [p] tussen [i0] en [i1]: stukken van opeenvolgende metingen,
 * gebroken waar meer dan `MAX_GAP_DAYS` dagen ontbreken. Een stuk van één punt is een losse meting.
 */
export function segments(p: readonly Milli[], i0: number, i1: number): number[][] {
  const out: number[][] = [];
  let cur: number[] = [];
  for (let i = i0; i <= i1; i++) {
    if (val(p, i) === 0) continue;
    const prev = cur[cur.length - 1];
    if (prev !== undefined && i - prev - 1 > MAX_GAP_DAYS) {
      out.push(cur);
      cur = [];
    }
    cur.push(i);
  }
  if (cur.length > 0) out.push(cur);
  return out;
}

/**
 * De grafiek, of `null` als er in de periode niets te tekenen is (geen meting van het station en
 * geen landelijke reeks): dan zegt het scherm dat in woorden.
 */
export function priceChart(input: ChartInput): PriceChart | null {
  const { from, n, p, nat, days } = input;
  if (!(n >= 1) || !(days >= 1) || Number.isNaN(dayMs(from))) return null;
  const i1 = n - 1;
  /** Begin van de x-as; mag vóór het venster liggen als dat korter is dan de periode. */
  const start = i1 - days;
  const i0 = Math.max(0, start);

  const own: number[] = [];
  const all: number[] = [];
  for (let i = i0; i <= i1; i++) {
    const v = val(p, i);
    if (v > 0) own.push(i);
    if (v > 0) all.push(v);
    const r = nat === null ? 0 : val(nat, i);
    if (r > 0) all.push(r);
  }
  if (all.length === 0) return null;

  const { min: yMin, max: yMax, step } = yAxis(Math.min(...all), Math.max(...all));

  const x = (i: number): number => PAD_L + ((i - start) / days) * PLOT_W;
  const y = (milli: Milli): number => PAD_T + ((yMax - milli) / (yMax - yMin)) * PLOT_H;
  const indexAt = (viewX: number): number =>
    Math.min(i1, Math.max(i0, Math.round(start + ((viewX - PAD_L) / PLOT_W) * days)));

  const parts: string[] = [];
  const bottom = PAD_T + PLOT_H;
  const right = CHART_W - PAD_R;

  // Rasterlijnen en y-labels: recessief, de lijn is wat je leest.
  for (let v = yMin; v <= yMax; v += step) {
    const yy = y(v);
    parts.push(`<line x1="${PAD_L}" x2="${right}" y1="${f(yy)}" y2="${f(yy)}" stroke="${GRID}"/>`);
    parts.push(
      `<text x="${PAD_L - 6}" y="${f(yy + 4)}" text-anchor="end" fill="${MUTED}" font-size="11">${(v / 1000).toFixed(2).replace(".", ",")}</text>`,
    );
  }
  parts.push(`<text x="${PAD_L - 6}" y="11" text-anchor="end" fill="${MUTED}" font-size="11">€</text>`);

  // De x-as. Een jaar en een kwartaal lees je in maanden, een maand in weken (maandagen).
  const dateAt = (i: number): Date => new Date(dayMs(from) + i * 86_400_000);
  const tick = (xx: number, len: number): string =>
    `<line x1="${f(xx)}" x2="${f(xx)}" y1="${bottom}" y2="${bottom + len}" stroke="#5a5a5c"/>`;
  const xLabel = (xx: number, text: string): string =>
    `<text x="${f(xx)}" y="${bottom + 16}" text-anchor="middle" fill="${MUTED}" font-size="11">${text}</text>`;
  if (days > 45) {
    // Het label staat midden onder zijn maand, en alleen als die maand er breed genoeg voor in beeld is.
    const minWidth = days > 120 ? 19 : 26;
    let monthStart = start;
    for (let i = start; i <= i1 + 1; i++) {
      const d = dateAt(i);
      const boundary = d.getUTCDate() === 1;
      if (boundary && i > start && i <= i1) parts.push(tick(x(i), 4));
      if ((boundary && i > start) || i === i1 + 1) {
        const x1 = x(monthStart);
        const x2 = x(Math.min(i, i1));
        if (x2 - x1 >= minWidth) parts.push(xLabel((x1 + x2) / 2, MONTHS[dateAt(i - 1).getUTCMonth()]!));
        monthStart = i;
      }
    }
  } else {
    for (let i = start; i <= i1; i++) {
      const d = dateAt(i);
      if (d.getUTCDay() !== 1) continue;
      const xx = x(i);
      parts.push(tick(xx, 4));
      if (xx >= PAD_L + 14 && xx <= right - 14) parts.push(xLabel(xx, `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`));
    }
  }

  // Een reeks als pad; een losse meting als punt, anders is hij onzichtbaar.
  const draw = (series: readonly Milli[], color: string, width: number, pointR: number): void => {
    for (const seg of segments(series, i0, i1)) {
      if (seg.length === 1) {
        const i = seg[0]!;
        parts.push(`<circle cx="${f(x(i))}" cy="${f(y(val(series, i)))}" r="${pointR}" fill="${color}"/>`);
        continue;
      }
      const d = seg.map((i, k) => `${k === 0 ? "M" : "L"}${f(x(i))},${f(y(val(series, i)))}`).join("");
      parts.push(
        `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`,
      );
    }
  };
  if (nat !== null) draw(nat, REF, 1.25, 1.5);
  draw(p, ACCENT, 2, 2.5);

  // Laagste en hoogste prijs van het station in beeld: twee labels, niet een getal op elk punt.
  // Bij gelijke prijzen de meest recente dag, want die staat het dichtst bij wat je nu betaalt.
  let summary = `Prijsverloop ${input.label}: `;
  const first = own[0] ?? -1;
  const last = own[own.length - 1] ?? -1;
  const cramped = own.length > 1 && x(last) - x(first) < 24;
  if (own.length > 0) {
    let iMin = own[0]!;
    let iMax = own[0]!;
    for (const i of own) {
      if (val(p, i) <= val(p, iMin)) iMin = i;
      if (val(p, i) >= val(p, iMax)) iMax = i;
    }
    const label = (i: number, above: boolean): string => {
      const xx = Math.min(right - 15, Math.max(PAD_L + 16, x(i)));
      const yy = y(val(p, i)) + (above ? -8 : 16);
      return `<text x="${f(xx)}" y="${f(yy)}" text-anchor="middle" ${HALO} font-size="12" font-weight="700">${formatMilli(val(p, i))}</text>`;
    };
    const flat = val(p, iMin) === val(p, iMax);
    // Een paar dagen op een as van een jaar is een stipje: twee labels erbovenop maken het onleesbaar.
    // De uitlezing noemt de prijs dan al, en een kortere periode laat de dagen zelf zien.
    if (!cramped) {
      parts.push(label(iMax, true));
      if (!flat) parts.push(label(iMin, false));
    }
    // De laatste prijs: een stip met een rand in de kaartkleur, zodat hij loskomt van de lijn.
    parts.push(`<circle cx="${f(x(last))}" cy="${f(y(val(p, last)))}" r="4" fill="${ACCENT}" stroke="${CARD}" stroke-width="2"/>`);
    const day = (i: number): string => dayLabel(addDays(from, i));
    summary +=
      `${own.length} ${own.length === 1 ? "meting" : "metingen"} van ${day(first)} tot ${day(last)}. ` +
      `Laatste prijs € ${formatMilli(val(p, last))}` +
      (flat ? "." : `, laagste € ${formatMilli(val(p, iMin))} op ${day(iMin)}, hoogste € ${formatMilli(val(p, iMax))} op ${day(iMax)}.`);
  } else {
    summary += "geen metingen van dit station in deze periode.";
  }
  if (nat !== null) {
    let iNat = -1;
    for (let i = i1; i >= i0 && iNat < 0; i--) if (val(nat, i) > 0) iNat = i;
    if (iNat >= 0) summary += ` Landelijk gemiddelde op ${dayLabel(addDays(from, iNat))}: € ${formatMilli(val(nat, iNat))}.`;
  }

  // Kruisdraad voor vinger, muis en pijltjestoetsen; `main.ts` zet hem neer en weer weg.
  parts.push(`<line id="tc-cross" x1="0" x2="0" y1="${PAD_T}" y2="${bottom}" stroke="#eee" stroke-opacity="0.7" visibility="hidden"/>`);
  parts.push(`<circle id="tc-nat" cx="0" cy="0" r="3.5" fill="${REF}" stroke="${CARD}" stroke-width="2" visibility="hidden"/>`);
  parts.push(`<circle id="tc-dot" cx="0" cy="0" r="5" fill="${ACCENT}" stroke="${CARD}" stroke-width="2" visibility="hidden"/>`);

  const svg =
    `<svg viewBox="0 0 ${CHART_W} ${CHART_H}" width="100%" role="img" aria-label="${esc(summary)}" ` +
    `font-family="system-ui, sans-serif" style="display:block;touch-action:pan-y">${parts.join("")}</svg>`;
  return { svg, i0, i1, indexAt, x, y, count: own.length, first, last, cramped, summary };
}
