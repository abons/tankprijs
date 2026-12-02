# Tankprijs — Android (fase 2)

De native Android-versie van Tankprijs: de huidige brandstofprijs en het prijsverloop over een jaar
voor de tankstations in je buurt, plus een widget op het beginscherm met de goedkoopste prijs. Leest
dezelfde gepubliceerde bestanden als de PWA (`contracts/data-v1.md` in de repo-wortel) van
`https://abons.github.io/tankprijs/data/`.

**Status: voorwerk, nog nooit op een toestel gedraaid en nog nooit door AGP gebouwd.** Opgezet in een
cloudsessie zonder Android SDK. Wat daar wél is nagegaan staat onder *Wat is geverifieerd*; wat de
lokale sessie nog moet doen staat in [`todo.md`](todo.md).

Naar het model van `wordguesser-src`: pure Kotlin, alleen het Android-framework, UI volledig in code
(op één layout-XML na: een widget kan niet anders), geen AppCompat / Compose / Material /
third-party runtime-libs. Eén module, één variant, geen flavors.

## Bouwen en installeren

Zelfde toolchain als `wordguesser-src`, bewust overgenomen zodat de lokale machine niets nieuws hoeft
te downloaden:

| | versie |
|---|---|
| JDK | 17 |
| Gradle (wrapper, gekopieerd uit wordguesser-src) | 8.9 |
| Android Gradle Plugin | 8.7.3 |
| Kotlin | 2.0.21 |
| compileSdk / targetSdk | 36 |
| minSdk | 21 |
| buildToolsVersion | 36.0.0 |

```bat
cd android
rem local.properties met sdk.dir=... (niet committen; staat in .gitignore)
gradlew.bat testDebugUnitTest          rem JVM-tests, geen toestel nodig
gradlew.bat assembleDebug              rem app\build\outputs\apk\debug\app-debug.apk
adb install -r app\build\outputs\apk\debug\app-debug.apk
gradlew.bat assembleRelease            rem met RELEASE_* in local.properties, zoals wordguesser-src
```

De debug-build heet `com.hrbons.tankprijs.debug` en heeft een oranje icoonachtergrond
(familie-afspraak), zodat hij naast de release te installeren en te herkennen is.

## Koude start meten

Zoals `wordguesser-src/docs/stand.md` (daar ±220–250 ms op de Motorola, data aanwezig). Meet op de
**release**-build (R8 aan), met data in de cache, en meerdere keren:

```bat
adb shell am start -S -W -n com.hrbons.tankprijs/.MainActivity
```

`-S` stopt de app eerst (echt koud), `-W` wacht en print `TotalTime` (tot het eerste frame). Doe
vijf rondes, noteer de mediaan. Meet apart: (a) eerste start na installeren (geen snapshot), (b)
start met snapshot, (c) start in vliegtuigmodus. Vergelijk met de PWA vanaf het beginscherm (die
heeft geen `am start`-getal; gebruik een schermopname op 60 fps of `adb logcat` van Chrome als
benadering, en noteer hoe).

## Hoe het in elkaar zit

```
app/src/main/java/com/hrbons/tankprijs/
  core/            puur Kotlin, geen android.* — compileert en test op een kale JVM
    Json.kt        eigen JSON-lezer/-schrijver (waarom niet org.json: zie het bestand)
    Contract.kt    meta.json / kaartvak / places.json inlezen; BASE_URL; Fuel; datatypen
    Geo.kt         haversine, kaartvakken (gelijk aan src/core/geo.ts)
    Dates.kt       jjjj-mm-dd, dagrekenen, Europe/Amsterdam (zonder java.time: minSdk 21)
    Price.kt       huidige prijs (laatste 3 dagen), opmaak "2,139"
    Nearby.kt      vakken samenvoegen, ontdubbelen, straal, sorteren; plaatsen zoeken
    Chart.kt       schaal, assen, lijnstukken, aanraakindex (gelijkgetrokken met src/core/chart.ts)
    Sync.kt        snapshot → cache → netwerk; Remote/LocalStore als interfaces
  Io.kt            FileStore (noBackupFilesDir/data), HttpRemote (HttpURLConnection), AppPrefs
  MainActivity.kt  het scherm, instellingen-dialoog, locatie op de knop
  ChartView.kt     de grafiek op een Canvas
  PriceWidget.kt   AppWidgetProvider
  Ui.kt            kleuren (#121213 / #1c1c1d / #2c2c2e / #7fd4a0) en kleine view-helpers
```

**Snel openen** in drie stappen: (1) `snapshot.json` — het laatst getoonde bord, één klein bestand —
synchroon lezen en tekenen vóór het eerste frame; (2) op een achtergrondthread `meta.json` ophalen;
(3) alleen vakken ophalen waarvan het bewaarde exemplaar niet bij dat venster hoort. Omdat `from` met
`updated` meeschuift, is dat precies "bij een nieuwere `updated`, of een vak dat er nog niet was". Een
404 op een vak = leeg vak, en wordt als leeg vak bewaard.

**Tests** (`app/src/test/.../core`, JUnit 4): JSON, datums (incl. zomer/wintertijd), inlezen van
de drie bestanden, buurt en sortering, grafiekrekenwerk, de hele sync met een nep-netwerk, en
`ContractVectorsTest`, die `../contracts/vectors-v1.json` (vanaf `android/`) vector voor vector
narekent. Dat pad staat als test-input in `app/build.gradle` — zonder dat blijft de testtaak na een
wijziging aan de vectoren UP-TO-DATE (de valkuil uit `wordguesser-src/CLAUDE.md`).

## Wat is geverifieerd (cloudsessie, 2026-12-02)

- `core/` + alle tests: gecompileerd en gedraaid met een kale JVM-Gradle-build (Gradle 8.14.3 uit
  `/opt/gradle`, Kotlin-JVM-plugin 2.0.21, JUnit 4.13.2, JDK 21 met jvmTarget 17) die naar deze
  bronmappen wijst: **45 tests, 0 fouten**. Een mutatie (`KM_PER_DEG_LAT` 111.195 → 60) maakt
  `ContractVectorsTest.tilesAround` rood.
- De hele main-bronset (ook Activity, View, widget): **alleen typegecontroleerd**, met de
  Kotlin-compiler tegen `org.robolectric:android-all:15-robolectric-12650502` (API 35) plus een
  zelfgeschreven `R`-stub. Compileert zonder fouten.
- XML-bestanden: alleen op welgevormdheid gecontroleerd.
- **Niet** gedaan: AGP-build, aapt2 (manifest, resources), lint (ook geen NewApi-controle tegen
  minSdk 21), R8, APK, iets op een toestel of emulator. Niets van de UI, de widget, de
  locatietoestemming of het netwerk is ooit uitgevoerd.
