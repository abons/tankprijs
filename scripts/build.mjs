import { build, context } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

/**
 * Bundel + statische bestanden naar build/, de map die op GitHub Pages terechtkomt.
 * Schrijft niet in build/data: dat doet `publish-data.mjs` (echte metingen) of `demo-data.mjs`
 * (verzonnen), en `cpSync` laat staan wat daar al ligt.
 */
const serve = process.argv.includes("--serve");

mkdirSync("build", { recursive: true });
cpSync("web", "build", { recursive: true });

/**
 * De service worker krijgt hier zijn cache-key, want in `web/sw.js` staat de letterlijke `v1`.
 * Zonder deze stempel verandert de key nooit, en dan blijft een telefoon die de app ooit opende zijn
 * eerste `app.js` serveren, ook na een deploy. Bij de zusters heeft precies dat uren gekost.
 */
// In CI de commit (één deploy = één versie; de dagelijkse datapublicatie van dezelfde code hoeft de
// shell niet te verversen), lokaal de klok tot op de milliseconde: twee builds binnen dezelfde
// minuut gaven bij de zusters een byte-identieke sw.js, en dan ziet de browser geen update.
const stamp = process.env.GITHUB_SHA?.slice(0, 12) || new Date().toISOString().replace(/\D/g, "");
const NEEDLE = 'const VERSION = "v1"';
const sw = readFileSync("build/sw.js", "utf8");
// Zonder deze controle is een herformattering van web/sw.js (andere quotes, `let`, een spatie erbij)
// een stille no-op: de build logt een versie, CI wordt groen, en elke deploy blijft `v1`.
if (!sw.includes(NEEDLE)) throw new Error(`sw.js: regel \`${NEEDLE}\` niet gevonden, stempel mislukt`);
writeFileSync("build/sw.js", sw.replace(NEEDLE, `const VERSION = "v${stamp}"`));

const options = {
  entryPoints: ["src/main.ts"],
  bundle: true,
  minify: !serve,
  format: "iife",
  target: "es2020",
  outfile: "build/app.js",
};

if (serve) {
  // Ontwikkelen: app.js blijft een los bestand, zodat esbuild hem bij elke wijziging kan vervangen.
  const ctx = await context(options);
  await ctx.watch();
  const served = await ctx.serve({ servedir: "build", host: "127.0.0.1" });
  const host = served.host ?? served.hosts?.[0] ?? "127.0.0.1";
  console.log(`serving http://${host}:${served.port}/ (sw v${stamp})`);
} else {
  /**
   * De bundel gaat ín de pagina. Met een los `app.js` tekende Chrome in drie van de acht gemeten
   * keren eerst de lege schil (kopregel zonder prijzen) en pas een beeld later het scherm: het
   * script komt dan net na de eerste tekening uit de cache. In de pagina zelf kan dat niet: de
   * parser voert het uit vóór er iets getekend wordt, dus het eerste beeld ís het scherm met prijzen.
   * Het scheelt ook een verzoek. De service worker bewaart de pagina, dus groter kost niets.
   */
  const result = await build({ ...options, write: false });
  // `</script` in een tekst in de bundel zou het blok hier afsluiten.
  const js = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
  const TAG = '<script src="app.js"></script>';
  const html = readFileSync("build/index.html", "utf8");
  // Zelfde reden als bij de stempel: zonder controle is een andere schrijfwijze een pagina zonder app.
  if (!html.includes(TAG)) throw new Error(`index.html: \`${TAG}\` niet gevonden, bundel niet ingevoegd`);
  writeFileSync("build/index.html", html.replace(TAG, () => `<script>${js}</script>`));
  rmSync("build/app.js", { force: true });
  const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
  console.log(`build/ is ready (sw v${stamp}): index.html ${kb(Buffer.byteLength(html) - TAG.length + js.length + 17)}, waarvan script ${kb(Buffer.byteLength(js))}`);
}
