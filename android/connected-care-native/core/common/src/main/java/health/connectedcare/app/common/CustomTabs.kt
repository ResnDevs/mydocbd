package health.connectedcare.app.common

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.browser.customtabs.CustomTabsIntent

/**
 * Opens a URL in a Chrome Custom Tab. Used for redirect-based BD payment gateways
 * (bkash/nagad/rocket/sslcommerz/portwallet) and teleconsult meeting links — no PCI/UA
 * handled natively. Falls back to a normal browser intent if Custom Tabs is unavailable.
 */
object CustomTabs {
    fun open(context: Context, url: String) {
        val uri = Uri.parse(url)
        try {
            CustomTabsIntent.Builder()
                .setShowTitle(true)
                .build()
                .launchUrl(context, uri)
        } catch (_: ActivityNotFoundException) {
            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, uri)) }
        }
    }
}
