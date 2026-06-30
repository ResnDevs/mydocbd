package health.connectedcare.app.designsystem.theme

import androidx.compose.ui.graphics.Color
import org.junit.Assert.assertEquals
import org.junit.Test

class PortalAccentTest {
    @Test
    fun doctor_accent_matches_spec() {
        assertEquals(Color(0xFF2563A8), accentFor(Portal.DOCTOR).primary)
        assertEquals(Color(0xFFE7F0FD), accentFor(Portal.DOCTOR).tintPrimary)
    }

    @Test
    fun patient_accent_matches_spec() {
        assertEquals(Color(0xFFB23A66), accentFor(Portal.PATIENT).primary)
    }

    @Test
    fun every_portal_resolves_an_accent() {
        Portal.entries.forEach { p ->
            // accentFor must be total — no missing branch throws.
            accentFor(p)
        }
    }
}
