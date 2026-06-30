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
class SessionStoreTest {
    private fun newStore(): SessionStore {
        val ctx = ApplicationProvider.getApplicationContext<Context>()
        val prefs = ctx.getSharedPreferences("test_session", Context.MODE_PRIVATE)
        prefs.edit().clear().apply()
        return SessionStore(prefs)
    }

    @Test
    fun saves_loads_clears_session() {
        val store = newStore()
        assertNull(store.load())

        val session = Session("jwt", User(id = "u1", name = "A", role = UserRole.DOCTOR))
        store.save(session)

        assertEquals("jwt", store.load()?.token)
        assertEquals(UserRole.DOCTOR, store.load()?.user?.role)
        assertEquals("jwt", store.token())

        store.clear()
        assertNull(store.load())
        assertNull(store.token())
    }
}
