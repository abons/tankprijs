package com.hrbons.tankprijs.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.math.roundToLong

/**
 * Rekent elke vector in `contracts/vectors-v1.json` na. Die vectoren komen uit de TypeScript-kant
 * (`src/core`), dus deze test is wat de PWA en de app aan elkaar vastmaakt.
 *
 * ⚠️ Het bestand staat buiten deze module en niet op de unit-test-classpath; `app/build.gradle`
 * declareert de map als test-input en geeft het pad mee als `tankprijs.contracts`. Zonder die
 * declaratie blijft de testtaak na een wijziging aan de vectoren UP-TO-DATE.
 *
 * Bewust geen `assumeTrue` als het bestand ontbreekt: het staat in dezelfde repo, dus ontbreken is
 * een fout en geen reden om stil over te slaan.
 */
class ContractVectorsTest {

    private val vectors: Map<*, *> by lazy {
        val dir = System.getProperty("tankprijs.contracts")?.let(::File)
            ?: listOf(File("../../contracts"), File("../contracts")).first { it.isDirectory }
        val f = File(dir, "vectors-v1.json")
        assertTrue("vectoren niet gevonden: ${f.absolutePath}", f.isFile)
        Json.parse(f.readText()) as Map<*, *>
    }

    private fun cases(name: String): List<Map<*, *>> {
        val list = vectors[name] as? List<*> ?: error("sectie '$name' ontbreekt")
        assertTrue("sectie '$name' is leeg", list.isNotEmpty())
        return list.map { it as Map<*, *> }
    }

    private fun d(v: Any?) = (v as Number).toDouble()

    @Test fun versionIsOne() = assertEquals(1L, vectors["v"])

    @Test fun tileKey() {
        for (c in cases("tileKey")) {
            assertEquals("tileKey($c)", c["key"], Geo.tileKey(d(c["lat"]), d(c["lon"])))
        }
    }

    @Test fun tilesAround() {
        for (c in cases("tilesAround")) {
            val got = Geo.tilesAround(d(c["lat"]), d(c["lon"]), d(c["radiusKm"]))
            assertEquals("tilesAround($c)", c["keys"], got)
        }
    }

    /** De vectoren staan op 3 decimalen (`note` in het bestand); vergelijk dus afgerond. */
    @Test fun distanceKm() {
        for (c in cases("distanceKm")) {
            val km = Geo.distanceKm(d(c["lat1"]), d(c["lon1"]), d(c["lat2"]), d(c["lon2"]))
            assertEquals("distanceKm($c)", (d(c["km"]) * 1000).roundToLong(), (km * 1000).roundToLong())
        }
    }

    @Test fun currentPrice() {
        for (c in cases("currentPrice")) {
            val p = (c["p"] as List<*>).map { (it as Long).toInt() }.toIntArray()
            assertEquals("currentPrice($c)", (c["price"] as Long).toInt(), Price.current(p))
        }
    }

    /** Twee soorten regels in één sectie: `date`+`add`→`result`, en `from`+`to`→`dayDiff`. */
    @Test fun dates() {
        var seen = 0
        for (c in cases("dates")) {
            if (c.containsKey("add")) {
                assertEquals("addDays($c)", c["result"], Dates.addDays(c["date"] as String, (c["add"] as Long).toInt()))
                seen++
            }
            if (c.containsKey("dayDiff")) {
                assertEquals("dayDiff($c)", (c["dayDiff"] as Long).toInt(), Dates.dayDiff(c["from"] as String, c["to"] as String))
                seen++
            }
        }
        assertEquals("elke regel in 'dates' moet getest zijn", cases("dates").size, seen)
    }

    /** Een nieuwe sectie in het bestand zonder test hier moet opvallen, niet stil overgeslagen worden. */
    @Test fun everySectionIsCovered() {
        val known = setOf("v", "note", "tileKey", "tilesAround", "distanceKm", "currentPrice", "dates")
        assertEquals(emptySet<Any?>(), vectors.keys - known)
    }
}
