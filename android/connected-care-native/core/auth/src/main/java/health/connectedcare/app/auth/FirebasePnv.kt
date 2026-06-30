package health.connectedcare.app.auth

import android.app.Activity
import com.google.firebase.pnv.FirebasePhoneNumberVerification
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/**
 * Native Firebase Phone Number Verification (carrier silent verify), same product the
 * existing WebView shell uses (`com.google.firebase:firebase-pnv`).
 *
 * Inert until a `google-services.json` for `health.connectedcare.app` is added and the
 * `com.google.gms.google-services` plugin is enabled — without Firebase config, the
 * default FirebaseApp is missing and every call here returns null, so callers fall back
 * to SMS OTP. No crash.
 */
object FirebasePnv {

    /** True if carrier verification is usable on this device + build. */
    suspend fun isSupported(): Boolean = suspendCancellableCoroutine { cont ->
        try {
            FirebasePhoneNumberVerification.getInstance()
                .getVerificationSupportInfo()
                .addOnSuccessListener { results -> cont.resume(results.any { it.isSupported() }) }
                .addOnFailureListener { cont.resume(false) }
        } catch (_: Throwable) {
            cont.resume(false)
        }
    }

    /** Runs carrier verification; returns the verification token for `/auth/pnv/login`, or null. */
    suspend fun verifiedToken(activity: Activity): String? = suspendCancellableCoroutine { cont ->
        try {
            FirebasePhoneNumberVerification.getInstance()
                .getVerifiedPhoneNumber(activity)
                .addOnSuccessListener { result -> cont.resume(result.getToken()) }
                .addOnFailureListener { cont.resume(null) }
        } catch (_: Throwable) {
            cont.resume(null)
        }
    }
}
