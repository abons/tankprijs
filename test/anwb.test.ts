import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { MIN_FIRST_RUN, implausible, parseAnwb, type AnwbCounts } from "../src/core/anwb.js";

/**
 * Het ANWB-antwoord. ⚠️ De fixture is VERZONNEN (de vorm uit Pumperly, de inhoud bedacht): deze tests
 * bewijzen dat de parser doet wat wij denken, niet dat de ANWB antwoordt wat wij denken.
 */
const FIXTURE = JSON.parse(readFileSync("test/fixtures/anwb-verzonnen.json", "utf8")) as unknown;

test("parseAnwb: de verzonnen fixture, met alles wat wegvalt geteld", () => {
  const { stations, counts } = parseAnwb(FIXTURE);
  assert.deepEqual(counts, { rows: 8, stations: 5, withPrice: 4, prices: 7, skippedPrices: 5, foreign: 2, invalid: 1 });
  assert.deepEqual(
    stations.map((s) => s.id),
    ["verzonnen-utrecht-oost", "verzonnen-utrecht-west", "verzonnen-zonder-prijzen", "verzonnen-onzinprijzen", "verzonnen-zonder-adres"],
  );
  const [oost] = stations;
  assert.deepEqual(oost, {
    id: "verzonnen-utrecht-oost",
    n: "Voorbeeld Utrecht Oost",
    a: "Voorbeeldweg 1",
    c: "Utrecht",
    lat: 52.0907,
    lon: 5.1214,
    // Euro per liter → duizendsten; ADBLUE is geen brandstof van ons en valt weg.
    prices: { EURO95: 2139, DIESEL: 1789, AUTOGAS: 899 },
  });
});

test("parseAnwb: onzinprijzen vallen weg, de rest van het station blijft", () => {
  const { stations } = parseAnwb(FIXTURE);
  // 213.9 (centen?), "1.799" (tekst), 0, en USD weg; alleen Euro 98 blijft.
  assert.deepEqual(stations.find((s) => s.id === "verzonnen-onzinprijzen")?.prices, { EURO98: 2309 });
  assert.deepEqual(stations.find((s) => s.id === "verzonnen-zonder-prijzen")?.prices, {});
});

test("parseAnwb: zonder adres beslissen de coördinaten, en lege velden zijn lege tekst", () => {
  const { stations } = parseAnwb(FIXTURE);
  const s = stations.find((x) => x.id === "verzonnen-zonder-adres");
  assert.deepEqual(s, { id: "verzonnen-zonder-adres", n: "Voorbeeld zonder adres", a: "", c: "", lat: 50.8514, lon: 5.691, prices: { DIESEL: 1749 } });
});

test("parseAnwb: buitenland op landcode of op coördinaten", () => {
  const row = (iso3: string | undefined, lat: number, lon: number) => ({
    id: `x${lat}${lon}${iso3}`,
    coordinates: { latitude: lat, longitude: lon },
    title: "x",
    address: iso3 === undefined ? {} : { iso3CountryCode: iso3 },
  });
  const { counts } = parseAnwb({
    value: [row("NLD", 52, 5), row("nld", 52, 5.1), row("BEL", 51.2, 4.4), row("DEU", 52, 6.9), row(undefined, 52, 7.5), row(undefined, 50.6, 5.7), row("NLD", 53.7, 6)],
  });
  assert.equal(counts.stations, 2);
  assert.equal(counts.foreign, 5);
});

test("parseAnwb: onbruikbare regels en dubbele id's tellen als onbruikbaar, crashen niet", () => {
  const good = { id: "a", coordinates: { latitude: 52, longitude: 5 }, prices: [{ fuelType: "EURO95", value: 2.1, currency: "EUR" }] };
  const { stations, counts } = parseAnwb({
    value: [good, { ...good, prices: [] }, null, 7, "x", { id: "" , coordinates: { latitude: 52, longitude: 5 } },
      { id: "b", coordinates: { latitude: "52", longitude: 5 } }, { id: "c" }, { id: 42, coordinates: { latitude: 52, longitude: 5 }, prices: "nee" }],
  });
  assert.deepEqual(stations.map((s) => s.id), ["a", "42"]);
  // Het eerste exemplaar van "a" wint; het tweede telt als onbruikbaar.
  assert.deepEqual(stations[0]?.prices, { EURO95: 2100 });
  assert.equal(stations[0]?.n, "");
  assert.equal(counts.invalid, 7);
  assert.equal(counts.rows, 9);
});

test("parseAnwb: geen lijst is nul stations, geen uitzondering", () => {
  for (const json of [null, undefined, 1, "x", [], {}, { value: "x" }, { value: {} }]) {
    assert.equal(parseAnwb(json).stations.length, 0, String(json));
  }
});

test("parseAnwb: een prijs in centen valt helemaal weg, en dan ziet het vangnet het", () => {
  const value = Array.from({ length: 2000 }, (_, i) => ({
    id: `s${i}`,
    coordinates: { latitude: 52, longitude: 5 },
    prices: [{ fuelType: "EURO95", value: 213.9, currency: "EUR" }],
  }));
  const { counts } = parseAnwb({ value });
  assert.equal(counts.withPrice, 0);
  assert.equal(counts.skippedPrices, 2000);
  assert.notEqual(implausible(counts, 0), null);
  assert.notEqual(implausible(counts, 1800), null);
});

test("implausible: vooral onbekende id's bij een bestaande lijst wordt geweigerd", () => {
  const counts: AnwbCounts = { rows: 0, stations: 4000, withPrice: 4000, prices: 0, skippedPrices: 0, foreign: 0, invalid: 0 };
  assert.match(implausible(counts, 4000, 2001) ?? "", /onbekend id/);
  assert.equal(implausible(counts, 4000, 2000), null);
  assert.equal(implausible(counts, 0, 4000), null);
});

test("implausible: lege lijst vraagt een echt landelijk antwoord, daarna minstens de helft", () => {
  const c = (withPrice: number): AnwbCounts => ({ rows: 0, stations: withPrice, withPrice, prices: 0, skippedPrices: 0, foreign: 0, invalid: 0 });
  assert.match(implausible(c(MIN_FIRST_RUN - 1), 0) ?? "", /lege stationslijst/);
  assert.equal(implausible(c(MIN_FIRST_RUN), 0), null);
  assert.equal(implausible(c(2000), 4000), null);
  assert.match(implausible(c(1999), 4000) ?? "", /helft van de 4000/);
  assert.equal(implausible(c(4), 8), null);
  assert.notEqual(implausible(c(4), 9), null);
});
