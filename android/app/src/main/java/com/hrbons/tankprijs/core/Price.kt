package com.hrbons.tankprijs.core

/**
 * Prijzen. Overal een geheel getal in duizendsten van een euro per eenheid (2139 = € 2,139);
 * `0` = geen prijs bekend. Gelijk aan `src/core/price.ts`.
 */
object Price {

    /** Hoeveel dagen terug een prijs nog als "actueel" telt (contract: de laatste 3 dagen). */
    const val FRESH_DAYS = 3

    /** De huidige prijs: de laatste waarde ongelijk aan 0 in de laatste 3 dagen van [p], anders 0. */
    fun current(p: IntArray): Int {
        var i = p.size - 1
        val stop = maxOf(0, p.size - FRESH_DAYS)
        while (i >= stop) {
            if (p[i] > 0) return p[i]
            i--
        }
        return 0
    }

    /**
     * `2139` → `"2,139"`. Zonder euroteken; `"—"` voor 0. Met gehele getallen in plaats van
     * `toFixed`, zodat er geen afronding of taalinstelling tussen kan komen.
     */
    fun format(m: Int): String {
        if (m <= 0) return "—"
        val frac = (m % 1000).toString().padStart(3, '0')
        return "${m / 1000},$frac"
    }

    /** Afstand voor de lijst: `"850 m"` onder 1 km, anders `"1,2 km"` (één decimaal, komma). */
    fun formatKm(km: Double): String {
        // Op 10 m afgerond; 995 m wordt dus "1,0 km" en niet "1000 m".
        val meters = (Math.round(km * 100) * 10).coerceAtLeast(0)
        if (meters < 1000) return "$meters m"
        val tenths = Math.round(km * 10)
        return "${tenths / 10},${tenths % 10} km"
    }
}
