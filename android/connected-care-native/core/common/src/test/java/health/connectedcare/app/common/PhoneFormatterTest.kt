package health.connectedcare.app.common

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PhoneFormatterTest {
    @Test
    fun normalizes_bd_numbers() {
        assertEquals("+8801700000000", PhoneFormatter.normalizeBd("01700000000"))
        assertEquals("+8801700000000", PhoneFormatter.normalizeBd("+8801700000000"))
        assertEquals("+8801700000000", PhoneFormatter.normalizeBd("8801700000000"))
        assertEquals("+8801700000000", PhoneFormatter.normalizeBd("017 0000 0000"))
    }

    @Test
    fun detects_email_vs_phone() {
        assertTrue(PhoneFormatter.isEmail("a@b.com"))
        assertFalse(PhoneFormatter.isEmail("01700000000"))
    }
}
