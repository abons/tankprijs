package com.hrbons.tankprijs.core

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NearbyTest {

    private val meta = Meta("2026-12-02", "2026-11-28", 5, emptyMap(), false)

    private fun st(id: String, lat: Double, lon: Double, vararg p: Int, name: String = id) =
        TileStation(id, name, "", "", lat, lon, p)

    @Test fun filtersSortsAndDedupes() {
        val c = 52.0907 to 5.1214
        val tiles = listOf(
            Tile("2026-11-28", 5, listOf(
                st("far", 52.30, 5.12, 0, 0, 0, 0, 1900),          // ±23 km: buiten 5 km
                st("dear", 52.0910, 5.1214, 0, 0, 0, 0, 2199),
                st("cheap", 52.1000, 5.1300, 0, 0, 0, 0, 2099),
                st("stale", 52.0907, 5.1215, 2000, 0, 0, 0, 0),    // geen prijs in de laatste 3 dagen
                st("tieNear", 52.0908, 5.1214, 0, 0, 0, 2099, 0),
            )),
            // Zelfde id in een tweede vak: het eerst gelezen vak wint, zoals in de PWA.
            Tile("2026-11-28", 5, listOf(st("dear", 52.0910, 5.1214, 0, 0, 0, 0, 1000))),
        )
        val list = Nearby.collect(tiles, meta, c.first, c.second, 5.0)
        assertEquals(listOf("tieNear", "cheap", "dear", "stale"), list.map { it.id })
        assertEquals(2199, list.first { it.id == "dear" }.price)
        assertEquals(0, list.last().price)
        assertEquals("tieNear", Nearby.cheapest(list)!!.id)
        assertNull(Nearby.cheapest(list.filter { it.price == 0 }))
    }

    @Test fun alignsATileFromAnotherPublication() {
        // Vak van een dag eerder: index j hoort bij meta-index j-1.
        assertArrayEquals(intArrayOf(2, 3, 4, 5, 0), Nearby.align(intArrayOf(1, 2, 3, 4, 5), "2026-11-27", "2026-11-28", 5))
        // Vak van een dag later.
        assertArrayEquals(intArrayOf(0, 1, 2, 3, 4), Nearby.align(intArrayOf(1, 2, 3, 4, 5), "2026-11-29", "2026-11-28", 5))
        val same = intArrayOf(1, 2, 3, 4, 5)
        assertArrayEquals(same, Nearby.align(same, "2026-11-28", "2026-11-28", 5))
    }

    @Test fun placeSearchFoldsAccentsAndPunctuation() {
        val places = listOf(
            Place("Den Haag", 52.07, 4.30), Place("'s-Hertogenbosch", 51.69, 5.30),
            Place("Utrecht", 52.09, 5.12), Place("Nieuwegein", 52.03, 5.08), Place("Zoetermeer", 52.06, 4.49),
        )
        assertEquals(listOf("'s-Hertogenbosch"), Places.search(places, "hertogen").map { it.name })
        assertEquals(listOf("'s-Hertogenbosch"), Places.search(places, "S HERT").map { it.name })
        assertEquals(listOf("'s-Hertogenbosch"), Places.search(places, "'s-hertogenbosch").map { it.name })
        assertEquals("s hertogenbosch", Places.fold("'s-Hertogenbosch"))
        assertEquals("sudwest fryslan", Places.fold("Súdwest-Fryslân"))
        // Begint-met gaat voor bevat.
        assertEquals(listOf("Utrecht"), Places.search(places, "utr").map { it.name })
        assertEquals(listOf("Zoetermeer", "Nieuwegein").sorted(), Places.search(places, "e").filter { it.name in setOf("Zoetermeer", "Nieuwegein") }.map { it.name }.sorted())
        assertEquals(emptyList<Place>(), Places.search(places, "  "))
        assertEquals("Nieuwegein", Places.nearest(places, 52.02, 5.09)!!.name)
    }
}
