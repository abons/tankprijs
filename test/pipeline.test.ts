import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { addDays, amsterdamDate } from "../src/core/dates.js";
import { tileKey } from "../src/core/geo.js";
import { CBS_FUELS, FUELS, type Meta, type Places, type Station, type Tile } from "../src/core/types.js";

/**
 * De twee scripts achter elkaar, zoals de workflow ze draait, maar uit de VERZONNEN fixtures en in een
 * tijdelijke map: `data/` in de repo blijft onaangeroerd. Toetst de bestanden aan het contract.
 */

const tmp = mkdtempSync(join(tmpdir(), "tankprijs-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

const run = (script: string, ...args: string[]) => spawnSync(process.execPath, [`scripts/${script}`, ...args], { encoding: "utf8" });
const json = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;
const FIX = ["--anwb", "test/fixtures/anwb-verzonnen.json", "--cbs", "test/fixtures/cbs-verzonnen.json"];

test("collect: het vangnet weigert een klein antwoord en schrijft dan niets", () => {
  const data = join(tmp, "vangnet");
  const r = run("collect.mjs", ...FIX, "--data", data);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /Verdacht antwoord.*Niets geschreven/);
  assert.equal(existsSync(data), false);
});

test("collect: een kapot ANWB-antwoord is fataal", () => {
  const data = join(tmp, "kapot");
  const r = run("collect.mjs", "--anwb", "bestaat/niet.json", "--data", data, "--allow-few");
  assert.equal(r.status, 1);
  assert.equal(existsSync(data), false);
});

test("collect → publish-data: geldige bestanden volgens contracts/data-v1.md", () => {
  const data = join(tmp, "data");
  const out = join(tmp, "build-data");
  const today = amsterdamDate(Date.now());

  for (let i = 0; i < 2; i++) {
    // Twee keer op dezelfde dag: hetzelfde dagbestand, dezelfde lijst.
    const r = run("collect.mjs", ...FIX, "--data", data, "--allow-few");
    assert.equal(r.status, 0, r.stderr);
  }
  assert.deepEqual(readdirSync(join(data, "days")), [`${today}.json`]);
  const stations = json<Station[]>(join(data, "stations.json"));
  assert.equal(stations.length, 5);
  // Eén station per regel, voor leesbare diffs.
  assert.equal(readFileSync(join(data, "stations.json"), "utf8").split("\n").length, 5 + 3);
  assert.deepEqual(json(join(data, "cbs.json")), { "2026-11-29": [2101, 1765, 889], "2026-11-30": [2104, 1768, 0] });

  const r = run("publish-data.mjs", "--data", data, "--out", out);
  assert.equal(r.status, 0, r.stderr);

  const meta = json<Meta>(join(out, "meta.json"));
  assert.equal(meta.v, 1);
  assert.equal(meta.updated, today);
  assert.match(meta.measuredAt ?? "", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
  assert.equal(meta.n, 366);
  assert.equal(json<{ measuredAt?: string }>(join(out, "EURO95", readdirSync(join(out, "EURO95"))[0]!)).measuredAt, meta.measuredAt);
  for (const [fuel, series] of Object.entries(meta.nat)) {
    assert.ok((CBS_FUELS as readonly string[]).includes(fuel), fuel);
    assert.equal(series.length, meta.n);
  }

  const files: string[] = [];
  for (const fuel of readdirSync(out).filter((f) => !f.endsWith(".json"))) {
    assert.ok((FUELS as readonly string[]).includes(fuel), fuel);
    for (const f of readdirSync(join(out, fuel))) {
      files.push(`${fuel}/${f}`);
      const tile = json<Tile>(join(out, fuel, f));
      assert.equal(tile.v, 1);
      assert.equal(tile.from, meta.from);
      assert.equal(tile.n, meta.n);
      assert.ok(tile.s.length > 0);
      for (const s of tile.s) {
        assert.equal(`${tileKey(s.lat, s.lon)}.json`, f);
        assert.equal(s.p.length, meta.n);
        assert.ok(s.p.every((x) => Number.isInteger(x) && x >= 0));
        assert.ok(s.p.some((x) => x > 0));
        // Vandaag is de laatste plek van het venster.
        assert.ok((s.p.at(-1) ?? 0) > 0);
      }
    }
  }
  assert.deepEqual(files.sort(), ["AUTOGAS/260_17.json", "DIESEL/254_18.json", "DIESEL/260_17.json", "EURO95/260_16.json", "EURO95/260_17.json", "EURO98/260_16.json", "EURO98/266_21.json"]);

  const places = json<Places>(join(out, "places.json"));
  assert.deepEqual(places.map((p) => p[0]), ["Amsterdam", "Groningen", "Utrecht"]);
});

test("collect: een armere tweede run van dezelfde dag laat het dagbestand staan", () => {
  const data = join(tmp, "armer");
  const day = join(data, "days", `${amsterdamDate(Date.now())}.json`);
  assert.equal(run("collect.mjs", ...FIX, "--data", data, "--allow-few").status, 0);
  const full = readFileSync(day, "utf8");

  const poor = JSON.parse(readFileSync("test/fixtures/anwb-verzonnen.json", "utf8")) as { value: { prices?: unknown[] }[] };
  poor.value.find((r) => (r.prices?.length ?? 0) > 0)!.prices = [];
  const file = join(tmp, "armer.json");
  writeFileSync(file, JSON.stringify(poor));

  const r = run("collect.mjs", "--anwb", file, "--cbs", "test/fixtures/cbs-verzonnen.json", "--data", data, "--allow-few");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /behouden/);
  assert.equal(readFileSync(day, "utf8"), full);
});

test("publish-data: zonder data/ een geldige lege publicatie", () => {
  const out = join(tmp, "leeg-out");
  const r = run("publish-data.mjs", "--data", join(tmp, "bestaat-niet"), "--out", out);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /lege publicatie/);
  const meta = json<Meta>(join(out, "meta.json"));
  assert.deepEqual({ v: meta.v, n: meta.n, nat: meta.nat, updated: meta.updated }, { v: 1, n: 366, nat: {}, updated: addDays(amsterdamDate(Date.now()), -1) });
  // Gisteren en niet vandaag: de echte meting van vandaag moet voor een lezer nieuwer zijn dan de lege stand.
  assert.deepEqual(json(join(out, "places.json")), []);
  assert.deepEqual(readdirSync(out).sort(), ["meta.json", "places.json"]);
});
