// Eenmalige proef vanaf een GitHub-runner: zijn de bronnen bereikbaar, klopt de parser met het echte
// ANWB-antwoord, en geeft brandstof-zoeker.nl dezelfde prijzen als de ANWB? Schrijft alleen een
// samenvatting (geen volledige dump) naar probe/result.json.
import { mkdirSync, writeFileSync } from "node:fs";
import { parseAnwb, implausible } from "../out/src/core/anwb.js";
import { parseCbs } from "../out/src/core/cbs.js";

const UA = "Mozilla/5.0 (compatible; fuel-price-test/1.0)";
const out = { at: new Date().toISOString() };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, accept) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { headers: { Accept: accept, "User-Agent": UA }, signal: AbortSignal.timeout(60_000) });
    const text = await res.text();
    return { status: res.status, ms: Date.now() - t0, bytes: text.length, type: res.headers.get("content-type"), server: res.headers.get("server"), text };
  } catch (e) {
    return { status: 0, ms: Date.now() - t0, error: String(e?.cause ?? e), text: "" };
  }
}
const meta = ({ text, ...rest }) => rest;

// --- ANWB ---------------------------------------------------------------------------------------
let anwbStations = [];
{
  const r = await get("https://api.anwb.nl/routing/points-of-interest/v3/all?type-filter=FUEL_STATION&bounding-box-filter=50.7,3.3,53.6,7.3", "application/json");
  const a = (out.anwb = { http: meta(r) });
  try {
    const json = JSON.parse(r.text);
    a.topKeys = Object.keys(json);
    for (const k of a.topKeys) if (typeof json[k] === "string") a[`top_${k}`] = json[k].slice(0, 600);
    const rows = Array.isArray(json.value) ? json.value : [];
    a.rows = rows.length;
    a.firstRowKeys = rows[0] ? Object.keys(rows[0]) : [];
    a.firstRow = rows[0] ?? null;
    const withPrices = rows.find((s) => Array.isArray(s.prices) && s.prices.length > 0);
    a.firstRowWithPrices = withPrices ?? null;
    const fuels = {};
    const countries = {};
    for (const s of rows) {
      const c = s.address?.iso3CountryCode ?? "?";
      countries[c] = (countries[c] ?? 0) + 1;
      for (const p of s.prices ?? []) {
        const f = (fuels[p.fuelType] ??= { n: 0, min: Infinity, max: -Infinity, currencies: {} });
        f.n++;
        if (typeof p.value === "number") { f.min = Math.min(f.min, p.value); f.max = Math.max(f.max, p.value); }
        f.currencies[p.currency] = (f.currencies[p.currency] ?? 0) + 1;
      }
    }
    a.fuels = fuels;
    a.countries = countries;
    a.idShapes = [...new Set(rows.map((s) => String(s.id).replace(/\d+/g, "N")))].slice(0, 10);
    const parsed = parseAnwb(json);
    a.parser = { counts: parsed.counts, implausible: implausible(parsed.counts, 0), sample: parsed.stations.slice(0, 2) };
    anwbStations = rows;
  } catch (e) {
    a.error = String(e);
    a.head = r.text.slice(0, 500);
  }
}

// --- CBS ----------------------------------------------------------------------------------------
{
  const r = await get("https://opendata.cbs.nl/ODataApi/odata/80416ned/TypedDataSet", "application/json");
  const c = (out.cbs = { http: meta(r) });
  try {
    const json = JSON.parse(r.text);
    c.topKeys = Object.keys(json);
    const rows = json.value ?? [];
    c.rows = rows.length;
    c.firstRow = rows[0] ?? null;
    c.lastRows = rows.slice(-3);
    const parsed = parseCbs(json);
    const dates = Object.keys(parsed).sort();
    c.parser = { days: dates.length, first: dates[0], last: dates.at(-1), lastValue: parsed[dates.at(-1)] };
  } catch (e) {
    c.error = String(e);
    c.head = r.text.slice(0, 500);
  }
}

// --- brandstof-zoeker.nl: drie stationspagina's, rustig na elkaar ---------------------------------
const PAGES = [
  { slug: "bp-cartesiusweg-utrecht-831", street: /cartesiusweg/i, city: /utrecht/i },
  { slug: "tinq-utrecht-atoomweg-832", street: /atoomweg/i, city: /utrecht/i },
  { slug: "tinq-groningen-bornholmstraat-10072", street: /bornholmstraat/i, city: /groningen/i },
];
const list = (s) => [...s.matchAll(/"([^"]*)"|'([^']*)'|(-?\d+(?:\.\d+)?|null)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
out.bz = [];
for (const page of PAGES) {
  const r = await get(`https://www.brandstof-zoeker.nl/station/${page.slug}/`, "text/html");
  const b = { slug: page.slug, http: meta(r) };
  const html = r.text;
  const at = html.indexOf("graphSettings");
  b.hasGraphSettings = at >= 0;
  if (at >= 0) b.snippet = html.slice(at, at + 400);
  b.title = /<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? null;
  b.coords = [...html.matchAll(/(?:lat(?:itude)?|lng|lon(?:gitude)?)["']?\s*[:=]\s*["']?(-?\d{1,2}\.\d{3,})/gi)].slice(0, 6).map((m) => m[0]);
  b.postcode = /\b\d{4}\s?[A-Z]{2}\b/.exec(html.replace(/<[^>]+>/g, " "))?.[0] ?? null;
  b.charts = [];
  for (const m of html.matchAll(/let\s+myChart_(\w+)\s*=/g)) {
    const v = `myChart_${m[1]}`;
    const chunk = html.slice(m.index, m.index + 80_000);
    const labels = new RegExp(`${v}\\.labels\\s*=\\s*\\[([^\\]]*)\\]`).exec(chunk);
    const sets = new RegExp(`${v}\\.datasets\\s*=\\s*\\[\\s*\\[([^\\]]*)\\]\\s*(?:,\\s*\\[([^\\]]*)\\])?`).exec(chunk);
    const names = new RegExp(`${v}\\.datalabels\\s*=\\s*\\[([^\\]]*)\\]`).exec(chunk);
    if (!labels || !sets) { b.charts.push({ id: m[1], unparsed: chunk.slice(0, 900) }); continue; }
    const L = list(labels[1]);
    const P = list(sets[1]);
    const A = sets[2] ? list(sets[2]) : [];
    // Gaten: opeenvolgende labels die meer dan één dag uit elkaar liggen.
    const gaps = [];
    for (let i = 1; i < L.length; i++) {
      const d = Math.round((Date.parse(L[i]) - Date.parse(L[i - 1])) / 86_400_000);
      if (d > 1) gaps.push({ from: L[i - 1], to: L[i], days: d });
    }
    // Hoe vaak verandert de prijs van dag op dag? Zegt iets over dagwaarde versus doorgetrokken waarde.
    let changes = 0;
    for (let i = 1; i < P.length; i++) if (P[i] !== P[i - 1]) changes++;
    b.charts.push({
      id: m[1], names: names ? list(names[1]) : null, points: L.length, first: L[0], last: L.at(-1), gaps,
      changes, last10: L.slice(-10).map((d, i) => [d, P.slice(-10)[i], A.slice(-10)[i] ?? null]),
    });
  }
  // De ANWB-stations met dezelfde straat en plaats, met hun prijzen van nu.
  b.anwb = anwbStations
    .filter((s) => page.street.test(s.address?.streetAddress ?? "") && page.city.test(s.address?.city ?? ""))
    .map((s) => ({ id: s.id, title: s.title, address: s.address, coordinates: s.coordinates, prices: s.prices }));
  out.bz.push(b);
  await sleep(3000);
}
{
  const r = await get("https://www.brandstof-zoeker.nl/robots.txt", "text/plain");
  out.bzRobots = { http: meta(r), text: r.text.slice(0, 1500) };
}

mkdirSync("probe", { recursive: true });
writeFileSync("probe/result.json", JSON.stringify(out, null, 1) + "\n");
console.log("ANWB", out.anwb.http.status, out.anwb.rows, "| CBS", out.cbs.http.status, out.cbs.rows, "| BZ", out.bz.map((b) => `${b.http.status}/${b.charts.length}`).join(" "));
