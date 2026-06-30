package health.connectedcare.app.auth

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import health.connectedcare.app.model.Session
import health.connectedcare.app.model.User
import health.connectedcare.app.model.UserRole
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class AuthStateTest {
    private fun newState(): AuthState {
        val ctx = ApplicationProvider.getApplicationContext<Context>()
        val prefs = ctx.getSharedPreferences("test_authstate", Context.MODE_PRIVATE)
        prefs.edit().clear().apply()
        return AuthState(SessionStore(prefs))
    }

    @Test
    fun set_and_clear_drive_session_flow_and_token() {
        val auth = newState()
        assertNull(auth.session.value)
        assertNull(auth.currentToken())

        auth.set(Session("t1", User(id = "u1", role = UserRole.PATIENT)))
        assertEquals("t1", auth.session.value?.token)
        assertEquals("t1", auth.currentToken())

        // 401 path clears the session
        auth.onUnauthorized()
        assertNull(auth.session.value)
        assertNull(auth.currentToken())
    }
}
