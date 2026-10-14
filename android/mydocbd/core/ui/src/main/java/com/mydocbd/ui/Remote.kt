package com.mydocbd.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue

/** A request's states plus the way to run it again. */
class Remote<T>(
    /** True only while there is nothing to show yet. */
    val loading: Boolean,
    val error: String?,
    val data: T?,
    val reload: () -> Unit,
    /** True while re-fetching over data that is already on screen. */
    val refreshing: Boolean = false,
)

/**
 * Fetch on first composition, and again whenever [key] changes or [Remote.reload]
 * is called.
 *
 * Deliberately no cache. A chamber screen showing a stale queue is worse than
 * one that takes another second, and the API is the single source of truth for
 * every figure on it.
 */
@Composable
fun <T> rememberRemote(key: Any? = Unit, load: suspend () -> Result<T>): Remote<T> {
    var nonce by remember { mutableIntStateOf(0) }
    var loading by remember(key) { mutableStateOf(true) }
    var refreshing by remember(key) { mutableStateOf(false) }
    var error by remember(key) { mutableStateOf<String?>(null) }
    var data by remember(key) { mutableStateOf<T?>(null) }

    LaunchedEffect(key, nonce) {
        // Reloading over data already on screen must not replace the screen with a
        // spinner: the action that triggered the reload usually lives inside that
        // content, and unmounting it throws away the result the user needs to see.
        val first = data == null
        if (first) loading = true else refreshing = true
        error = null
        load().fold(
            onSuccess = { data = it },
            onFailure = { error = it.message ?: "Request failed." },
        )
        loading = false
        refreshing = false
    }

    return Remote(loading, error, data, reload = { nonce++ }, refreshing = refreshing)
}

/** A one-shot action with its own in-flight and result state. */
class Action(
    val running: Boolean,
    val message: String?,
    val failed: Boolean,
    val run: () -> Unit,
    val clear: () -> Unit,
)

@Composable
fun rememberAction(
    onDone: () -> Unit = {},
    block: suspend () -> Result<String>,
): Action {
    var running by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf(false) }
    var fire by remember { mutableIntStateOf(0) }

    LaunchedEffect(fire) {
        if (fire == 0) return@LaunchedEffect
        running = true
        message = null
        block().fold(
            onSuccess = { message = it; failed = false; onDone() },
            onFailure = { message = it.message ?: "That did not work."; failed = true },
        )
        running = false
    }

    return Action(running, message, failed, run = { fire++ }, clear = { message = null })
}
