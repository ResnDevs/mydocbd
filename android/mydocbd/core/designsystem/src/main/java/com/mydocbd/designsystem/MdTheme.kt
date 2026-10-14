package com.mydocbd.designsystem

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight

/** Light / Dark / follow the system, matching the web's three-state theme. */
enum class MdThemeMode { LIGHT, DARK, SYSTEM }

/**
 * The portal currently on screen ("doctor", "lab", …). Drives the accent, and
 * must match the `.portal-*` class names in the web's tokens.css.
 */
val LocalPortal = staticCompositionLocalOf { "doctor" }

/** True when the app is actually rendering dark — ask this, never the OS. */
val LocalIsDark = staticCompositionLocalOf { false }

/** The resolved accent triple for the current portal and theme. */
val LocalAccent = staticCompositionLocalOf { CcAccents.of("doctor", false) }

object Md {
    val accent: CcAccent @Composable get() = LocalAccent.current
    val isDark: Boolean @Composable get() = LocalIsDark.current
}

private fun schemeFor(dark: Boolean, accent: CcAccent) = if (dark) {
    darkColorScheme(
        primary = accent.primary,
        onPrimary = CcDark.ColorPrimaryDark,
        primaryContainer = accent.tint,
        onPrimaryContainer = accent.primary,
        // --color-blue has no dark override in tokens.css, so the :root
        // value carries over — same cascade the stylesheet has.
        secondary = CcLight.ColorBlue,
        background = CcDark.ColorBgSoft,
        onBackground = CcDark.ColorText,
        surface = CcDark.ColorBg,
        onSurface = CcDark.ColorHeading,
        surfaceVariant = CcDark.ColorSurface,
        onSurfaceVariant = CcDark.ColorMuted,
        outline = CcDark.ColorBorder,
        error = CcDark.ColorDanger,
    )
} else {
    lightColorScheme(
        primary = accent.primary,
        onPrimary = Color.White,
        primaryContainer = accent.tint,
        onPrimaryContainer = accent.primary,
        secondary = CcLight.ColorBlue,
        background = CcLight.ColorBgSoft,
        onBackground = CcLight.ColorText,
        surface = CcLight.ColorBg,
        onSurface = CcLight.ColorHeading,
        surfaceVariant = CcLight.ColorSurface,
        onSurfaceVariant = CcLight.ColorMuted,
        outline = CcLight.ColorBorder,
        error = CcLight.ColorDanger,
    )
}

/** Type scale straight from the web tokens, so a screen reads at the same size. */
private fun typography() = Typography(
    displaySmall = TextStyle(fontSize = CcType.x3xl, fontWeight = FontWeight.Bold),
    headlineMedium = TextStyle(fontSize = CcType.x2xl, fontWeight = FontWeight.Bold),
    headlineSmall = TextStyle(fontSize = CcType.xl, fontWeight = FontWeight.SemiBold),
    titleLarge = TextStyle(fontSize = CcType.lg, fontWeight = FontWeight.SemiBold),
    titleMedium = TextStyle(fontSize = CcType.md, fontWeight = FontWeight.SemiBold),
    bodyLarge = TextStyle(fontSize = CcType.md),
    bodyMedium = TextStyle(fontSize = CcType.base),
    bodySmall = TextStyle(fontSize = CcType.sm),
    labelLarge = TextStyle(fontSize = CcType.base, fontWeight = FontWeight.SemiBold),
    labelMedium = TextStyle(fontSize = CcType.sm, fontWeight = FontWeight.Medium),
    labelSmall = TextStyle(fontSize = CcType.xs, fontWeight = FontWeight.Medium),
)

/**
 * App theme.
 *
 * Unlike the app this replaces, dark mode is real here: the web gained a full
 * dark palette with per-portal accents, and the phone follows it rather than
 * being pinned light. [portal] restains the accent so a doctor and a lab
 * technologist can tell at a glance which system they are in.
 */
@Composable
fun MdTheme(
    portal: String = "doctor",
    mode: MdThemeMode = MdThemeMode.SYSTEM,
    content: @Composable () -> Unit,
) {
    val dark = when (mode) {
        MdThemeMode.LIGHT -> false
        MdThemeMode.DARK -> true
        MdThemeMode.SYSTEM -> isSystemInDarkTheme()
    }
    val accent = CcAccents.of(portal, dark)
    CompositionLocalProvider(
        LocalPortal provides portal,
        LocalIsDark provides dark,
        LocalAccent provides accent,
    ) {
        MaterialTheme(
            colorScheme = schemeFor(dark, accent),
            typography = typography(),
            content = content,
        )
    }
}
