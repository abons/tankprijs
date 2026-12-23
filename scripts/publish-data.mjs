// Van data/ (wat de verzamelaar commit) naar build/data/ (wat Pages publiceert, contracts/data-v1.md).
// Draait als laatste stap van `npm run build`, na scripts/build.mjs.
//
//   node scripts/publish-data.mjs [--data <map>] [--out <map>]
//
// Zonder dagbestanden komt er een geldige lege publicatie: meta.json met een venster tot vandaag en
// een lege `nat`, en een lege places.json. Een app die meta.json niet kan lezen, kan niets tonen; een
// lege meta zegt "nog geen data", en dat kan hij wel.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

const { addDays, amsterdamDate } = await import("../out/src/core/dates.js");
const { buildMeta, buildPlaces, buildTiles, windowDates } = await import("../out/src/core/tiles.js");

const { values: opt } = parseArgs({
  options: { data: { type: "string", default: "data" }, out: { type: "string", default: "build/data" } },
});

const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback);
const write = (path, value) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value));
};

const daysDir = join(opt.data, "days");
const dayNames = existsSync(daysDir) ? readdirSync(daysDir).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort() : [];
const stations = readJson(join(opt.data, "stations.json"), []);
const cbs = readJson(join(opt.data, "cbs.json"), {});

// Een oude publicatie eerst weg: een vak dat vandaag leeg is, moet een 404 worden, geen oud bestand.
rmSync(opt.out, { recursive: true, force: true });
mkdirSync(opt.out, { recursive: true });

const last = dayNames.at(-1);
if (last === undefined || !Array.isArray(stations) || stations.length === 0) {
  // Gisteren, niet vandaag: wie de app opent vóór de eerste meting bewaart anders een lege set met
  // de datum van vandaag, en ziet de echte meting van diezelfde dag dan niet als nieuwer.
  const meta = buildMeta(addDays(amsterdamDate(Date.now()), -1), {});
  write(join(opt.out, "meta.json"), meta);
  write(join(opt.out, "places.json"), []);
  console.log(`LET OP: geen dagbestanden of stations in ${opt.data}/ — lege publicatie in ${opt.out}/ (venster ${meta.from} t/m ${meta.updated}).`);
  process.exit(0);
}

const updated = last.slice(0, 10);
const window = new Set(windowDates(updated));
const days = {};
for (const f of dayNames) {
  const date = f.slice(0, 10);
  if (window.has(date)) days[date] = readJson(join(daysDir, f), {});
}

const measuredAt = readJson(join(opt.data, "times.json"), {})[updated];
const meta = buildMeta(updated, cbs, undefined, measuredAt);
const tiles = buildTiles(stations, days, updated, undefined, measuredAt);
const places = buildPlaces(stations);
write(join(opt.out, "meta.json"), meta);
for (const [key, tile] of tiles) write(join(opt.out, `${key}.json`), tile);
write(join(opt.out, "places.json"), places);

console.log(
  `${opt.out}/: venster ${meta.from} t/m ${meta.updated} (${Object.keys(days).length} van ${meta.n} dagen met data), ` +
    `${tiles.size} vakken, ${places.length} plaatsen, CBS: ${Object.keys(meta.nat).join(", ") || "geen"}`,
);
