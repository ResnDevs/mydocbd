package com.mydocbd.designsystem

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/*
 * GENERATED — do not edit by hand.
 *
 * Source: frontend/packages/ui/src/theme/tokens.css
 * Regenerate: node scripts/gen-compose-tokens.mjs
 *
 * The web and the Android app must not have two hand-maintained palettes. They
 * drifted before this file existed: Compose had orange as #F3B78C against the
 * web's #FF7A3D, danger as #D64545 against #EF4444, and carried none of the
 * per-portal accents or the dark palette at all. Everything below is restated
 * mechanically from the stylesheet, so a colour can only change in one place.
 */

/** One portal's accent triple, matching .portal-* in tokens.css. */
data class CcAccent(val primary: Color, val primaryDark: Color, val tint: Color)

/** Light palette — the `:root` block. */
object CcLight {
    val ColorPrimary = Color(0xFF252B60)
    val ColorPrimaryDark = Color(0xFF13122A)
    val ColorHeading = Color(0xFF20275A)
    val ColorText = Color(0xFF4F5177)
    val ColorMuted = Color(0xFF6B7395)
    val ColorBg = Color(0xFFFFFFFF)
    val ColorBgSoft = Color(0xFFF5F7FA)
    val ColorSurface = Color(0xFFEEF1F5)
    val ColorBorder = Color(0xFFDCE3EA)
    val ColorYellow = Color(0xFFEDD768)
    val ColorMint = Color(0xFFA6CCC1)
    val ColorPink = Color(0xFFE6C3CC)
    val ColorBlue = Color(0xFF8CB9F3)
    val ColorCta = Color(0xFFF3C4D5)
    val ColorCtaHover = Color(0xFFE7AFC4)
    val ColorOrange = Color(0xFFFF7A3D)
    val ColorSuccess = Color(0xFF22C55E)
    val ColorDanger = Color(0xFFEF4444)
    val TintSuccess = Color(0xFFE6F7ED)
    val TintOrange = Color(0xFFFFEDE3)
    val TintYellow = Color(0xFFFBF6DC)
    val TintBlue = Color(0xFFE7F0FD)
    val TintMint = Color(0xFFE8F2EE)
    val TintPink = Color(0xFFFAEEF1)
    val TintPrimary = Color(0xFFECEEF6)
    val ColorDangerText = Color(0xFFDC2626)
    val ColorWarnText = Color(0xFFC2410C)
    val ColorRoseText = Color(0xFF8A3556)
    val ColorSkyText = Color(0xFF2563A8)
    val BannerInfoFg = Color(0xFF1E40AF)
    val BannerInfoBd = Color(0xFFBFDBFE)
    val BannerWarnFg = Color(0xFF854D0E)
    val BannerWarnBd = Color(0xFFFDE68A)
}

/** Dark palette — the `html[data-theme='dark']` block. Only what it overrides. */
object CcDark {
    val ColorPrimary = Color(0xFF9BB4F0)
    val ColorPrimaryDark = Color(0xFF0F1117)
    val ColorHeading = Color(0xFFE8ECF4)
    val ColorText = Color(0xFFC5CBE0)
    val ColorMuted = Color(0xFF8B93B0)
    val ColorBg = Color(0xFF141820)
    val ColorBgSoft = Color(0xFF1A2030)
    val ColorSurface = Color(0xFF222A3C)
    val ColorSurface2 = Color(0xFF2A3348)
    val ColorBorder = Color(0xFF2E3850)
    val ColorSuccess = Color(0xFF4ADE80)
    val ColorDanger = Color(0xFFF87171)
    val ColorOrange = Color(0xFFFB923C)
    val TintPrimary = Color(0xFF1E2840)
    val TintOrange = Color(0xFF3D2A1F)
    val TintYellow = Color(0xFF3D3820)
    val TintBlue = Color(0xFF1A2840)
    val TintMint = Color(0xFF1A3028)
    val TintPink = Color(0xFF3A2830)
    val TintSuccess = Color(0xFF1A3020)
    val ColorDangerText = Color(0xFFF87171)
    val ColorWarnText = Color(0xFFFDBA74)
    val ColorRoseText = Color(0xFFEE94B2)
    val ColorSkyText = Color(0xFF7FB2EE)
    val BannerInfoFg = Color(0xFF93C5FD)
    val BannerInfoBd = Color(0xFF1E3A6E)
    val BannerWarnFg = Color(0xFFFCD34D)
    val BannerWarnBd = Color(0xFF4A3F16)
}

/** 4px spacing scale. Absolute: density changes semantic padding, not this. */
object CcSpace {
    val s0 = 0.dp
    val s1 = 4.dp
    val s2 = 8.dp
    val s3 = 12.dp
    val s4 = 16.dp
    val s5 = 20.dp
    val s6 = 24.dp
    val s7 = 32.dp
    val s8 = 40.dp
    val s9 = 48.dp
    val s10 = 64.dp
}

/** Type scale. Same sizes the web settled on, so a screen reads identically. */
object CcType {
    val x2xs = 10.5.sp
    val xs = 11.5.sp
    val sm = 12.5.sp
    val base = 13.5.sp
    val md = 15.sp
    val lg = 17.sp
    val xl = 20.sp
    val x2xl = 24.sp
    val x3xl = 30.sp
}

object CcRadius {
    val btn = 8.dp
    val card = 12.dp
    val modal = 16.dp
    val input = 8.dp
    val pill = 999.dp
}

/**
 * Per-portal accents. A doctor and a lab technologist should never mistake
 * which system they are looking at, so each portal restains the primary.
 */
object CcAccents {
    val light: Map<String, CcAccent> = mapOf(
        "doctor" to CcAccent(Color(0xFF2563A8), Color(0xFF14213D), Color(0xFFE7F0FD)),
        "assistant" to CcAccent(Color(0xFF1F7A63), Color(0xFF0E2A23), Color(0xFFE1F2EC)),
        "admin" to CcAccent(Color(0xFF97701A), Color(0xFF2A2310), Color(0xFFFAF2D9)),
        "backend" to CcAccent(Color(0xFF5B3FB5), Color(0xFF1C1340), Color(0xFFECE6FA)),
        "patient" to CcAccent(Color(0xFFB23A66), Color(0xFF2C1320), Color(0xFFFAE9F0)),
        "lab" to CcAccent(Color(0xFF128577), Color(0xFF0B2F2B), Color(0xFFDFF1EE)),
    )

    val dark: Map<String, CcAccent> = mapOf(
        "doctor" to CcAccent(Color(0xFF7FB2EE), Color(0xFF0F1622), Color(0xFF16243A)),
        "assistant" to CcAccent(Color(0xFF5FC7A8), Color(0xFF0B1F1A), Color(0xFF122E27)),
        "admin" to CcAccent(Color(0xFFD9B65C), Color(0xFF1F1B0E), Color(0xFF2E2716)),
        "backend" to CcAccent(Color(0xFFA99BF0), Color(0xFF16112E), Color(0xFF241E44)),
        "patient" to CcAccent(Color(0xFFEE94B2), Color(0xFF21121A), Color(0xFF331A26)),
        "lab" to CcAccent(Color(0xFF55CFBE), Color(0xFF08211E), Color(0xFF103029)),
    )

    fun of(portal: String, dark: Boolean): CcAccent =
        (if (dark) this.dark else light)[portal]
            ?: CcAccent(CcLight.ColorPrimary, CcLight.ColorPrimaryDark, CcLight.TintPrimary)
}
