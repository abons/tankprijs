import assert from "node:assert/strict";
import { test } from "node:test";

import { addDays } from "../src/core/dates.js";
import { buildMeta, buildPlaces, buildTiles, windowDates } from "../src/core/tiles.js";
import { WINDOW_DAYS, type DayFile, type Station } from "../src/core/types.js";

/** Van data/ naar de gepubliceerde bestanden. Met een venster van 5 dagen, zodat de verwachting leesbaar blijft. */

test("windowDates: 366 dagen tot en met de laatste meting, ook over een schrikkeldag", () => {
  const w = windowDates("2028-03-01");
  assert.equal(w.length, WINDOW_DAYS);
  assert.equal(w[0], "2027-03-02");
  assert.equal(w.at(-1), "2028-03-01");
  assert.equal(w[364], "2028-02-29");
  // Zonder schrikkeldag begint het venster een jaar terug op dezelfde datum.
  assert.equal(windowDates("2026-12-02")[0], "2025-12-02");
});

test("windowDates: over de jaargrens", () => {
  assert.deepEqual(windowDates("2027-01-02", 5), ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
});

const st = (id: string, c: string, lat: number, lon: number): Station => ({ id, n: `naam ${id}`, a: `adres ${id}`, c, lat, lon });
// A en B in dezelfde plaats maar in verschillende vakken; C (Houten) verschijnt halverwege het venster;
// D heeft alleen een prijs van vóór het venster; E heeft geen plaats.
const STATIONS = [
  st("A", "Utrecht", 52.0907, 5.1214), // 260_17
  st("B", "Utrecht", 52.0801, 5.0855), // 260_16
  st("C", "Houten", 52.03, 5.17), // 260_17
  st("D", "Amsterdam", 52.3676, 4.9041), // 261_16
  st("E", "", 52.5, 5.5),
];
const DAYS: Record<string, DayFile> = {
  // Vóór het venster: telt niet mee.
  "2026-12-28": { EURO95: [2090, 1990, 0, 2300] },
  // Dagbestanden van vóór C en D zijn korter dan de lijst: de rest is 0.
  "2026-12-29": { EURO95: [2100, 2000] },
  // 2026-12-30 ontbreekt: de verzamelaar draaide niet.
  "2026-12-31": { EURO95: [2110, 0] },
  "2027-01-01": { EURO95: [2120, 2010, 2200, 0, 0], DIESEL: [0, 0, 1800, 0, 0] },
  "2027-01-02": { EURO95: [0, 2020, 2210, 0, 0] },
};

test("buildTiles: per brandstof en vak, uitgelijnd op het venster, gaten en korte dagen = 0", () => {
  const tiles = buildTiles(STATIONS, DAYS, "2027-01-02", 5);
  assert.deepEqual([...tiles.keys()].sort(), ["DIESEL/260_17", "EURO95/260_16", "EURO95/260_17"]);
  const head = { v: 1, from: "2026-12-29", n: 5 };
  assert.deepEqual(tiles.get("EURO95/260_17"), {
    ...head,
    s: [
      { ...STATIONS[0], p: [2100, 0, 2110, 2120, 0] },
      { ...STATIONS[2], p: [0, 0, 0, 2200, 2210] },
    ],
  });
  assert.deepEqual(tiles.get("EURO95/260_16"), { ...head, s: [{ ...STATIONS[1], p: [2000, 0, 0, 2010, 2020] }] });
  assert.deepEqual(tiles.get("DIESEL/260_17"), { ...head, s: [{ ...STATIONS[2], p: [0, 0, 0, 1800, 0] }] });
});

test("buildTiles: onzin in een dagbestand telt als geen prijs", () => {
  const days = { "2027-01-02": { EURO95: [2100.5, -1, "2100", null, 2200] } } as unknown as Record<string, DayFile>;
  const tiles = buildTiles(STATIONS, days, "2027-01-02", 1);
  // Alleen E (2200) heeft een echte prijs; A t/m D vallen weg.
  assert.deepEqual([...tiles.keys()], ["EURO95/262_18"]);
  assert.deepEqual(tiles.get("EURO95/262_18")?.s.map((s) => s.id), ["E"]);
});

test("buildTiles: geen stations of geen dagen is geen vak", () => {
  assert.equal(buildTiles([], DAYS, "2027-01-02", 5).size, 0);
  assert.equal(buildTiles(STATIONS, {}, "2027-01-02", 5).size, 0);
});

test("buildMeta: venster en CBS-reeks erop uitgelijnd; een brandstof zonder reeks ontbreekt", () => {
  const cbs = { "2026-12-01": [1, 1, 1], "2026-12-30": [2101, 1765, 889], "2026-12-31": [2102, 1766, 0] };
  assert.deepEqual(buildMeta("2027-01-02", cbs, 5), {
    v: 1,
    updated: "2027-01-02",
    from: "2026-12-29",
    n: 5,
    nat: { EURO95: [0, 2101, 2102, 0, 0], DIESEL: [0, 1765, 1766, 0, 0], AUTOGAS: [0, 889, 0, 0, 0] },
  });
  assert.deepEqual(buildMeta("2027-01-02", { "2027-01-01": [2100, 0, 0] }, 5).nat, { EURO95: [0, 0, 0, 2100, 0] });
  const empty = buildMeta("2026-12-02", {});
  assert.deepEqual(empty, { v: 1, updated: "2026-12-02", from: "2025-12-02", n: 366, nat: {} });
  assert.equal(addDays(empty.from, empty.n - 1), empty.updated);
});

test("buildPlaces: gemiddelde per plaats op 3 decimalen, gesorteerd, zonder naamloze", () => {
  assert.deepEqual(buildPlaces(STATIONS), [
    ["Amsterdam", 52.368, 4.904],
    ["Houten", 52.03, 5.17],
    // (52.0907 + 52.0801) / 2 en (5.1214 + 5.0855) / 2: twee vakken, één plaats.
    ["Utrecht", 52.085, 5.103],
  ]);
  assert.deepEqual(buildPlaces([]), []);
});

test("buildPlaces: alleen andere hoofdletters is dezelfde plaats, in de meest voorkomende schrijfwijze", () => {
  const at = (id: string, c: string) => st(id, c, 51.97, 5.32);
  const names = (...c: string[]) => buildPlaces(c.map((x, i) => at(String(i), x))).map((p) => p[0]);
  assert.deepEqual(names("Wijk Bij Duurstede", "Wijk bij Duurstede"), ["Wijk bij Duurstede"]);
  assert.deepEqual(names("Wijk Bij Duurstede", "Wijk Bij Duurstede", "Wijk bij Duurstede"), ["Wijk Bij Duurstede"]);
});

test("buildPlaces: dezelfde naam ver uit elkaar blijft twee plaatsen, met de buurplaats erbij", () => {
  const st = (id: string, c: string, lat: number, lon: number) => ({ id, n: id, a: "", c, lat, lon });
  const places = buildPlaces([
    st("a", "Hengelo", 52.2658, 6.7931), // Overijssel
    st("b", "Hengelo", 52.2701, 6.8003),
    st("c", "Hengelo", 52.0506, 6.3097), // Gelderland
    st("d", "Borne", 52.3, 6.75),
    st("e", "Zelhem", 52.006, 6.348),
  ]);
  assert.deepEqual(places.map((p) => p[0]), ["Borne", "Hengelo (bij Borne)", "Hengelo (bij Zelhem)", "Zelhem"]);
  const ov = places.find((p) => p[0] === "Hengelo (bij Borne)")!;
  assert.equal(ov[1], 52.268);
  // Twee stations van één plaats dicht bij elkaar blijven één regel zonder toevoeging.
  assert.deepEqual(buildPlaces([st("a", "Utrecht", 52.09, 5.12), st("b", "Utrecht", 52.11, 5.07)]).map((p) => p[0]), ["Utrecht"]);
});
