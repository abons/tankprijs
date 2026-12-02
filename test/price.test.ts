import assert from "node:assert/strict";
import { test } from "node:test";

import { FRESH_DAYS, currentPrice, formatMilli } from "../src/core/price.js";

test("currentPrice: de laatste prijs in de laatste drie dagen, anders niets", () => {
  assert.equal(FRESH_DAYS, 3);
  assert.equal(currentPrice([2000, 2010, 2020, 2030]), 2030);
  assert.equal(currentPrice([2000, 2010, 0, 0]), 2010);
  // Vier dagen oud is niet meer actueel, ook al is het de laatste bekende prijs.
  assert.equal(currentPrice([2000, 0, 0, 0]), 0);
  assert.equal(currentPrice([]), 0);
});

test("formatMilli: komma, drie decimalen, streepje voor geen prijs", () => {
  assert.equal(formatMilli(2139), "2,139");
  assert.equal(formatMilli(899), "0,899");
  assert.equal(formatMilli(2000), "2,000");
  assert.equal(formatMilli(0), "—");
});
