package com.hrbons.tankprijs.core

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Het grafiekrekenwerk. Waar het van de PWA is overgenomen (`test/chart.test.ts`) staan dezelfde
 * gevallen hier, zodat een afwijking tussen de twee hier rood wordt en niet pas op het scherm.
 */
class ChartMathTest {

    private val n = 366 // venster 2025-12-02 .. 2026-12-02

    @Test fun periodsMatchThePwa() {
        assertEquals(listOf(30, 90, 365), Period.entries.map { it.days })
        assertEquals(335..365, ChartMath.visible(n, Period.M1))
        assertEquals(275..365, ChartMath.visible(n, Period.M3))
        assertEquals(0..365, ChartMath.visible(n, Period.Y1))
        // Venster korter dan de periode: de as begint vóór de data.
        assertEquals(-356..9, ChartMath.visible(10, Period.Y1))
    }

    /** Dezelfde gevallen als "yAxis: niet vanaf nul, …" in test/chart.test.ts. */
    @Test fun yAxisLikeThePwa() {
        val a = ChartMath.yAxis(1859, 2299)
        assertEquals(100, a.step)
        assertTrue(a.lo > 0 && a.lo <= 1859 - 40 && a.hi >= 2299 + 40)
        assertEquals(0, a.lo % a.step)
        assertTrue((a.hi - a.lo) / a.step <= 7)
        val flat = ChartMath.yAxis(2099, 2099)
        assertTrue(flat.hi - flat.lo >= 60)
        assertTrue(flat.lo < 2099 && flat.hi > 2099)
        assertTrue(ChartMath.yAxis(5, 30).lo >= 0)
        // Met de hand nagerekend: 2043..2150 → midden 2096,5 ± 68,5 → stap 50, 2000..2200.
        val c = ChartMath.yAxis(2043, 2150)
        assertEquals(listOf(2000, 2050, 2100, 2150, 2200), c.ticks)
    }

    @Test fun yScaleIgnoresUnknownAndLooksOnlyInRange() {
        val s = ChartMath.yScale(listOf(intArrayOf(0, 2043, 2101, 0), null, intArrayOf(2077, 0, 0, 2150)), 0..3)!!
        assertEquals(50, s.step)
        assertNull(ChartMath.yScale(listOf(intArrayOf(0, 0)), 0..1))
        // Negatief begin: alleen bestaande indexen tellen.
        assertEquals(ChartMath.yAxis(2010, 2030).lo, ChartMath.yScale(listOf(intArrayOf(2010, 2030)), -10..1)!!.lo)
        // Buiten het bereik telt niet: alleen 2000 in beeld.
        assertEquals(ChartMath.yAxis(2000, 2000).lo, ChartMath.yScale(listOf(intArrayOf(9999, 2000)), 1..1)!!.lo)
    }

    @Test fun tickLabels() {
        assertEquals("2,10", ChartMath.tickLabel(2100))
        assertEquals("2,05", ChartMath.tickLabel(2050))
        assertEquals("0,90", ChartMath.tickLabel(900))
    }

    /** "segments: de lijn loopt door over 7 ontbrekende dagen en breekt bij 8" uit test/chart.test.ts. */
    @Test fun segmentsLikeThePwa() {
        val p = IntArray(n)
        p[10] = 2000
        p[10 + ChartMath.MAX_GAP_DAYS + 1] = 2010
        assertEquals(listOf(listOf(10, 18)), ChartMath.segments(p, 0 until n).map { it.toList() })
        p[18] = 0
        p[19] = 2010
        assertEquals(listOf(listOf(10), listOf(19)), ChartMath.segments(p, 0 until n).map { it.toList() })
        assertEquals(listOf(listOf(19)), ChartMath.segments(p, 11 until n).map { it.toList() })
        assertEquals(0, ChartMath.segments(IntArray(n), 0 until n).size)
        // Negatief begin mag.
        assertArrayEquals(intArrayOf(10), ChartMath.segments(p, -50..15)[0])
    }

    @Test fun extremesPreferTheMostRecentDay() {
        assertEquals(4 to 3, ChartMath.extremes(intArrayOf(0, 2200, 2000, 2200, 2000), 0..4))
        assertNull(ChartMath.extremes(intArrayOf(0, 0), 0..1))
        assertEquals(4 to 3, ChartMath.extremes(intArrayOf(1, 2, 3, 2200, 2000), 3..4))
    }

    @Test fun crampedWhenFewDaysOnAWideAxis() {
        val p = IntArray(n)
        for (i in n - 10 until n) p[i] = 2099
        assertTrue(ChartMath.cramped(p, ChartMath.visible(n, Period.Y1)))   // 9 van 365 dagen
        assertFalse(ChartMath.cramped(p, ChartMath.visible(n, Period.M1)))  // 9 van 30 dagen
        assertFalse(ChartMath.cramped(IntArray(n).also { it[n - 1] = 1 }, 0 until n)) // één meting
    }

    @Test fun xAxisMonths() {
        val ax = ChartMath.xAxis("2025-12-02", ChartMath.visible(n, Period.Y1), Period.Y1)
        // Streepjes op de 1e van jan t/m dec 2026.
        assertEquals(12, ax.ticks.size)
        assertEquals(30, ax.ticks.first())   // 2026-01-01
        assertEquals(364, ax.ticks.last())   // 2026-12-01
        // Labels midden onder hun maand. December 2025 (30 dagen in beeld) is breed genoeg, het ene
        // dagje december 2026 rechts niet.
        assertEquals(listOf("dec", "jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov"), ax.labels.map { it.text })
        assertEquals(15f, ax.labels[0].at, 0f)            // december: index 0..30
        assertEquals((30 + 61) / 2f, ax.labels[1].at, 0f) // januari: index 30..61
    }

    @Test fun xAxisMondaysForAMonth() {
        // 2026-12-02 is een woensdag; maandagen in beeld: 2, 9, 16, 23, 30 nov. Die van 2 nov staat
        // precies op de linkerrand: wel een streepje, geen label.
        val ax = ChartMath.xAxis("2025-12-02", ChartMath.visible(n, Period.M1), Period.M1)
        assertEquals(listOf(335, 342, 349, 356, 363), ax.ticks)
        assertEquals(listOf("9 nov", "16 nov", "23 nov", "30 nov"), ax.labels.map { it.text })
    }

    @Test fun positionsAndTouch() {
        val r = 0..10
        assertEquals(0f, ChartMath.xOf(0, r, 0f, 100f), 0f)
        assertEquals(100f, ChartMath.xOf(10, r, 0f, 100f), 0f)
        assertEquals(5, ChartMath.indexAt(50f, r, 0f, 100f))
        assertEquals(0, ChartMath.indexAt(-30f, r, 0f, 100f))
        assertEquals(10, ChartMath.indexAt(500f, r, 0f, 100f))
        // Links buiten de data klemt de vinger op index 0, zoals indexAt in chart.ts.
        assertEquals(0, ChartMath.indexAt(0f, -356..9, 0f, 100f))
        val s = YScale(2000, 2200, 50)
        assertEquals(0f, ChartMath.yOf(2200, s, 0f, 100f), 0f)
        assertEquals(100f, ChartMath.yOf(2000, s, 0f, 100f), 0f)
    }

    /** "dayLabel" uit test/chart.test.ts. */
    @Test fun dayLabelLikeThePwa() {
        assertEquals("wo 2 dec", Dates.dayLabel("2026-12-02"))
        assertEquals("zo 1 mrt '26", Dates.dayLabel("2026-03-01", year = true))
        assertEquals("", Dates.dayLabel("geen datum"))
    }
}
