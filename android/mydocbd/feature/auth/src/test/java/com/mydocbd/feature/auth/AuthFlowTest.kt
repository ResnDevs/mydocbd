package com.mydocbd.feature.auth

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthFlowTest {
    /**
     * A phone can hold a doctor and a patient profile. Before this parsed, a
     * 409 was shown as a dead-end message and those users could not sign in.
     */
    @Test
    fun `parseAccounts reads the profiles off a 409 body`() {
        val body = """
            {"error":{"code":"MULTIPLE_ACCOUNTS","message":"Multiple accounts"},
             "accounts":[
               {"userId":"u1","role":"doctor","name":"Dr X","organizationName":"Clinic","label":"Dr X — Doctor"},
               {"userId":"u2","role":"patient","name":"X","organizationName":"Clinic","label":"X — Patient"}]}
        """.trimIndent()
        val accounts = parseAccounts(body)
        assertEquals(2, accounts.size)
        assertEquals("u1", accounts[0].userId)
        assertEquals("doctor", accounts[0].role)
        assertEquals("Clinic", accounts[1].organizationName)
    }

    @Test
    fun `parseAccounts is empty rather than throwing on anything else`() {
        assertTrue(parseAccounts(null).isEmpty())
        assertTrue(parseAccounts("").isEmpty())
        assertTrue(parseAccounts("not json").isEmpty())
        assertTrue(parseAccounts("""{"error":{"code":"UNAUTHORIZED"}}""").isEmpty())
        // A row with no userId cannot be signed into, so it is dropped.
        assertTrue(parseAccounts("""{"accounts":[{"role":"doctor"}]}""").isEmpty())
    }

    @Test
    fun `debugOtp is read only when the server sent one`() {
        assertEquals("211863", debugOtpOf(Json.parseToJsonElement("""{"ok":true,"debugOtp":"211863"}""")))
        assertNull(debugOtpOf(Json.parseToJsonElement("""{"ok":true}""")))
        assertNull(debugOtpOf(Json.parseToJsonElement("""{"debugOtp":null}""")))
        assertNull(debugOtpOf(null))
    }

    @Test
    fun `signupToken is read from the verify response`() {
        assertEquals("tok_1", signupTokenOf(Json.parseToJsonElement("""{"signupToken":"tok_1"}""")))
        assertNull(signupTokenOf(Json.parseToJsonElement("""{}""")))
    }

    @Test
    fun `roleLabel is readable for every role the API issues`() {
        assertEquals("Doctor", roleLabel("doctor"))
        assertEquals("Organization owner", roleLabel("org_owner"))
        assertEquals("Platform admin", roleLabel("backend_admin"))
        assertEquals("Lab technologist", roleLabel("lab_tech"))
        // An unknown role still renders rather than showing a raw enum.
        assertEquals("Some new role", roleLabel("some_new_role"))
    }
}
