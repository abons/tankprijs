package com.hrbons.tankprijs.core

import java.io.IOException

/** Wat de gebruiker gekozen heeft. [place] is alleen voor de kopregel. */
class Settings(
    val fuel: Fuel,
    val radiusKm: Int,
    val lat: Double,
    val lon: Double,
    val place: String,
)

/**
 * Wat er op het scherm staat: de stations in de buurt met hun reeksen, plus het venster en de
 * CBS-reeks van de gekozen brandstof. Dit is ook de vorm van de snapshot die de app bij het starten
 * meteen tekent en waar de widget uit leest.
 */
class Board(
    val updated: String,
    val from: String,
    val n: Int,
    val demo: Boolean,
    val fuel: Fuel,
    val radiusKm: Int,
    val lat: Double,
    val lon: Double,
    val place: String,
    /** CBS-daggemiddelde van [fuel] over het venster, of `null` (EURO98, DIESEL_SPECIAL, CNG). */
    val nat: IntArray?,
    val stations: List<NearbyStation>,
) {
    /** Hoort deze snapshot bij deze instellingen? Zo niet, dan opnieuw opbouwen uit de vakken. */
    fun matches(s: Settings): Boolean =
        fuel == s.fuel && radiusKm == s.radiusKm && lat == s.lat && lon == s.lon

    companion object {
        fun of(meta: Meta, s: Settings, stations: List<NearbyStation>) = Board(
            meta.updated, meta.from, meta.n, meta.demo, s.fuel, s.radiusKm, s.lat, s.lon, s.place,
            meta.nat[s.fuel], stations,
        )
    }
}

/** Het netwerk, zodat [Sync] zonder Android te testen is. */
interface Remote {
    /** De tekst van [path] onder [Contract.BASE_URL]; `null` bij 404. Gooit [IOException] bij elke andere fout. */
    @Throws(IOException::class)
    fun fetch(path: String): String?
}

/** De lokale cache (bestanden op het toestel), met dezelfde paden als op de server. */
interface LocalStore {
    fun read(path: String): String?
    /** Moet atomair zijn: een widget en de app kunnen tegelijk verversen. */
    fun write(path: String, text: String)
}

/**
 * Snel openen: eerst wat er al is, dan pas het netwerk.
 *
 * 1. [fromSnapshot]: de vorige [Board] als één klein bestand; leest de app synchroon vóór het eerste
 *    frame.
 * 2. [fromCache]: als de instellingen veranderd zijn, opnieuw opbouwen uit de bewaarde `meta.json`
 *    en vakken, zonder netwerk (op een achtergrondthread).
 * 3. [refresh]: `meta.json` ophalen; vakken alleen ophalen als het bewaarde vak niet bij dat venster
 *    hoort. Omdat `from` met `updated` meeschuift, betekent dat precies: bij een nieuwere `updated`,
 *    of bij een vak dat nog nooit is opgehaald (andere buurt, straal of brandstof).
 */
object Sync {

    const val SNAPSHOT_PATH = "snapshot.json"

    fun fromSnapshot(store: LocalStore): Board? =
        store.read(SNAPSHOT_PATH)?.let { runCatching { decodeBoard(it) }.getOrNull() }

    /** De bewaarde `meta.json` met de bewaarde vakken; `null` zonder bewaarde meta. Vakken die ontbreken tellen als leeg. */
    fun fromCache(store: LocalStore, s: Settings): Board? {
        val meta = cachedMeta(store) ?: return null
        val tiles = Geo.tilesAround(s.lat, s.lon, s.radiusKm.toDouble()).mapNotNull { key ->
            store.read(Contract.tilePath(s.fuel, key))?.let { runCatching { Contract.parseTile(it) }.getOrNull() }
        }
        return Board.of(meta, s, Nearby.collect(tiles, meta, s.lat, s.lon, s.radiusKm.toDouble()))
    }

    /**
     * Ververs vanaf het netwerk en bewaar meta, vakken en snapshot. Gooit [IOException] bij een
     * netwerkfout en [Contract.DataException] bij data die deze app niet kan lezen; in beide
     * gevallen blijft de cache zoals hij was en toont de app wat hij al had.
     */
    @Throws(IOException::class)
    fun refresh(store: LocalStore, remote: Remote, s: Settings): Board {
        val remoteText = remote.fetch(Contract.META_PATH) ?: throw IOException("meta.json niet gevonden (404)")
        var meta = Contract.parseMeta(remoteText)
        val old = cachedMeta(store)
        // Een CDN-kopie die ouder is dan wat we al hebben: niet terug in de tijd gaan.
        val useOld = old != null && old.updated > meta.updated
        if (useOld) meta = old!!

        val tiles = ArrayList<Tile>()
        for (key in Geo.tilesAround(s.lat, s.lon, s.radiusKm.toDouble())) {
            val path = Contract.tilePath(s.fuel, key)
            val cached = store.read(path)?.let { runCatching { Contract.parseTile(it) }.getOrNull() }
            if (cached != null && (useOld || (cached.from == meta.from && cached.n == meta.n))) {
                tiles.add(cached)
                continue
            }
            val text = remote.fetch(path)
            val tile = if (text == null) Contract.emptyTile(meta) else Contract.parseTile(text)
            store.write(path, if (text == null) Contract.encodeTile(tile) else text)
            tiles.add(tile)
        }
        // Meta als laatste: gaat er halverwege iets mis, dan probeert de volgende keer het opnieuw.
        if (!useOld) store.write(Contract.META_PATH, remoteText)
        val board = Board.of(meta, s, Nearby.collect(tiles, meta, s.lat, s.lon, s.radiusKm.toDouble()))
        store.write(SNAPSHOT_PATH, encodeBoard(board))
        return board
    }

    /** `places.json`: eerst het netwerk, bij een fout de bewaarde kopie. Leeg als er geen van beide is. */
    fun places(store: LocalStore, remote: Remote?): List<Place> {
        if (remote != null) {
            try {
                val text = remote.fetch(Contract.PLACES_PATH)
                if (text != null) {
                    val list = Contract.parsePlaces(text)
                    store.write(Contract.PLACES_PATH, text)
                    return list
                }
            } catch (_: IOException) {
            } catch (_: IllegalArgumentException) {
            }
        }
        return store.read(Contract.PLACES_PATH)?.let { runCatching { Contract.parsePlaces(it) }.getOrNull() }
            ?: emptyList()
    }

    private fun cachedMeta(store: LocalStore): Meta? =
        store.read(Contract.META_PATH)?.let { runCatching { Contract.parseMeta(it) }.getOrNull() }

    // ---------------------------------------------------------------------------------------------
    // Snapshot: eigen bestand, niet het contract. Eigen versie `sv`; een onbekende versie = geen snapshot.
    // ---------------------------------------------------------------------------------------------

    private const val SNAPSHOT_VERSION = 1

    fun encodeBoard(b: Board): String = Json.write(
        linkedMapOf(
            "sv" to SNAPSHOT_VERSION,
            "updated" to b.updated, "from" to b.from, "n" to b.n, "demo" to b.demo,
            "fuel" to b.fuel.code, "r" to b.radiusKm, "lat" to b.lat, "lon" to b.lon, "place" to b.place,
            "nat" to b.nat,
            "s" to b.stations.map {
                linkedMapOf(
                    "id" to it.id, "n" to it.name, "a" to it.address, "c" to it.city,
                    "lat" to it.lat, "lon" to it.lon, "km" to it.km, "p" to it.p,
                )
            },
        )
    )

    fun decodeBoard(text: String): Board? {
        val o = Json.parse(text) as? Map<*, *> ?: return null
        if ((o["sv"] as? Long)?.toInt() != SNAPSHOT_VERSION) return null
        val n = (o["n"] as? Long)?.toInt() ?: return null
        val fuel = Fuel.fromCode(o["fuel"] as? String) ?: return null
        val stations = (o["s"] as? List<*>).orEmpty().mapNotNull { e ->
            val s = e as? Map<*, *> ?: return@mapNotNull null
            val p = ints(s["p"]) ?: return@mapNotNull null
            if (p.size != n) return@mapNotNull null
            NearbyStation(
                s["id"] as? String ?: return@mapNotNull null,
                s["n"] as? String ?: "", s["a"] as? String ?: "", s["c"] as? String ?: "",
                num(s["lat"]) ?: return@mapNotNull null, num(s["lon"]) ?: return@mapNotNull null,
                num(s["km"]) ?: return@mapNotNull null, p, Price.current(p),
            )
        }
        return Board(
            updated = o["updated"] as? String ?: return null,
            from = o["from"] as? String ?: return null,
            n = n,
            demo = o["demo"] == true,
            fuel = fuel,
            radiusKm = (o["r"] as? Long)?.toInt() ?: return null,
            lat = num(o["lat"]) ?: return null,
            lon = num(o["lon"]) ?: return null,
            place = o["place"] as? String ?: "",
            nat = ints(o["nat"])?.takeIf { it.size == n },
            stations = stations,
        )
    }

    private fun num(v: Any?): Double? = (v as? Number)?.toDouble()

    private fun ints(v: Any?): IntArray? {
        val l = v as? List<*> ?: return null
        return IntArray(l.size) { ((l[it] as? Long) ?: 0L).toInt() }
    }
}
