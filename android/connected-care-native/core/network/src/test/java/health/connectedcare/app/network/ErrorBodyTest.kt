package health.connectedcare.app.network

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ErrorBodyTest {
    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun parses_unified_error_envelope() {
        val raw = """{"error":{"code":"BAD_REQUEST","message":"Invalid contact"}}"""
        val e = ErrorBody.parse(json, raw)
        assertEquals("BAD_REQUEST", e?.code)
        assertEquals("Invalid contact", e?.message)
    }

    @Test
    fun returns_null_for_non_envelope() {
        assertNull(ErrorBody.parse(json, "not json"))
        assertNull(ErrorBody.parse(json, """{"message":"no code wrapper"}"""))
    }
}
