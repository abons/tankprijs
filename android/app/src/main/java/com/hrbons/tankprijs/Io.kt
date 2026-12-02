package com.hrbons.tankprijs

import android.content.Context
import com.hrbons.tankprijs.core.Contract
import com.hrbons.tankprijs.core.Fuel
import com.hrbons.tankprijs.core.LocalStore
import com.hrbons.tankprijs.core.Period
import com.hrbons.tankprijs.core.Remote
import com.hrbons.tankprijs.core.Settings
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.util.concurrent.atomic.AtomicInteger

/**
 * De lokale cache: dezelfde paden als op de server, onder `noBackupFilesDir/data`.
 *
 * Waarom daar: `cacheDir` mag het systeem leegmaken als het geheugen krap is, en dan opent de app
 * offline met een leeg scherm — precies wat "eerst uit de cache tekenen" moet voorkomen. En
 * `filesDir` gaat mee in Auto Backup, wat voor data die morgen toch verouderd is alleen ruimte kost.
 * `noBackupFilesDir` (API 21) is blijvend en gaat niet mee.
 */
class FileStore(private val root: File) : LocalStore {

    private companion object {
        val seq = AtomicInteger()
    }

    constructor(ctx: Context) : this(File(ctx.noBackupFilesDir, "data"))

    override fun read(path: String): String? = try {
        File(root, path).takeIf { it.isFile }?.readText(Charsets.UTF_8)
    } catch (_: IOException) {
        null
    }

    /**
     * Eerst naar een tijdelijk bestand, dan hernoemen: een lezer (de widget, of de app na een kill
     * halverwege) ziet zo altijd een heel bestand, nooit een half geschreven vak. Een volgnummer in
     * het tijdelijke bestand houdt twee gelijktijdige schrijvers (app en widget) uit elkaars weg.
     */
    override fun write(path: String, text: String) {
        try {
            val f = File(root, path)
            f.parentFile?.mkdirs()
            val tmp = File(f.parentFile, "${f.name}.${seq.incrementAndGet()}.tmp")
            tmp.writeText(text, Charsets.UTF_8)
            if (!tmp.renameTo(f)) {
                f.delete()
                if (!tmp.renameTo(f)) tmp.delete()
            }
        } catch (_: IOException) {
            // Een volle schijf mag de app niet laten vallen; dan is er de volgende keer geen cache.
        }
    }
}

/**
 * Het netwerk, met `HttpURLConnection` en verder niets. Alleen aanroepen vanaf een achtergrondthread.
 *
 * Gzip regelt `HttpURLConnection` op Android zelf (vraagt erom en pakt uit); GitHub Pages
 * comprimeert JSON, en een vak van een jaar is grotendeels herhaalde cijfers, dus dat scheelt veel.
 * `useCaches = false`: de beslissing om opnieuw op te halen ligt bij [com.hrbons.tankprijs.core.Sync],
 * niet bij een HTTP-cache die er op Android standaard niet eens is.
 */
class HttpRemote(
    private val connectTimeoutMs: Int = 10_000,
    private val readTimeoutMs: Int = 15_000,
) : Remote {

    @Throws(IOException::class)
    override fun fetch(path: String): String? {
        val conn = (URI.create(Contract.BASE_URL + path).toURL().openConnection() as HttpURLConnection).apply {
            connectTimeout = connectTimeoutMs
            readTimeout = readTimeoutMs
            useCaches = false
            instanceFollowRedirects = true
            setRequestProperty("User-Agent", "Tankprijs-Android")
        }
        try {
            val code = conn.responseCode
            if (code == HttpURLConnection.HTTP_NOT_FOUND) return null
            if (code != HttpURLConnection.HTTP_OK) throw IOException("HTTP $code voor $path")
            return conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }
}

/**
 * De instellingen in `SharedPreferences`. Coördinaten als tekst: een `Float` (wat prefs als getal
 * kent) verliest decimalen, en dan klopt [com.hrbons.tankprijs.core.Board.matches] niet meer met de
 * snapshot, zodat de app bij elke start opnieuw zou opbouwen.
 */
object AppPrefs {
    private const val FILE = "tankprijs"
    private const val FUEL = "fuel"
    private const val RADIUS = "radius_km"
    private const val PLACE = "place"
    private const val LAT = "lat"
    private const val LON = "lon"
    private const val SELECTED = "selected_station"
    private const val PERIOD = "period"

    /** Keuzes voor de straal. ⚠️ Moet gelijk lopen met de PWA; het plan noemt alleen "tot 15 km". */
    val RADII = intArrayOf(2, 5, 10, 15)
    const val DEFAULT_RADIUS = 5

    private fun p(ctx: Context) = ctx.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun fuel(ctx: Context): Fuel = Fuel.fromCode(p(ctx).getString(FUEL, null)) ?: Fuel.EURO95
    fun radius(ctx: Context): Int = p(ctx).getInt(RADIUS, DEFAULT_RADIUS).takeIf { it in RADII } ?: DEFAULT_RADIUS
    fun placeName(ctx: Context): String? = p(ctx).getString(PLACE, null)

    /** `null` zolang er geen buurt gekozen is. */
    fun settings(ctx: Context): Settings? {
        val pr = p(ctx)
        val lat = pr.getString(LAT, null)?.toDoubleOrNull() ?: return null
        val lon = pr.getString(LON, null)?.toDoubleOrNull() ?: return null
        return Settings(fuel(ctx), radius(ctx), lat, lon, pr.getString(PLACE, null) ?: "")
    }

    fun setFuel(ctx: Context, f: Fuel) = p(ctx).edit().putString(FUEL, f.code).apply()
    fun setRadius(ctx: Context, km: Int) = p(ctx).edit().putInt(RADIUS, km).apply()
    fun setPlace(ctx: Context, name: String, lat: Double, lon: Double) =
        p(ctx).edit().putString(PLACE, name).putString(LAT, lat.toString()).putString(LON, lon.toString()).apply()

    fun selected(ctx: Context): String? = p(ctx).getString(SELECTED, null)
    fun setSelected(ctx: Context, id: String) = p(ctx).edit().putString(SELECTED, id).apply()

    fun period(ctx: Context): Period =
        Period.entries.firstOrNull { it.name == p(ctx).getString(PERIOD, null) }
            ?: Period.Y1
    fun setPeriod(ctx: Context, period: Period) =
        p(ctx).edit().putString(PERIOD, period.name).apply()
}
