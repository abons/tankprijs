// De dagelijkse meting: ANWB-prijzen per station naar data/days/<datum>.json, en het CBS-gemiddelde
// naar data/cbs.json. Draait in de workflow rond het middaguur; met de hand:
//
//   npm run collect                                   (live, na tsc)
//   node scripts/collect.mjs --anwb <bestand> [--cbs <bestand>] [--data <map>] [--allow-few]
//
// --anwb/--cbs lezen een opgeslagen antwoord in plaats van het net (de tests en een proefrun);
// --data schrijft naar een andere map dan data/; --allow-few zet het vangnet uit en is alleen voor
// een kleine fixture bedoeld, nooit voor de workflow.
//
// ANWB-falen is fataal (exit 1, niets geschreven): liever een rode run dan een dag vol nullen of een
// stationslijst die naar een half antwoord is bijgewerkt. CBS-falen niet: dat is alleen de grijze
// referentielijn, en het CBS loopt toch al achter.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { implausible, parseAnwb } = await import("../out/src/core/anwb.js");
const { mergeCbs, parseCbs } = await import("../out/src/core/cbs.js");
const { amsterdamDate } = await import("../out/src/core/dates.js");
const { makeDayFile, mergeStations } = await import("../out/src/core/store.js");

const ANWB_URL =
  "https://api.anwb.nl/routing/points-of-interest/v3/all?type-filter=FUEL_STATION&bounding-box-filter=50.7,3.3,53.6,7.3";
const CBS_URL = "https://opendata.cbs.nl/ODataApi/odata/80416ned/TypedDataSet";
// Neutraal: wat het is, geen naam, e-mail of repo-eigenaar.
const HEADERS = { Accept: "application/json", "User-Agent": "Mozilla/5.0 (compatible; fuel-price-collector/1.0)" };
const TIMEOUT_MS = 60_000;

const { values: opt } = parseArgs({
  options: {
    anwb: { type: "string" },
    cbs: { type: "string" },
    data: { type: "string", default: "data" },
    "allow-few": { type: "boolean", default: false },
  },
});

async function getJson(url, timeoutMs = TIMEOUT_MS) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return res.json();
}

const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback);

/** Eén station per regel: een nieuwe dag geeft in de diff alleen de nieuwe en gewijzigde stations. */
const stationsText = (list) => (list.length === 0 ? "[]\n" : `[\n${list.map((s) => JSON.stringify(s)).join(",\n")}\n]\n`);
/** Eén sleutel per regel (brandstof in een dagbestand, datum in cbs.json), om dezelfde reden. */
const objText = (o) => {
  const lines = Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`);
  return lines.length === 0 ? "{}\n" : `{\n${lines.join(",\n")}\n}\n`;
};

const dataDir = opt.data;
const stationsPath = join(dataDir, "stations.json");
const cbsPath = join(dataDir, "cbs.json");
const today = amsterdamDate(Date.now());

// ---- ANWB (fataal) ----------------------------------------------------------------------------
let anwbJson;
try {
  anwbJson = opt.anwb ? JSON.parse(readFileSync(opt.anwb, "utf8")) : await getJson(ANWB_URL);
} catch (e) {
  console.error(`ANWB ophalen mislukt: ${e instanceof Error ? e.message : e}. Niets geschreven.`);
  process.exit(1);
}

const { stations: found, counts } = parseAnwb(anwbJson);
const known = readJson(stationsPath, []);
if (!Array.isArray(known)) {
  console.error(`${stationsPath} is geen lijst. Niets geschreven.`);
  process.exit(1);
}
console.log(
  `ANWB: ${counts.rows} regels → ${counts.stations} NL-stations (${counts.withPrice} met prijs), ` +
    `${counts.prices} prijzen, ${counts.skippedPrices} prijzen overgeslagen, ${counts.foreign} buitenland, ${counts.invalid} onbruikbaar`,
);

const knownIds = new Set(known.map((s) => s.id));
const why = implausible(counts, known.length, found.filter((s) => !knownIds.has(s.id)).length);
if (why !== null) {
  if (!opt["allow-few"]) {
    console.error(`Verdacht antwoord van de ANWB: ${why}. Niets geschreven.`);
    process.exit(1);
  }
  console.warn(`Vangnet uitgezet (--allow-few): ${why}.`);
}

const { stations, added, updated } = mergeStations(known, found);
const day = makeDayFile(stations, found);
mkdirSync(join(dataDir, "days"), { recursive: true });
const dayPath = join(dataDir, "days", `${today}.json`);
const again = existsSync(dayPath);
// Een tweede run op dezelfde dag vervangt de meting alleen als hij niet armer is: anders wist een half
// antwoord dat net door het vangnet komt een volledige dag.
const priceCount = (d) => Object.values(d).reduce((sum, row) => sum + row.filter((p) => p > 0).length, 0);
const keep = again && priceCount(day) < priceCount(readJson(dayPath, {}));
writeFileSync(stationsPath, stationsText(stations));
if (!keep) {
  writeFileSync(dayPath, objText(day));
  const timesPath = join(dataDir, "times.json");
  writeFileSync(timesPath, objText({ ...readJson(timesPath, {}), [today]: new Date().toISOString().replace(/\.\d+Z$/, "Z") }));
}
console.log(
  `${stationsPath}: ${stations.length} stations (${added} nieuw, ${updated} bijgewerkt); ` +
    `${dayPath}${keep ? " behouden (de eerdere meting van vandaag is voller)" : `${again ? " overschreven" : ""}: ${Object.keys(day).join(", ") || "geen brandstoffen"}`}`,
);

// ---- CBS (niet fataal) ------------------------------------------------------------------------
try {
  let add = {};
  if (opt.cbs) {
    add = parseCbs(JSON.parse(readFileSync(opt.cbs, "utf8")));
  } else {
    // OData v3 geeft per antwoord een beperkt aantal rijen en wijst dan met `odata.nextLink` door.
    let url = CBS_URL;
    // Hooguit 4 pagina's van 30 s: samen ruim binnen de tijdslimiet van de workflowstap, zodat een
    // hangend CBS de al geschreven ANWB-meting van vandaag niet meesleept.
    for (let page = 0; url && page < 4; page++) {
      const json = await getJson(url, 30_000);
      add = { ...add, ...parseCbs(json) };
      url = json["odata.nextLink"];
    }
  }
  const merged = mergeCbs(readJson(cbsPath, {}), add);
  writeFileSync(cbsPath, objText(merged));
  const dates = Object.keys(add).sort();
  console.log(`CBS: ${dates.length} dagen ontvangen (t/m ${dates.at(-1) ?? "—"}), ${Object.keys(merged).length} in ${cbsPath}`);
} catch (e) {
  console.warn(`Waarschuwing: CBS bijwerken mislukt, ${cbsPath} ongewijzigd: ${e instanceof Error ? e.message : e}`);
}
