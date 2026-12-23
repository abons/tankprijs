import assert from "node:assert/strict";
import { test } from "node:test";

import { alignSeries, fold, nearby, nearestCity, otherMeasurement, parsePlaces, parseTile, searchPlaces } from "../src/core/nearby.js";
import type { Places, Tile, TileStation } from "../src/core/types.js";

const FROM = "2026-11-23";
const N = 10; // t/m 2026-12-02
const UTRECHT = [52.0907, 5.1214] as const;

/** Een station op [dKm] ten noorden van Utrecht met prijzen [p] (aangevuld met nullen vooraan). */
function st(id: string, dKm: number, p: number[], extra: Partial<TileStation> = {}): TileStation {
  const full = [...new Array<number>(N - p.length).fill(0), ...p];
  return { id, n: `Station ${id}`, a: "Weg 1", c: "Utrecht", lat: UTRECHT[0] + dKm / 111.195, lon: UTRECHT[1], p: full, ...extra };
}
const tile = (s: TileStation[], from = FROM, n = N): Tile => ({ v: 1, from, n, s });
const ids = (tiles: Tile[], r: number): string[] => nearby(tiles, ...UTRECHT, r, FROM, N).map((s) => s.id);

test("nearby: alleen binnen de straal, goedkoopste eerst, zonder actuele prijs onderaan", () => {
  const tiles = [
    tile([st("duur", 1, [2199]), st("ver", 7, [1899]), st("stil", 0.5, [1799, 0, 0, 0])]),
    tile([st("goedkoop", 3, [2099]), st("gisteren", 2, [2149, 0])]),
  ];
  // "stil" had de laagste prijs, maar vier dagen geleden: geen actuele prijs, dus onderaan.
  assert.deepEqual(ids(tiles, 5), ["goedkoop", "gisteren", "duur", "stil"]);
  assert.deepEqual(ids(tiles, 10), ["ver", "goedkoop", "gisteren", "duur", "stil"]);
  assert.deepEqual(ids(tiles, 0.1), []);
  const list = nearby(tiles, ...UTRECHT, 5, FROM, N);
  assert.equal(list[0]!.price, 2099);
  assert.equal(list[1]!.price, 2149, "een meting van gisteren telt nog");
  assert.equal(list[3]!.price, 0);
  assert.ok(Math.abs(list[0]!.km - 3) < 0.01);
});

test("nearby: gelijke prijs → dichtstbijzijnde eerst; zonder prijs ook op afstand", () => {
  const tiles = [tile([st("b", 4, [2099]), st("a", 1, [2099]), st("y", 3, [0]), st("x", 2, [0])])];
  assert.deepEqual(ids(tiles, 5), ["a", "b", "x", "y"]);
});

test("nearby: een id uit twee overlappende vakken komt één keer in de lijst", () => {
  const tiles = [tile([st("dubbel", 1, [2099]), st("a", 2, [2199])]), tile([st("dubbel", 1, [2099])])];
  assert.deepEqual(ids(tiles, 5), ["dubbel", "a"]);
  assert.deepEqual(ids([], 5), []);
});

test("alignSeries: een vak van de vorige publicatie schuift op datum, niet op index", () => {
  assert.deepEqual(alignSeries([1, 2, 3], "2026-12-01", "2026-12-01", 3), [1, 2, 3]);
  // Het vak begint een dag eerder dan het venster: de eerste dag valt eraf, de laatste is onbekend.
  assert.deepEqual(alignSeries([1, 2, 3], "2026-11-30", "2026-12-01", 3), [2, 3, 0]);
  assert.deepEqual(alignSeries([1, 2, 3], "2026-12-02", "2026-12-01", 3), [0, 1, 2]);
  // Te kort, te lang of kapot: altijd precies n lang.
  assert.deepEqual(alignSeries([5], "2026-12-01", "2026-12-01", 3), [5, 0, 0]);
  assert.deepEqual(alignSeries([1, 2, 3, 4, 5], "2026-12-01", "2026-12-01", 3), [1, 2, 3]);
  assert.deepEqual(alignSeries([1, 2], "kapot", "2026-12-01", 2), [0, 0]);
  assert.deepEqual(alignSeries([-5, Number.NaN, 7] as number[], "2026-12-01", "2026-12-01", 3), [0, 0, 7]);
});

test("nearby: een oud vak geeft gisteren als laatste prijs, niet een verschoven reeks", () => {
  // Vak loopt t/m 1 dec, het venster t/m 2 dec.
  const oud = tile([st("a", 1, [2000, 2010, 2020])], "2026-11-22", N);
  const list = nearby([oud], ...UTRECHT, 5, FROM, N);
  assert.deepEqual(list[0]!.p.slice(-4), [2000, 2010, 2020, 0]);
  assert.equal(list[0]!.price, 2020);
});

test("nearestCity: de plaats van het dichtstbijzijnde station met een plaatsnaam", () => {
  const tiles = [tile([st("a", 3, [1], { c: "De Bilt" }), st("b", 1, [1], { c: "" }), st("c", 2, [1], { c: "Utrecht" })])];
  assert.equal(nearestCity(tiles, ...UTRECHT), "Utrecht");
  assert.equal(nearestCity([], ...UTRECHT), null);
});

const PLACES: Places = [
  ["'s-Hertogenbosch", 51.69, 5.3],
  ["Amersfoort", 52.156, 5.387],
  ["Maastricht", 50.85, 5.69],
  ["Súdwest-Fryslân", 53.03, 5.66],
  ["Utrecht", 52.091, 5.122],
  ["Wijk bij Duurstede", 51.97, 5.34],
];
const names = (q: string, limit?: number): string[] => searchPlaces(PLACES, q, limit).map((p) => p[0]);

test("searchPlaces: zonder hoofdletters, met een deel van de naam, begin gaat voor", () => {
  assert.deepEqual(names("utrecht"), ["Utrecht"]);
  assert.deepEqual(names("UTR"), ["Utrecht"]);
  assert.deepEqual(names("recht"), ["Utrecht"]);
  // "a" begint Amersfoort; de rest bevat hem alleen.
  assert.equal(names("a")[0], "Amersfoort");
  assert.deepEqual(names("tr"), ["Maastricht", "Utrecht"]);
  assert.deepEqual(names("tr", 1), ["Maastricht"]);
  assert.deepEqual(names(""), []);
  assert.deepEqual(names("   "), []);
  assert.deepEqual(names("zzz"), []);
});

test("searchPlaces: accenten, apostrof en streepjes hoeven niet", () => {
  assert.deepEqual(names("s hertogenbosch"), ["'s-Hertogenbosch"]);
  assert.deepEqual(names("hertogen"), ["'s-Hertogenbosch"]);
  assert.deepEqual(names("sudwest fryslan"), ["Súdwest-Fryslân"]);
  assert.deepEqual(names("wijk bij"), ["Wijk bij Duurstede"]);
  assert.equal(fold("  Súdwest-Fryslân "), "sudwest fryslan");
});

test("parsePlaces en parseTile: wat de vorm niet heeft, valt weg", () => {
  assert.deepEqual(parsePlaces([["Utrecht", 52, 5], ["", 1, 2], ["x", "1", 2], null, "tekst"]), [["Utrecht", 52, 5]]);
  assert.deepEqual(parsePlaces({ geen: "lijst" }), []);
  assert.equal(parseTile(null), null);
  assert.equal(parseTile({ v: 1, from: FROM, n: N }), null);
  const t = parseTile({ v: 1, from: FROM, n: N, s: [st("a", 1, [1]), { id: "zonder positie", p: [] }, null, { ...st("b", 1, [1]), n: 5 }] });
  assert.deepEqual(t?.s.map((s) => s.id), ["a", "b"]);
  assert.equal(t?.s[1]!.n, "", "een naam die geen tekst is wordt leeg, niet een getal");
});

test("otherMeasurement: een vak van een eerdere meting van dezelfde dag, ook na parseTile", () => {
  const meta = { v: 1 as const, updated: "2026-12-22", from: FROM, n: N, nat: {}, measuredAt: "2026-12-22T15:00:00Z" };
  const tile = (measuredAt?: string): Tile => parseTile({ v: 1, from: FROM, n: N, measuredAt, s: [] })!;
  assert.equal(otherMeasurement(tile("2026-12-22T15:00:00Z"), meta), false);
  assert.equal(otherMeasurement(tile("2026-12-22T11:00:00Z"), meta), true);
  assert.equal(otherMeasurement(tile(), meta), true);
  assert.equal(otherMeasurement(tile(), { ...meta, measuredAt: undefined }), false);
});
