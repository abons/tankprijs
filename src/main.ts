import { CHART_W, dayLabel, priceChart, type PriceChart } from "./core/chart.js";
import { addDays, amsterdamDate, clockTime, dayDiff, dayMs } from "./core/dates.js";
import { tilesAround } from "./core/geo.js";
import { byPrice, nearby, nearestCity, otherMeasurement, parsePlaces, parseTile, searchPlaces, withDistance, type Near } from "./core/nearby.js";
import { formatMilli } from "./core/price.js";
import {
  PERIODS,
  RADII,
  parseSaved,
  parseSettings,
  serializeSaved,
  serializeSettings,
  setKey,
  type Place,
  type SavedSet,
  type Settings,
} from "./core/settings.js";
import { FUELS, FUEL_LABEL, type Fuel, type Meta, type Milli, type Places, type Tile } from "./core/types.js";

/**
 * Het scherm. De volgorde hieronder ís het ontwerp: eerst de opslag lezen en tekenen (synchroon,
 * vóór de eerste tekening van de browser), dan pas het net. Wie de app opent ziet dus meteen de
 * prijzen van de vorige keer, en een nieuwe meting schuift er daarna onder zonder dat er iets
 * verspringt. Geen GPS bij openen: de buurt is bewaard.
 */

const K_SETTINGS = "tankprijs.settings";
const K_SET = "tankprijs.set";
/** Naam van een GPS-buurt tot het dichtstbijzijnde station bekend is; daarna heet hij naar die plaats. */
const GPS_NAME = "Mijn locatie";

const el = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
const km = (v: number): string => `${v.toFixed(1).replace(".", ",")} km`;

/** localStorage kan ontbreken of weigeren (privémodus, vol, uitgezet): dan werkt de app zonder geheugen. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------------------------
// Toestand
// ---------------------------------------------------------------------------------------------

let settings: Settings = parseSettings(read(K_SETTINGS));
/** De set op het scherm; hoort bij `shown.key`, niet per se bij de instellingen van nu. */
let shown: SavedSet | null = parseSaved(read(K_SET));
let near: Near[] = [];
let chart: PriceChart | null = null;
/** De reeks in de grafiek, voor de uitlezing. */
let chartSeries: readonly Milli[] = [];
/** De dag onder de kruisdraad, of `null`. */
let pointed: number | null = null;
type Net = "idle" | "loading" | "failed";
let net: Net = "idle";

const saveSettings = (): void => void write(K_SETTINGS, serializeSettings(settings));

/**
 * De set bewaren voor de volgende keer openen. Een volle opslag is geen fout van de gebruiker: dan
 * gaat de oude set weg (liever geen set dan een halve) en opent de app de volgende keer via het net.
 */
function saveSet(): void {
  if (shown === null || write(K_SET, serializeSaved(shown))) return;
  try {
    localStorage.removeItem(K_SET);
  } catch {
    /* geen opslag: niets te doen */
  }
}

const matches = (): boolean => shown !== null && settings.place !== null && shown.key === setKey(settings);

// ---------------------------------------------------------------------------------------------
// Tekenen
// ---------------------------------------------------------------------------------------------

const app = el("app");
const titleOut = el("title");
const demoOut = el("demo");
const chartCard = el("chartcard");
const nameOut = el("stname");
const readoutOut = el("readout");
const chartBox = el("chart");
const legendNat = el("legnat");
const chartNote = el("chartnote");
const listHead = el("listhead");
const listOut = el("list");
const emptyOut = el("empty");
const statusOut = el("status");
const periodButtons = Array.from(el("periods").querySelectorAll("button"));

/** Het station in de grafiek: het gekozen als dat in de lijst staat, anders het goedkoopste. */
const selected = (): Near | null => near.find((s) => s.id === settings.station) ?? near[0] ?? null;

function renderHead(): void {
  const place = settings.place;
  titleOut.textContent =
    place === null ? "Tankprijs · kies je buurt" : `${FUEL_LABEL[settings.fuel]} · ${settings.radius} km · ${place.name}`;
}

function renderChart(): void {
  const st = selected();
  pointed = null;
  if (shown === null || st === null) {
    chart = null;
    chartCard.hidden = true;
    return;
  }
  chartCard.hidden = false;
  nameOut.textContent = st.n || "Station";
  for (const b of periodButtons) b.setAttribute("aria-pressed", String(Number(b.dataset.days) === settings.period));
  chartSeries = st.p;
  chart = priceChart({
    from: shown.from,
    n: shown.n,
    p: st.p,
    nat: shown.nat,
    days: settings.period,
    label: `${st.n}, ${FUEL_LABEL[settings.fuel]}`,
  });
  legendNat.hidden = shown.nat === null;
  chartBox.innerHTML = chart === null ? `<p class="none">Nog geen prijzen van dit station in deze periode.</p>` : chart.svg;
  readout(null);

  // Wat er aan de grafiek ontbreekt, in één regel. De historie bestaat pas sinds de verzamelaar
  // loopt: een bijna lege grafiek is geen storing en dat moet er staan.
  const notes: string[] = [];
  if (st.price === 0) notes.push("Geen actuele prijs: dit station is de laatste dagen niet gemeten.");
  if (chart !== null && chart.count > 0 && chart.first - chart.i0 > Math.max(7, settings.period * 0.1)) {
    notes.push(
      `Van dit station zijn er prijzen vanaf ${dayLabel(addDays(shown.from, chart.first), true)}. ` +
        "De historie begint bij de start van de app en groeit elke dag mee." +
        (chart.cramped ? " Met 1M zie je de eerste dagen beter." : ""),
    );
  } else if (chart !== null && chart.count === 0) {
    notes.push("Nog geen metingen van dit station in deze periode; de historie groeit vanaf de start van de app.");
  }
  chartNote.hidden = notes.length === 0;
  chartNote.textContent = notes.join(" ");
}

/** De regel boven de grafiek: de dag onder de kruisdraad, of zonder kruisdraad de laatste meting. */
function readout(i: number | null): void {
  const svg = chartBox.querySelector("svg");
  if (shown === null || chart === null || svg === null) {
    readoutOut.textContent = "";
    return;
  }
  const at = i ?? (chart.last >= 0 ? chart.last : chart.i1);
  const own = chartSeries[at] ?? 0;
  const nat = shown.nat?.[at] ?? 0;
  // Zonder kruisdraad: de laatste meting, kort. Het landelijke cijfer hoort daar niet bij, want het
  // CBS loopt een week achter en op die dag staat er dus bijna altijd niets.
  const date = dayLabel(addDays(shown.from, at), true);
  const price = own > 0 ? `€ ${formatMilli(own)}` : "geen meting";
  readoutOut.innerHTML =
    i === null
      ? own > 0 ? `Laatste meting <b>${dayLabel(addDays(shown.from, at))}</b> · ${price}` : ""
      : `<b>${date}</b> · ${price}` + (shown.nat === null ? "" : ` · landelijk ${nat > 0 ? `€ ${formatMilli(nat)}` : "—"}`);

  const set = (id: string, on: boolean, attrs: Record<string, number>): void => {
    const node = svg.querySelector(id);
    if (node === null) return;
    node.setAttribute("visibility", on ? "visible" : "hidden");
    if (on) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v.toFixed(1));
  };
  const xx = i === null ? 0 : chart.x(i);
  set("#tc-cross", i !== null, { x1: xx, x2: xx });
  set("#tc-dot", i !== null && own > 0, { cx: xx, cy: chart.y(own) });
  set("#tc-nat", i !== null && nat > 0, { cx: xx, cy: chart.y(nat) });
}

function point(i: number | null): void {
  pointed = i;
  readout(i);
}

function renderList(): void {
  const place = settings.place;
  const sel = selected();
  if (shown === null || place === null || near.length === 0) {
    listHead.hidden = true;
    listOut.hidden = true;
    listOut.innerHTML = "";
    return;
  }
  listHead.hidden = false;
  listOut.hidden = false;
  listHead.textContent = `${near.length} ${near.length === 1 ? "station" : "stations"} binnen ${settings.radius} km, goedkoopste eerst`;
  listOut.innerHTML = near
    .map((s, i) => {
      const on = s === sel;
      const where = [s.a, s.c].filter((t) => t !== "").join(", ");
      const price =
        s.price > 0
          ? `<span class="pr"${i === 0 ? ' elementtiming="prijs"' : ""}><small>€</small>${formatMilli(s.price)}</span>`
          : `<span class="pr no" aria-hidden="true">—</span>`;
      const tag = on ? "in grafiek" : s.price > 0 ? "" : "geen actuele prijs";
      return (
        `<li><button type="button" class="st" data-id="${esc(s.id)}" aria-pressed="${on}">` +
        `<span class="l"><span class="nm">${esc(s.n || "Station")}</span>` +
        `<span class="ad">${where === "" ? "" : `<span>${esc(where)}</span>`}<span>${where === "" ? "" : " · "}${km(s.km)}</span></span></span>` +
        `<span class="r">${price}<span class="tag">${on && s.price === 0 ? "geen actuele prijs · " : ""}${tag}</span></span>` +
        `</button></li>`
      );
    })
    .join("");
}

/** De lege en foutstanden: elk met zijn eigen zin en, waar dat kan, de knop die het oplost. */
function renderEmpty(): void {
  const place = settings.place;
  let html = "";
  if (place === null) {
    html =
      `<p><b>Kies je buurt</b></p><p>Dan zie je hier de prijzen bij de tankstations om je heen.</p>` +
      `<button type="button" class="btn pri" data-act="settings">Buurt kiezen</button>`;
  } else if (!matches()) {
    // Er is (nog) geen set voor deze instellingen: of hij komt eraan, of het net deed het niet.
    html =
      net === "failed"
        ? `<p><b>Geen verbinding</b></p><p>Er zijn nog geen prijzen van ${esc(FUEL_LABEL[settings.fuel])} bewaard voor ${esc(place.name)}, en ophalen lukt nu niet. ` +
          `Zodra je weer bereik hebt, staan ze er.</p><button type="button" class="btn pri" data-act="retry">Opnieuw proberen</button>`
        : `<p>Prijzen ophalen…</p>`;
  } else if (near.length === 0) {
    const bigger = RADII.find((r) => r > settings.radius);
    const fuel = esc(FUEL_LABEL[settings.fuel]);
    html =
      `<p><b>Geen stations met ${fuel} binnen ${settings.radius} km van ${esc(place.name)}</b></p>` +
      (bigger === undefined
        ? `<p>Ook de grootste straal levert niets op. Kies een andere buurt of een andere brandstof.</p>` +
          `<button type="button" class="btn pri" data-act="settings">Instellingen</button>`
        : `<p>Een grotere straal vindt er meestal wel een paar.</p>` +
          `<button type="button" class="btn pri" data-act="radius" data-r="${bigger}">Zoek binnen ${bigger} km</button>`);
  }
  emptyOut.hidden = html === "";
  emptyOut.innerHTML = html;
}

function renderStatus(): void {
  demoOut.hidden = !(shown !== null && shown.demo);
  if (shown === null || !matches()) {
    statusOut.textContent = "";
    return;
  }
  const age = dayDiff(shown.updated, amsterdamDate(Date.now()));
  const time = clockTime(shown.measuredAt);
  let html = `Prijzen van ${esc(dayLabel(shown.updated))}${time === null ? "" : `, opgehaald om ${time}`}`;
  if (net === "failed") {
    html =
      `<span class="warn">Verversen lukte niet (geen verbinding?). Je ziet de bewaarde prijzen van ${esc(dayLabel(shown.updated))}.</span> ` +
      `<button type="button" class="link" data-act="retry">Opnieuw proberen</button>`;
  } else if (age > 2) {
    // De verzamelaar kan stilvallen (bron dicht, workflow uitgeschakeld); de datum alleen valt niet op.
    html += ` <span class="warn">(${age} dagen oud: de dagelijkse meting loopt achter)</span>`;
  }
  statusOut.innerHTML = html;
}

function render(): void {
  // Een set van een andere brandstof of buurt blijft staan tot de nieuwe er is, gedimd; alleen bij
  // een fout verdwijnt hij, want dan zou hij voor het antwoord doorgaan.
  const stale = !matches();
  const place = settings.place;
  near =
    shown !== null && place !== null && !(stale && net !== "loading")
      ? shown.stations.map((s) => withDistance(s, place.lat, place.lon)).sort(byPrice)
      : [];
  app.classList.toggle("busy", stale && net === "loading" && near.length > 0);
  renderHead();
  renderChart();
  renderList();
  renderEmpty();
  if (near.length > 0 && stale) emptyOut.hidden = true;
  renderStatus();
}

// ---------------------------------------------------------------------------------------------
// Het net
// ---------------------------------------------------------------------------------------------

/**
 * JSON ophalen; `null` bij een 404 (voor een vak betekent dat "leeg"). `no-cache` laat de browser
 * altijd bij de server navragen: Pages geeft tien minuten max-age, en een vak uit de HTTP-cache naast
 * verse meta zou een dag lang als "bijgewerkt" bewaard blijven.
 */
async function getJson(url: string): Promise<unknown> {
  const signal = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(15_000) : undefined;
  const resp = await fetch(url, { cache: "no-cache", signal });
  if (resp.status === 404) return null;
  if (!resp.ok) throw new Error(`${url}: ${resp.status}`);
  // De service worker gaf zijn bewaarde kopie omdat het net niet antwoordde (zie sw.js).
  if (resp.headers.get("x-vangnet") !== null) fromCache = true;
  return resp.json();
}
/** Of er sinds het begin van de lopende verversing een antwoord uit het vangnet kwam. */
let fromCache = false;

function parseMeta(v: unknown): Meta {
  const m = v as Partial<Meta> | null;
  if (m === null || typeof m !== "object" || m.v !== 1 || Number.isNaN(dayMs(String(m.updated))) || Number.isNaN(dayMs(String(m.from)))) {
    throw new Error("meta.json: onbekende vorm");
  }
  if (typeof m.n !== "number" || !Number.isInteger(m.n) || m.n < 1) throw new Error("meta.json: n");
  const measuredAt = typeof m.measuredAt === "string" ? m.measuredAt : undefined;
  return { v: 1, updated: m.updated!, measuredAt, from: m.from!, n: m.n, nat: typeof m.nat === "object" && m.nat !== null ? m.nat : {}, demo: m.demo === true };
}

/** Vakken die deze sessie al zijn opgehaald, per publicatie: een andere straal kost dan geen verzoek. */
const tileCache = new Map<string, Tile | null>();

async function loadTiles(fuel: Fuel, keys: string[], meta: Meta): Promise<Tile[]> {
  const publication = `${meta.updated} ${meta.measuredAt ?? ""}`;
  const tiles = await Promise.all(
    keys.map(async (key) => {
      const id = `${publication}/${fuel}/${key}`;
      const hit = tileCache.get(id);
      if (hit !== undefined) return hit;
      const raw = await getJson(`data/${fuel}/${key}.json`);
      const tile = raw === null ? null : parseTile(raw);
      if (raw !== null && tile === null) throw new Error(`vak ${key}: onbekende vorm`);
      // Een kopie uit het vangnet kan van een oudere publicatie zijn: niet onthouden, straks opnieuw vragen.
      if (!fromCache && (tile === null || !otherMeasurement(tile, meta))) tileCache.set(id, tile);
      return tile;
    }),
  );
  return tiles.filter((t): t is Tile => t !== null);
}

let seq = 0;
let lastCheck = 0;

/**
 * Kijken of er een nieuwe meting is, en alleen dan de vakken ophalen. Het scherm staat er al (uit de
 * opslag); dit vervangt hem hoogstens. Een antwoord dat binnenkomt nadat de instellingen alweer
 * veranderd zijn, wordt weggegooid.
 */
async function refresh(): Promise<void> {
  const place = settings.place;
  if (place === null) return;
  const my = ++seq;
  const key = setKey(settings);
  const { fuel, radius } = settings;
  net = "loading";
  fromCache = false;
  if (!matches()) render();
  try {
    const meta = parseMeta(await getJson("data/meta.json"));
    if (my !== seq) return;
    lastCheck = Date.now();
    const have = shown !== null && shown.key === key;
    if (have && shown!.updated >= meta.updated && shown!.measuredAt === meta.measuredAt && shown!.from === meta.from && shown!.demo === (meta.demo === true)) {
      net = fromCache ? "failed" : "idle";
      renderStatus();
      return;
    }
    const tiles = await loadTiles(fuel, tilesAround(place.lat, place.lon, radius), meta);
    if (my !== seq) return;
    // Een vak dat nog van de vorige publicatie is (de server wisselt niet alle bestanden in één
    // tel): de set krijgt dan de oudste datum, zodat de volgende keer openen opnieuw vraagt.
    let updated = meta.updated;
    for (const t of tiles) {
      const end = addDays(t.from, t.n - 1);
      if (end < updated) updated = end;
    }
    if (place.name === GPS_NAME) {
      const city = nearestCity(tiles, place.lat, place.lon);
      if (city !== null && settings.place === place) {
        settings = { ...settings, place: { ...place, name: city } };
        saveSettings();
      }
    }
    const nat = meta.nat[fuel];
    shown = {
      key,
      updated,
      // Alleen als alle vakken van deze meting zijn; anders klopt het tijdstip niet bij de prijzen, en zonder
      // tijdstip vraagt de volgende verversing ze opnieuw.
      ...(updated === meta.updated && meta.measuredAt !== undefined && !tiles.some((t) => otherMeasurement(t, meta)) ? { measuredAt: meta.measuredAt } : {}),
      from: meta.from,
      n: meta.n,
      nat: Array.isArray(nat) && nat.some((v) => v > 0) ? nat : null,
      demo: meta.demo === true,
      stations: nearby(tiles, place.lat, place.lon, radius, meta.from, meta.n),
    };
    net = fromCache ? "failed" : "idle";
    saveSet();
    render();
  } catch {
    if (my !== seq) return;
    net = "failed";
    render();
  }
}

// ---------------------------------------------------------------------------------------------
// Bediening
// ---------------------------------------------------------------------------------------------

function change(patch: Partial<Settings>): void {
  const before = setKey(settings);
  settings = { ...settings, ...patch };
  saveSettings();
  if (setKey(settings) !== before) {
    render();
    void refresh();
  } else {
    render();
  }
}

listOut.addEventListener("click", (e) => {
  const button = (e.target as Element).closest<HTMLElement>("button[data-id]");
  if (button === null) return;
  settings = { ...settings, station: button.dataset.id ?? null };
  saveSettings();
  // Alleen de markering en de grafiek: de lijst opnieuw opbouwen zou de focus van de knop afhalen.
  for (const b of listOut.querySelectorAll<HTMLElement>("button[data-id]")) {
    const on = b === button;
    b.setAttribute("aria-pressed", String(on));
    const s = near.find((x) => x.id === b.dataset.id);
    const tag = b.querySelector(".tag");
    if (tag !== null && s !== undefined) tag.textContent = (s.price === 0 ? (on ? "geen actuele prijs · " : "geen actuele prijs") : "") + (on ? "in grafiek" : "");
  }
  renderChart();
});

for (const b of periodButtons) {
  b.addEventListener("click", () => {
    const days = PERIODS.find((p) => p === Number(b.dataset.days));
    if (days === undefined) return;
    settings = { ...settings, period: days };
    saveSettings();
    renderChart();
  });
}

/** Vinger of muis op de grafiek: kruisdraad en de prijs van die dag in de regel erboven. */
function pointAt(e: PointerEvent): void {
  const svg = chartBox.querySelector("svg");
  if (chart === null || svg === null) return;
  const rect = svg.getBoundingClientRect();
  if (rect.width === 0) return;
  point(chart.indexAt(((e.clientX - rect.left) * CHART_W) / rect.width));
}
chartBox.addEventListener("pointerdown", pointAt);
chartBox.addEventListener("pointermove", pointAt);
// De muis neemt zijn kruisdraad mee als hij weggaat; een vinger laat hem staan, want die bedekt
// tijdens het aanwijzen precies het punt dat je wilde lezen.
chartBox.addEventListener("pointerleave", (e) => {
  if (e.pointerType === "mouse") point(null);
});
chartBox.addEventListener("keydown", (e) => {
  if (chart === null) return;
  const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
  if (e.key === "Escape") point(null);
  if (step === 0) return;
  e.preventDefault();
  const start = pointed ?? (chart.last >= 0 ? chart.last : chart.i1) - step;
  point(Math.min(chart.i1, Math.max(chart.i0, start + step)));
});

function act(e: Event): void {
  const button = (e.target as Element).closest<HTMLElement>("button[data-act]");
  if (button === null) return;
  const what = button.dataset.act;
  if (what === "settings") openSettings();
  if (what === "retry") void refresh();
  if (what === "radius") {
    const r = RADII.find((x) => x === Number(button.dataset.r));
    if (r !== undefined) change({ radius: r });
  }
}
emptyOut.addEventListener("click", act);
statusOut.addEventListener("click", act);

// ---------------------------------------------------------------------------------------------
// Instellingen
// ---------------------------------------------------------------------------------------------

const dialog = el<HTMLDialogElement>("settings");
const fuelSelect = el<HTMLSelectElement>("fuel");
const radiiBox = el("radii");
const placeNow = el("placenow");
const gpsButton = el<HTMLButtonElement>("gps");
const queryInput = el<HTMLInputElement>("q");
const resultsOut = el("results");
const msgOut = el("msg");

fuelSelect.innerHTML = FUELS.map((f) => `<option value="${f}">${esc(FUEL_LABEL[f])}</option>`).join("");
radiiBox.innerHTML = RADII.map((r) => `<button type="button" data-r="${r}">${r} km</button>`).join("");

/** `null` = nog niet gevraagd. Pas ophalen als de dialoog opent: openen van de app heeft ze niet nodig. */
let places: Places | null = null;
let placesLoading = false;

function renderSettings(): void {
  fuelSelect.value = settings.fuel;
  for (const b of radiiBox.querySelectorAll<HTMLElement>("button")) b.setAttribute("aria-pressed", String(Number(b.dataset.r) === settings.radius));
  placeNow.textContent = settings.place?.name ?? "nog niet gekozen";
  el("intro").hidden = settings.place !== null;
}

function renderResults(): void {
  const q = queryInput.value.trim();
  if (q === "") {
    resultsOut.innerHTML = "";
    return;
  }
  if (places === null) return; // komt eraan; `loadPlaces` tekent opnieuw
  const found = searchPlaces(places, q);
  resultsOut.innerHTML = found.map((p, i) => `<li><button type="button" data-i="${i}">${esc(p[0])}</button></li>`).join("");
  msgOut.textContent = found.length === 0 ? `Geen plaats gevonden met "${q}". Alleen plaatsen met een tankstation staan in de lijst.` : "";
}

async function loadPlaces(): Promise<void> {
  if (places !== null || placesLoading) return;
  placesLoading = true;
  try {
    places = parsePlaces(await getJson("data/places.json"));
    renderResults();
  } catch {
    msgOut.textContent = "De plaatsnamen zijn nu niet op te halen (geen verbinding?). Probeer het straks opnieuw.";
  } finally {
    placesLoading = false;
  }
}

function openSettings(): void {
  renderSettings();
  queryInput.value = "";
  resultsOut.innerHTML = "";
  msgOut.textContent = "";
  if (!dialog.open) dialog.showModal();
  void loadPlaces();
}

function choosePlace(place: Place): void {
  // Een andere buurt is een andere lijst: de keuze voor de grafiek valt terug op het goedkoopste.
  change({ place, station: null });
  dialog.close();
}

el("head").addEventListener("click", openSettings);
el("done").addEventListener("click", () => dialog.close());
// Tikken naast de dialoog sluit hem. Op de plek en niet op `e.target`: de opvulling ván de dialoog
// is ook "de dialoog zelf", en dan sluit een tik net naast een knop hem ongevraagd.
dialog.addEventListener("click", (e) => {
  const r = dialog.getBoundingClientRect();
  if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
});
fuelSelect.addEventListener("change", () => {
  const fuel = FUELS.find((f) => f === fuelSelect.value);
  if (fuel !== undefined) change({ fuel });
});
radiiBox.addEventListener("click", (e) => {
  const r = RADII.find((x) => x === Number((e.target as HTMLElement).dataset.r));
  if (r === undefined) return;
  change({ radius: r });
  renderSettings();
});
queryInput.addEventListener("input", () => {
  msgOut.textContent = "";
  renderResults();
  void loadPlaces();
});
const pick = (i: number): void => {
  const p = places === null ? undefined : searchPlaces(places, queryInput.value)[i];
  if (p !== undefined) choosePlace({ name: p[0], lat: p[1], lon: p[2] });
};
queryInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    pick(0);
  }
});
resultsOut.addEventListener("click", (e) => {
  const i = (e.target as HTMLElement).dataset.i;
  if (i !== undefined) pick(Number(i));
});

/** GPS: alleen hier, op de knop. Eén keer vragen, de plek bewaren, daarna nooit meer bij openen. */
gpsButton.addEventListener("click", () => {
  if (!("geolocation" in navigator)) {
    msgOut.textContent = "Dit toestel geeft geen locatie door. Zoek hieronder je plaats.";
    return;
  }
  gpsButton.disabled = true;
  msgOut.textContent = "Locatie bepalen…";
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      gpsButton.disabled = false;
      msgOut.textContent = "";
      // Drie decimalen is ±100 m: ruim genoeg voor een straal in kilometers, en er staat geen huisadres in de opslag.
      const round = (v: number): number => Math.round(v * 1000) / 1000;
      choosePlace({ name: GPS_NAME, lat: round(pos.coords.latitude), lon: round(pos.coords.longitude) });
    },
    (err) => {
      gpsButton.disabled = false;
      msgOut.textContent =
        err.code === err.PERMISSION_DENIED
          ? "Je locatie is niet vrijgegeven. Sta locatie toe voor deze site, of zoek hieronder je plaats."
          : err.code === err.TIMEOUT
            ? "Je locatie bepalen duurde te lang. Probeer het opnieuw, of zoek hieronder je plaats."
            : "Je locatie is nu niet te bepalen. Zoek hieronder je plaats.";
    },
    { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 },
  );
});

// ---------------------------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------------------------

// 1. Tekenen uit de opslag. Synchroon: de browser heeft nog niets getekend, dus het eerste beeld
//    is meteen het scherm met prijzen.
render();
performance.mark("tankprijs-getekend");

// 2. Dan pas het net, of bij een eerste bezoek de buurtkeuze.
if (settings.place === null) openSettings();
else void refresh();

// Een geïnstalleerde app blijft dagen in het geheugen: terugkomen is ook "openen".
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && settings.place !== null && Date.now() - lastCheck > 10 * 60_000) void refresh();
});
window.addEventListener("online", () => {
  if (net !== "idle") void refresh();
});

if ("serviceWorker" in navigator) {
  /**
   * Eén reload zodra een *nieuwe* worker een al bestuurde pagina overneemt, anders blijft een oude
   * bundel hangen.
   *
   * ⚠️ Alleen als er nu al een controller is. Bij het allereerste bezoek is de pagina nog
   * onbestuurd, en dan levert `clients.claim()` in `sw.js` óók een `controllerchange` op: zonder
   * deze vlag herlaadt het eerste bezoek zichzelf, midden in het kiezen van een buurt.
   */
  const hadController = navigator.serviceWorker.controller !== null;
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    location.reload();
  });
  void navigator.serviceWorker.register("sw.js");
}
