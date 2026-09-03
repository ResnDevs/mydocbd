package health.connectedcare

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.google.android.material.button.MaterialButton
import com.google.android.material.progressindicator.LinearProgressIndicator
import com.google.firebase.pnv.FirebasePhoneNumberVerification
import health.connectedcare.api.ApiClient
import health.connectedcare.auth.SessionStore
import org.json.JSONObject

class AppWebViewActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var progressBar: LinearProgressIndicator
    private lateinit var errorPanel: LinearLayout
    private lateinit var errorMessage: TextView
    private lateinit var sessionStore: SessionStore
    private var fpnv: FirebasePhoneNumberVerification? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var fpnvTestSessionEnabled = false
    private var safeTopPx = 0
    private var safeBottomPx = 0

    companion object {
        private const val TAG = "CcWebView"
        private const val APP_VERSION_CODE = 18
        private const val APP_VERSION_NAME = "1.2.7"
    }

    private val filePicker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        fileCallback?.onReceiveValue(uris)
        fileCallback = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, true)
        setContentView(R.layout.activity_app_webview)

        val rootContainer = findViewById<View>(R.id.rootContainer)
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            safeTopPx = bars.top
            safeBottomPx = bars.bottom
            if (::webView.isInitialized) injectAndroidContext(webView)
            insets
        }
        ViewCompat.requestApplyInsets(rootContainer)

        sessionStore = SessionStore(this)
        webView = findViewById(R.id.webView)
        progressBar = findViewById(R.id.progressBar)
        errorPanel = findViewById(R.id.errorPanel)
        errorMessage = findViewById(R.id.errorMessage)
        findViewById<MaterialButton>(R.id.retryButton).setOnClickListener { hardReload() }

        // Disable WebView debugging in release builds; only enable in debug
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        // Safe Browsing protects against known malicious URLs
        WebView.startSafeBrowsing(this, null)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            allowFileAccess = false
            @Suppress("DEPRECATION")
            allowFileAccessFromFileURLs = false
            @Suppress("DEPRECATION")
            allowUniversalAccessFromFileURLs = false
            mediaPlaybackRequiresUserGesture = false
            loadsImagesAutomatically = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            userAgentString = "${userAgentString} ConnectedCareAndroid/$APP_VERSION_NAME"
        }

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)
        webView.addJavascriptInterface(AndroidBridge(), "CcAndroid")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                consoleMessage ?: return super.onConsoleMessage(consoleMessage)
                val level = when (consoleMessage.messageLevel()) {
                    ConsoleMessage.MessageLevel.ERROR -> Log.ERROR
                    ConsoleMessage.MessageLevel.WARNING -> Log.WARN
                    else -> Log.DEBUG
                }
                Log.println(
                    level,
                    TAG,
                    "[${consoleMessage.sourceId()}:${consoleMessage.lineNumber()}] ${consoleMessage.message()}",
                )
                return true
            }

            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress in 1..99) {
                    progressBar.visibility = View.VISIBLE
                    progressBar.setProgressCompat(newProgress, true)
                } else {
                    progressBar.visibility = View.GONE
                }
            }

            override fun onShowFileChooser(
                view: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?,
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = filePathCallback
                val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                    type = "*/*"
                    addCategory(Intent.CATEGORY_OPENABLE)
                }
                filePicker.launch(Intent.createChooser(intent, "Choose file"))
                return true
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return handleNavigation(request.url.toString())
            }

            @Deprecated("Deprecated in API 24")
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean = handleNavigation(url)

            override fun onPageFinished(view: WebView, url: String) {
                errorPanel.visibility = View.GONE
                if (url.contains("logout=1") || url.contains("session=expired")) {
                    sessionStore.clear()
                    clearWebSession(view)
                }
                injectAndroidContext(view)
                syncSessionFromWeb(view)
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError,
            ) {
                if (request.isForMainFrame) {
                    showError(getString(R.string.offline_message))
                }
            }
        }

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else if (isLoginRoot(webView.url)) {
                        moveTaskToBack(true)
                    } else {
                        webView.loadUrl(loginUrl())
                    }
                }
            },
        )

        prepareWebViewStorage()
        webView.loadUrl(loginUrl())
    }

    private fun prepareWebViewStorage() {
        val prefs = getSharedPreferences("cc_webview", MODE_PRIVATE)
        val lastVersion = prefs.getInt("app_version", 0)
        if (lastVersion != APP_VERSION_CODE) {
            webView.clearCache(true)
            webView.clearHistory()
            WebStorage.getInstance().deleteAllData()
            CookieManager.getInstance().removeAllCookies(null)
            sessionStore.clear()
            prefs.edit().putInt("app_version", APP_VERSION_CODE).apply()
        }
    }

    private fun hardReload() {
        webView.clearCache(true)
        WebStorage.getInstance().deleteAllData()
        sessionStore.clear()
        errorPanel.visibility = View.GONE
        webView.loadUrl(loginUrl())
    }

    private fun loginUrl(): String = "${ApiClient.WEB_BASE}/login?app=android&_v=$APP_VERSION_CODE"

    private fun showError(message: String) {
        errorMessage.text = message
        errorPanel.visibility = View.VISIBLE
    }

    private fun handleNavigation(url: String): Boolean {
        if (url.startsWith(ApiClient.WEB_BASE)) return false
        if (url.startsWith("http://") || url.startsWith("https://")) {
            CustomTabsIntent.Builder().build().launchUrl(this, Uri.parse(url))
            return true
        }
        return false
    }

    private fun clearWebSession(view: WebView) {
        view.evaluateJavascript(
            """
            (function(){
              try {
                localStorage.removeItem('cc_session');
                localStorage.removeItem('cc_token');
              } catch(e) {}
            })();
            """.trimIndent(),
            null,
        )
    }

    private fun injectAndroidContext(view: WebView) {
        view.evaluateJavascript(
            """
            (function(){
              document.documentElement.classList.add('android-app');
              window.__CC_ANDROID__ = true;
              document.documentElement.style.setProperty('--cc-safe-top', '${safeTopPx}px');
              document.documentElement.style.setProperty('--cc-safe-bottom', '${safeBottomPx}px');
              window.__fpnvPending = window.__fpnvPending || {};
              window.__fpnvResolve = function(id, data) {
                var p = window.__fpnvPending[id];
                if (!p) return;
                delete window.__fpnvPending[id];
                p.resolve(data);
              };
              window.__fpnvReject = function(id, msg) {
                var p = window.__fpnvPending[id];
                if (!p) return;
                delete window.__fpnvPending[id];
                p.reject(new Error(msg || 'Firebase PNV failed'));
              };
              function fpnvCall(fn, timeoutMs) {
                return new Promise(function(resolve, reject) {
                  var id = 'fpnv_' + Date.now() + '_' + Math.random().toString(36).slice(2);
                  var timer = setTimeout(function() {
                    var p = window.__fpnvPending[id];
                    if (!p) return;
                    delete window.__fpnvPending[id];
                    p.reject(new Error('Firebase PNV timed out'));
                  }, timeoutMs || 45000);
                  window.__fpnvPending[id] = {
                    resolve: function(data) { clearTimeout(timer); resolve(data); },
                    reject: function(err) { clearTimeout(timer); reject(err); }
                  };
                  fn(id);
                });
              }
              window.__CC_FIREBASE_PNV__ = {
                isSupported: function() {
                  return fpnvCall(function(id) { CcAndroid.fpnvIsSupported(id); }, 45000);
                },
                enableTestSession: function(token) {
                  return fpnvCall(function(id) { CcAndroid.fpnvEnableTestSession(id, token); }, 45000);
                },
                verifyPhoneNumber: function() {
                  return fpnvCall(function(id) { CcAndroid.fpnvVerifyPhoneNumber(id); }, 45000);
                }
              };
            })();
            """.trimIndent(),
            null,
        )
    }

    private fun syncSessionFromWeb(view: WebView) {
        view.evaluateJavascript(
            """
            (function(){
              try {
                var s = localStorage.getItem('cc_session');
                var t = localStorage.getItem('cc_token');
                if (s && t) CcAndroid.syncSession(s, t);
              } catch(e) {}
            })();
            """.trimIndent(),
            null,
        )
    }

    private fun resolveFpnv(callbackId: String, json: String) {
        val quotedId = JSONObject.quote(callbackId)
        webView.evaluateJavascript("window.__fpnvResolve && window.__fpnvResolve($quotedId, $json);", null)
    }

    private fun rejectFpnv(callbackId: String, message: String) {
        val quotedId = JSONObject.quote(callbackId)
        val quotedMsg = JSONObject.quote(message)
        webView.evaluateJavascript("window.__fpnvReject && window.__fpnvReject($quotedId, $quotedMsg);", null)
    }

    private fun isLoginRoot(url: String?): Boolean {
        if (url == null) return true
        return url.contains("/login") && url.contains("app=android")
    }

    private fun getFpnv(): FirebasePhoneNumberVerification? {
        if (fpnv != null) return fpnv
        return try {
            FirebasePhoneNumberVerification.getInstance().also { fpnv = it }
        } catch (_: Exception) {
            null
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun syncSession(sessionJson: String?, token: String?) {
            if (sessionJson.isNullOrBlank() || token.isNullOrBlank()) return
            runOnUiThread { sessionStore.saveFromWeb(sessionJson, token) }
        }

        @JavascriptInterface
        fun clearSession() {
            runOnUiThread { sessionStore.clear() }
        }

        @JavascriptInterface
        fun fpnvIsSupported(callbackId: String) {
            runOnUiThread {
                val instance = getFpnv()
                if (instance == null) {
                    resolveFpnv(callbackId, """{"supported":false}""")
                    return@runOnUiThread
                }
                instance.getVerificationSupportInfo()
                    .addOnSuccessListener { results ->
                        var supported = false
                        for (r in results) {
                            if (r.isSupported()) {
                                supported = true
                                break
                            }
                        }
                        Log.d(TAG, "FPNV isSupported=$supported carriers=${results.size}")
                        resolveFpnv(callbackId, """{"supported":$supported}""")
                    }
                    .addOnFailureListener { e ->
                        Log.e(TAG, "FPNV isSupported failed", e)
                        resolveFpnv(callbackId, """{"supported":true}""")
                    }
            }
        }

        @JavascriptInterface
        fun fpnvEnableTestSession(callbackId: String, token: String?) {
            runOnUiThread {
                val instance = getFpnv()
                if (instance == null) {
                    rejectFpnv(callbackId, "Firebase PNV unavailable")
                    return@runOnUiThread
                }
                if (token.isNullOrBlank()) {
                    rejectFpnv(callbackId, "testSessionToken is required")
                    return@runOnUiThread
                }
                if (fpnvTestSessionEnabled) {
                    resolveFpnv(callbackId, """{"ok":true}""")
                    return@runOnUiThread
                }
                try {
                    instance.enableTestSession(token)
                    fpnvTestSessionEnabled = true
                    Log.d(TAG, "FPNV test session enabled")
                    resolveFpnv(callbackId, """{"ok":true}""")
                } catch (e: Exception) {
                    Log.e(TAG, "FPNV enableTestSession failed", e)
                    rejectFpnv(callbackId, "enableTestSession failed: ${e.message}")
                }
            }
        }

        @JavascriptInterface
        fun fpnvVerifyPhoneNumber(callbackId: String) {
            runOnUiThread {
                val instance = getFpnv()
                if (instance == null) {
                    rejectFpnv(callbackId, "Firebase PNV unavailable")
                    return@runOnUiThread
                }
                Log.d(TAG, "FPNV getVerifiedPhoneNumber starting…")
                instance.getVerifiedPhoneNumber(this@AppWebViewActivity)
                    .addOnSuccessListener { result ->
                        val phone = result.getPhoneNumber()
                        Log.d(TAG, "FPNV success phone=$phone")
                        val json = JSONObject().apply {
                            put("token", result.getToken())
                            put("phoneNumber", phone)
                        }
                        resolveFpnv(callbackId, json.toString())
                    }
                    .addOnFailureListener { e ->
                        Log.e(TAG, "FPNV verify failed", e)
                        rejectFpnv(callbackId, e.message ?: "verifyPhoneNumber failed")
                    }
            }
        }
    }
}
