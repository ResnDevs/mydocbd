package health.connectedcare.nativeapp.auth

import android.app.Activity
import com.google.firebase.pnv.FirebasePhoneNumberVerification
import com.google.firebase.pnv.VerifiedPhoneNumberTokenResult
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/**
 * Thin suspend wrapper around Firebase Phone Number Verification. Returns the
 * carrier-verified JWT the backend exchanges at POST /auth/pnv/login.
 *
 * All Firebase failures (SDK missing, device unsupported, user cancelled, no
 * SIM) surface as [Result.failure] so callers can fall back to SMS OTP.
 */
object PnvClient {

    suspend fun getVerifiedToken(activity: Activity, testSessionToken: String? = null): Result<String> =
        runCatching {
            val fpnv = FirebasePhoneNumberVerification.getInstance()
            if (!testSessionToken.isNullOrBlank()) fpnv.enableTestSession(testSessionToken)
            suspendCancellableCoroutine<String> { cont ->
                fpnv.getVerifiedPhoneNumber(activity)
                    .addOnSuccessListener { result: VerifiedPhoneNumberTokenResult ->
                        // getToken() is a plain Kotlin function in the SDK, not a property.
                        cont.resume(result.getToken())
                    }
                    .addOnFailureListener { e -> cont.resumeWithException(e) }
            }
        }
}
