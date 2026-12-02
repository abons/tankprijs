package com.hrbons.tankprijs.core

/**
 * Het datacontract v1 (`contracts/data-v1.md`, typen in `src/core/types.ts`): de vorm van
 * `meta.json`, een kaartvak en `places.json`, en het inlezen ervan.
 *
 * Houding bij afwijkingen: wat de structuur breekt (geen object, verkeerde `v`, geen geldige datum)
 * gooit een [DataException], zodat de app de oude cache blijft tonen in plaats van half te tekenen.
 * Een enkele reeks met de verkeerde lengte valt weg (dat ene station, die ene CBS-reeks), want één
 * fout station mag de buurt niet leeg maken. Onbekende velden en brandstoffen worden genegeerd: zo
 * kan de bouwstap velden toevoegen zonder dat deze lezer breekt, wat het contract ook belooft
 * ("een wijziging die een lezer breekt krijgt een nieuw versienummer").
 */
object Contract {

    /** De enige plek met de basis-URL. Altijd https: er staat nergens in de app een http-literal. */
    const val BASE_URL = "https://abons.github.io/tankprijs/data/"

    const val VERSION = 1
    const val TILE_LAT = 0.2
    const val TILE_LON = 0.3
    const val WINDOW_DAYS = 366

    const val META_PATH = "meta.json"
    const val PLACES_PATH = "places.json"
    fun tilePath(fuel: Fuel, key: String) = "${fuel.code}/$key.json"

    class DataException(message: String) : IllegalArgumentException(message)

    // ---------------------------------------------------------------------------------------------

    fun parseMeta(text: String): Meta {
        val o = obj(Json.parse(text), "meta.json")
        checkVersion(o, "meta.json")
        val updated = date(o["updated"], "meta.updated")
        val from = date(o["from"], "meta.from")
        val n = int(o["n"], "meta.n")
        if (n <= 0) throw DataException("meta.n moet positief zijn: $n")
        // Het contract: index n-1 is `updated`. Klopt dat niet, dan is elke uitlijning fout.
        if (Dates.dayDiff(from, updated) != n - 1) {
            throw DataException("meta: from $from + n $n komt niet uit op updated $updated")
        }
        val nat = LinkedHashMap<Fuel, IntArray>()
        val natObj = o["nat"]
        if (natObj is Map<*, *>) {
            for ((k, v) in natObj) {
                val fuel = Fuel.fromCode(k.toString()) ?: continue
                val series = prices(v) ?: continue
                if (series.size == n) nat[fuel] = series
            }
        }
        return Meta(updated, from, n, nat, o["demo"] == true)
    }

    fun parseTile(text: String): Tile {
        val o = obj(Json.parse(text), "vak")
        checkVersion(o, "vak")
        val from = date(o["from"], "vak.from")
        val n = int(o["n"], "vak.n")
        if (n <= 0) throw DataException("vak.n moet positief zijn: $n")
        val list = o["s"] as? List<*> ?: throw DataException("vak.s ontbreekt")
        val stations = ArrayList<TileStation>(list.size)
        for (e in list) {
            val s = e as? Map<*, *> ?: continue
            val id = s["id"] as? String ?: continue
            val lat = (s["lat"] as? Number)?.toDouble() ?: continue
            val lon = (s["lon"] as? Number)?.toDouble() ?: continue
            val p = prices(s["p"]) ?: continue
            if (p.size != n) continue
            stations.add(
                TileStation(
                    id = id,
                    name = s["n"] as? String ?: "",
                    address = s["a"] as? String ?: "",
                    city = s["c"] as? String ?: "",
                    lat = lat, lon = lon, p = p,
                )
            )
        }
        return Tile(from, n, stations)
    }

    fun parsePlaces(text: String): List<Place> {
        val list = Json.parse(text) as? List<*> ?: throw DataException("places.json is geen array")
        val out = ArrayList<Place>(list.size)
        for (e in list) {
            val t = e as? List<*> ?: continue
            if (t.size < 3) continue
            val name = t[0] as? String ?: continue
            val lat = (t[1] as? Number)?.toDouble() ?: continue
            val lon = (t[2] as? Number)?.toDouble() ?: continue
            out.add(Place(name, lat, lon))
        }
        return out
    }

    /** Een vak dat niet bestaat (404) is een leeg vak met hetzelfde venster als `meta`. */
    fun emptyTile(meta: Meta) = Tile(meta.from, meta.n, emptyList())

    /** Een vak terug naar JSON in de gepubliceerde vorm, voor de lokale cache van lege vakken. */
    fun encodeTile(t: Tile): String = Json.write(
        linkedMapOf(
            "v" to VERSION, "from" to t.from, "n" to t.n,
            "s" to t.stations.map {
                linkedMapOf(
                    "id" to it.id, "n" to it.name, "a" to it.address, "c" to it.city,
                    "lat" to it.lat, "lon" to it.lon, "p" to it.p,
                )
            },
        )
    )

    // ---------------------------------------------------------------------------------------------

    private fun obj(v: Any?, what: String): Map<*, *> =
        v as? Map<*, *> ?: throw DataException("$what is geen object")

    private fun checkVersion(o: Map<*, *>, what: String) {
        val v = (o["v"] as? Number)?.toInt()
        if (v != VERSION) throw DataException("$what heeft versie $v, deze app leest $VERSION")
    }

    private fun date(v: Any?, what: String): String {
        val s = v as? String ?: throw DataException("$what ontbreekt")
        if (Dates.dayNumber(s) == null) throw DataException("$what is geen datum: $s")
        return s
    }

    private fun int(v: Any?, what: String): Int =
        (v as? Long)?.toInt() ?: throw DataException("$what is geen geheel getal")

    /**
     * Een prijsreeks. Een getal dat geen geheel, positief aantal duizendsten is (negatief, breuk)
     * wordt 0 = onbekend: beter een gat in de lijn dan een verzonnen prijs. `null` als het geen
     * array is.
     */
    private fun prices(v: Any?): IntArray? {
        val list = v as? List<*> ?: return null
        val out = IntArray(list.size)
        for (k in list.indices) {
            val x = list[k]
            out[k] = if (x is Long && x > 0 && x <= Int.MAX_VALUE) x.toInt() else 0
        }
        return out
    }
}

/** De brandstofcodes van de ANWB, ook de mapnamen onder `data/`. Volgorde = volgorde in de keuzelijst. */
enum class Fuel(val code: String, val label: String) {
    EURO95("EURO95", "Euro 95"),
    EURO98("EURO98", "Euro 98"),
    DIESEL("DIESEL", "Diesel"),
    DIESEL_SPECIAL("DIESEL_SPECIAL", "Premium diesel"),
    AUTOGAS("AUTOGAS", "LPG"),
    CNG("CNG", "CNG");

    companion object {
        fun fromCode(code: String?): Fuel? = entries.firstOrNull { it.code == code }
    }
}

/** `data/meta.json`. [nat] bevat alleen brandstoffen met een CBS-reeks van precies lengte [n]. */
class Meta(
    val updated: String,
    val from: String,
    val n: Int,
    val nat: Map<Fuel, IntArray>,
    val demo: Boolean,
)

/** Eén station in een kaartvak; [p] heeft de lengte `n` van dat vak. */
class TileStation(
    val id: String,
    val name: String,
    val address: String,
    val city: String,
    val lat: Double,
    val lon: Double,
    val p: IntArray,
)

/** `data/<FUEL>/<ty>_<tx>.json`. */
class Tile(val from: String, val n: Int, val stations: List<TileStation>)

/** Eén regel uit `data/places.json`. */
class Place(val name: String, val lat: Double, val lon: Double)
