package com.hrbons.tankprijs

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.util.TypedValue
import android.view.MotionEvent
import android.view.View
import com.hrbons.tankprijs.core.Board
import com.hrbons.tankprijs.core.ChartMath
import com.hrbons.tankprijs.core.Dates
import com.hrbons.tankprijs.core.NearbyStation
import com.hrbons.tankprijs.core.Period
import com.hrbons.tankprijs.core.Price
import com.hrbons.tankprijs.core.YScale

/**
 * De grafiek: prijsverloop van één station als lijn, het CBS-gemiddelde als grijze stippellijn,
 * labels bij de laagste en hoogste prijs, en een kruisdraad met uitlezing onder de vinger.
 *
 * Alle rekenwerk (schaal, ticks, lijnstukken, aanraakindex) zit in [ChartMath] en is daar getest;
 * deze klasse tekent alleen. Een eigen `View` in plaats van een bibliotheek, om dezelfde reden als
 * de rest van de app: niets in de APK dat er niet hoeft te zijn.
 */
class ChartView(ctx: Context) : View(ctx) {

    private var board: Board? = null
    private var station: NearbyStation? = null
    private var period: Period = Period.Y1
    private var touchIndex = Int.MIN_VALUE

    private val density = resources.displayMetrics.density
    private fun dp(v: Float) = v * density
    private fun sp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, v, resources.displayMetrics)

    private val gridPaint = Paint().apply { color = Palette.BORDER; strokeWidth = dp(1f) }
    private val axisText = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Palette.MUTED; textSize = sp(11f) }
    private val linePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Palette.ACCENT; style = Paint.Style.STROKE; strokeWidth = dp(2f)
        strokeJoin = Paint.Join.ROUND; strokeCap = Paint.Cap.ROUND
    }
    private val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Palette.ACCENT }
    private val natPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Palette.NAT; style = Paint.Style.STROKE; strokeWidth = dp(1.5f)
        pathEffect = DashPathEffect(floatArrayOf(dp(4f), dp(3f)), 0f)
    }
    private val natDot = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Palette.NAT }
    private val labelText = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Palette.TEXT; textSize = sp(11f) }
    private val crossPaint = Paint().apply { color = Palette.TEXT; alpha = 120; strokeWidth = dp(1f) }
    private val boxFill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Palette.BG }
    private val boxStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Palette.BORDER; style = Paint.Style.STROKE; strokeWidth = dp(1f)
    }
    private val emptyText = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Palette.MUTED; textSize = sp(13f); textAlign = Paint.Align.CENTER
    }
    private val path = Path()
    private val box = RectF()

    // Het plotvlak van de laatste onDraw, zodat aanraken exact dezelfde x-schaal gebruikt.
    private var plotLeft = 0f
    private var plotWidth = 0f

    fun show(board: Board?, station: NearbyStation?, period: Period) {
        this.board = board
        this.station = station
        this.period = period
        touchIndex = Int.MIN_VALUE
        contentDescription = describe()
        invalidate()
    }

    /** Voor TalkBack: wat een ziende gebruiker in één blik ziet. */
    private fun describe(): String {
        val b = board ?: return "Grafiek: geen gegevens"
        val s = station ?: return "Grafiek: geen station gekozen"
        val range = ChartMath.visible(b.n, period)
        val ext = ChartMath.extremes(s.p, range) ?: return "Grafiek ${s.name}: nog geen prijzen in deze periode"
        val from = Dates.addDays(b.from, ext.first)
        val to = Dates.addDays(b.from, ext.second)
        return "Grafiek ${s.name}, periode ${period.label}: laagste ${Price.format(s.p[ext.first])} op ${Dates.long(from)}, " +
            "hoogste ${Price.format(s.p[ext.second])} op ${Dates.long(to)}"
    }

    override fun onDraw(canvas: Canvas) {
        plotWidth = 0f // geen plotvlak = niets om aan te raken, tot hieronder het tegendeel blijkt
        val b = board
        if (b == null) { drawEmpty(canvas, "Geen gegevens"); return }
        val range = ChartMath.visible(b.n, period)
        val p = station?.p
        val scale = ChartMath.yScale(listOf(p, b.nat), range)
        if (scale == null) { drawEmpty(canvas, "Nog geen prijzen in deze periode"); return }

        // Plotvlak: rechts ruimte voor de y-labels, onder voor de x-labels.
        val labelW = scale.ticks.maxOf { axisText.measureText(ChartMath.tickLabel(it, scale.step)) } + dp(8f)
        val left = dp(4f)
        val top = dp(10f)
        val right = width - labelW
        val bottom = height - axisText.textSize - dp(8f)
        val w = right - left
        val h = bottom - top
        if (w <= 0f || h <= 0f) return
        plotLeft = left
        plotWidth = w

        // Rasterlijnen en y-labels.
        for (t in scale.ticks) {
            val y = ChartMath.yOf(t, scale, top, h)
            canvas.drawLine(left, y, right, y, gridPaint)
            canvas.drawText(ChartMath.tickLabel(t, scale.step), right + dp(6f), y + axisText.textSize / 3, axisText)
        }

        // x-labels; een label dat het vorige zou raken valt weg.
        var lastEnd = Float.NEGATIVE_INFINITY
        for (t in ChartMath.xTicks(b.from, range, period)) {
            val x = ChartMath.xOf(t.index, range, left, w)
            val tw = axisText.measureText(t.label)
            val x0 = (x - tw / 2).coerceIn(left, right - tw)
            if (x0 < lastEnd + dp(6f)) continue
            canvas.drawLine(x, bottom, x, bottom + dp(3f), gridPaint)
            canvas.drawText(t.label, x0, height - dp(4f), axisText)
            lastEnd = x0 + tw
        }

        // Eerst de referentielijn, dan het station eroverheen.
        b.nat?.let { drawSeries(canvas, it, range, scale, left, w, top, h, natPaint, natDot) }
        if (p != null) {
            drawSeries(canvas, p, range, scale, left, w, top, h, linePaint, dotPaint)
            ChartMath.extremes(p, range)?.let { (lo, hi) ->
                if (p[lo] != p[hi]) {
                    label(canvas, Price.format(p[hi]), ChartMath.xOf(hi, range, left, w), ChartMath.yOf(p[hi], scale, top, h) - dp(6f), left, right)
                }
                label(canvas, Price.format(p[lo]), ChartMath.xOf(lo, range, left, w), ChartMath.yOf(p[lo], scale, top, h) + labelText.textSize + dp(4f), left, right)
            }
        }

        if (touchIndex != Int.MIN_VALUE) drawCrosshair(canvas, b, p, range, scale, left, right, w, top, h)
    }

    private fun drawSeries(
        c: Canvas, series: IntArray, range: IntRange, s: YScale,
        left: Float, w: Float, top: Float, h: Float, stroke: Paint, dot: Paint,
    ) {
        for (seg in ChartMath.segments(series, range)) {
            if (seg.size == 1) {
                val i = seg[0]
                c.drawCircle(ChartMath.xOf(i, range, left, w), ChartMath.yOf(series[i], s, top, h), dp(2.5f), dot)
                continue
            }
            path.reset()
            for ((k, i) in seg.withIndex()) {
                val x = ChartMath.xOf(i, range, left, w)
                val y = ChartMath.yOf(series[i], s, top, h)
                if (k == 0) path.moveTo(x, y) else path.lineTo(x, y)
            }
            c.drawPath(path, stroke)
        }
    }

    private fun label(c: Canvas, text: String, x: Float, y: Float, left: Float, right: Float) {
        val tw = labelText.measureText(text)
        val x0 = (x - tw / 2).coerceIn(left, right - tw)
        val y0 = y.coerceIn(labelText.textSize, height.toFloat())
        c.drawText(text, x0, y0, labelText)
    }

    private fun drawCrosshair(
        c: Canvas, b: Board, p: IntArray?, range: IntRange, s: YScale,
        left: Float, right: Float, w: Float, top: Float, h: Float,
    ) {
        val i = touchIndex
        val x = ChartMath.xOf(i, range, left, w)
        c.drawLine(x, top, x, top + h, crossPaint)
        val own = if (p != null && i in p.indices) p[i] else 0
        val nat = b.nat?.let { if (i in it.indices) it[i] else 0 } ?: 0
        if (own > 0) c.drawCircle(x, ChartMath.yOf(own, s, top, h), dp(4f), dotPaint)
        if (nat > 0) c.drawCircle(x, ChartMath.yOf(nat, s, top, h), dp(3f), natDot)

        // Uitlezing bovenin: datum, eigen prijs, en het CBS-gemiddelde als dat er is.
        val text = buildString {
            append(Dates.long(Dates.addDays(b.from, i)))
            append("  ·  ")
            append(if (own > 0) "€ ${Price.format(own)}" else "geen meting")
            if (nat > 0) append("  ·  CBS ${Price.format(nat)}")
        }
        val tw = labelText.measureText(text)
        val pad = dp(6f)
        val bx = (x - tw / 2 - pad).coerceIn(left, (right - tw - 2 * pad).coerceAtLeast(left))
        box.set(bx, top, bx + tw + 2 * pad, top + labelText.textSize + 2 * pad)
        c.drawRoundRect(box, dp(6f), dp(6f), boxFill)
        c.drawRoundRect(box, dp(6f), dp(6f), boxStroke)
        c.drawText(text, bx + pad, box.bottom - pad - dp(2f), labelText)
    }

    private fun drawEmpty(c: Canvas, text: String) {
        c.drawText(text, width / 2f, height / 2f, emptyText)
    }

    // ---------------------------------------------------------------------------------------------

    /**
     * Aanraken = uitlezen. De lijst eromheen mag dan niet scrollen, anders pakt de `ListView` de
     * beweging af zodra de vinger een paar pixels verticaal gaat. Gevolg: wie op de grafiek begint
     * te slepen scrollt de lijst niet (zelfde als Pricewatch); zie todo.md voor de afweging.
     */
    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        val b = board ?: return false
        val range = ChartMath.visible(b.n, period)
        if (plotWidth <= 0f) return false
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                parent?.requestDisallowInterceptTouchEvent(true)
                touchIndex = ChartMath.indexAt(e.x, range, plotLeft, plotWidth)
                invalidate()
                return true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                parent?.requestDisallowInterceptTouchEvent(false)
                touchIndex = Int.MIN_VALUE
                invalidate()
                if (e.actionMasked == MotionEvent.ACTION_UP) performClick()
                return true
            }
        }
        return super.onTouchEvent(e)
    }

    override fun performClick(): Boolean = super.performClick()
}
