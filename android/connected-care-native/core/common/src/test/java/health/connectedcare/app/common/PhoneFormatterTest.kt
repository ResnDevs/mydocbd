package health.connectedcare.app.common

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PhoneFormatterTest {
    @Test
    fun phone_keeps_raw_01_form_and_strips_spaces() {
        // Backend regex is ^01\d{9}$ — must stay raw, never +880.
        assertEquals("01700000000", PhoneFormatter.normalize("01700000000"))
        assertEquals("01700000000", PhoneFormatter.normalize("  01700000000  "))
        assertEquals("01700000000", PhoneFormatter.normalize("017 0000 0000"))
    }

    @Test
    fun email_is_trimmed_and_lowercased() {
        assertEquals("a@b.com", PhoneFormatter.normalize("  A@B.com "))
    }

    @Test
    fun detects_email_vs_phone() {
        assertTrue(PhoneFormatter.isEmail("a@b.com"))
        assertFalse(PhoneFormatter.isEmail("01700000000"))
    }
}
