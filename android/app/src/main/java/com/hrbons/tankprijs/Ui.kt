package com.hrbons.tankprijs

import android.content.Context
import android.graphics.drawable.GradientDrawable
import android.util.TypedValue
import android.view.Gravity
import android.widget.TextView

/**
 * De kleuren van de PWA (`plan.md` → Fase 1, "dezelfde tokens als de zusters"). Eén plek, zodat de
 * app en de widget-layout (`res/drawable/widget_bg.xml`, `res/layout/widget.xml`, die geen code
 * kunnen lezen) niet uit elkaar lopen zonder dat het opvalt: daar staan dezelfde hexwaarden.
 */
object Palette {
    const val BG = 0xFF121213.toInt()
    const val CARD = 0xFF1C1C1D.toInt()
    const val BORDER = 0xFF2C2C2E.toInt()
    const val ACCENT = 0xFF7FD4A0.toInt()
    const val TEXT = 0xFFECECEE.toInt()
    const val MUTED = 0xFF9A9AA0.toInt()
    /** De CBS-referentielijn: grijs, zoals het plan vraagt. */
    const val NAT = 0xFF8E8E93.toInt()
    /** Waarschuwing (demodata, verouderde data). */
    const val WARN = 0xFFE8A33C.toInt()
    /** Het geselecteerde station in de lijst. */
    const val SELECTED = 0xFF232325.toInt()
}

fun Context.dp(v: Int): Int = (v * resources.displayMetrics.density + 0.5f).toInt()

/** Een kaart: kaartkleur, randje, ronde hoeken. */
fun Context.cardBg(): GradientDrawable = GradientDrawable().apply {
    setColor(Palette.CARD)
    setStroke(dp(1), Palette.BORDER)
    cornerRadius = dp(12).toFloat()
}

/** Een keuzeknop (brandstof, straal, periode); gekozen = accentrand en accenttekst. */
fun Context.chip(text: String, selected: Boolean, onClick: () -> Unit): TextView = TextView(this).apply {
    this.text = text
    textSize = 14f
    gravity = Gravity.CENTER
    setPadding(dp(12), dp(8), dp(12), dp(8))
    setTextColor(if (selected) Palette.ACCENT else Palette.TEXT)
    background = GradientDrawable().apply {
        setColor(if (selected) Palette.SELECTED else Palette.CARD)
        setStroke(dp(1), if (selected) Palette.ACCENT else Palette.BORDER)
        cornerRadius = dp(18).toFloat()
    }
    isClickable = true
    isSelected = selected
    contentDescription = if (selected) "$text, gekozen" else text
    setOnClickListener { onClick() }
}

fun Context.label(text: String, sizeSp: Float, color: Int, bold: Boolean = false): TextView = TextView(this).apply {
    this.text = text
    setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
    setTextColor(color)
    if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
}
