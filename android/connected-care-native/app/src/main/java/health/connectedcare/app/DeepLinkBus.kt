package health.connectedcare.app

import kotlinx.coroutines.flow.MutableStateFlow

/**
 * Holds the most recent deep-link / notification target (e.g. an https App Link or a
 * `screen` extra from a push notification). RootNavHost can observe this to route once
 * the target portal shells expose deep destinations. Minimal foundation for P8+.
 */
object DeepLinkBus {
    val target = MutableStateFlow<String?>(null)

    fun post(value: String?) {
        if (!value.isNullOrBlank()) target.value = value
    }
}
