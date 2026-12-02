package com.hrbons.tankprijs.core

import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * De periodeknoppen. ⚠️ Het contract en het plan zeggen alleen "1M / 3M / 1J"; hoeveel dagen dat
 * zijn staat nergens. Hier: 31, 92 en 366 dagen (vandaag meegeteld), zodat 1J precies het
 * gepubliceerde venster is. Moet gelijk lopen met de PWA — zie todo.md.
 */
enum class Period(val label: String, val days: Int) {
    M1("1M", 31),
    M3("3M", 92),
    Y1("1J", 366),
}

/** De y-as: van [lo] tot [hi] in stappen van [step], alles in duizendsten van een euro. */
class YScale(val lo: Int, val hi: Int, val step: Int) {
    val ticks: List<Int> get() = (lo..hi step step).toList()
}

/** Een label op de x-as bij dagindex [index] van het venster. */
class XTick(val index: Int, val label: String)

/**
 * Schaal, assen en lijnstukken van de grafiek, zonder Canvas, zodat het in een JVM-test na te
 * rekenen is. `ChartView` tekent alleen wat hier berekend wordt.
 *
 * Indexen zijn dagindexen in het venster van `meta` (0 = `from`, n-1 = `updated`). Het zichtbare
 * stuk [start]..[end] kan links buiten de data vallen (negatieve [start]): het plan wil dat de
 * gekozen periode altijd de hele breedte krijgt, ook als er nog weinig eigen data is.
 */
object ChartMath {

    /**
     * Een lijn wordt onderbroken bij een gat van meer dan zoveel dagen zonder meting.
     * ⚠️ Het contract zegt "een gat van meer dan 7 dagen" en laat open of dat de ontbrekende dagen
     * zijn of het verschil tussen twee meetdagen. Hier: ontbrekende dagen, dus meetdagen 1 en 9
     * (7 dagen ertussen) worden nog verbonden, 1 en 10 niet.
     */
    const val MAX_GAP_DAYS = 7

    /** Kleinste omvang van de y-as (2 cent), zodat één vlakke prijs geen as in tienden van centen geeft. */
    const val MIN_SPAN = 20

    /** Eerste en laatste dagindex voor [period] in een venster van [n] dagen. */
    fun visible(n: Int, period: Period): IntRange = (n - period.days) until n

    /**
     * Een "mooie" stap (1, 2 of 5 maal een macht van tien, in duizendsten) zodat de as ongeveer
     * [target] intervallen krijgt.
     */
    fun niceStep(span: Int, target: Int = 4): Int {
        val raw = max(span, MIN_SPAN).toDouble() / target
        var mag = 1
        while (mag * 10 <= raw) mag *= 10
        for (m in intArrayOf(1, 2, 5, 10)) if (mag * m >= raw) return mag * m
        return mag * 10
    }

    /**
     * De y-as voor alle bekende waarden (> 0) van [series] binnen [range], naar buiten afgerond op
     * [niceStep]; `null` als er niets bekend is. De as begint dus niet bij nul (plan: "niet vanaf nul").
     */
    fun yScale(series: List<IntArray?>, range: IntRange): YScale? {
        var lo = Int.MAX_VALUE
        var hi = Int.MIN_VALUE
        for (p in series) {
            if (p == null) continue
            for (i in max(0, range.first)..min(range.last, p.size - 1)) {
                val v = p[i]
                if (v > 0) { lo = min(lo, v); hi = max(hi, v) }
            }
        }
        if (lo > hi) return null
        if (hi - lo < MIN_SPAN) {
            val mid = (lo + hi) / 2
            lo = mid - MIN_SPAN / 2
            hi = lo + MIN_SPAN
        }
        val step = niceStep(hi - lo)
        val a = floor(lo.toDouble() / step).toInt() * step
        var b = ceil(hi.toDouble() / step).toInt() * step
        if (b == a) b += step
        return YScale(a, b, step)
    }

    /** As-label: `"2,10"` als de stap hele centen zijn, anders drie decimalen. */
    fun tickLabel(v: Int, step: Int): String {
        val s = Price.format(v)
        return if (step % 10 == 0 && s.length > 1) s.dropLast(1) else s
    }

    /**
     * De lijnstukken van reeks [p] binnen [range]: per stuk de dagindexen met een bekende prijs.
     * Een nieuw stuk begint na meer dan [MAX_GAP_DAYS] dagen zonder meting. Een stuk van één punt
     * wordt als stip getekend.
     */
    fun segments(p: IntArray, range: IntRange): List<IntArray> {
        val out = ArrayList<IntArray>()
        var cur = ArrayList<Int>()
        var prev = Int.MIN_VALUE
        for (i in max(0, range.first)..min(range.last, p.size - 1)) {
            if (p[i] <= 0) continue
            if (cur.isNotEmpty() && i - prev - 1 > MAX_GAP_DAYS) {
                out.add(cur.toIntArray())
                cur = ArrayList()
            }
            cur.add(i)
            prev = i
        }
        if (cur.isNotEmpty()) out.add(cur.toIntArray())
        return out
    }

    /** Dagindexen van de laagste en hoogste bekende prijs (eerste keer dat hij voorkomt), of `null`. */
    fun extremes(p: IntArray, range: IntRange): Pair<Int, Int>? {
        var lo = -1
        var hi = -1
        for (i in max(0, range.first)..min(range.last, p.size - 1)) {
            val v = p[i]
            if (v <= 0) continue
            if (lo < 0 || v < p[lo]) lo = i
            if (hi < 0 || v > p[hi]) hi = i
        }
        return if (lo < 0) null else lo to hi
    }

    /**
     * Labels op de x-as. 1M: elke 7 dagen terug vanaf de laatste dag, als `"2 dec"`. 3M en 1J: de
     * eerste van elke maand, als `"mrt"`, en januari als jaartal zodat de jaarwissel te zien is.
     * De view laat labels weg die elkaar zouden overlappen.
     */
    fun xTicks(from: String, range: IntRange, period: Period): List<XTick> {
        val base = Dates.dayNumber(from) ?: return emptyList()
        val out = ArrayList<XTick>()
        if (period == Period.M1) {
            var i = range.last
            while (i >= range.first) {
                out.add(XTick(i, Dates.short(Dates.fromDayNumber(base + i))))
                i -= 7
            }
            out.reverse()
        } else {
            for (i in range) {
                val (y, m, d) = Dates.parts(Dates.fromDayNumber(base + i))
                if (d == 1) out.add(XTick(i, if (m == 1) y.toString() else Dates.monthAbbr(m)))
            }
        }
        return out
    }

    /** x-positie van dagindex [i] in een vlak van [left] met breedte [width]. */
    fun xOf(i: Int, range: IntRange, left: Float, width: Float): Float {
        val span = max(1, range.last - range.first)
        return left + (i - range.first).toFloat() / span * width
    }

    /** y-positie van prijs [v] in een vlak van [top] met hoogte [height]; hoger = duurder = hoger op het scherm. */
    fun yOf(v: Int, s: YScale, top: Float, height: Float): Float =
        top + (s.hi - v).toFloat() / (s.hi - s.lo) * height

    /** De dagindex onder de vinger op x-positie [x], begrensd op [range]. */
    fun indexAt(x: Float, range: IntRange, left: Float, width: Float): Int {
        if (width <= 0f) return range.last
        val span = max(1, range.last - range.first)
        val i = range.first + ((x - left) / width * span).roundToInt()
        return i.coerceIn(range.first, range.last)
    }
}
