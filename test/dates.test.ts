import assert from "node:assert/strict";
import { test } from "node:test";

import { addDays, amsterdamDate, dayDiff, dayMs, clockTime } from "../src/core/dates.js";

/** De kalenderdag in Nederland. Het dagbestand heet naar deze datum, dus een uur ernaast is een dag ernaast. */

test("amsterdamDate: winter is UTC+1, zomer UTC+2", () => {
  // 23:30 UTC in december is 00:30 de volgende dag in Nederland.
  assert.equal(amsterdamDate(Date.parse("2026-12-01T23:30:00Z")), "2026-12-02");
  assert.equal(amsterdamDate(Date.parse("2026-12-01T22:59:00Z")), "2026-12-01");
  // In juli zit de grens een uur eerder.
  assert.equal(amsterdamDate(Date.parse("2026-07-01T21:59:00Z")), "2026-07-01");
  assert.equal(amsterdamDate(Date.parse("2026-07-01T22:00:00Z")), "2026-07-02");
  // De meetmomenten van de workflow (10:37 UTC) vallen in beide seizoenen op dezelfde dag.
  assert.equal(amsterdamDate(Date.parse("2026-03-29T10:37:00Z")), "2026-03-29");
  assert.equal(amsterdamDate(Date.parse("2026-10-25T10:37:00Z")), "2026-10-25");
});

test("amsterdamDate: rond de wissel naar zomer- en wintertijd", () => {
  // 29 maart 2026, 01:00 UTC: de klok springt van 02:00 naar 03:00. De dag verandert niet.
  assert.equal(amsterdamDate(Date.parse("2026-03-28T22:59:00Z")), "2026-03-28");
  assert.equal(amsterdamDate(Date.parse("2026-03-28T23:00:00Z")), "2026-03-29");
  // 25 oktober 2026: in de nacht ervoor is middernacht nog zomertijd (22:00 UTC).
  assert.equal(amsterdamDate(Date.parse("2026-10-24T22:00:00Z")), "2026-10-25");
  assert.equal(amsterdamDate(Date.parse("2026-10-25T22:59:00Z")), "2026-10-25");
  assert.equal(amsterdamDate(Date.parse("2026-10-25T23:00:00Z")), "2026-10-26");
});

test("dayMs: alleen echte datums", () => {
  assert.equal(dayMs("2026-12-02"), Date.UTC(2026, 11, 2));
  assert.equal(dayMs("2024-02-29"), Date.UTC(2024, 1, 29));
  for (const bad of ["2026-02-29", "2026-13-01", "2026-1-01", "20261201", "", "2026-12-02T00:00"]) {
    assert.ok(Number.isNaN(dayMs(bad)), bad);
  }
});

test("addDays en dayDiff: jaargrens, schrikkeldag, zomertijd", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2027-02-28", 1), "2027-03-01");
  // Rekenen in UTC: de korte dag van 29 maart telt gewoon als één dag.
  assert.equal(addDays("2026-03-28", 2), "2026-03-30");
  assert.equal(dayDiff("2026-03-28", "2026-03-30"), 2);
  assert.equal(dayDiff("2027-12-02", "2028-12-02"), 366);
  assert.equal(dayDiff("2026-12-02", "2025-12-02"), -365);
});

test("clockTime: Nederlandse winter- en zomertijd, en onzin is null", () => {
  assert.equal(clockTime("2026-12-21T19:56:44Z"), "20:56");
  assert.equal(clockTime("2026-07-01T22:05:00Z"), "00:05");
  for (const bad of [undefined, "", "gisteren", "2026-12-21"]) assert.equal(clockTime(bad), null);
});
