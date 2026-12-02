import { mkdirSync, rmSync, writeFileSync } from "node:fs";

import { addDays, amsterdamDate, dayMs } from "../out/src/core/dates.js";
import { tileKey } from "../out/src/core/geo.js";
import { CBS_FUELS, FUELS, WINDOW_DAYS } from "../out/src/core/types.js";

/**
 * VERZONNEN data in build/data, in de vorm van contracts/data-v1.md, zodat het scherm te bekijken is
 * zonder echte bron. `meta.json` krijgt `"demo": true` en de app zet daar een balk voor boven het
 * scherm: niets hiervan mag ooit voor een echte prijs doorgaan. Stations, adressen en prijzen zijn
 * bedacht; alleen de plaatsnamen en hun ligging zijn echt.
 *
 *   node scripts/demo-data.mjs            een vol jaar
 *   node scripts/demo-data.mjs --short    zoals de eerste weken na livegang: stations hebben elf
 *                                         dagen historie, het CBS het hele jaar
 *   --date=jjjj-mm-dd                     laatste dag van het venster (standaard: vandaag)
 *
 * Deterministisch: een vaste seed, dus dezelfde datum geeft byte voor byte dezelfde bestanden.
 */
const short = process.argv.includes("--short");
const dateArg = process.argv.find((a) => a.startsWith("--date="))?.slice(7);
const updated = dateArg ?? amsterdamDate(Date.now());
if (Number.isNaN(dayMs(updated))) throw new Error(`--date=${dateArg}: geen geldige datum`);
const n = WINDOW_DAYS;
const from = addDays(updated, -(n - 1));
/** Het CBS loopt ruim een week achter: zoveel dagen aan het eind zijn 0. */
const CBS_LAG = 10;
const SHORT_DAYS = 11;

/** mulberry32: klein, snel, en overal hetzelfde. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(20261202);
const gauss = () => (rand() + rand() + rand() + rand() - 2) / 0.58;
const pickOne = (list) => list[Math.floor(rand() * list.length)];

// --- De markt: per brandstof een "echte" dagprijs die traag beweegt -------------------------
const LEVEL = { EURO95: 2090, EURO98: 2190, DIESEL: 1810, DIESEL_SPECIAL: 1930, AUTOGAS: 870, CNG: 1560 };
const SWING = { EURO95: 90, EURO98: 90, DIESEL: 100, DIESEL_SPECIAL: 100, AUTOGAS: 45, CNG: 40 };
const market = {};
for (const fuel of FUELS) {
  const series = [];
  let drift = 0;
  const phase = rand() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    // Een trage golf (seizoen, olieprijs) plus een wandeling die naar nul terugveert.
    drift = drift * 0.985 + gauss() * 5;
    series.push(LEVEL[fuel] + SWING[fuel] * Math.sin(phase + (i / n) * Math.PI * 2.6) + drift * 3);
  }
  market[fuel] = series;
}
// De duurdere variant volgt zijn gewone broer op een vaste afstand, zoals aan de pomp.
market.EURO98 = market.EURO95.map((v) => v + 100);
market.DIESEL_SPECIAL = market.DIESEL.map((v) => v + 120);

// --- De stations ---------------------------------------------------------------------------
const BRANDS = [
  // [naam, onbemand, verschil met het landelijke gemiddelde in duizendsten]
  ["Tango", true, -95], ["TinQ", true, -105], ["Tamoil Express", true, -90], ["Argos", true, -80],
  ["Esso Express", true, -70], ["Shell", false, 35], ["BP", false, 30], ["Esso", false, 20],
  ["TotalEnergies", false, 25], ["Texaco", false, 10],
];
const STREETS = ["Europalaan", "Rijksstraatweg", "Industrieweg", "Kanaalweg", "Stationsweg", "Provincialeweg",
  "Handelsweg", "Ringweg", "Havenweg", "Dorpsstraat", "Molenweg", "Parallelweg", "Nijverheidsweg", "Burgemeesterlaan"];
const TOWNS = [
  // [plaats, lat, lon, aantal stations, spreiding in km]
  ["Utrecht", 52.0907, 5.1214, 14, 2.6], ["Nieuwegein", 52.029, 5.081, 4, 1.0], ["Zeist", 52.089, 5.233, 3, 1.0],
  ["De Bilt", 52.11, 5.18, 2, 0.6], ["Maarssen", 52.139, 5.041, 2, 0.7], ["Houten", 52.028, 5.168, 2, 0.7],
  ["Bunnik", 52.066, 5.199, 1, 0.3], ["Amersfoort", 52.156, 5.387, 8, 2.0], ["Leusden", 52.132, 5.432, 2, 0.6],
  ["Soest", 52.173, 5.292, 2, 0.8],
];

const stations = [];
for (const [city, lat, lon, count, spreadKm] of TOWNS) {
  for (let k = 0; k < count; k++) {
    const [brand, unmanned, offset] = pickOne(BRANDS);
    stations.push({
      id: `demo-${String(stations.length + 1).padStart(3, "0")}`,
      n: `${brand} ${city}`,
      a: `${pickOne(STREETS)} ${1 + Math.floor(rand() * 180)}`,
      c: city,
      lat: Math.round((lat + (gauss() * spreadKm) / 111.2) * 1e5) / 1e5,
      lon: Math.round((lon + (gauss() * spreadKm) / 68.4) * 1e5) / 1e5,
      unmanned,
      offset: offset + Math.round(gauss() * 12),
    });
  }
}
// Eén station aan de snelweg: het duurste van de buurt, zoals in het echt.
Object.assign(stations[5], { n: "Shell A12 Utrecht", a: "Rijksweg A12", unmanned: false, offset: 150 });

/** De bijzondere gevallen die het scherm moet aankunnen; alle bij Utrecht, zodat je ze ziet. */
const SPECIAL = {
  "demo-002": "gaten", // één gat van 15 dagen (lijn breekt) en één van 4 (lijn loopt door)
  "demo-004": "later", // begint 120 dagen geleden
  "demo-007": "nieuw", // begint 20 dagen geleden
  "demo-009": "stil", // geen actuele prijs: de laatste meting is 6 dagen oud
  "demo-011": "los", // één losse meting 200 dagen geleden, de reeks zelf vanaf 150
};

function sells(station, fuel, index) {
  if (fuel === "EURO95" || fuel === "DIESEL") return true;
  if (fuel === "EURO98") return !station.unmanned || index % 2 === 0;
  if (fuel === "DIESEL_SPECIAL") return !station.unmanned && index % 5 !== 0;
  if (fuel === "AUTOGAS") return index % 3 === 1;
  return station.id === "demo-018" || station.id === "demo-034"; // CNG: bijna nergens
}

/** Pompprijzen eindigen op een 9 en staan dagen stil: de prijs volgt de markt pas als het verschil oploopt. */
function series(station, fuel) {
  const p = [];
  let price = 0;
  const kind = SPECIAL[station.id];
  for (let i = 0; i < n; i++) {
    const target = market[fuel][i] + station.offset * (fuel === "AUTOGAS" ? 0.4 : 1);
    if (price === 0 || Math.abs(target - price) > 14 || rand() < 0.12) price = Math.round((target + gauss() * 4 - 9) / 10) * 10 + 9;
    const back = n - 1 - i; // dagen geleden
    let seen = rand() > 0.015; // af en toe mist de verzamelaar een station
    if (kind === "gaten" && ((back >= 80 && back < 95) || (back >= 30 && back < 34))) seen = false;
    if (kind === "later" && back > 120) seen = false;
    if (kind === "nieuw" && back > (short ? 4 : 20)) seen = false;
    if (kind === "stil" && back < 6) seen = false;
    if (kind === "los" && back > 150 && back !== 200) seen = false;
    if (short && back >= SHORT_DAYS) seen = false;
    // Vandaag heeft iedereen een prijs, behalve het station dat er juist geen mag hebben.
    if (back === 0 && kind !== "stil") seen = true;
    p.push(seen ? price : 0);
  }
  return p;
}

// --- Schrijven -----------------------------------------------------------------------------
const out = "build/data";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const json = (path, value) => writeFileSync(`${out}/${path}`, JSON.stringify(value));

let files = 0;
for (const fuel of FUELS) {
  const tiles = new Map();
  stations.forEach((station, index) => {
    if (!sells(station, fuel, index)) return;
    const p = series(station, fuel);
    if (!p.some((v) => v > 0)) return;
    const key = tileKey(station.lat, station.lon);
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push({ id: station.id, n: station.n, a: station.a, c: station.c, lat: station.lat, lon: station.lon, p });
  });
  mkdirSync(`${out}/${fuel}`, { recursive: true });
  for (const [key, s] of tiles) {
    json(`${fuel}/${key}.json`, { v: 1, from, n, s });
    files++;
  }
}

const nat = {};
for (const fuel of CBS_FUELS) nat[fuel] = market[fuel].map((v, i) => (i >= n - CBS_LAG ? 0 : Math.round(v)));
json("meta.json", { v: 1, updated, from, n, nat, demo: true });

// Plaatsen zoals de echte bouwstap ze afleidt: het midden van de stations in die plaats, op naam.
const towns = new Map();
for (const s of stations) {
  const t = towns.get(s.c) ?? { lat: 0, lon: 0, k: 0 };
  towns.set(s.c, { lat: t.lat + s.lat, lon: t.lon + s.lon, k: t.k + 1 });
}
json(
  "places.json",
  [...towns]
    .map(([name, t]) => [name, Math.round((t.lat / t.k) * 1000) / 1000, Math.round((t.lon / t.k) * 1000) / 1000])
    .sort((a, b) => a[0].localeCompare(b[0], "nl")),
);

console.log(`demodata${short ? " (--short)" : ""}: ${stations.length} stations, ${files} vakken, venster ${from} t/m ${updated} → ${out}/`);
