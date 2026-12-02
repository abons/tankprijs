package com.hrbons.tankprijs.core

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ChartMathTest {

    @Test fun niceSteps() {
        assertEquals(5, ChartMath.niceStep(0))      // MIN_SPAN 20 / 4
        assertEquals(10, ChartMath.niceStep(40))
        assertEquals(20, ChartMath.niceStep(70))
        assertEquals(50, ChartMath.niceStep(180))
        assertEquals(100, ChartMath.niceStep(400))
    }

    @Test fun yScaleIgnoresUnknownAndRoundsOutward() {
        val s = ChartMath.yScale(listOf(intArrayOf(0, 2043, 2101, 0), null, intArrayOf(2077, 0, 0, 2150)), 0..3)!!
        // 2043..2150 = 107 → stap 50 → 2000..2150 (2150 ligt al op een stap).
        assertEquals(50, s.step)
        assertEquals(2000, s.lo)
        assertEquals(2150, s.hi)
        assertEquals(listOf(2000, 2050, 2100, 2150), s.ticks)
        assertEquals("2,05", ChartMath.tickLabel(2050, s.step))
        assertEquals("2,005", ChartMath.tickLabel(2005, 5))
    }

    @Test fun flatPriceStillGetsAnAxis() {
        val s = ChartMath.yScale(listOf(intArrayOf(2139, 2139)), 0..1)!!
        assert(s.lo < 2139 && s.hi > 2139)
        assertEquals(5, s.step)
        assertNull(ChartMath.yScale(listOf(intArrayOf(0, 0)), 0..1))
    }

    @Test fun visibleRangeKeepsThePeriodWidthEvenWithLittleData() {
        assertEquals(335..365, ChartMath.visible(366, Period.M1))
        assertEquals(0..365, ChartMath.visible(366, Period.Y1))
        assertEquals(-356..9, ChartMath.visible(10, Period.Y1))
        // Een venster dat links buiten de data begint: de y-as kijkt alleen naar bestaande indexen.
        assertEquals(2010, ChartMath.yScale(listOf(intArrayOf(2010, 2030)), -10..1)!!.lo)
    }

    @Test fun segmentsBreakOnlyAfterMoreThanSevenMissingDays() {
        val p = IntArray(30)
        for (i in intArrayOf(0, 1, 9, 19, 20, 29)) p[i] = 2000 + i
        // 1→9: 7 dagen ertussen, verbonden. 9→19: 9 ertussen, breuk. 20→29: 8 ertussen, breuk.
        val segs = ChartMath.segments(p, 0..29)
        assertEquals(3, segs.size)
        assertArrayEquals(intArrayOf(0, 1, 9), segs[0])
        assertArrayEquals(intArrayOf(19, 20), segs[1])
        assertArrayEquals(intArrayOf(29), segs[2])
        assertEquals(0, ChartMath.segments(IntArray(5), 0..4).size)
    }

    @Test fun extremesAreFirstOccurrences() {
        assertEquals(2 to 1, ChartMath.extremes(intArrayOf(0, 2200, 2000, 2200, 2000), 0..4))
        assertNull(ChartMath.extremes(intArrayOf(0, 0), 0..1))
        assertEquals(4 to 3, ChartMath.extremes(intArrayOf(1, 2, 3, 2200, 2000), 3..4))
    }

    @Test fun xTicks() {
        // Venster vanaf 2025-12-02, n=366: 1J heeft de eerste van elke maand, januari als jaartal.
        val y = ChartMath.xTicks("2025-12-02", 0..365, Period.Y1)
        assertEquals(12, y.size)
        assertEquals("2026", y[0].label)
        assertEquals(30, y[0].index)       // 2026-01-01
        assertEquals("dec", y.last().label)
        assertEquals(364, y.last().index)  // 2026-12-01
        // 1M: elke 7 dagen terug vanaf de laatste dag.
        val m = ChartMath.xTicks("2025-12-02", ChartMath.visible(366, Period.M1), Period.M1)
        assertEquals(listOf(337, 344, 351, 358, 365), m.map { it.index })
        assertEquals("2 dec", m.last().label)
    }

    @Test fun positionsAndTouch() {
        val r = 0..10
        assertEquals(0f, ChartMath.xOf(0, r, 0f, 100f), 0f)
        assertEquals(100f, ChartMath.xOf(10, r, 0f, 100f), 0f)
        assertEquals(5, ChartMath.indexAt(50f, r, 0f, 100f))
        assertEquals(0, ChartMath.indexAt(-30f, r, 0f, 100f))
        assertEquals(10, ChartMath.indexAt(500f, r, 0f, 100f))
        val s = YScale(2000, 2200, 50)
        assertEquals(0f, ChartMath.yOf(2200, s, 0f, 100f), 0f)
        assertEquals(100f, ChartMath.yOf(2000, s, 0f, 100f), 0f)
    }
}
