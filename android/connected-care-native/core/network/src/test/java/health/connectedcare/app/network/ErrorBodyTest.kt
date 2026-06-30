package health.connectedcare.app.network

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ErrorBodyTest {
    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun parses_structured_envelope() {
        val raw = """{"error":{"code":"MULTIPLE_ACCOUNTS","message":"Multiple accounts"}}"""
        val e = ErrorBody.parse(json, raw)
        assertEquals("MULTIPLE_ACCOUNTS", e?.code)
        assertEquals("Multiple accounts", e?.message)
    }

    @Test
    fun parses_fastify_default_shape() {
        val raw = """{"statusCode":404,"error":"Not Found","message":"No account found"}"""
        val e = ErrorBody.parse(json, raw)
        assertEquals("Not Found", e?.code)
        assertEquals("No account found", e?.message)
    }

    @Test
    fun returns_null_for_unparseable() {
        assertNull(ErrorBody.parse(json, "not json"))
        assertNull(ErrorBody.parse(json, ""))
    }
}
