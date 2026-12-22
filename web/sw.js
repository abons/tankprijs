/* Twee soorten verzoeken, twee regels.
 *
 * De shell (de pagina met de app erin, en de iconen) is cache-first: de app moet openen zonder op het net te wachten,
 * ook bij de pomp zonder bereik. VERSION wordt bij elke build door `scripts/build.mjs` gestempeld
 * (hier staat de letterlijke `v1` die hij zoekt); `skipWaiting`/`clients.claim` plus de reload in
 * main.ts maken dat een nieuwe versie zichzelf doorzet in plaats van achter een oude tab te wachten.
 *
 * Alles onder `data/` is netwerk-eerst: de meting van vandaag mag nooit achter die van gisteren
 * blijven hangen. De cache is daar alleen het vangnet voor als het net niet antwoordt. De app tekent
 * zelf al uit localStorage voordat hij iets vraagt, dus netwerk-eerst kost geen opentijd. */
const VERSION = "v1";
/* Eén vaste naam: de data overleeft een nieuwe shell, anders is na elke deploy het vangnet leeg. */
const DATA = "data";
/* Geen app.js: de bouwstap zet de bundel in de pagina zelf (zie scripts/build.mjs). */
const SHELL = ["./", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png"];
const DATA_PREFIX = new URL("data/", self.registration.scope).pathname;

self.addEventListener("install", (e) => {
  self.skipWaiting();
  // `cache: "reload"`: Pages geeft de bestanden 10 minuten max-age, en een gewone `addAll` pakt daardoor
  // een oud `app.js` uit de HTTP-cache naast nieuwe HTML (bij e-charge gezien: tikken deden niets).
  const shell = caches.open(VERSION).then((c) => c.addAll(SHELL.map((url) => new Request(url, { cache: "reload" }))));
  // De plaatsnamen vraagt de app bij het eerste bezoek al vóór deze worker de pagina bestuurt, dus die
  // komen anders niet in het vangnet. Mislukt dit, dan installeert de worker gewoon.
  const places = caches.open(DATA).then((c) => c.add(new Request("data/places.json", { cache: "no-cache" }))).catch(() => {});
  e.waitUntil(Promise.all([shell, places]));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== DATA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith(DATA_PREFIX)) {
    e.respondWith(
      fetch(e.request).then((resp) => {
        // Alleen een goed antwoord bewaren. Een 404 is hier een geldig antwoord ("leeg vak") en gaat
        // gewoon door naar de app, maar hoort niet in het vangnet: offline is dan "weet ik niet".
        if (resp.ok) {
          const copy = resp.clone();
          e.waitUntil(caches.open(DATA).then((c) => c.put(e.request, copy)));
        }
        return resp;
      }).catch(() => caches.match(e.request, { cacheName: DATA }).then((hit) => {
        if (!hit) return Response.error();
        // Het vangnet zegt erbij dat het het vangnet is: de app toont dan "verversen lukte niet" in
        // plaats van te doen alsof hij net heeft nagevraagd.
        const headers = new Headers(hit.headers);
        headers.set("x-vangnet", "1");
        return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers });
      }))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request, { cacheName: VERSION }).then(
      (hit) =>
        hit ??
        fetch(e.request).then((resp) => {
          if (resp.ok) {
            const copy = resp.clone();
            e.waitUntil(caches.open(VERSION).then((c) => c.put(e.request, copy)));
          }
          return resp;
        })
    )
  );
});
