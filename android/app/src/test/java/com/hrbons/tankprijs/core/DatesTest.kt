package com.hrbons.tankprijs.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DatesTest {

    @Test fun rejectsInvalidDates() {
        for (bad in listOf("2026-02-29", "2026-13-01", "2026-00-10", "2026-04-31", "2026-1-01", "x", "2026-12-02T00")) {
            assertNull(bad, Dates.dayNumber(bad))
        }
        assertEquals(0, Dates.dayNumber("1970-01-01"))
        assertEquals("2024-02-29", Dates.fromDayNumber(Dates.dayNumber("2024-02-29")!!))
    }

    @Test fun roundTripsOverManyYears() {
        var iso = "1999-12-25"
        for (k in 0 until 15_000) {
            val n = Dates.dayNumber(iso)!!
            assertEquals(iso, Dates.fromDayNumber(n))
            val next = Dates.addDays(iso, 1)
            assertEquals(1, Dates.dayDiff(iso, next))
            iso = next
        }
    }

    /** Middernacht Nederlandse tijd, net voor en na, in winter- en zomertijd. */
    @Test fun amsterdamDayAroundMidnightAndDst() {
        // Winter: UTC+1. 2026-01-15T22:59:59Z = 23:59:59 lokaal; een seconde later is het de 16e.
        assertEquals("2026-01-15", Dates.amsterdamDate(utc(2026, 1, 15, 22, 59, 59)))
        assertEquals("2026-01-16", Dates.amsterdamDate(utc(2026, 1, 15, 23, 0, 0)))
        // Zomer: UTC+2. 2026-07-15T21:59:59Z = 23:59:59 lokaal.
        assertEquals("2026-07-15", Dates.amsterdamDate(utc(2026, 7, 15, 21, 59, 59)))
        assertEquals("2026-07-16", Dates.amsterdamDate(utc(2026, 7, 15, 22, 0, 0)))
        // De nacht van de wissel naar zomertijd (29 maart 2026, 01:00Z) en terug (25 oktober, 01:00Z).
        assertEquals("2026-03-29", Dates.amsterdamDate(utc(2026, 3, 28, 23, 0, 0)))
        assertEquals("2026-03-29", Dates.amsterdamDate(utc(2026, 3, 29, 21, 59, 59)))
        assertEquals("2026-03-30", Dates.amsterdamDate(utc(2026, 3, 29, 22, 0, 0)))
        assertEquals("2026-10-25", Dates.amsterdamDate(utc(2026, 10, 24, 22, 0, 0)))
        assertEquals("2026-10-26", Dates.amsterdamDate(utc(2026, 10, 25, 23, 0, 0)))
        assertEquals("2026-10-25", Dates.amsterdamDate(utc(2026, 10, 25, 22, 59, 59)))
        // Rond het middaguur, het meetmoment: altijd dezelfde dag als UTC.
        assertEquals("2026-12-02", Dates.amsterdamDate(utc(2026, 12, 2, 11, 0, 0)))
    }

    @Test fun labels() {
        assertEquals("2 dec", Dates.short("2026-12-02"))
        assertEquals("1 mrt 2026", Dates.long("2026-03-01"))
    }

    private fun utc(y: Int, mo: Int, d: Int, h: Int, mi: Int, s: Int): Long =
        Dates.dayNumber("%04d-%02d-%02d".format(y, mo, d))!! * Dates.DAY_MS + ((h * 60 + mi) * 60 + s) * 1000L
}
