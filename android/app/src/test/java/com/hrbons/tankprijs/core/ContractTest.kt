package com.hrbons.tankprijs.core

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/** Inlezen van de drie gepubliceerde bestanden, met de voorbeelden uit `contracts/data-v1.md`. */
class ContractTest {

    private fun series(n: Int, tail: IntArray = intArrayOf()): String =
        (List(n - tail.size) { 0 } + tail.toList()).joinToString(",", "[", "]")

    private fun meta(updated: String = "2026-12-02", from: String = "2025-12-02", n: Int = 366, extra: String = "") =
        """{"v":1,"updated":"$updated","from":"$from","n":$n,
           "nat":{"EURO95":${series(n, intArrayOf(2101, 2103, 0))},"DIESEL":${series(n)},"HYDROGEN":[1],"AUTOGAS":[1,2]}$extra}"""

    @Test fun readsMeta() {
        val m = Contract.parseMeta(meta())
        assertEquals("2026-12-02", m.updated)
        assertEquals("2025-12-02", m.from)
        assertEquals(366, m.n)
        assertFalse(m.demo)
        assertEquals(2103, m.nat[Fuel.EURO95]!![364])
        // Onbekende brandstof genegeerd; reeks met verkeerde lengte valt weg.
        assertEquals(setOf(Fuel.EURO95, Fuel.DIESEL), m.nat.keys)
        assertNull(m.nat[Fuel.EURO98])
        assertTrue(Contract.parseMeta(meta(extra = ""","demo":true""")).demo)
    }

    @Test fun refusesMetaThatBreaksTheContract() {
        val bad = listOf(
            meta().replace("\"v\":1", "\"v\":2"),
            meta(n = 365),                       // from + n-1 != updated
            meta(updated = "2026-02-30"),
            "[1,2]",
            "{",
        )
        for (b in bad) {
            try {
                Contract.parseMeta(b)
                fail("had moeten weigeren: ${b.take(60)}")
            } catch (_: IllegalArgumentException) {
            }
        }
    }

    @Test fun readsTileAndSkipsBrokenStations() {
        val t = Contract.parseTile(
            """{"v":1,"from":"2026-11-30","n":3,"s":[
              {"id":"abc","n":"Tango Utrecht","a":"Voorbeeldweg 1","c":"Utrecht","lat":52.0907,"lon":5.1214,"p":[0,2099,2089]},
              {"id":"short","n":"x","a":"","c":"","lat":52,"lon":5,"p":[1,2]},
              {"id":"neg","lat":52.1,"lon":5.1,"p":[-5,2100.5,2000]},
              {"n":"zonder id","lat":52,"lon":5,"p":[1,2,3]}
            ]}"""
        )
        assertEquals("2026-11-30", t.from)
        assertEquals(listOf("abc", "neg"), t.stations.map { it.id })
        assertEquals("Tango Utrecht", t.stations[0].name)
        assertArrayEquals(intArrayOf(0, 2099, 2089), t.stations[0].p)
        // Negatief en breuk worden "onbekend"; naam, adres en plaats mogen ontbreken.
        assertArrayEquals(intArrayOf(0, 0, 2000), t.stations[1].p)
        assertEquals("", t.stations[1].name)
        // Een station met lat als geheel getal (52) is geldig JSON en moet blijven.
        assertEquals(1, Contract.parseTile("""{"v":1,"from":"2026-11-30","n":1,"s":[{"id":"i","lat":52,"lon":5,"p":[1]}]}""").stations.size)
    }

    @Test fun emptyTileRoundTrips() {
        val m = Contract.parseMeta(meta())
        val t = Contract.parseTile(Contract.encodeTile(Contract.emptyTile(m)))
        assertEquals(m.from, t.from)
        assertEquals(m.n, t.n)
        assertTrue(t.stations.isEmpty())
    }

    @Test fun readsPlaces() {
        val p = Contract.parsePlaces("""[["Amersfoort",52.156,5.387],["Utrecht",52.091,5.122],["kapot"],[1,2,3]]""")
        assertEquals(listOf("Amersfoort", "Utrecht"), p.map { it.name })
        assertEquals(5.122, p[1].lon, 0.0)
    }

    @Test fun tilePathAndBaseUrl() {
        assertEquals("EURO95/260_17.json", Contract.tilePath(Fuel.EURO95, "260_17"))
        assertTrue(Contract.BASE_URL.startsWith("https://"))
        assertTrue(Contract.BASE_URL.endsWith("/"))
    }

    @Test fun fuelCodesMatchTheContract() {
        assertEquals(listOf("EURO95", "EURO98", "DIESEL", "DIESEL_SPECIAL", "AUTOGAS", "CNG"), Fuel.entries.map { it.code })
        assertEquals("LPG", Fuel.AUTOGAS.label)
    }

    @Test fun priceFormatting() {
        assertEquals("2,139", Price.format(2139))
        assertEquals("0,999", Price.format(999))
        assertEquals("2,005", Price.format(2005))
        assertEquals("—", Price.format(0))
        assertEquals("850 m", Price.formatKm(0.8512))
        assertEquals("1,0 km", Price.formatKm(0.996))
        assertEquals("12,3 km", Price.formatKm(12.34))
    }
}
