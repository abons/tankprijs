import assert from "node:assert/strict";
import { test } from "node:test";

import { distanceKm, tileKey, tileX, tileY, tilesAround } from "../src/core/geo.js";

/** Afstand en kaartvakken. De vaste uitkomsten staan in vectors.test.ts; hier de eigenschappen. */

test("distanceKm: symmetrisch, nul op zichzelf, ±111 km per breedtegraad", () => {
  assert.equal(distanceKm(52, 5, 52, 5), 0);
  const ab = distanceKm(52.09, 5.12, 52.37, 4.9);
  assert.equal(ab, distanceKm(52.37, 4.9, 52.09, 5.12));
  assert.ok(Math.abs(distanceKm(52, 5, 53, 5) - 111.195) < 0.01);
  // Een lengtegraad is op onze breedte maar ±68 km.
  assert.ok(Math.abs(distanceKm(52, 5, 52, 6) - 68.5) < 0.5);
});

test("tileKey: de vakgrens hoort bij het vak erboven/rechts", () => {
  assert.equal(tileKey(52.0907, 5.1214), "260_17");
  assert.equal(tileY(52.2), 261);
  assert.equal(tileY(52.19999), 260);
  assert.equal(tileX(5.4), 18);
  assert.equal(tileX(5.39999), 17);
});

test("tilesAround: bevat altijd het eigen vak, gesorteerd, en groeit met de straal", () => {
  const small = tilesAround(52.0907, 5.1214, 1);
  assert.deepEqual(small, ["260_17"]);
  const big = tilesAround(52.0907, 5.1214, 15);
  assert.ok(big.includes("260_17"));
  assert.deepEqual([...big].sort(), big);
  assert.ok(big.length > small.length);
  // Het plan zegt "een straal tot 15 km raakt hooguit vier vakken"; dat klopt niet. De rechthoek is
  // 0,27° hoog en 0,44° breed, groter dan één vak (0,2 × 0,3), dus tot 3 × 3. Utrecht raakt er 6.
  assert.equal(big.length, 6);
  assert.ok(tilesAround(52.1, 5.25, 15).length <= 9);
});
