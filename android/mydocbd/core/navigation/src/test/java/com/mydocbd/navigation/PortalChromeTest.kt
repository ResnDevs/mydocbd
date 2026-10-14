package com.mydocbd.navigation

import org.junit.Assert.assertEquals
import org.junit.Test

class PortalChromeTest {
    private fun initials(name: String) = PortalChrome(portal = "doctor", portalLabel = "x", userName = name).initials

    /**
     * Every doctor in this product is stored with a title, so "first + last"
     * produced "DA" for "Dr. Rezaul Ahmed" — the whole role had the wrong avatar.
     */
    @Test
    fun `titles are not initials`() {
        assertEquals("RA", initials("Dr. Rezaul Ahmed"))
        assertEquals("RA", initials("Dr Rezaul Ahmed"))
        assertEquals("SK", initials("Prof. Sumaiya Karim"))
        // "Md." is Muhammad, a title — the name underneath is Shahidul Islam.
        assertEquals("SI", initials("Md. Shahidul Islam"))
        assertEquals("TH", initials("Engr. Tanvir Hasan"))
    }

    @Test
    fun `ordinary names still work`() {
        assertEquals("KS", initials("Karim Sheikh"))
        assertEquals("NA", initials("Nasrin Akter"))
        assertEquals("KA", initials("karim"))
        assertEquals("?", initials("   "))
    }
}
