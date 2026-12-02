import assert from "node:assert/strict";
import { test } from "node:test";

import type { AnwbStation } from "../src/core/anwb.js";
import { makeDayFile, mergeStations } from "../src/core/store.js";
import type { Station } from "../src/core/types.js";

/** De stationslijst: de index is de historie, dus alleen toevoegen. */

const st = (id: string, extra: Partial<Station> = {}): Station => ({ id, n: `naam ${id}`, a: `adres ${id}`, c: "Utrecht", lat: 52.09, lon: 5.12, ...extra });
const found = (id: string, prices: AnwbStation["prices"], extra: Partial<Station> = {}): AnwbStation => ({ ...st(id, extra), prices });

test("mergeStations: nieuwe achteraan, bestaande houden hun index, niets verdwijnt", () => {
  const known = [st("a"), st("b"), st("c")];
  const r = mergeStations(known, [found("d", {}), found("b", {}), found("e", {})]);
  assert.deepEqual(r.stations.map((s) => s.id), ["a", "b", "c", "d", "e"]);
  assert.equal(r.added, 2);
  assert.equal(r.updated, 0);
  // De invoer blijft onaangeroerd.
  assert.equal(known.length, 3);
});

test("mergeStations: naam en adres op hun plek bijgewerkt; lege velden en coördinaten niet", () => {
  const known = [st("a"), st("b")];
  const r = mergeStations(known, [found("b", {}, { n: "Nieuw merk", a: "", c: "", lat: 53, lon: 6 })]);
  assert.deepEqual(r.stations[1], { ...st("b"), n: "Nieuw merk" });
  assert.equal(r.updated, 1);
  assert.equal(known[1]?.n, "naam b");
  // Alleen lege velden: geen wijziging, en dus ook niet geteld.
  assert.equal(mergeStations(known, [found("a", {}, { n: "", a: "", c: "" })]).updated, 0);
});

test("makeDayFile: uitgelijnd op de index, 0 zonder prijs, brandstof zonder prijs ontbreekt", () => {
  const { stations } = mergeStations([st("a"), st("b"), st("c")], []);
  const day = makeDayFile(stations, [found("c", { EURO95: 2139, DIESEL: 1789 }), found("a", { EURO95: 2119 }), found("b", {})]);
  assert.deepEqual(day, { EURO95: [2119, 0, 2139], DIESEL: [0, 0, 1789] });
  // Vaste sleutelvolgorde (die van FUELS), ongeacht de volgorde in het antwoord.
  assert.deepEqual(Object.keys(makeDayFile(stations, [found("a", { DIESEL: 1700, EURO95: 2000 })])), ["EURO95", "DIESEL"]);
});

test("makeDayFile: een station dat de ANWB vandaag niet meldt, krijgt overal 0", () => {
  const known = [st("weg"), st("blijft")];
  const today = [found("blijft", { EURO95: 2100 }), found("nieuw", { EURO95: 2200 })];
  const { stations } = mergeStations(known, today);
  assert.deepEqual(makeDayFile(stations, today), { EURO95: [0, 2100, 2200] });
});
