import { build, context } from "esbuild";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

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
// Een hash van de broncode van de shell (web/ en src/), niet de commit: de dagelijkse run commit
// alleen data, en met de commit als stempel kreeg elke telefoon elke dag een "nieuwe" shell en één
// herlaad. Bij --serve de klok tot op de milliseconde, zodat elke herbouw doorkomt.
function sourceHash() {
  const hash = createHash("sha256");
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : 1))) {
      const path = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(path);
      else hash.update(path).update(readFileSync(path));
    }
  };
  walk("web");
  walk("src");
  return hash.digest("hex").slice(0, 12);
}
const stamp = process.argv.includes("--serve") ? new Date().toISOString().replace(/\D/g, "") : sourceHash();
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
