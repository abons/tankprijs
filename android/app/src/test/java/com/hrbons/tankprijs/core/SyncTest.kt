package com.hrbons.tankprijs.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.IOException

class SyncTest {

    private class MemStore : LocalStore {
        val files = HashMap<String, String>()
        override fun read(path: String) = files[path]
        override fun write(path: String, text: String) { files[path] = text }
    }

    private class FakeRemote(val files: Map<String, String>, val down: Boolean = false) : Remote {
        val asked = ArrayList<String>()
        override fun fetch(path: String): String? {
            asked.add(path)
            if (down) throw IOException("offline")
            return files[path]
        }
    }

    private val utrecht = Settings(Fuel.EURO95, 5, 52.0907, 5.1214, "Utrecht")

    private fun meta(updated: String, from: String) =
        """{"v":1,"updated":"$updated","from":"$from","n":3,"nat":{"EURO95":[2100,2110,0]}}"""

    private fun tile(from: String, price: Int) =
        """{"v":1,"from":"$from","n":3,"s":[{"id":"t","n":"Tango","a":"","c":"Utrecht","lat":52.0910,"lon":5.1214,"p":[0,0,$price]}]}"""

    private fun day1() = mapOf(
        "meta.json" to meta("2026-12-02", "2026-11-30"),
        "EURO95/260_17.json" to tile("2026-11-30", 2099),
        // 260_16 bestaat niet: 404 = leeg vak.
    )

    @Test fun firstRunFetchesMetaAndTilesAndWritesASnapshot() {
        val store = MemStore()
        val remote = FakeRemote(day1())
        val b = Sync.refresh(store, remote, utrecht)
        assertEquals(listOf("meta.json", "EURO95/260_16.json", "EURO95/260_17.json"), remote.asked)
        assertEquals(listOf("t"), b.stations.map { it.id })
        assertEquals(2099, b.stations[0].price)
        assertEquals(2110, b.nat!![1])
        assertTrue(store.files.containsKey("EURO95/260_16.json")) // het lege vak is bewaard
        val snap = Sync.fromSnapshot(store)!!
        assertTrue(snap.matches(utrecht))
        assertEquals(2099, snap.stations[0].price)
        assertEquals("Utrecht", snap.place)
    }

    @Test fun sameUpdatedFetchesOnlyMeta() {
        val store = MemStore()
        Sync.refresh(store, FakeRemote(day1()), utrecht)
        val remote = FakeRemote(day1())
        Sync.refresh(store, remote, utrecht)
        assertEquals(listOf("meta.json"), remote.asked)
    }

    @Test fun newerUpdatedRefetchesTiles() {
        val store = MemStore()
        Sync.refresh(store, FakeRemote(day1()), utrecht)
        val remote = FakeRemote(mapOf(
            "meta.json" to meta("2026-12-03", "2026-12-01"),
            "EURO95/260_17.json" to tile("2026-12-01", 2079),
        ))
        val b = Sync.refresh(store, remote, utrecht)
        assertEquals(3, remote.asked.size)
        assertEquals(2079, b.stations[0].price)
        assertEquals("2026-12-03", b.updated)
    }

    @Test fun olderMetaFromACdnDoesNotGoBackInTime() {
        val store = MemStore()
        Sync.refresh(store, FakeRemote(day1()), utrecht)
        val remote = FakeRemote(mapOf("meta.json" to meta("2026-12-01", "2026-11-29")))
        val b = Sync.refresh(store, remote, utrecht)
        assertEquals("2026-12-02", b.updated)
        assertEquals(listOf("meta.json"), remote.asked)
    }

    @Test fun offlineThrowsAndKeepsTheCache() {
        val store = MemStore()
        Sync.refresh(store, FakeRemote(day1()), utrecht)
        val before = HashMap(store.files)
        try {
            Sync.refresh(store, FakeRemote(emptyMap(), down = true), utrecht)
            fail("had moeten gooien")
        } catch (_: IOException) {
        }
        assertEquals(before, store.files)
        // Andere straal, offline: opbouwen uit de cache zonder netwerk.
        val wider = Settings(Fuel.EURO95, 15, 52.0907, 5.1214, "Utrecht")
        val b = Sync.fromCache(store, wider)!!
        assertEquals(listOf("t"), b.stations.map { it.id })
        assertTrue(b.matches(wider))
    }

    @Test fun missingMetaIsAnError() {
        try {
            Sync.refresh(MemStore(), FakeRemote(emptyMap()), utrecht)
            fail("had moeten gooien")
        } catch (_: IOException) {
        }
        assertNull(Sync.fromCache(MemStore(), utrecht))
        assertNull(Sync.fromSnapshot(MemStore()))
    }

    @Test fun placesFallBackToTheCache() {
        val store = MemStore()
        val list = Sync.places(store, FakeRemote(mapOf("places.json" to """[["Utrecht",52.091,5.122]]""")))
        assertEquals(1, list.size)
        assertEquals(1, Sync.places(store, FakeRemote(emptyMap(), down = true)).size)
        assertEquals(0, Sync.places(MemStore(), null).size)
    }

    @Test fun snapshotRoundTripKeepsEverythingTheScreenNeeds() {
        val m = Meta("2026-12-02", "2026-11-30", 3, mapOf(Fuel.EURO95 to intArrayOf(1, 2, 3)), true)
        val st = NearbyStation("id\"1", "Naam", "Weg 1", "Stad", 52.1, 5.2, 1.25, intArrayOf(0, 2000, 0), 2000)
        val b = Sync.decodeBoard(Sync.encodeBoard(Board.of(m, utrecht, listOf(st))))
        assertNotNull(b)
        b!!
        assertTrue(b.demo)
        assertEquals("id\"1", b.stations[0].id)
        assertEquals(1.25, b.stations[0].km, 0.0)
        assertEquals(2000, b.stations[0].price)
        assertEquals(3, b.nat!![2])
        assertNull(Sync.decodeBoard("""{"sv":99}"""))
    }
}
