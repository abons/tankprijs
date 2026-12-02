package com.hrbons.tankprijs

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.widget.RemoteViews
import com.hrbons.tankprijs.core.Board
import com.hrbons.tankprijs.core.Dates
import com.hrbons.tankprijs.core.Nearby
import com.hrbons.tankprijs.core.Price
import com.hrbons.tankprijs.core.Sync

/**
 * Widget op het beginscherm: de goedkoopste prijs in de buurt en de naam van dat station. De
 * snelste vorm van de app, want hij hoeft niet open (plan.md, Fase 2).
 *
 * Verversen: het systeem roept [onUpdate] aan volgens `updatePeriodMillis` in
 * `res/xml/widget_info.xml` (één keer per dag), en de app werkt hem bij na elke geslaagde
 * verversing ([updateAll]). Tikken opent de app.
 *
 * Geen eigen netwerkcode: dezelfde [Sync.refresh] als de app, dus dezelfde cache. Eerst wordt
 * meteen getekend uit de snapshot, daarna pas het netwerk.
 */
class PriceWidget : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val app = context.applicationContext
        val store = FileStore(app)
        render(app, manager, ids, Sync.fromSnapshot(store))
        val settings = AppPrefs.settings(app) ?: return
        // goAsync: een broadcast-ontvanger mag de hoofdthread niet met netwerk blokkeren. Het systeem
        // geeft hiervoor beperkte tijd (zie todo.md); vandaar de kortere time-outs dan in de app.
        val pending = goAsync()
        Thread {
            try {
                val b = Sync.refresh(store, HttpRemote(connectTimeoutMs = 5_000, readTimeoutMs = 7_000), settings)
                render(app, manager, ids, b)
            } catch (_: Exception) {
                // Offline of onleesbaar: de widget houdt wat hij al toonde.
            } finally {
                pending.finish()
            }
        }.start()
    }

    companion object {

        /** Na een verversing in de app: alle widgets opnieuw tekenen uit de nieuwe snapshot. */
        fun updateAll(context: Context) {
            val app = context.applicationContext
            val manager = AppWidgetManager.getInstance(app) ?: return
            val ids = manager.getAppWidgetIds(ComponentName(app, PriceWidget::class.java))
            if (ids.isEmpty()) return
            render(app, manager, ids, Sync.fromSnapshot(FileStore(app)))
        }

        private fun render(context: Context, manager: AppWidgetManager, ids: IntArray, board: Board?) {
            val rv = RemoteViews(context.packageName, R.layout.widget)
            val settings = AppPrefs.settings(context)
            val b = board?.takeIf { settings != null && it.matches(settings) }
            val best = b?.let { Nearby.cheapest(it.stations) }
            when {
                settings == null -> {
                    rv.setTextViewText(R.id.widget_price, "—")
                    rv.setTextViewText(R.id.widget_name, "Tik om een buurt te kiezen")
                    rv.setTextViewText(R.id.widget_sub, "")
                }
                b == null || best == null -> {
                    rv.setTextViewText(R.id.widget_price, "—")
                    rv.setTextViewText(R.id.widget_name, if (b == null) "Nog geen gegevens" else "Geen prijs in de buurt")
                    rv.setTextViewText(R.id.widget_sub, "${settings.fuel.label} · ${settings.radiusKm} km")
                }
                else -> {
                    rv.setTextViewText(R.id.widget_price, "€ ${Price.format(best.price)}")
                    rv.setTextViewText(R.id.widget_name, best.name.ifEmpty { "Station" })
                    val demo = if (b.demo) "VOORBEELD · " else ""
                    rv.setTextViewText(R.id.widget_sub, "$demo${b.fuel.label} · ${Price.formatKm(best.km)} · ${Dates.short(b.updated)}")
                }
            }
            val open = Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            // FLAG_IMMUTABLE is verplicht vanaf API 31 en bestaat pas vanaf 23.
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
            rv.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, 0, open, flags))
            manager.updateAppWidget(ids, rv)
        }
    }
}
