package com.mydocbd.ui

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.mydocbd.designsystem.CcDark
import com.mydocbd.designsystem.CcLight
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType
import com.mydocbd.designsystem.Md

/**
 * Whether the phone currently has a usable network.
 *
 * Worth tracking because of where this app runs: a chamber in a district town
 * loses signal constantly, and the difference between "the server said no" and
 * "your phone is offline" is the difference between a user retrying forever and
 * a user walking to the window. The check is for *validated* internet, not a
 * mere connection — an attached Wi-Fi with no route out is the common case in a
 * clinic with a flaky router, and it reports as connected otherwise.
 */
@Composable
fun rememberIsOnline(): Boolean {
    val context = LocalContext.current
    var online by remember { mutableStateOf(currentlyOnline(context)) }

    DisposableEffect(context) {
        val manager = ContextCompat.getSystemService(context, ConnectivityManager::class.java)
        if (manager == null) {
            online = true // Cannot tell; never block the UI on a missing service.
            onDispose { }
        } else {
            val callback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) { online = currentlyOnline(context) }
                override fun onLost(network: Network) { online = currentlyOnline(context) }
                override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                    online = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                }
            }
            val request = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()
            runCatching { manager.registerNetworkCallback(request, callback) }
            onDispose { runCatching { manager.unregisterNetworkCallback(callback) } }
        }
    }
    return online
}

private fun currentlyOnline(context: Context): Boolean {
    val manager = ContextCompat.getSystemService(context, ConnectivityManager::class.java) ?: return true
    val caps = manager.getNetworkCapabilities(manager.activeNetwork) ?: return false
    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
}

/**
 * A thin bar shown only while the phone is offline.
 *
 * Deliberately not a dialog: the app stays usable, anything already loaded is
 * still readable, and the bar disappears by itself when signal returns.
 */
@Composable
fun MdOfflineBar(modifier: Modifier = Modifier) {
    val dark = Md.isDark
    Row(
        modifier
            .fillMaxWidth()
            .background(if (dark) CcDark.TintOrange else CcLight.TintOrange)
            .padding(horizontal = CcSpace.s4, vertical = CcSpace.s2),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(CcSpace.s2),
    ) {
        Icon(
            Icons.Filled.CloudOff,
            contentDescription = null,
            tint = if (dark) CcDark.ColorWarnText else CcLight.ColorWarnText,
            modifier = Modifier.size(14.dp),
        )
        Text(
            "No connection — showing what was already loaded",
            color = if (dark) CcDark.ColorWarnText else CcLight.ColorWarnText,
            fontSize = CcType.xs,
            fontWeight = FontWeight.Medium,
        )
    }
}
