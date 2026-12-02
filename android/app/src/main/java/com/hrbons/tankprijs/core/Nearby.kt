package com.hrbons.tankprijs.core

import java.text.Normalizer

/** Eén station in de lijst: binnen de straal, met de reeks uitgelijnd op het venster van `meta`. */
class NearbyStation(
    val id: String,
    val name: String,
    val address: String,
    val city: String,
    val lat: Double,
    val lon: Double,
    /** Afstand tot het middelpunt van de buurt. */
    val km: Double,
    /** Prijzen uitgelijnd op het venster van de getoonde `meta` (lengte `n`, 0 = onbekend). */
    val p: IntArray,
    /** [Price.current] van [p]; 0 = geen actuele prijs. */
    val price: Int,
)

/** Stations in de buurt: vakken samenvoegen, ontdubbelen, op afstand filteren en sorteren. */
object Nearby {

    /**
     * Zet een reeks die op [tileFrom] begint om naar het venster ([metaFrom], [n]). Normaal zijn de
     * twee vensters gelijk (het contract zegt dat), en dan is dit een kopie. Ze kunnen in de praktijk
     * één publicatie uit elkaar liggen: GitHub Pages cachet elk bestand apart (max-age 600), dus een
     * verse `meta.json` naast een vak van gisteren is mogelijk. Uitlijnen op datum in plaats van op
     * index voorkomt dat de hele grafiek dan een dag verschuift.
     */
    fun align(p: IntArray, tileFrom: String, metaFrom: String, n: Int): IntArray {
        val shift = Dates.dayDiff(metaFrom, tileFrom) // vak-index j hoort bij meta-index j + shift
        if (shift == 0 && p.size == n) return p
        val out = IntArray(n)
        for (j in p.indices) {
            val i = j + shift
            if (i in 0 until n) out[i] = p[j]
        }
        return out
    }

    /**
     * Alle stations uit [tiles] binnen [radiusKm] van ([lat], [lon]), uitgelijnd op het venster van
     * [meta] en gesorteerd met [ORDER].
     *
     * Ontdubbelen op `id`: volgens het contract staat een station in precies één vak, maar een vak
     * uit een oudere publicatie kan een station nog in een ander vak hebben als zijn coördinaten
     * intussen zijn bijgewerkt. Dan wint het eerst gelezen vak (vakken in de volgorde van
     * [Geo.tilesAround]) — precies zoals `nearby` in de PWA, zodat beide dezelfde lijst tonen.
     */
    fun collect(tiles: List<Tile>, meta: Meta, lat: Double, lon: Double, radiusKm: Double): List<NearbyStation> {
        val seen = HashSet<String>()
        val out = ArrayList<NearbyStation>()
        for (t in tiles) {
            for (s in t.stations) {
                if (s.id in seen) continue
                val km = Geo.distanceKm(lat, lon, s.lat, s.lon)
                if (!(km <= radiusKm)) continue
                seen.add(s.id)
                val p = align(s.p, t.from, meta.from, meta.n)
                out.add(NearbyStation(s.id, s.name, s.address, s.city, s.lat, s.lon, km, p, Price.current(p)))
            }
        }
        return out.sortedWith(ORDER)
    }

    /**
     * Goedkoopste eerst; bij gelijke prijs de dichtstbijzijnde, dan op naam en id zodat de volgorde
     * nooit van de leesvolgorde van de vakken afhangt. Een station zonder actuele prijs staat
     * onderaan, onderling op afstand. Zelfde als `byPrice` in de PWA, op één punt na: die vergelijkt
     * namen met `localeCompare(…)` (taalgevoelig), deze op tekencode. Dat verschilt alleen bij twee
     * stations met dezelfde prijs én exact dezelfde afstand.
     */
    val ORDER: Comparator<NearbyStation> = Comparator { a, b ->
        val aHas = a.price > 0
        val bHas = b.price > 0
        when {
            aHas != bHas -> if (aHas) -1 else 1
            aHas && a.price != b.price -> a.price.compareTo(b.price)
            a.km != b.km -> a.km.compareTo(b.km)
            a.name != b.name -> a.name.compareTo(b.name)
            else -> a.id.compareTo(b.id)
        }
    }

    /** Het goedkoopste station met een actuele prijs, voor de widget. */
    fun cheapest(list: List<NearbyStation>): NearbyStation? = list.firstOrNull { it.price > 0 }

}

/** Plaatsnamen zoeken en de dichtstbijzijnde plaats vinden, voor de buurtkeuze. */
object Places {

    private val MARKS = Regex("[\\u0300-\\u036f]")
    private val OTHER = Regex("[^a-z0-9]+")

    /**
     * Gelijk aan `fold` in de PWA (nearby.ts): kleine letters, accenten weg, alles behalve a-z en 0-9
     * wordt één spatie. "'s-Hertogenbosch" → "s hertogenbosch", te vinden met "s hert".
     */
    fun fold(s: String): String =
        Normalizer.normalize(s, Normalizer.Form.NFD).replace(MARKS, "").lowercase()
            .replace(OTHER, " ").trim()

    /**
     * Hooguit [limit] plaatsen voor zoekterm [q]: eerst die waarvan de naam met de term begint, dan
     * die waarin hij ergens voorkomt; binnen elke groep in de volgorde van `places.json` (op naam).
     */
    fun search(places: List<Place>, q: String, limit: Int = 6): List<Place> {
        val f = fold(q)
        if (f.isEmpty()) return emptyList()
        val starts = ArrayList<Place>()
        val contains = ArrayList<Place>()
        for (p in places) {
            val n = fold(p.name)
            if (n.startsWith(f)) starts.add(p) else if (n.contains(f)) contains.add(p)
            if (starts.size >= limit) break
        }
        return (starts + contains).take(limit)
    }

    /** De plaats die het dichtst bij ([lat], [lon]) ligt, of `null` bij een lege lijst. */
    fun nearest(places: List<Place>, lat: Double, lon: Double): Place? =
        places.minByOrNull { Geo.distanceKm(lat, lon, it.lat, it.lon) }
}
