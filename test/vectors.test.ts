import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { addDays, dayDiff } from "../src/core/dates.js";
import { distanceKm, tileKey, tilesAround } from "../src/core/geo.js";
import { currentPrice } from "../src/core/price.js";

/**
 * De testvectoren van het datacontract. De Android-app rekent dezelfde vectoren na; klopt er hier één
 * niet meer, dan is ofwel de code ofwel het contract veranderd, en dan moet de andere lezer mee.
 * Pad relatief aan de repo-root: de tests draaien vanuit de root (`node --test "out/test/*.test.js"`).
 */
interface Vectors {
  v: number;
  tileKey: { lat: number; lon: number; key: string }[];
  tilesAround: { lat: number; lon: number; radiusKm: number; keys: string[] }[];
  distanceKm: { lat1: number; lon1: number; lat2: number; lon2: number; km: number }[];
  currentPrice: { p: number[]; price: number }[];
  dates: ({ date: string; add: number; result: string } | { from: string; to: string; dayDiff: number })[];
}

const V = JSON.parse(readFileSync("contracts/vectors-v1.json", "utf8")) as Vectors;

test("vectors-v1: versie en niet leeg", () => {
  assert.equal(V.v, 1);
  for (const k of ["tileKey", "tilesAround", "distanceKm", "currentPrice", "dates"] as const) {
    assert.ok(V[k].length > 0, k);
  }
});

test("vectors-v1: tileKey", () => {
  for (const t of V.tileKey) assert.equal(tileKey(t.lat, t.lon), t.key, JSON.stringify(t));
});

test("vectors-v1: tilesAround", () => {
  for (const t of V.tilesAround) assert.deepEqual(tilesAround(t.lat, t.lon, t.radiusKm), t.keys, JSON.stringify(t));
});

test("vectors-v1: distanceKm op 3 decimalen", () => {
  for (const t of V.distanceKm) {
    assert.equal(Number(distanceKm(t.lat1, t.lon1, t.lat2, t.lon2).toFixed(3)), t.km, JSON.stringify(t));
  }
});

test("vectors-v1: currentPrice", () => {
  for (const t of V.currentPrice) assert.equal(currentPrice(t.p), t.price, JSON.stringify(t));
});

test("vectors-v1: dates", () => {
  for (const t of V.dates) {
    if ("add" in t) assert.equal(addDays(t.date, t.add), t.result, JSON.stringify(t));
    else assert.equal(dayDiff(t.from, t.to), t.dayDiff, JSON.stringify(t));
  }
});
