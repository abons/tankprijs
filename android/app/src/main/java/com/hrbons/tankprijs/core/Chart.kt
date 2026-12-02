package com.hrbons.tankprijs.core

import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * De periodeknoppen, met dezelfde getallen als de PWA (`data-days` in `web/index.html`): de x-as loopt
 * van [days] dagen vóór de laatste dag tot en met de laatste dag, dus 1J = 366 dagindexen = het hele
 * gepubliceerde venster. ⚠️ Het contract zelf noemt geen dagen; zie todo.md.
 */
enum class Period(val label: String, val days: Int) {
    M1("1M", 30),
    M3("3M", 90),
    Y1("1J", 365),
}

/** De y-as: van [lo] tot [hi] in stappen van [step], alles in duizendsten van een euro. */
class YScale(val lo: Int, val hi: Int, val step: Int) {
    val ticks: List<Int> get() = (lo..hi step step).toList()
}

/** Een label op de x-as op (fractionele) dagindex [at]. */
class XLabel(val at: Float, val text: String)

/** De x-as: korte streepjes op [ticks] (dagindexen) en [labels]. */
class XAxis(val ticks: List<Int>, val labels: List<XLabel>)

/**
 * Schaal, assen en lijnstukken van de grafiek, zonder Canvas, zodat het in een JVM-test na te rekenen
 * is. `ChartView` tekent alleen wat hier berekend wordt.
 *
 * Overgenomen van `src/core/chart.ts` van de PWA (y-as, lijnbreuk, labels laagste/hoogste, x-as), zodat
 * beide dezelfde grafiek tekenen. Indexen zijn dagindexen in het venster van `meta` (0 = `from`,
 * n-1 = `updated`). Het zichtbare stuk [visible] kan links buiten de data vallen (negatief begin): de
 * gekozen periode krijgt altijd de hele breedte, ook als er nog weinig eigen data is.
 */
object ChartMath {

    /** Het contract: de lijn loopt door over een gat van hoogstens 7 ontbrekende dagen en breekt bij meer. */
    const val MAX_GAP_DAYS = 7

    /** Minstens 6 cent hoog, zodat een vlakke week er niet uitziet als een bergrit (zelfde als de PWA). */
    const val MIN_SPAN = 60

    /** De plotbreedte van de PWA in viewBox-eenheden; de minimale labelbreedtes zijn daarop afgemeten. */
    private const val PWA_PLOT_W = 288f

    private val STEPS = intArrayOf(10, 20, 50, 100, 200, 500, 1000, 2000, 5000)

    /** De x-as voor [period] in een venster van [n] dagen: van `n-1-days` tot en met `n-1`. */
    fun visible(n: Int, period: Period): IntRange = (n - 1 - period.days)..(n - 1)

    /**
     * De y-as voor waarden tussen [lo] en [hi], gelijk aan `yAxis` in chart.ts: niet vanaf nul, minstens
     * [MIN_SPAN] hoog, boven en onder lucht voor de labels, en de kleinste nette stap die hoogstens
     * zeven vakken geeft.
     */
    fun yAxis(lo: Int, hi: Int): YScale {
        val span = max(hi - lo, MIN_SPAN).toDouble()
        val mid = (hi + lo) / 2.0
        for (step in STEPS) {
            val a = max(0, (floor((mid - span * 0.64) / step) * step).toInt())
            val b = (ceil((mid + span * 0.64) / step) * step).toInt()
            if ((b - a) / step <= 7) return YScale(a, b, step)
        }
        return YScale(0, (ceil(hi / 10_000.0) * 10_000).toInt() + 10_000, 10_000)
    }

    /** De y-as voor alle bekende waarden (> 0) van [series] binnen [range]; `null` als er niets bekend is. */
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
        return if (lo > hi) null else yAxis(lo, hi)
    }

    /** As-label in euro met twee decimalen (de stap is altijd hele centen): `2100` → `"2,10"`. */
    fun tickLabel(v: Int): String {
        val cents = (v + 5) / 10
        return "${cents / 100},${(cents % 100).toString().padStart(2, '0')}"
    }

    /**
     * De lijnstukken van reeks [p] binnen [range]: per stuk de dagindexen met een bekende prijs. Een
     * nieuw stuk begint na meer dan [MAX_GAP_DAYS] ontbrekende dagen; meetdagen 1 en 9 (7 ertussen)
     * blijven verbonden, 1 en 10 niet. Een stuk van één punt wordt als stip getekend.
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

    /**
     * Dagindexen van de laagste en hoogste bekende prijs, of `null`. Bij gelijke prijzen de meest
     * recente dag, zoals de PWA: die staat het dichtst bij wat je nu betaalt.
     */
    fun extremes(p: IntArray, range: IntRange): Pair<Int, Int>? {
        var lo = -1
        var hi = -1
        for (i in max(0, range.first)..min(range.last, p.size - 1)) {
            val v = p[i]
            if (v <= 0) continue
            if (lo < 0 || v <= p[lo]) lo = i
            if (hi < 0 || v >= p[hi]) hi = i
        }
        return if (lo < 0) null else lo to hi
    }

    /**
     * Liggen de metingen in beeld zo dicht op elkaar dat labels laagste/hoogste onleesbaar worden?
     * Zelfde drempel als de PWA (24 van 288 viewBox-eenheden).
     */
    fun cramped(p: IntArray, range: IntRange): Boolean {
        val seg = segments(p, range).flatMap { it.toList() }
        if (seg.size < 2) return false
        val span = max(1, range.last - range.first)
        return (seg.last() - seg.first()).toFloat() / span * PWA_PLOT_W < 24f
    }

    /**
     * De x-as zoals de PWA: bij meer dan 45 dagen streepjes op elke maandgrens en de maandnaam midden
     * onder zijn maand, alleen als die maand breed genoeg in beeld is; bij een maand streepjes en
     * labels (`"2 dec"`) op de maandagen, niet te dicht bij de randen.
     */
    fun xAxis(from: String, range: IntRange, period: Period): XAxis {
        val base = Dates.dayNumber(from) ?: return XAxis(emptyList(), emptyList())
        val start = range.first
        val last = range.last
        val days = max(1, last - start)
        val ticks = ArrayList<Int>()
        val labels = ArrayList<XLabel>()
        if (period.days > 45) {
            val minFrac = (if (period.days > 120) 19f else 26f) / PWA_PLOT_W
            var monthStart = start
            for (i in start..last + 1) {
                val boundary = Dates.civil(base + i).third == 1
                if (boundary && i > start && i <= last) ticks.add(i)
                if ((boundary && i > start) || i == last + 1) {
                    val x1 = monthStart
                    val x2 = min(i, last)
                    if ((x2 - x1).toFloat() / days >= minFrac) {
                        val month = Dates.civil(base + i - 1).second
                        labels.add(XLabel((x1 + x2) / 2f, Dates.monthAbbr(month)))
                    }
                    monthStart = i
                }
            }
        } else {
            val edge = 14f / PWA_PLOT_W
            for (i in start..last) {
                if (!Dates.isMonday(base + i)) continue
                ticks.add(i)
                val frac = (i - start).toFloat() / days
                if (frac >= edge && frac <= 1f - edge) labels.add(XLabel(i.toFloat(), Dates.short(Dates.fromDayNumber(base + i))))
            }
        }
        return XAxis(ticks, labels)
    }

    /** x-positie van (fractionele) dagindex [i] in een vlak van [left] met breedte [width]. */
    fun xOf(i: Float, range: IntRange, left: Float, width: Float): Float {
        val span = max(1, range.last - range.first)
        return left + (i - range.first) / span * width
    }

    fun xOf(i: Int, range: IntRange, left: Float, width: Float): Float = xOf(i.toFloat(), range, left, width)

    /** y-positie van prijs [v] in een vlak van [top] met hoogte [height]; duurder = hoger op het scherm. */
    fun yOf(v: Int, s: YScale, top: Float, height: Float): Float =
        top + (s.hi - v).toFloat() / (s.hi - s.lo) * height

    /**
     * De dagindex onder de vinger op x-positie [x], begrensd op het deel van [range] waar data kan
     * zijn (nooit onder 0), zoals `indexAt` in chart.ts.
     */
    fun indexAt(x: Float, range: IntRange, left: Float, width: Float): Int {
        val lo = max(0, range.first)
        if (width <= 0f) return range.last
        val span = max(1, range.last - range.first)
        val i = range.first + ((x - left) / width * span).roundToInt()
        return i.coerceIn(min(lo, range.last), range.last)
    }
}
