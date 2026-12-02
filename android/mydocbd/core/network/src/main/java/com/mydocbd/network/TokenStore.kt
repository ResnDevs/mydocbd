package com.mydocbd.network

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

/**
 * The session token, at rest.
 *
 * A JWT for a clinical system is a credential to patient records, so it goes in
 * EncryptedSharedPreferences rather than plain prefs. If the keystore is
 * unavailable (a rooted or broken device) we fail closed to an in-memory store:
 * the user re-authenticates on next launch, which is the safe direction.
 */
class TokenStore(context: Context) {
    private val prefs = runCatching {
        val key = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "mydocbd_session",
            key,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }.getOrNull()

    private var memoryToken: String? = null
    private var memoryUser: String? = null
    private var memoryBranchId: String? = null

    var token: String?
        get() = prefs?.getString(KEY, null) ?: memoryToken
        set(value) {
            memoryToken = value
            prefs?.edit()?.apply { if (value == null) remove(KEY) else putString(KEY, value) }?.apply()
        }

    /**
     * The last account this token belonged to, as JSON.
     *
     * Kept so a launch with no network can restore the session instead of
     * ejecting the user. A doctor who loses signal mid-clinic used to be
     * signed out by the startup `/auth/me` and then could not sign back in,
     * because signing in also needs the network. Stored beside the token and
     * under the same encryption, and cleared with it.
     */
    var cachedUser: String?
        get() = prefs?.getString(USER_KEY, null) ?: memoryUser
        set(value) {
            memoryUser = value
            prefs?.edit()?.apply { if (value == null) remove(USER_KEY) else putString(USER_KEY, value) }?.apply()
        }

    /** Active branch picked by a staff user; sent as `x-branch-id` on list queries and cleared at sign-out. */
    var branchId: String?
        get() = prefs?.getString(BRANCH_KEY, null) ?: memoryBranchId
        set(value) {
            memoryBranchId = value
            prefs?.edit()?.apply { if (value.isNullOrBlank()) remove(BRANCH_KEY) else putString(BRANCH_KEY, value) }?.apply()
        }

    fun clear() {
        token = null
        cachedUser = null
        branchId = null
    }

    private companion object {
        const val KEY = "access_token"
        const val USER_KEY = "cached_user"
        const val BRANCH_KEY = "branch_id"
    }
}
