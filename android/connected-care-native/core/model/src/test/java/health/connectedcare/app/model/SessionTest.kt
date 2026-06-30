package health.connectedcare.app.model

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test

class SessionTest {
    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun decodes_login_response_into_session() {
        val raw = """{"accessToken":"jwt123","user":{"id":"u1","name":"Dr A","role":"doctor","phone":"+8801700000000"},"home":"/app/dashboard"}"""
        val r = json.decodeFromString(LoginResponse.serializer(), raw)
        assertEquals("jwt123", r.accessToken)
        assertEquals(UserRole.DOCTOR, r.user.role)
        assertEquals("/app/dashboard", r.home)
    }

    @Test
    fun ignores_unknown_user_fields() {
        val raw = """{"accessToken":"t","user":{"id":"u2","role":"patient","extra":"x"}}"""
        val r = json.decodeFromString(LoginResponse.serializer(), raw)
        assertEquals(UserRole.PATIENT, r.user.role)
        assertEquals(null, r.home)
    }
}
