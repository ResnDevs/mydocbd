package com.mydocbd.ui

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.view.ViewGroup
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.mydocbd.designsystem.CcSpace
import com.mydocbd.designsystem.CcType

/**
 * Set while a call is on screen so the portal shell can drop its bottom bar.
 * A video consultation should own the whole screen, not share it with nav.
 */
val LocalImmersive = compositionLocalOf { mutableStateOf(false) }

/**
 * A video consultation, hosted in a WebView.
 *
 * The room is the server's: it mints a Daily room or a JWT-signed Jitsi URL per
 * appointment and caches it, so both ends of the call land in the same place and
 * the phone never needs signalling code of its own. What the phone does have to
 * get right is the part that silently breaks WebView calls —
 * [WebChromeClient.onPermissionRequest]. Without it `getUserMedia` is denied and
 * the call connects with a black square and no audio, which looks like a network
 * fault and is not.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun MdVideoCall(
    joinUrl: String,
    title: String,
    subtitle: String?,
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    // Only the host that issued the room may use the camera. A page that
    // navigates elsewhere mid-call does not inherit the grant.
    val roomHost = remember(joinUrl) { runCatching { Uri.parse(joinUrl).host }.getOrNull() }

    var granted by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED &&
                ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED,
        )
    }
    var denied by remember { mutableStateOf(false) }
    var webView by remember { mutableStateOf<WebView?>(null) }
    var leaving by remember { mutableStateOf(false) }
    var crashed by remember { mutableStateOf(false) }
    var loaded by remember { mutableStateOf(false) }
    var loadError by remember { mutableStateOf<String?>(null) }
    // Bumped to rebuild the WebView from scratch after a crash; a dead renderer
    // cannot be reloaded, the view itself has to be replaced.
    var attempt by remember { mutableIntStateOf(0) }

    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        val ok = result[Manifest.permission.CAMERA] == true && result[Manifest.permission.RECORD_AUDIO] == true
        granted = ok
        denied = !ok
    }

    LaunchedEffect(Unit) {
        if (!granted) {
            ask.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO))
        }
    }

    // Pause media when the screen goes to the background, and tear the WebView
    // down on exit — a live call left running is a camera left on.
    DisposableEffect(lifecycleOwner, webView) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_PAUSE -> webView?.onPause()
                Lifecycle.Event.ON_RESUME -> webView?.onResume()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            webView?.apply {
                loadUrl("about:blank")
                stopLoading()
                (parent as? ViewGroup)?.removeView(this)
                destroy()
            }
        }
    }

    LaunchedEffect(attempt, granted) {
        if (!granted) return@LaunchedEffect
        loaded = false
        loadError = null
        kotlinx.coroutines.delay(25_000)
        if (!loaded) {
            loadError = "The room did not open. This is usually the connection, " +
                "or a browser component the phone could not start."
        }
    }

    val immersive = LocalImmersive.current
    DisposableEffect(Unit) {
        immersive.value = true
        onDispose { immersive.value = false }
    }

    // Leaving a call by accident is worse than one extra tap.
    BackHandler(enabled = true) { leaving = true }

    Column(Modifier.fillMaxSize()) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = CcSpace.s2, vertical = CcSpace.s2),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(onClick = { leaving = true }) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Leave the call")
            }
            Column(Modifier.weight(1f)) {
                Text(
                    title,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = CcType.base,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                subtitle?.let {
                    Text(
                        it,
                        fontSize = CcType.xs,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outline)

        when {
            denied -> MdEmptyState(
                "Camera and microphone are off",
                "A video consultation needs both. Turn them on for MyDocBD in Android settings, then open the call again.",
                Icons.Filled.Videocam,
                action = {
                    MdGhostButton("Open app settings", onClick = {
                        context.startActivity(
                            Intent(
                                android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.fromParts("package", context.packageName, null),
                            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                        )
                    })
                },
            )

            !granted -> Box(Modifier.fillMaxSize(), Alignment.Center) {
                CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
            }

            crashed || loadError != null -> MdEmptyState(
                if (crashed) "The call stopped unexpectedly" else "Could not open the room",
                (
                    if (crashed) {
                        "The video window was shut down by the system. "
                    } else {
                        "${loadError.orEmpty()} "
                    }
                    ) + "Rejoining opens the same room, and the other person is still in it.",
                Icons.Filled.Videocam,
                action = {
                    Row(horizontalArrangement = Arrangement.spacedBy(CcSpace.s2)) {
                        MdPrimaryButton("Rejoin", { crashed = false; loadError = null; attempt++ })
                        MdGhostButton("Leave", onBack)
                    }
                },
            )

            else -> key(attempt) { AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { ctx ->
                    WebView(ctx).apply {
                        // Keep the screen awake: a consultation has long stretches
                        // with no touch input.
                        keepScreenOn = true
                        settings.apply {
                            javaScriptEnabled = true
                            domStorageEnabled = true           // Jitsi stores its config here
                            mediaPlaybackRequiresUserGesture = false
                            useWideViewPort = true
                            loadWithOverviewMode = true
                            javaScriptCanOpenWindowsAutomatically = true
                            setSupportMultipleWindows(false)
                        }

                        webChromeClient = object : WebChromeClient() {
                            override fun onPermissionRequest(request: PermissionRequest) {
                                // Grant camera and mic to the room's own origin only.
                                val sameHost = runCatching { request.origin?.host }.getOrNull() == roomHost
                                if (sameHost) {
                                    request.grant(
                                        request.resources.filter {
                                            it == PermissionRequest.RESOURCE_VIDEO_CAPTURE ||
                                                it == PermissionRequest.RESOURCE_AUDIO_CAPTURE
                                        }.toTypedArray(),
                                    )
                                } else {
                                    request.deny()
                                }
                            }
                        }

                        webViewClient = object : WebViewClient() {
                            override fun onRenderProcessGone(
                                view: WebView?,
                                detail: android.webkit.RenderProcessGoneDetail?,
                            ): Boolean {
                                // Returning true is what keeps the app alive. The
                                // dead WebView must still be detached and dropped.
                                view?.let {
                                    (it.parent as? ViewGroup)?.removeView(it)
                                    it.destroy()
                                }
                                if (webView === view) webView = null
                                crashed = true
                                return true
                            }

                            override fun onPageFinished(view: WebView?, url: String?) {
                                if (url != null && url != "about:blank") loaded = true
                            }

                            override fun onReceivedError(
                                view: WebView?,
                                request: WebResourceRequest?,
                                error: android.webkit.WebResourceError?,
                            ) {
                                // Only the main document matters; a failed analytics
                                // beacon inside the room is not a failed call.
                                if (request?.isForMainFrame == true) {
                                    loadError = error?.description?.toString()
                                        ?: "The room could not be reached."
                                }
                            }

                            override fun shouldOverrideUrlLoading(
                                view: WebView?,
                                request: WebResourceRequest?,
                            ): Boolean {
                                val target = request?.url ?: return false
                                // Stay inside the room; anything else is a link the
                                // provider offered and belongs in a real browser.
                                if (target.host == roomHost) return false
                                runCatching {
                                    ctx.startActivity(Intent(Intent.ACTION_VIEW, target).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                                }
                                return true
                            }
                        }

                        loadUrl(joinUrl)
                        webView = this
                    }
                },
            ) }
        }
    }

    if (leaving) {
        AlertDialog(
            onDismissRequest = { leaving = false },
            title = { Text("Leave the consultation?") },
            text = { Text("The other person stays in the room. You can rejoin from the appointment.") },
            confirmButton = {
                TextButton(onClick = { leaving = false; onBack() }) { Text("Leave") }
            },
            dismissButton = { TextButton(onClick = { leaving = false }) { Text("Stay") } },
        )
    }
}

/**
 * Fetch the room for one appointment, then join it.
 *
 * Lives here rather than in a feature module because the doctor and the patient
 * join the identical room through the identical endpoint, and the WebView setup
 * above is the only hard part — duplicating it per portal is how one of the two
 * ends up without the permission handler.
 */
@Composable
fun MdTeleconsult(
    appointmentId: String,
    fetch: JsonFetch,
    onBack: () -> Unit,
) {
    val remote = rememberRemote(appointmentId) { fetch("appointments/$appointmentId/teleconsult") }

    MdPageState(remote.loading, remote.error, onRetry = remote.reload) {
        val joinUrl = remote.data.firstText("joinUrl")
        if (joinUrl.isNullOrBlank()) {
            MdEmptyState(
                "No room for this appointment",
                "The server did not return a join link. It issues one for video appointments only.",
                Icons.Filled.Videocam,
                action = { MdGhostButton("Back", onBack) },
            )
            return@MdPageState
        }
        MdVideoCall(
            joinUrl = joinUrl,
            title = remote.data.firstText("patientName") ?: "Consultation",
            subtitle = listOfNotNull(
                remote.data.firstText("chamber"),
                remote.data.firstText("provider")?.replaceFirstChar { it.uppercase() },
            ).joinToString(" · ").ifBlank { null },
            onBack = onBack,
        )
    }
}
