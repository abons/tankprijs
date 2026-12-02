import assert from "node:assert/strict";
import { test } from "node:test";

import { CHART_W, MAX_GAP_DAYS, dayLabel, priceChart, segments, yAxis } from "../src/core/chart.js";

/** De grafiek is een string; getest wordt wat erin moet staan en wat de schaal teruggeeft. */

const FROM = "2025-12-02";
const N = 366; // laatste dag: 2026-12-02
const zeros = (): number[] => new Array<number>(N).fill(0);
/** Een reeks met prijs [v] op de laatste [k] dagen. */
const tail = (k: number, v = 2099): number[] => zeros().map((_, i) => (i >= N - k ? v : 0));
const base = { from: FROM, n: N, nat: null, days: 365, label: "Tango Utrecht, Euro 95" };
const count = (s: string, needle: string): number => s.split(needle).length - 1;

test("dayLabel: Nederlandse dag en maand, los van de taal van de machine", () => {
  assert.equal(dayLabel("2026-12-02"), "wo 2 dec");
  assert.equal(dayLabel("2026-03-01", true), "zo 1 mrt '26");
  assert.equal(dayLabel("geen datum"), "");
});

test("segments: de lijn loopt door over 7 ontbrekende dagen en breekt bij 8", () => {
  const p = zeros();
  p[10] = 2000;
  p[10 + MAX_GAP_DAYS + 1] = 2010; // precies 7 dagen ertussen
  assert.deepEqual(segments(p, 0, N - 1), [[10, 18]]);
  p[18] = 0;
  p[19] = 2010; // 8 dagen ertussen
  assert.deepEqual(segments(p, 0, N - 1), [[10], [19]]);
  // Buiten het bereik telt niet mee.
  assert.deepEqual(segments(p, 11, N - 1), [[19]]);
  assert.deepEqual(segments(zeros(), 0, N - 1), []);
});

test("yAxis: niet vanaf nul, nette stappen, en de waarden vallen er ruim binnen", () => {
  const a = yAxis(1859, 2299);
  assert.equal(a.step, 100);
  assert.ok(a.min > 0 && a.min <= 1859 - 40 && a.max >= 2299 + 40, JSON.stringify(a));
  assert.equal(a.min % a.step, 0);
  assert.ok((a.max - a.min) / a.step <= 7);
  // Eén vlakke prijs wordt geen as van een halve cent hoog.
  const flat = yAxis(2099, 2099);
  assert.ok(flat.max - flat.min >= 60, JSON.stringify(flat));
  assert.ok(flat.min < 2099 && flat.max > 2099);
  // LPG ligt laag; de as mag nooit onder nul.
  assert.ok(yAxis(5, 30).min >= 0);
});

test("niets te tekenen: geen meting en geen referentie geeft null", () => {
  assert.equal(priceChart({ ...base, p: zeros() }), null);
  assert.equal(priceChart({ ...base, p: tail(5), from: "kapot" }), null);
  // Een meting buiten de gekozen periode telt niet.
  const old = zeros();
  old[5] = 2000;
  assert.equal(priceChart({ ...base, p: old, days: 30 }), null);
});

test("de x-as blijft de gekozen periode, ook met tien dagen data", () => {
  for (const days of [30, 90, 365]) {
    const c = priceChart({ ...base, p: tail(10), days });
    assert.ok(c !== null);
    assert.equal(c.i1, N - 1);
    assert.equal(c.i0, N - 1 - days);
    assert.equal(c.count, 10);
    assert.equal(c.first, N - 10);
    assert.equal(c.last, N - 1);
    // De laatste dag staat rechts, het begin van de periode links, en ertussen loopt het lineair.
    assert.ok(c.x(c.i1) > CHART_W - 20 && c.x(c.i1) < CHART_W);
    assert.ok(c.x(c.i0) > 20 && c.x(c.i0) < 60);
    assert.equal(c.indexAt(c.x(N - 5)), N - 5);
    // Buiten de grafiek klemt de kruisdraad op de rand.
    assert.equal(c.indexAt(-50), c.i0);
    assert.equal(c.indexAt(CHART_W + 50), c.i1);
  }
});

test("een venster korter dan de periode: de as begint vóór de data, de index niet", () => {
  const c = priceChart({ from: "2026-11-23", n: 10, p: new Array<number>(10).fill(2099), nat: null, days: 365, label: "x" });
  assert.ok(c !== null);
  assert.equal(c.i0, 0);
  assert.equal(c.i1, 9);
  assert.equal(c.indexAt(0), 0);
  assert.ok(c.x(0) > CHART_W - 40, "tien dagen van een jaar staan helemaal rechts");
});

test("y: een hogere prijs staat hoger, en alles blijft binnen de viewBox", () => {
  const p = zeros().map((_, i) => 1900 + (i % 40) * 10);
  const c = priceChart({ ...base, p });
  assert.ok(c !== null);
  assert.ok(c.y(2200) < c.y(1900));
  assert.ok(c.y(2290) > 0 && c.y(1900) < 190);
});

test("een losse meting blijft zichtbaar als punt, een reeks is een pad", () => {
  const p = tail(10);
  p[100] = 2050; // één meting, ver van de rest
  const c = priceChart({ ...base, p });
  assert.ok(c !== null);
  assert.equal(count(c.svg, 'stroke="#7fd4a0"'), 1, "één stuk lijn");
  // Punt van de losse meting (r 2.5) naast de stip op de laatste prijs (r 4) en de kruisdraadstip (r 5).
  assert.equal(count(c.svg, 'r="2.5" fill="#7fd4a0"'), 1);
  assert.equal(count(c.svg, 'r="4" fill="#7fd4a0"'), 1);
});

test("referentielijn: alleen met een landelijke reeks, grijs, en hij bepaalt de as mee", () => {
  const nat = zeros().map((_, i) => (i < N - 10 ? 2300 : 0));
  const zonder = priceChart({ ...base, p: tail(10) });
  const met = priceChart({ ...base, p: tail(10), nat });
  assert.ok(zonder !== null && met !== null);
  assert.equal(count(zonder.svg, 'stroke="#8a8a8a"'), 0);
  assert.equal(count(met.svg, 'stroke="#8a8a8a"'), 1);
  assert.ok(met.y(2300) > 15, "de referentie valt binnen de as");
  assert.match(met.summary, /Landelijk gemiddelde op zo 22 nov: € 2,300/);
  // Alleen de referentie (station nog niet gemeten in deze periode): wel een grafiek, nul metingen.
  const alleen = priceChart({ ...base, p: zeros(), nat });
  assert.ok(alleen !== null);
  assert.equal(alleen.count, 0);
  assert.equal(alleen.last, -1);
  assert.match(alleen.summary, /geen metingen van dit station/);
});

test("labels bij laagste en hoogste prijs; één label als de prijs vlak is", () => {
  const p = tail(30, 2099);
  p[N - 20] = 1999;
  p[N - 8] = 2199;
  const c = priceChart({ ...base, p, days: 30 });
  assert.ok(c !== null);
  assert.ok(c.svg.includes(">1,999</text>") && c.svg.includes(">2,199</text>"));
  assert.match(c.summary, /Laatste prijs € 2,099, laagste € 1,999 op vr 13 nov, hoogste € 2,199 op wo 25 nov\./);
  const vlak = priceChart({ ...base, p: tail(10), days: 30 });
  assert.ok(vlak !== null);
  assert.equal(count(vlak.svg, ">2,099</text>"), 1);
});

test("een paar dagen op een jaar-as: geen labels erbovenop, op een maand-as wel", () => {
  const p = tail(10);
  p[N - 3] = 2199;
  const jaar = priceChart({ ...base, p });
  const maand = priceChart({ ...base, p, days: 30 });
  assert.ok(jaar !== null && maand !== null);
  assert.equal(jaar.cramped, true);
  assert.ok(!jaar.svg.includes(">2,199</text>"));
  assert.match(jaar.summary, /hoogste € 2,199/, "het tekstalternatief noemt ze nog wel");
  assert.equal(maand.cramped, false);
  assert.ok(maand.svg.includes(">2,199</text>"));
});

test("de assen: maanden bij een jaar, maandagen bij een maand", () => {
  const p = zeros().map(() => 2099);
  const jaar = priceChart({ ...base, p });
  const maand = priceChart({ ...base, p, days: 30 });
  assert.ok(jaar !== null && maand !== null);
  for (const m of ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov"]) assert.ok(jaar.svg.includes(`>${m}</text>`), m);
  // 2026-11-30 is een maandag.
  assert.ok(maand.svg.includes(">30 nov</text>") && maand.svg.includes(">9 nov</text>"));
  assert.ok(!maand.svg.includes(">jun</text>"));
});

test("het tekstalternatief staat in de SVG en tekst van buiten is onschadelijk", () => {
  const c = priceChart({ ...base, p: tail(10), label: `<img src=x onerror=alert(1)> "Shell" & co` });
  assert.ok(c !== null);
  assert.ok(c.svg.includes('role="img"') && c.svg.includes('aria-label="Prijsverloop &lt;img'));
  assert.ok(!c.svg.includes("<img"));
  assert.ok(c.svg.includes("&quot;Shell&quot; &amp; co"));
  for (const id of ["tc-cross", "tc-dot", "tc-nat"]) assert.ok(c.svg.includes(`id="${id}"`), id);
});
