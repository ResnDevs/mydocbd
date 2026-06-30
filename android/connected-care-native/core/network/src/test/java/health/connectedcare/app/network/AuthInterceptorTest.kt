package health.connectedcare.app.network

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthInterceptorTest {
    @Test
    fun attaches_bearer_and_signals_401() {
        val server = MockWebServer().apply {
            enqueue(MockResponse().setResponseCode(401))
            start()
        }
        var unauthorized = false
        val client = OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor({ "tok" }, { unauthorized = true }))
            .build()

        val res = client.newCall(Request.Builder().url(server.url("/me")).build()).execute()
        val recorded = server.takeRequest()

        assertEquals("Bearer tok", recorded.getHeader("Authorization"))
        assertTrue(unauthorized)

        res.close()
        server.shutdown()
    }

    @Test
    fun omits_header_when_no_token() {
        val server = MockWebServer().apply {
            enqueue(MockResponse().setResponseCode(200))
            start()
        }
        val client = OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor({ null }, { }))
            .build()

        val res = client.newCall(Request.Builder().url(server.url("/public")).build()).execute()
        val recorded = server.takeRequest()

        assertEquals(null, recorded.getHeader("Authorization"))

        res.close()
        server.shutdown()
    }
}
