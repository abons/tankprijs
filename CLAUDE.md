# Tankprijs — samenvatting voor een nieuwe sessie

Een kleine PWA (plain TypeScript + DOM, esbuild) die de huidige brandstofprijs en het prijsverloop
over een jaar toont voor tankstations in de buurt, plus voorwerk voor een native Android-app in
`android/`. Model voor de webkant: `abons/e-charge`; voor Android: `abons/wordguesser-src`.
Doc-split zoals de zusters: `README.md` (wat, hoe bouwen), dit bestand (regels), `design.md`
(keuzes), `todo.md` (alleen wat open is). `plan.md` is de achtergrond.

## Staande regels

- **Snel openen is het doel.** De app tekent eerst de bewaarde set uit `localStorage` en vraagt
  daarna pas het net. Geen framework, geen grafiekbibliotheek, geen webfont, geen runtime-dependency.
  Geen GPS bij het openen: locatie alleen op de knop in de instellingen.
- **`contracts/data-v1.md` is een contract** tussen de bouwstap, de PWA en de Android-app. De typen
  staan in `src/core/types.ts`, de testvectoren in `contracts/vectors-v1.json`. Een wijziging die
  een lezer breekt, krijgt een nieuw versienummer en een nieuw pad. De Android-tests rekenen
  dezelfde vectoren na.
- **`data/` wordt alleen door de verzamelaar geschreven** (`scripts/collect.mjs`, in de workflow).
  `data/stations.json` is alleen-aanvullen: de positie in de lijst is de index waar elk dagbestand
  op leunt. Nooit herordenen of verwijderen.
- **Er hoort geen verzonnen data in `data/`.** Demodata gaat via `npm run demo` rechtstreeks naar
  `build/` en draagt `"demo": true`; fixtures in `test/fixtures/` zijn gemarkeerd als verzonnen.
- **Per station alleen gemeten prijzen.** Het CBS-gemiddelde is een aparte, gelabelde
  referentielijn; schaal nooit een landelijke reeks naar een station toe.
- **De toestemming voor de bronnen regelt de eigenaar zelf** (besluit 2026-12-02): het ANWB-antwoord
  bevat een copyright-veld dat herpubliceren verbiedt zonder schriftelijke toestemming. De
  verzamelaar draait op zijn verzoek; breid het ophalen niet uit (vaker, meer velden, andere
  eindpunten) zonder het te vragen. Van brandstof-zoeker.nl zijn alleen drie pagina's opgehaald als
  proef; in bulk terugvullen gebeurt pas als de eigenaar daarom vraagt. Sinds 2026-12-21: de app is
  voor privégebruik en de eigenaar vraagt geen toestemming (ANWB, brandstof-zoeker); de tekst in
  `README.md` blijft staan voor het geval de app ooit wordt uitgebracht.
- **De bronnen zijn op 2026-12-02 vanaf een GitHub-runner gecontroleerd**: de ANWB-parser en de
  CBS-parser kloppen met het echte antwoord (zie `plan.md` → Proef). Verandert een bron van vorm,
  dan wordt de verzamelaar rood in plaats van onzin te schrijven; laat dat zo.
- **De bundel staat in `index.html`**, niet in een los `app.js` (zie `design.md`). `scripts/build.mjs`
  controleert dat het invoegen en de stempel in `sw.js` gelukt zijn.
- **Niet-code mag direct naar `main`; code gaat via een branch.**
- Commentaar en teksten in het Nederlands, identifiers in het Engels.

## Bouwen en testen

- `npm test` (tsc + `node --test`), `npm run demo` (app met demodata in `build/`),
  `npm run build` (met de echte `data/`), `npm run collect` (verzamelaar; `--anwb <bestand>` leest
  uit een bestand).
- Android: zie `android/README.md`. Alleen `core/` is gecompileerd en getest; de rest is nooit door
  AGP gebouwd.

## Waar wat staat

- `src/core/`: pure modules met tests in `test/`. `types.ts`, `geo.ts`, `dates.ts`, `price.ts`
  (gedeeld), `anwb.ts`, `cbs.ts`, `store.ts`, `tiles.ts` (pijplijn), `chart.ts`, `nearby.ts`,
  `settings.ts` (scherm).
- `src/main.ts` en `web/`: het scherm, de service worker, het manifest.
- `scripts/`: `build.mjs`, `collect.mjs`, `publish-data.mjs`, `demo-data.mjs`.
- `.github/workflows/pages.yml`: verzamelen, testen, bouwen, deployen.
