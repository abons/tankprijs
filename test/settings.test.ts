import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEFAULTS,
  packSeries,
  parseSaved,
  parseSettings,
  serializeSaved,
  serializeSettings,
  setKey,
  unpackSeries,
  type SavedSet,
  type Settings,
} from "../src/core/settings.js";

/** De opslag is van buiten: alles wat erin kan staan moet een werkende app opleveren. */

const UTRECHT = { name: "Utrecht", lat: 52.0907, lon: 5.1214 };

test("parseSettings: niets, onzin of een ander type geeft de standaard", () => {
  for (const raw of [null, "", "{", "null", "42", "[]", '"tekst"']) assert.deepEqual(parseSettings(raw), DEFAULTS, String(raw));
  assert.deepEqual(DEFAULTS, { fuel: "EURO95", radius: 5, place: null, period: 365, station: null });
  // De standaard zelf wordt niet uitgedeeld: wie het resultaat wijzigt, wijzigt de standaard niet.
  assert.notEqual(parseSettings(null), DEFAULTS);
});

test("parseSettings: heen en terug", () => {
  const s: Settings = { fuel: "DIESEL", radius: 15, place: UTRECHT, period: 90, station: "abc" };
  assert.deepEqual(parseSettings(serializeSettings(s)), s);
});

test("parseSettings: elk kapot veld valt apart terug, de rest blijft", () => {
  const s = parseSettings(JSON.stringify({ fuel: "KEROSINE", radius: 7, place: UTRECHT, period: "365", station: 12 }));
  assert.deepEqual(s, { ...DEFAULTS, place: UTRECHT });
  assert.equal(parseSettings(JSON.stringify({ radius: "5" })).radius, 5);
  assert.equal(parseSettings(JSON.stringify({ station: "" })).station, null);
});

test("parseSettings: een buurt zonder bruikbare positie is geen buurt", () => {
  const place = (p: unknown) => parseSettings(JSON.stringify({ place: p })).place;
  assert.equal(place({ name: "Nergens" }), null);
  assert.equal(place({ name: "Nul", lat: 0, lon: 0 }), null);
  assert.equal(place({ name: "Tekst", lat: "52", lon: "5" }), null);
  assert.equal(place("Utrecht"), null);
  // Zonder naam is de positie nog steeds goed.
  assert.deepEqual(place({ lat: 52.1, lon: 5.1 }), { name: "Mijn locatie", lat: 52.1, lon: 5.1 });
  assert.equal(place({ name: "x".repeat(500), lat: 52.1, lon: 5.1 })?.name.length, 80);
});

test("setKey: verandert met brandstof, straal en buurt, niet met periode of station", () => {
  const s: Settings = { ...DEFAULTS, place: UTRECHT };
  assert.equal(setKey(DEFAULTS), "");
  assert.equal(setKey(s), "EURO95|5|52.0907|5.1214");
  assert.equal(setKey({ ...s, period: 30, station: "x" }), setKey(s));
  assert.equal(setKey({ ...s, place: { ...UTRECHT, name: "Andere naam" } }), setKey(s), "de naam is geen plek");
  for (const other of [{ ...s, fuel: "DIESEL" as const }, { ...s, radius: 10 as const }, { ...s, place: { ...UTRECHT, lat: 52.2 } }]) {
    assert.notEqual(setKey(other), setKey(s));
  }
});

test("packSeries: nullen vooraan eraf, de rest als verschillen, en precies terug", () => {
  assert.deepEqual(packSeries([0, 0, 2099, 2099, 2109, 0, 2089]), { o: 2, d: "2099,0,10,-2109,2089" });
  assert.deepEqual(packSeries([0, 0, 0]), { o: 3, d: "" });
  assert.deepEqual(packSeries([]), { o: 0, d: "" });
  for (const p of [[0, 0, 2099, 2099, 2109, 0, 2089], [0, 0, 0], [1999], [5, 0, 0, 0]]) {
    const { o, d } = packSeries(p);
    assert.deepEqual(unpackSeries(o, d, p.length), p);
  }
});

test("unpackSeries: alles wat niet klopt is null, nooit een halve reeks", () => {
  assert.equal(unpackSeries(0, "1,2,3", 2), null, "langer dan het venster");
  assert.equal(unpackSeries(3, "1", 3), null);
  assert.equal(unpackSeries(-1, "1", 3), null);
  assert.equal(unpackSeries(0.5, "1", 3), null);
  assert.equal(unpackSeries("0", "1", 3), null);
  assert.equal(unpackSeries(0, [1], 3), null);
  assert.equal(unpackSeries(0, "1,,2", 3), null);
  assert.equal(unpackSeries(0, "1,x", 3), null);
  assert.equal(unpackSeries(0, "10,-20", 3), null, "een negatieve prijs");
  assert.equal(unpackSeries(0, "99999,99999", 3), null, "onzinnig hoog");
  assert.deepEqual(unpackSeries(1, "7", 3), [0, 7, 0], "korter mag: de rest is onbekend");
});

const N = 366;
const series = (start: number): number[] => Array.from({ length: N }, (_, i) => (i < start ? 0 : 2099 + ((i * 7) % 5) * 10));
const SET: SavedSet = {
  key: "EURO95|5|52.0907|5.1214",
  updated: "2026-12-02",
  from: "2025-12-02",
  n: N,
  nat: series(0).map((v, i) => (i > N - 10 ? 0 : v)),
  demo: false,
  stations: [
    { id: "a", n: 'Tango "Utrecht"', a: "Weg 1", c: "Utrecht", lat: 52.09, lon: 5.12, p: series(0) },
    { id: "b", n: "Shell", a: "", c: "", lat: 52.1, lon: 5.13, p: series(355) },
  ],
};

test("parseSaved: heen en terug, ook zonder landelijke reeks en met demo", () => {
  assert.deepEqual(parseSaved(serializeSaved(SET)), SET);
  const timed: SavedSet = { ...SET, measuredAt: "2026-12-02T15:09:33Z" };
  assert.deepEqual(parseSaved(serializeSaved(timed)), timed);
  const anders: SavedSet = { ...SET, nat: null, demo: true, stations: [] };
  assert.deepEqual(parseSaved(serializeSaved(anders)), anders);
});

test("de bewaarde set blijft klein: een jaar van een station is ruim onder 2 kB", () => {
  const year = { ...SET, nat: null, stations: [SET.stations[0]!] };
  assert.ok(serializeSaved(year).length < 2000, String(serializeSaved(year).length));
  // De eerste weken (elf dagen historie) kost een station bijna niets.
  const days = { ...SET, nat: null, stations: [SET.stations[1]!] };
  assert.ok(serializeSaved(days).length < 300, String(serializeSaved(days).length));
  // 150 stations met een vol jaar (een stad met de grootste straal) past ruim in localStorage (±5 MB).
  const city = { ...SET, stations: Array.from({ length: 150 }, (_, i) => ({ ...SET.stations[0]!, id: `s${i}` })) };
  assert.ok(serializeSaved(city).length < 300_000, String(serializeSaved(city).length));
});

test("parseSaved: geen, kapotte of oude opslag geeft null", () => {
  const raw = JSON.parse(serializeSaved(SET)) as Record<string, unknown>;
  const zonder = (patch: Record<string, unknown>) => parseSaved(JSON.stringify({ ...raw, ...patch }));
  for (const bad of [null, "", "{", "[]", "null", serializeSaved(SET).slice(0, 200)]) assert.equal(parseSaved(bad), null, String(bad));
  assert.equal(zonder({ sv: 0 }), null, "een andere opslagversie");
  assert.equal(zonder({ sv: undefined }), null);
  assert.equal(zonder({ key: "" }), null);
  assert.equal(zonder({ updated: "gisteren" }), null);
  assert.equal(zonder({ from: 20251202 }), null);
  assert.equal(zonder({ n: 0 }), null);
  assert.equal(zonder({ n: 1e9 }), null);
  assert.equal(zonder({ s: "geen lijst" }), null);
});

test("parseSaved: één kapot station valt weg, de rest blijft; een kapotte nat wordt null", () => {
  const raw = JSON.parse(serializeSaved(SET)) as { s: Array<Record<string, unknown>>; nat: unknown };
  raw.s[0]!.d = "2099,kapot";
  raw.s.push({ id: "c", lat: 52, lon: 5, o: 0, d: "" }, { id: "", lat: 52, lon: 5, o: 0, d: "" }, { id: "d", o: 0, d: "" });
  raw.nat = { o: 0, d: "x" };
  const set = parseSaved(JSON.stringify(raw));
  assert.deepEqual(set?.stations.map((s) => s.id), ["b", "c"]);
  assert.equal(set?.nat, null);
  // Ontbrekende tekstvelden worden leeg, zodat het scherm ze kan tekenen.
  assert.deepEqual([set?.stations[1]!.n, set?.stations[1]!.a, set?.stations[1]!.c], ["", "", ""]);
  assert.equal(set?.stations[1]!.p.length, N);
});
