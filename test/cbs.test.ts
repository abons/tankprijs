import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { cbsDate, findCbsColumns, mergeCbs, parseCbs } from "../src/core/cbs.js";

/** CBS 80416ned. ⚠️ De fixture is VERZONNEN, en de kolomnamen erin zijn uit het hoofd. */
const FIXTURE = JSON.parse(readFileSync("test/fixtures/cbs-verzonnen.json", "utf8")) as unknown;

test("parseCbs: dagen naar [EURO95, DIESEL, AUTOGAS] in Milli; maand en lege dag vallen weg", () => {
  assert.deepEqual(parseCbs(FIXTURE), {
    "2026-11-29": [2101, 1765, 889],
    "2026-11-30": [2104, 1768, 0],
  });
});

test("cbsDate: alleen dagen", () => {
  assert.equal(cbsDate("20251201"), "2025-12-01");
  assert.equal(cbsDate("2025-12-01"), "2025-12-01");
  assert.equal(cbsDate(" 20251201 "), "2025-12-01");
  for (const p of ["2025MM12", "2025JJ00", "2025W149", "", null, 20251201]) assert.equal(cbsDate(p), null, String(p));
});

test("findCbsColumns: op een deel van de naam, ongeacht het nummer erachter", () => {
  assert.deepEqual(findCbsColumns(["ID", "Perioden", "Lpg_7", "BenzineEuro95_5", "Diesel_6"]), ["BenzineEuro95_5", "Diesel_6", "Lpg_7"]);
  assert.deepEqual(findCbsColumns(["Perioden", "Euro_95"]), ["Euro_95", null, null]);
  assert.deepEqual(findCbsColumns(["Perioden"]), [null, null, null]);
});

test("parseCbs: geen brandstofkolom is een duidelijke fout met de sleutels die er wel zijn", () => {
  assert.throws(() => parseCbs({ value: [{ Perioden: "20251201", Benzine_1: 2.1 }] }), /geen kolom.*Perioden, Benzine_1/);
  assert.throws(() => parseCbs({ value: [] }), /geen `value`-rijen/);
  assert.throws(() => parseCbs(null), /geen `value`-rijen/);
});

test("parseCbs: een ontbrekende kolom is een reeks nullen, geen fout", () => {
  assert.deepEqual(parseCbs({ value: [{ Perioden: "20251201", BenzineEuro95_1: 2.139 }] }), { "2025-12-01": [2139, 0, 0] });
});

test("mergeCbs: nieuw wint, gesorteerd, kapotte regels uit het oude bestand vallen weg", () => {
  const old = { "2026-11-30": [2100, 1700, 800], "2026-11-01": [2000, 1600, 700], kapot: [1] };
  const merged = mergeCbs(old, { "2026-11-30": [2104, 1768, 0], "2026-12-01": [2110, 1770, 890] });
  assert.deepEqual(Object.keys(merged), ["2026-11-01", "2026-11-30", "2026-12-01"]);
  assert.deepEqual(merged["2026-11-30"], [2104, 1768, 0]);
});
