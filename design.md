# Keuzes

Wat er besloten is en waarom. Het plan met de volledige achtergrond staat in `plan.md`.

## De historie bouwen we zelf op

Actuele prijzen per station zijn op te halen, historie per station niet (stand 2026-12-02; zie het
bronnenonderzoek in `plan.md` voor een mogelijke terugvulbron). Een dagelijkse run op GitHub
Actions bewaart daarom één meting per dag. De app kan dat niet zelf: die draait alleen als hij open
is. De datum van een prijs is de dag van ophalen, want de ANWB geeft geen tijdstempel.

## Eén dagbestand, kaartvakken pas bij het bouwen

In de repo staat per dag één klein bestand met per brandstof een array op stationsindex. Dat is
alleen toevoegen, dus de repo groeit weinig. De bestanden die de app leest (per kaartvak en
brandstof een jaar) maakt de bouwstap en worden niet gecommit.

## Kaartvakken van 0,2° bij 0,3°

Ongeveer 22 × 20 km: een straal van 5 km raakt één tot vier vakken, 15 km hooguit negen. Klein
genoeg voor een snelle download, groot genoeg om zelden veel verzoeken te doen.

## Eén meting per dag, rond het middaguur

Besloten door de eigenaar. De cron staat op 10:37 UTC (11:37 in de winter, 12:37 in de zomer), op
een minuut die niet druk is bij GitHub.

GitHub start de run vaak uren later. Daarom bewaart de verzamelaar het tijdstip in `data/times.json`
en toont de app "opgehaald om". Het is het moment van ophalen, niet van de prijs aan de pomp. Elk vak draagt hetzelfde tijdstip als
`meta.json`: bij een tweede run op dezelfde dag is de einddatum van een oud vak gelijk, en zonder dit
zouden oude prijzen de nieuwe tijd krijgen.

## Buurt: één keer kiezen, daarna bewaard

GPS-knop of plaatsnaam, bewaard op het toestel. Een locatiebepaling duurt seconden en vraagt
toestemming; bij het openen zou dat het hoofddoel breken. De plaatsnamen komen uit de plaatsen van
de stations, zodat er geen externe geocoder nodig is. Dubbele plaatsnamen krijgen de
dichtstbijzijnde andere plaats erbij ("Hengelo (bij Borne)").

## De bundel staat in `index.html`

Anders dan e-charge. Met een los `app.js` tekende Chrome in 3 van 8 metingen eerst de lege schil en
pas een beeld later de prijzen. Ingevoegd is het één verzoek van ±33 kB en vallen first paint en de
eerste prijs samen (gemeten: mediaan 44 ms bij een tweede bezoek op een desktop tegen localhost,
184 ms met de processor vier keer vertraagd).

Op een telefoon (2026-12-22, moto g9 play, Firefox 162, live site, schermopname, mediaan van 5): van
eerste beeldverandering tot prijzen 1,18 s met Firefox koud gestart, 0,13 s met Firefox al open (een
nieuw tabblad). Vrijwel alles van het eerste is het starten van de browser.

## De bewaarde set is klein en mag verdwijnen

Alleen de stations binnen de straal, reeksen als verschillen per dag. Bij een volle opslag gooit de
app de set weg en werkt hij door via het net.

## Data netwerk-eerst, shell cache-eerst

De shell verandert alleen bij een deploy en komt uit de cache. Data komt van het net met de cache
als vangnet, zodat een nieuwe meting niet achter een oude cache blijft hangen. Een antwoord uit dat
vangnet draagt `x-vangnet: 1`, zodat de app eerlijk "verversen lukte niet" kan tonen.

## Het vangnet van de verzamelaar telt stations mét prijs

Komt er verdacht weinig terug, dan schrijft de verzamelaar niets en wordt de run rood. Er wordt op
prijzen geteld en niet op stations: een bron die wel stations maar geen (of onzinnige) prijzen
geeft, zou anders een dag vol nullen committen.

Ook geweigerd: een antwoord waarin meer dan de helft van de id's onbekend is (een wissel van ANWB-id's
zou de lijst verdubbelen). Een tweede run op dezelfde dag vervangt het dagbestand alleen als hij
minstens zoveel prijzen heeft.

## Android leest met een eigen JSON-lezer

`org.json` is op de JVM-testclasspath een stub. Een kleine lezer in pure Kotlin laat de unittests
precies de code draaien die ook op het toestel draait.
