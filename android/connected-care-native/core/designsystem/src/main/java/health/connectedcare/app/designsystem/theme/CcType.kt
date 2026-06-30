package health.connectedcare.app.designsystem.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.sp

// Inter (en) + Hind Siliguri (bn) TTFs land in app/res/font and replace FontFamily.Default in P1.
// Sizes/weights here match the iOS/web design system so swapping the family later is the only change.
private val Display = FontFamily.Default

val CcTypography = Typography(
    displaySmall = TextStyle(fontFamily = Display, fontSize = 30.sp, fontWeight = FontWeight.Bold),      // KPI
    headlineLarge = TextStyle(fontFamily = Display, fontSize = 26.sp, fontWeight = FontWeight.SemiBold), // H1
    titleLarge = TextStyle(fontFamily = Display, fontSize = 24.sp, fontWeight = FontWeight.SemiBold),    // pageTitle
    titleMedium = TextStyle(fontFamily = Display, fontSize = 15.sp, fontWeight = FontWeight.SemiBold),   // cardH
    bodyMedium = TextStyle(fontFamily = Display, fontSize = 14.sp, lineHeight = 21.sp),                  // body
    bodySmall = TextStyle(fontFamily = Display, fontSize = 12.5.sp),                                     // small
    labelSmall = TextStyle(fontFamily = Display, fontSize = 11.5.sp),                                    // micro
    labelLarge = TextStyle(fontFamily = Display, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center), // button
)
