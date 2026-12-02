package com.hrbons.tankprijs.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.fail
import org.junit.Test

class JsonTest {

    @Test fun parsesTheShapesTheContractUses() {
        val v = Json.parse("""{"v":1,"a":[0, 2099,-3],"lat":52.0907,"e":1e2,"s":"x\"yé","t":true,"z":null}""") as Map<*, *>
        assertEquals(1L, v["v"])
        assertEquals(listOf(0L, 2099L, -3L), v["a"])
        assertEquals(52.0907, v["lat"])
        assertEquals(100.0, v["e"])
        assertEquals("x\"yé", v["s"])
        assertEquals(true, v["t"])
        assertNull(v["z"])
        assertEquals(true, v.containsKey("z"))
    }

    @Test fun keepsKeyOrder() {
        val v = Json.parse("""{"b":1,"a":2}""") as Map<*, *>
        assertEquals(listOf("b", "a"), v.keys.toList())
    }

    @Test fun rejectsBrokenInput() {
        for (bad in listOf("", "{", "[1,]x", "{\"a\" 1}", "[1 2]", "\"open", "tru", "{\"a\":1}x", "-")) {
            try {
                Json.parse(bad)
                fail("had moeten weigeren: $bad")
            } catch (_: Json.ParseException) {
            }
        }
    }

    @Test fun roundTrip() {
        val m = linkedMapOf("s" to "a\"b\\c\n", "i" to 3, "d" to 52.0907, "p" to intArrayOf(0, 2139), "l" to listOf(true, null))
        val text = Json.write(m)
        assertEquals("""{"s":"a\"b\\c\n","i":3,"d":52.0907,"p":[0,2139],"l":[true,null]}""", text)
        val back = Json.parse(text) as Map<*, *>
        assertEquals("a\"b\\c\n", back["s"])
        assertEquals(52.0907, back["d"])
        assertEquals(listOf(0L, 2139L), back["p"])
    }
}
