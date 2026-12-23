# Todo — Android (fase 2)

Alleen wat nog open is, in de volgorde waarin het opgepakt wordt. Opgezet in een cloudsessie zonder
SDK op 2026-12-02; zie `README.md` → *Wat is geverifieerd*.

## 0. Eerst: nog niets is door AGP gebouwd

- [ ] **Er is nog nooit een `gradlew` in deze map gedraaid.** Alleen `core/` is gecompileerd en
      getest (kale JVM-build, 45/45 groen), en de rest alleen typegecontroleerd tegen een
      Robolectric-framework-jar van API 35 met een nep-`R`. Dus eerst, in `android/`:
      `local.properties` met `sdk.dir`, dan `gradlew.bat testDebugUnitTest` en
      `gradlew.bat assembleDebug lintDebug`. Verwacht fouten van aapt2/lint die de cloudsessie niet
      kon zien (manifest, `widget_info.xml`, iconen, `NewApi` tegen minSdk 21).
- [ ] Controleer dat `testDebugUnitTest` echt `ContractVectorsTest` draait (7 tests) en dat de taak
      na een wijziging in `../contracts/vectors-v1.json` niet UP-TO-DATE is (test-input in
      `app/build.gradle`; pad vanuit de module is `../../contracts`).
- [ ] Wacht met dit alles tot de PWA live is en de verzamelaar een paar weken draait (plan.md); tot
      die tijd bestaat `https://abons.github.io/tankprijs/data/` niet en toont de app alleen
      "Nog geen gegevens". Lokaal testen kan eerder met de demodata van de PWA (`npm run demo`, zodra `scripts/demo-data.mjs` bestaat) via een
      tijdelijk andere `Contract.BASE_URL` — niet committen.

## 1. App op toestel/emulator (alles hieronder is ongetest)

- [ ] Eerste start zonder buurt: instellingen gaan meteen open, géén locatievraag.
- [ ] "Gebruik mijn locatie": toestemmingsvraag verschijnt pas op de knop. **Weigeren** → melding,
      plaatsnaam werkt nog. "Niet meer vragen" → zelfde melding, geen crash. Locatie uit op het
      toestel → melding. Op API 21/22 (toestemming bij installeren) werkt het zonder vraag.
- [ ] Plaatsnaam zoeken (`places.json`): accenten/`'s-Hertogenbosch`, geen resultaat, offline.
- [ ] Na kiezen: kopregel "Euro 95 · 5 km · Utrecht ▾", lijst goedkoopste eerst, station zonder
      actuele prijs onderaan, tikken zet station in de grafiek en scrollt naar boven.
- [ ] Grafiek: 1M/3M/1J, CBS-stippellijn alleen bij Euro 95/diesel/LPG (legenda verdwijnt bij de
      rest), labels laagste/hoogste, uitlezing onder de vinger, lege ruimte links als er weinig data
      is, lijn breekt bij > 7 dagen gat, één meting = stip. Overlappen x-labels bij 1J op 360 dp?
- [ ] Slepen op de grafiek blokkeert het scrollen van de lijst (bewuste keuze in
      `ChartView.onTouchEvent`). Als dat hindert: pas na een duidelijk horizontale beweging claimen.
- [ ] **Offline starten**: met eerdere data (snapshot direct zichtbaar, status "geen verbinding"),
      en de allereerste keer (melding, geen crash). Vliegtuigmodus aan na het kiezen van een
      andere straal: bord uit de bewaarde vakken.
- [ ] Captive portal / HTML in plaats van JSON → "gegevens onleesbaar", oude stand blijft.
- [ ] Edge-to-edge op API 35/36 (marges via `setOnApplyWindowInsetsListener`) en op API ≤ 34
      (statusbalkkleur uit het thema). Notch, gebaren-navigatie, landschap (oriëntatie is niet
      vastgezet; met een `ListView` zou dat moeten werken).
- [ ] TalkBack: kopregel, rijen en grafiek (`contentDescription`) leesbaar.
- [ ] Draaien van het scherm terwijl de instellingen open zijn: dialoog verdwijnt, keuzes zijn al
      bewaard; geen lek of crash.

- [ ] Tweede (handmatige) verzameling op dezelfde dag: `Sync.refresh` leest `measuredAt` niet en houdt
      de eerste prijzen; de PWA haalt ze opnieuw op (`core/Sync.kt`, `contracts/data-v1.md`).

## 2. Widget (ongetest)

- [ ] Plaatsen (2×1). Klipt de derde regel op een 1-cel-hoge widget? Anders `minHeight` of
      tekstgroottes in `res/layout/widget.xml` aanpassen.
- [ ] Zonder buurt: "Tik om een buurt te kiezen"; tikken opent de app (API 21, 23, 31+:
      `FLAG_IMMUTABLE`).
- [ ] Wordt bijgewerkt na een verversing in de app (`PriceWidget.updateAll`).
- [ ] Dagelijks verversen: `updatePeriodMillis` = 24 h telt vanaf het plaatsen, niet vanaf het
      middaguur waarop de data verschijnt — een widget geplaatst om 11:00 loopt dan bijna een dag
      achter. Meten; zo nodig een `AlarmManager` (inexact) rond 13:00 `Europe/Amsterdam`.
- [ ] `goAsync()` geeft beperkte tijd; met 5 s/7 s time-outs en tot vijf verzoeken (meta + 4 vakken)
      kan dat op een trage verbinding krap zijn. Controleren in logcat of er een ANR/timeout komt.

## 3. Meten

- [ ] Koude start met `adb shell am start -S -W -n com.hrbons.tankprijs/.MainActivity`, release-build,
      vijf rondes, mediaan; met en zonder snapshot en offline (README → *Koude start meten*). Vergelijk
      met wordguesser (±220–250 ms) en met de PWA, en schrijf de getallen met methode op.
- [ ] Snapshotgrootte en leestijd bij 15 km in een drukke stad (veel stations × 366 dagen). Wordt
      het meer dan een paar tientallen KB, dan alleen het gekozen station + prijzen van vandaag in de
      snapshot en de rest op de achtergrond.
- [ ] Release-APK-grootte (doel: de kleinste van de familie; wordguesser ±110 KB), reproduceerbaarheid
      (twee schone `assembleRelease` → zelfde sha256).

## 4. Afgestemd met de PWA, maar niet in het contract

De PWA-code (`src/core/chart.ts`, `nearby.ts`, `settings.ts`) kwam tijdens deze sessie binnen; de
punten hieronder zijn daarop gelijkgetrokken en staan als gewone tests in `ChartMathTest` /
`NearbyTest`. Het contract en de vectoren pinnen ze niet, dus een wijziging aan één kant valt aan de
andere kant niet op.

- [ ] Periodes 30 / 90 / 365 dagen terug vanaf de laatste dag (`Period`), lijnbreuk na > 7
      ontbrekende dagen, y-as (`yAxis`: ≥ 6 cent, ≤ 7 vakken, stappen vanaf 1 cent), labels
      laagste/hoogste met de meest recente dag bij gelijke stand, x-as (maanden midden onder hun
      maand, maandagen bij 1M), `dayLabel` ("wo 2 dec '26"), straalkeuzes 2/5/10/15 (standaard 5),
      ontdubbelen (eerst gelezen vak wint), sortering, `fold` en zoeklimiet 6 voor plaatsnamen.
      → Liefst als vectoren in een volgende `contracts/vectors-v*.json`.
- [ ] Bewust **niet** gelijk: sorteren op naam gaat hier op tekencode, in de PWA met
      `localeCompare` (alleen relevant bij gelijke prijs én gelijke afstand); en de naam na
      "Gebruik mijn locatie" komt hier uit `places.json` (dichtstbijzijnde plaats binnen 15 km), in
      de PWA uit de plaats van het dichtstbijzijnde station in de vakken (`nearestCity`). Kiezen.

## 5. Voor publicatie

- [ ] Echt icoon (nu een voorlopige prijslijn in `res/drawable/ic_launcher_foreground.xml`).
- [ ] Play-formulieren: locatie (grof, alleen op het toestel, niet verzonden), maar de opgevraagde
      kaartvakken verraden de buurt op ±20 km aan GitHub Pages — dat hoort in de privacytekst.
- [ ] Release-keystore in `local.properties` (nooit committen).
