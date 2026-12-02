package com.hrbons.tankprijs

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.pm.PackageManager
import android.graphics.drawable.ColorDrawable
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.Editable
import android.text.TextUtils
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.widget.AbsListView
import android.widget.BaseAdapter
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.ScrollView
import android.widget.TextView
import com.hrbons.tankprijs.core.Board
import com.hrbons.tankprijs.core.Dates
import com.hrbons.tankprijs.core.Fuel
import com.hrbons.tankprijs.core.Geo
import com.hrbons.tankprijs.core.Nearby
import com.hrbons.tankprijs.core.NearbyStation
import com.hrbons.tankprijs.core.Period
import com.hrbons.tankprijs.core.Place
import com.hrbons.tankprijs.core.Places
import com.hrbons.tankprijs.core.Price
import com.hrbons.tankprijs.core.Sync
import java.io.IOException

/**
 * Het enige scherm: kopregel, grafiek van het gekozen station, lijst van stations in de buurt.
 *
 * Snel openen, in deze volgorde: (1) de snapshot van de vorige keer synchroon lezen en tekenen —
 * één klein bestand, geen netwerk; (2) op een achtergrondthread `meta.json` ophalen en alleen bij
 * een nieuwere `updated` de vakken (zie [Sync.refresh]); (3) opnieuw tekenen. Geen locatievraag bij
 * het openen: de buurt is bewaard. Locatie alleen op de knop "Gebruik mijn locatie".
 *
 * Alles in code, zoals in de rest van de familie: geen layout-XML, geen AppCompat.
 */
class MainActivity : Activity() {

    private val main = Handler(Looper.getMainLooper())
    private lateinit var store: FileStore

    private lateinit var headerView: TextView
    private lateinit var statusView: TextView
    private lateinit var listView: ListView
    private lateinit var card: LinearLayout
    private lateinit var cardTitle: TextView
    private lateinit var cardPrice: TextView
    private lateinit var cardSub: TextView
    private lateinit var chart: ChartView
    private lateinit var periodRow: LinearLayout
    private lateinit var natLegend: TextView
    private lateinit var messageView: TextView
    private val adapter = StationAdapter()

    private var board: Board? = null
    private var selectedId: String? = null
    private var period = Period.Y1

    /** Verhoogd bij elke nieuwe laadopdracht; een antwoord met een oud nummer wordt genegeerd. */
    private var loadGen = 0
    private var refreshing = false
    private var lastError: String? = null
    private var lastRefreshAt = 0L

    /** places.json, eenmaal per proces opgehaald zodra de instellingen opengaan. */
    private var places: List<Place>? = null
    private var settingsDialog: AlertDialog? = null
    private var onLocated: ((Double, Double) -> Unit)? = null
    private var onLocateFailed: ((String) -> Unit)? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = FileStore(this)
        selectedId = AppPrefs.selected(this)
        period = AppPrefs.period(this)
        setContentView(buildUi())

        val s = AppPrefs.settings(this)
        // (1) Synchroon, vóór het eerste frame: de snapshot is een paar tientallen KB.
        val snap = Sync.fromSnapshot(store)
        if (s != null && snap != null && snap.matches(s)) board = snap
        render()
        if (s == null) showSettings()
    }

    override fun onStart() {
        super.onStart()
        // Elke keer dat de app zichtbaar wordt verversen, maar niet vaker dan eens per 5 minuten:
        // meer levert niets op met één meting per dag, en het eerste verzoek is maar meta.json.
        if (SystemClock.elapsedRealtime() - lastRefreshAt > 5 * 60_000L || lastRefreshAt == 0L) load()
    }

    override fun onDestroy() {
        loadGen++
        stopLocating()
        // Zonder luisteraar sluiten: die zou anders op een kapotte activity opnieuw gaan laden.
        settingsDialog?.setOnDismissListener(null)
        settingsDialog?.dismiss()
        super.onDestroy()
    }

    // ---------------------------------------------------------------------------------------------
    // Laden
    // ---------------------------------------------------------------------------------------------

    /** (2) en (3): cache voor veranderde instellingen, dan het netwerk. Alles van de hoofdthread af. */
    private fun load() {
        val s = AppPrefs.settings(this) ?: return
        val gen = ++loadGen
        refreshing = true
        lastRefreshAt = SystemClock.elapsedRealtime()
        render()
        val needCache = board?.matches(s) != true
        Thread {
            if (needCache) {
                val cached = Sync.fromCache(store, s)
                if (cached != null) post(gen) { board = cached; render() }
            }
            try {
                val fresh = Sync.refresh(store, HttpRemote(), s)
                post(gen) {
                    board = fresh
                    lastError = null
                    refreshing = false
                    render()
                    PriceWidget.updateAll(this)
                }
            } catch (e: IOException) {
                post(gen) { refreshing = false; lastError = "geen verbinding"; render() }
            } catch (e: IllegalArgumentException) {
                // Contract.DataException en Json.ParseException: data die deze versie niet kan lezen.
                post(gen) { refreshing = false; lastError = "gegevens onleesbaar — update de app"; render() }
            } catch (e: RuntimeException) {
                // Een fout op deze thread zou de hele app laten vallen; liever de oude stand tonen.
                post(gen) { refreshing = false; lastError = "verversen mislukt"; render() }
            }
        }.start()
    }

    private fun post(gen: Int, block: () -> Unit) {
        main.post { if (gen == loadGen && !isDestroyed) block() }
    }

    // ---------------------------------------------------------------------------------------------
    // Opbouw (eenmalig)
    // ---------------------------------------------------------------------------------------------

    private fun buildUi(): View {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Palette.BG)
        }
        // Vanaf API 35 tekent elke app met targetSdk 35+ verplicht onder de systeembalken door
        // (edge-to-edge). Daaronder doet het systeem dat niet en zijn deze marges niet nodig.
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener { v, insets ->
                val b = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                v.setPadding(b.left, b.top, b.right, b.bottom)
                insets
            }
        }

        headerView = label("", 18f, Palette.TEXT, bold = true).apply {
            setPadding(dp(16), dp(14), dp(16), dp(2))
            isClickable = true
            setOnClickListener { showSettings() }
        }
        statusView = label("", 12f, Palette.MUTED).apply {
            setPadding(dp(16), 0, dp(16), dp(10))
            setOnClickListener { showSettings() }
        }
        root.addView(headerView)
        root.addView(statusView)

        listView = ListView(this).apply {
            divider = ColorDrawable(Palette.BORDER)
            dividerHeight = 1
            selector = ColorDrawable(0x00000000)
            cacheColorHint = Palette.BG
            setBackgroundColor(Palette.BG)
        }
        listView.addHeaderView(buildCard(), null, false)
        messageView = label("", 14f, Palette.MUTED).apply {
            setPadding(dp(16), dp(24), dp(16), dp(24))
            gravity = Gravity.CENTER_HORIZONTAL
            setOnClickListener { showSettings() }
        }
        // Een footer met GONE neemt in een ListView soms toch een regel in; het kind verbergen in
        // een vaste FrameLayout is de gebruikelijke omweg.
        listView.addFooterView(FrameLayout(this).apply { addView(messageView) }, null, false)
        listView.adapter = adapter
        listView.setOnItemClickListener { _, _, position, _ ->
            val i = position - listView.headerViewsCount
            if (i in 0 until adapter.count) {
                select(adapter.getItem(i))
                listView.smoothScrollToPosition(0)
            }
        }
        root.addView(listView, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        return root
    }

    private fun buildCard(): View {
        card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = cardBg()
            setPadding(dp(14), dp(12), dp(14), dp(12))
        }
        val titleRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        cardTitle = label("", 16f, Palette.TEXT, bold = true).apply {
            maxLines = 1; ellipsize = TextUtils.TruncateAt.END
        }
        cardPrice = label("", 22f, Palette.ACCENT, bold = true)
        titleRow.addView(cardTitle, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        titleRow.addView(cardPrice)
        cardSub = label("", 13f, Palette.MUTED).apply { maxLines = 1; ellipsize = TextUtils.TruncateAt.END }
        chart = ChartView(this)

        val bottomRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val legend = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        legend.addView(label("━ dit station", 11f, Palette.ACCENT))
        natLegend = label("┅ landelijk (CBS)", 11f, Palette.NAT)
        legend.addView(natLegend)
        periodRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        bottomRow.addView(legend, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        bottomRow.addView(periodRow)

        card.addView(titleRow)
        card.addView(cardSub)
        card.addView(chart, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(200)).apply { topMargin = dp(8) })
        card.addView(bottomRow, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(8) })

        // Marge rond de kaart via een omhullende laag: een ListView-header negeert marges van het kind zelf.
        return FrameLayout(this).apply {
            setPadding(dp(12), 0, dp(12), dp(12))
            addView(card)
            layoutParams = AbsListView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Tekenen (bij elke verandering)
    // ---------------------------------------------------------------------------------------------

    private fun render() {
        val s = AppPrefs.settings(this)
        val b = board?.takeIf { s != null && it.matches(s) }
        val fuel = s?.fuel ?: AppPrefs.fuel(this)
        val radius = s?.radiusKm ?: AppPrefs.radius(this)
        // Zelfde kopregel als de PWA (main.ts), plus een pijltje omdat hij hier de instellingen opent.
        headerView.text = if (s == null) "Tankprijs · kies je buurt  ▾"
        else "${fuel.label} · $radius km · ${s.place.ifEmpty { "Mijn locatie" }}  ▾"
        headerView.contentDescription = "${headerView.text.toString().removeSuffix("  ▾")}. Tik om de instellingen te openen."

        statusView.text = status(b)
        statusView.setTextColor(if (b != null && (b.demo || age(b) >= 2)) Palette.WARN else Palette.MUTED)

        val stations = b?.stations.orEmpty()
        // Zonder bewaarde keuze (of als die niet meer in de buurt ligt): het goedkoopste station,
        // en als niemand een actuele prijs heeft het dichtstbijzijnde.
        val chosen = stations.firstOrNull { it.id == selectedId } ?: Nearby.cheapest(stations) ?: stations.firstOrNull()
        adapter.items = stations
        adapter.selected = chosen?.id
        adapter.notifyDataSetChanged()

        card.visibility = if (chosen != null) View.VISIBLE else View.GONE
        if (chosen != null && b != null) {
            cardTitle.text = chosen.name.ifEmpty { "Station" }
            cardPrice.text = if (chosen.price > 0) "€ ${Price.format(chosen.price)}" else "—"
            cardSub.text = listOf(chosen.address, chosen.city, Price.formatKm(chosen.km)).filter { it.isNotEmpty() }.joinToString(" · ")
            natLegend.visibility = if (b.nat != null) View.VISIBLE else View.GONE
            chart.show(b, chosen, period)
        }
        renderPeriods()

        val msg = when {
            s == null -> "Kies eerst een buurt. Tik hier."
            b == null && refreshing -> "Laden…"
            b == null -> "Nog geen gegevens${lastError?.let { " ($it)" } ?: ""}. Probeer het later opnieuw."
            stations.isEmpty() -> "Geen stations binnen $radius km met een prijs voor ${fuel.label}. Tik hier om de straal te vergroten."
            else -> null
        }
        messageView.text = msg ?: ""
        messageView.visibility = if (msg == null) View.GONE else View.VISIBLE
    }

    private fun age(b: Board): Int = Dates.dayDiff(b.updated, Dates.amsterdamDate(System.currentTimeMillis()))

    /** De statusregel. Het plan wil dat de datum van de laatste verzameling altijd te zien is. */
    private fun status(b: Board?): String {
        val parts = ArrayList<String>()
        if (b != null) {
            if (b.demo) parts.add("VOORBEELDDATA")
            val a = age(b)
            parts.add("prijzen van ${Dates.short(b.updated)}" + if (a >= 2) " ($a dagen oud)" else "")
        }
        if (refreshing) parts.add("verversen…")
        else lastError?.let { parts.add(it) }
        return parts.joinToString(" · ")
    }

    private fun renderPeriods() {
        periodRow.removeAllViews()
        for (p in Period.entries) {
            val c = chip(p.label, p == period) {
                period = p
                AppPrefs.setPeriod(this, p)
                render()
            }
            periodRow.addView(c, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { leftMargin = dp(6) })
        }
    }

    private fun select(st: NearbyStation) {
        selectedId = st.id
        AppPrefs.setSelected(this, st.id)
        render()
    }

    // ---------------------------------------------------------------------------------------------
    // Lijst
    // ---------------------------------------------------------------------------------------------

    private inner class StationAdapter : BaseAdapter() {
        var items: List<NearbyStation> = emptyList()
        var selected: String? = null

        override fun getCount() = items.size
        override fun getItem(position: Int) = items[position]
        override fun getItemId(position: Int) = position.toLong()

        private inner class Row(val root: LinearLayout, val name: TextView, val sub: TextView, val price: TextView, val km: TextView)

        override fun getView(position: Int, convertView: View?, parent: ViewGroup?): View {
            val row = (convertView?.tag as? Row) ?: newRow()
            val st = items[position]
            row.name.text = st.name.ifEmpty { "Station" }
            row.sub.text = listOf(st.address, st.city).filter { it.isNotEmpty() }.joinToString(" · ")
            row.price.text = Price.format(st.price)
            row.price.setTextColor(if (st.price > 0) Palette.TEXT else Palette.MUTED)
            row.km.text = Price.formatKm(st.km)
            row.root.setBackgroundColor(if (st.id == selected) Palette.SELECTED else Palette.BG)
            row.root.contentDescription = "${row.name.text}, " +
                (if (st.price > 0) "${Price.format(st.price)} euro" else "geen actuele prijs") + ", ${row.km.text}"
            return row.root
        }

        private fun newRow(): Row {
            val root = LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(16), dp(10), dp(16), dp(10))
            }
            val left = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.VERTICAL }
            val name = label("", 15f, Palette.TEXT).apply { maxLines = 1; ellipsize = TextUtils.TruncateAt.END }
            val sub = label("", 12f, Palette.MUTED).apply { maxLines = 1; ellipsize = TextUtils.TruncateAt.END }
            left.addView(name)
            left.addView(sub)
            val right = LinearLayout(this@MainActivity).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.END }
            val price = label("", 16f, Palette.TEXT, bold = true).apply { gravity = Gravity.END }
            val km = label("", 12f, Palette.MUTED).apply { gravity = Gravity.END }
            right.addView(price)
            right.addView(km)
            root.addView(left, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            root.addView(right, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { leftMargin = dp(12) })
            return Row(root, name, sub, price, km).also { root.tag = it }
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Instellingen
    // ---------------------------------------------------------------------------------------------

    /**
     * Brandstof, straal en buurt. Elke keuze wordt meteen bewaard; bij het sluiten (Klaar, terug of
     * ernaast tikken — alle drie hetzelfde) wordt opnieuw geladen als er iets veranderd is. Zo kan
     * "terug" nooit stil een keuze weggooien die op het scherm al gekozen leek.
     */
    private fun showSettings() {
        if (settingsDialog?.isShowing == true) return
        val before = AppPrefs.settings(this)?.let { listOf(it.fuel, it.radiusKm, it.lat, it.lon) }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(16), dp(20), dp(8))
        }
        fun section(title: String) = content.addView(label(title, 13f, Palette.MUTED).apply { setPadding(0, dp(14), 0, dp(6)) })

        section("Brandstof")
        val fuelRows = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        content.addView(fuelRows)
        fun drawFuels() {
            fuelRows.removeAllViews()
            val current = AppPrefs.fuel(this)
            Fuel.entries.chunked(3).forEach { chunk ->
                val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
                chunk.forEach { f ->
                    row.addView(chip(f.label, f == current) { AppPrefs.setFuel(this, f); drawFuels() },
                        LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { setMargins(dp(3), dp(3), dp(3), dp(3)) })
                }
                fuelRows.addView(row)
            }
        }
        drawFuels()

        section("Straal")
        val radiusRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        content.addView(radiusRow)
        fun drawRadii() {
            radiusRow.removeAllViews()
            val current = AppPrefs.radius(this)
            for (r in AppPrefs.RADII) {
                radiusRow.addView(chip("$r km", r == current) { AppPrefs.setRadius(this, r); drawRadii() },
                    LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { setMargins(dp(3), dp(3), dp(3), dp(3)) })
            }
        }
        drawRadii()

        section("Buurt")
        val placeNow = label("", 15f, Palette.TEXT)
        fun drawPlace() {
            placeNow.text = AppPrefs.placeName(this)?.ifEmpty { "Mijn locatie" } ?: "Nog geen buurt gekozen"
        }
        drawPlace()
        content.addView(placeNow)
        val placeStatus = label("", 12f, Palette.MUTED).apply { setPadding(0, dp(4), 0, dp(4)) }

        val locate = chip("📍 Gebruik mijn locatie", false) {}
        locate.setOnClickListener {
            placeStatus.text = "Locatie zoeken…"
            requestLocation(
                onFix = { lat, lon ->
                    val name = places?.let { Places.nearest(it, lat, lon) }
                        ?.takeIf { Geo.distanceKm(lat, lon, it.lat, it.lon) <= 15.0 }?.name
                        ?: "Mijn locatie"
                    AppPrefs.setPlace(this, name, lat, lon)
                    placeStatus.text = ""
                    drawPlace()
                },
                onFail = { why -> placeStatus.text = why },
            )
        }
        content.addView(locate, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(8) })

        val search = EditText(this).apply {
            hint = "of typ een plaatsnaam"
            setSingleLine()
            setTextColor(Palette.TEXT)
            setHintTextColor(Palette.MUTED)
        }
        content.addView(search, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(8) })
        content.addView(placeStatus)
        val results = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        content.addView(results)

        fun drawResults() {
            results.removeAllViews()
            val q = search.text.toString()
            if (q.isBlank()) return
            val all = places
            if (all == null) { placeStatus.text = "Plaatsen laden…"; return }
            if (all.isEmpty()) { placeStatus.text = "Plaatsnamen niet beschikbaar (geen verbinding?)"; return }
            val hits = Places.search(all, q)
            placeStatus.text = if (hits.isEmpty()) "Geen plaats gevonden" else ""
            for (p in hits) {
                results.addView(label(p.name, 15f, Palette.TEXT).apply {
                    setPadding(dp(4), dp(10), dp(4), dp(10))
                    isClickable = true
                    setOnClickListener {
                        AppPrefs.setPlace(this@MainActivity, p.name, p.lat, p.lon)
                        search.setText("")
                        results.removeAllViews()
                        drawPlace()
                    }
                })
            }
        }
        search.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) = drawResults()
        })

        // places.json alleen nu, en eenmaal per proces: het plan wil hem niet bij elke start ophalen.
        if (places == null) {
            Thread {
                val list = Sync.places(store, HttpRemote())
                main.post {
                    if (isDestroyed) return@post
                    places = list
                    if (settingsDialog?.isShowing == true) drawResults()
                }
            }.start()
        }

        val scroll = ScrollView(this).apply { addView(content) }
        settingsDialog = AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
            .setTitle("Instellingen")
            .setView(scroll)
            .setPositiveButton("Klaar", null)
            .create()
            .apply {
                setOnDismissListener {
                    stopLocating()
                    settingsDialog = null
                    val after = AppPrefs.settings(this@MainActivity)?.let { listOf(it.fuel, it.radiusKm, it.lat, it.lon) }
                    if (after != before) {
                        render()
                        load()
                    } else {
                        render() // de plaatsnaam kan veranderd zijn zonder andere coördinaten
                    }
                }
                window?.setBackgroundDrawable(cardBg())
                show()
            }
    }

    // ---------------------------------------------------------------------------------------------
    // Locatie: alleen op de knop, grof, één keer
    // ---------------------------------------------------------------------------------------------

    private var listener: LocationListener? = null
    private var locateTimeout: Runnable? = null

    private fun requestLocation(onFix: (Double, Double) -> Unit, onFail: (String) -> Unit) {
        onLocated = onFix
        onLocateFailed = onFail
        // Onder API 23 is de toestemming bij installeren gegeven; daarboven vragen we haar nu pas.
        if (Build.VERSION.SDK_INT >= 23 &&
            checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION), REQ_LOCATION)
            return
        }
        locate()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode != REQ_LOCATION) return
        if (grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED) locate()
        else finishLocate(null, "Geen toestemming voor locatie. Kies een plaatsnaam.")
    }

    /**
     * Eerst de laatst bekende positie (kost niets); is die ouder dan 15 minuten, dan één verse meting
     * via de netwerkprovider, met een time-out van 15 seconden. `getProviders(true)` geeft alleen
     * providers die aan staan én waarvoor we toestemming hebben, dus met alleen grove locatie nooit
     * een SecurityException van GPS op oude Android-versies.
     */
    @Suppress("MissingPermission")
    private fun locate() {
        val lm = getSystemService(LOCATION_SERVICE) as LocationManager
        val providers = try { lm.getProviders(true) } catch (_: SecurityException) { emptyList<String>() }
        if (providers.isEmpty()) {
            finishLocate(null, "Locatie staat uit op dit toestel. Kies een plaatsnaam.")
            return
        }
        val last = providers.mapNotNull { p ->
            try { lm.getLastKnownLocation(p) } catch (_: SecurityException) { null }
        }.maxByOrNull { it.time }
        if (last != null && System.currentTimeMillis() - last.time < 15 * 60_000L) {
            finishLocate(last, null)
            return
        }
        val provider = when {
            LocationManager.NETWORK_PROVIDER in providers -> LocationManager.NETWORK_PROVIDER
            else -> providers.first()
        }
        val l = object : LocationListener {
            override fun onLocationChanged(location: Location) = finishLocate(location, null)
            // Onder API 30 zijn deze drie abstract in het framework; weglaten = AbstractMethodError daar.
            @Suppress("OVERRIDE_DEPRECATION")
            override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
            override fun onProviderEnabled(provider: String) {}
            override fun onProviderDisabled(provider: String) {}
        }
        listener = l
        try {
            lm.requestLocationUpdates(provider, 0L, 0f, l, Looper.getMainLooper())
            // Lukt een verse meting niet op tijd, dan is een oude positie beter dan niets.
            val r = Runnable {
                if (listener === l) finishLocate(last, if (last == null) "Geen locatie gevonden. Kies een plaatsnaam." else null)
            }
            locateTimeout = r
            main.postDelayed(r, 15_000L)
        } catch (_: SecurityException) {
            finishLocate(null, "Geen toestemming voor locatie. Kies een plaatsnaam.")
        } catch (_: IllegalArgumentException) {
            finishLocate(last, if (last == null) "Geen locatie gevonden. Kies een plaatsnaam." else null)
        }
    }

    private fun finishLocate(loc: Location?, error: String?) {
        stopLocating()
        val ok = onLocated
        val fail = onLocateFailed
        onLocated = null
        onLocateFailed = null
        if (loc != null) ok?.invoke(loc.latitude, loc.longitude)
        else fail?.invoke(error ?: "Geen locatie gevonden.")
    }

    @Suppress("MissingPermission")
    private fun stopLocating() {
        locateTimeout?.let { main.removeCallbacks(it) }
        locateTimeout = null
        val l = listener ?: return
        listener = null
        try { (getSystemService(LOCATION_SERVICE) as LocationManager).removeUpdates(l) } catch (_: Exception) {}
    }

    companion object {
        private const val REQ_LOCATION = 1
    }
}
