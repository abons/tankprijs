package com.hrbons.tankprijs.core

import java.util.TimeZone

/**
 * Kalenderdagen als `jjjj-mm-dd`, zoals `src/core/dates.ts`. De dag is die in Europe/Amsterdam;
 * rekenen gebeurt in hele dagen sinds 1970-01-01, dus zonder zomertijd.
 *
 * Bewust geen `java.time`: dat is pas API 26 en de familie houdt minSdk 21 aan. De omrekening
 * jaar-maand-dag ↔ dagnummer is het bekende algoritme van Howard Hinnant ("days_from_civil"), puur
 * rekenwerk dat op elke API en in een kale JVM-test hetzelfde doet.
 */
object Dates {

    const val DAY_MS = 86_400_000L

    private val ISO = Regex("""^(\d{4})-(\d{2})-(\d{2})$""")
    private val AMS: TimeZone = TimeZone.getTimeZone("Europe/Amsterdam")

    /** Dagnummer (0 = 1970-01-01) van een `jjjj-mm-dd`, of `null` als het geen geldige datum is. */
    fun dayNumber(iso: String): Int? {
        val m = ISO.matchEntire(iso) ?: return null
        val y = m.groupValues[1].toInt()
        val mo = m.groupValues[2].toInt()
        val d = m.groupValues[3].toInt()
        if (mo !in 1..12 || d < 1 || d > daysInMonth(y, mo)) return null
        return daysFromCivil(y, mo, d)
    }

    /** `jjjj-mm-dd` van een dagnummer. */
    fun fromDayNumber(day: Int): String {
        val (y, m, d) = civilFromDays(day)
        return "${y.toString().padStart(4, '0')}-${two(m)}-${two(d)}"
    }

    /** [iso] plus [k] dagen. Gooit bij een ongeldige datum, net als de TypeScript-versie. */
    fun addDays(iso: String, k: Int): String =
        fromDayNumber((dayNumber(iso) ?: throw IllegalArgumentException("geen datum: $iso")) + k)

    /** Aantal dagen van [a] naar [b] (positief als [b] later is). */
    fun dayDiff(a: String, b: String): Int {
        val da = dayNumber(a) ?: throw IllegalArgumentException("geen datum: $a")
        val db = dayNumber(b) ?: throw IllegalArgumentException("geen datum: $b")
        return db - da
    }

    /** De kalenderdag in Nederland op tijdstip [ms] (epoch-milliseconden). */
    // ⚠️ Kotlin's `floorDiv`, niet `Math.floorDiv`: die laatste bestaat op Android pas vanaf API 24.
    fun amsterdamDate(ms: Long): String =
        fromDayNumber((ms + AMS.getOffset(ms)).floorDiv(DAY_MS).toInt())

    /** (jaar, maand 1–12, dag 1–31) van een `jjjj-mm-dd`; voor de as-labels van de grafiek. */
    fun parts(iso: String): Triple<Int, Int, Int> =
        civilFromDays(dayNumber(iso) ?: throw IllegalArgumentException("geen datum: $iso"))

    private val MONTHS = arrayOf("jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec")

    /** `"mrt"` voor maand 3. */
    fun monthAbbr(month: Int): String = MONTHS[month - 1]

    /** `"2 dec"` */
    fun short(iso: String): String {
        val (_, m, d) = parts(iso)
        return "$d ${monthAbbr(m)}"
    }

    /** `"2 dec 2026"` */
    fun long(iso: String): String {
        val (y, m, d) = parts(iso)
        return "$d ${monthAbbr(m)} $y"
    }

    private val WEEKDAYS = arrayOf("zo", "ma", "di", "wo", "do", "vr", "za")

    /** 1970-01-01 (dag 0) was een donderdag; zondag = 0, zoals `getUTCDay` in JavaScript. */
    // ⚠️ Kotlin's `mod`, niet `Math.floorMod`: die bestaat op Android pas vanaf API 24.
    private fun weekday(day: Int): Int = (day + 4).mod(7)

    fun isMonday(day: Int): Boolean = weekday(day) == 1

    /**
     * `"wo 2 dec"`, met [year] `"wo 2 dec '26"`; leeg bij een ongeldige datum. Gelijk aan `dayLabel` in
     * de PWA (chart.ts), zodat de uitlezing in beide dezelfde tekst toont.
     */
    fun dayLabel(iso: String, year: Boolean = false): String {
        val n = dayNumber(iso) ?: return ""
        val (y, m, d) = civilFromDays(n)
        val yy = if (year) " '" + (y % 100).toString().padStart(2, '0') else ""
        return "${WEEKDAYS[weekday(n)]} $d ${monthAbbr(m)}$yy"
    }

    // ---------------------------------------------------------------------------------------------

    private fun two(v: Int) = if (v < 10) "0$v" else v.toString()

    private fun isLeap(y: Int) = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0

    private fun daysInMonth(y: Int, m: Int): Int = when (m) {
        2 -> if (isLeap(y)) 29 else 28
        4, 6, 9, 11 -> 30
        else -> 31
    }

    private fun daysFromCivil(year: Int, m: Int, d: Int): Int {
        val y = if (m <= 2) year - 1 else year
        val era = (if (y >= 0) y else y - 399) / 400
        val yoe = y - era * 400
        val doy = (153 * (m + (if (m > 2) -3 else 9)) + 2) / 5 + d - 1
        val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    /** (jaar, maand 1–12, dag 1–31) van een dagnummer, zonder tekst te ontleden. */
    fun civil(day: Int): Triple<Int, Int, Int> = civilFromDays(day)

    private fun civilFromDays(day: Int): Triple<Int, Int, Int> {
        val z = day + 719468
        val era = (if (z >= 0) z else z - 146096) / 146097
        val doe = z - era * 146097
        val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
        val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        val mp = (5 * doy + 2) / 153
        val d = doy - (153 * mp + 2) / 5 + 1
        val m = if (mp < 10) mp + 3 else mp - 9
        val y = yoe + era * 400 + (if (m <= 2) 1 else 0)
        return Triple(y, m, d)
    }
}
