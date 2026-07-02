package health.connectedcare.nativeapp.designsystem

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

/** User theme choice. Default LIGHT — the app is a light-first product. */
enum class ThemePreference { LIGHT, DARK, SYSTEM }

/** Current theme choice, provided at the app root. */
val LocalThemePreference = staticCompositionLocalOf { ThemePreference.LIGHT }

/** Setter for the theme choice, provided at the app root (persists + recomposes). */
val LocalSetThemePreference = staticCompositionLocalOf<(ThemePreference) -> Unit> { {} }

/** Segmented Light / Dark / System selector. Reads + writes the app-root theme locals. */
@Composable
fun ThemeToggle(modifier: Modifier = Modifier) {
    val current = LocalThemePreference.current
    val set = LocalSetThemePreference.current
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        ThemePreference.entries.forEach { pref ->
            FilterChip(
                selected = current == pref,
                onClick = { set(pref) },
                label = { Text(pref.label) },
                shape = RoundedCornerShape(12.dp),
                colors = FilterChipDefaults.filterChipColors(),
                modifier = Modifier.padding(vertical = 4.dp),
            )
        }
    }
}

private val ThemePreference.label: String
    get() = when (this) {
        ThemePreference.LIGHT -> "Light"
        ThemePreference.DARK -> "Dark"
        ThemePreference.SYSTEM -> "System"
    }
