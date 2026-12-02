package com.hrbons.tankprijs.core

import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Afstanden en kaartvakken, regel voor regel gelijk aan `src/core/geo.ts`. De uitkomsten worden in
 * `ContractVectorsTest` nagerekend tegen `contracts/vectors-v1.json`.
 *
 * ⚠️ Rekenvolgorde niet "verbeteren": `floor(lat / 0.2)` en niet `floor(lat * 5)`. Beide talen delen
 * hier in IEEE-doubles en komen daardoor op dezelfde kant van een vakgrens uit; een algebraïsch
 * gelijke maar andere bewerking kan bij een punt precies op de grens een ander vak geven dan de PWA.
 */
object Geo {

    /** Aardstraal in km, dezelfde als de TypeScript-versie (gemiddelde straal, IUGG). */
    const val R_KM = 6371.0088

    /** Km per breedtegraad bij [R_KM]; letterlijk overgenomen uit `tilesAround` in geo.ts. */
    const val KM_PER_DEG_LAT = 111.195

    private fun rad(deg: Double) = deg * Math.PI / 180.0

    /** Afstand over de bol (haversine) in kilometers. */
    fun distanceKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val dLat = rad(lat2 - lat1)
        val dLon = rad(lon2 - lon1)
        val sLat = sin(dLat / 2)
        val sLon = sin(dLon / 2)
        val a = sLat * sLat + cos(rad(lat1)) * cos(rad(lat2)) * sLon * sLon
        return 2 * R_KM * asin(min(1.0, sqrt(a)))
    }

    fun tileY(lat: Double): Int = floor(lat / Contract.TILE_LAT).toInt()
    fun tileX(lon: Double): Int = floor(lon / Contract.TILE_LON).toInt()

    /** De sleutel van het kaartvak waar een punt in ligt: `<ty>_<tx>`. */
    fun tileKey(lat: Double, lon: Double): String = "${tileY(lat)}_${tileX(lon)}"

    /**
     * De vakken die de omhullende rechthoek van een cirkel raken, gesorteerd (eerst ty, dan tx,
     * numeriek). Ruimer dan de cirkel zelf; de lezer filtert daarna op afstand.
     */
    fun tilesAround(lat: Double, lon: Double, radiusKm: Double): List<String> {
        val dLat = radiusKm / KM_PER_DEG_LAT
        val dLon = dLat / max(0.01, cos(rad(lat)))
        val keys = ArrayList<String>()
        for (ty in tileY(lat - dLat)..tileY(lat + dLat)) {
            for (tx in tileX(lon - dLon)..tileX(lon + dLon)) keys.add("${ty}_$tx")
        }
        return keys
    }
}
