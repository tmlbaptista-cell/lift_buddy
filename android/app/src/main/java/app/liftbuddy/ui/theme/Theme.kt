package app.liftbuddy.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import app.liftbuddy.R

/**
 * The current skin's palette. Every screen reads colors from here, so
 * switching skin in Settings recolors the whole app with no screen changes.
 * (Each property reads [SkinState], which is Compose state: anything that
 * used a color redraws when the skin changes.)
 */
object LB {
    private val p: Palette get() = SkinState.palette

    val Ink: Color get() = p.ink
    val Muted: Color get() = p.muted
    val White: Color get() = p.white
    val Grey: Color get() = p.grey

    // Screen grounds
    val Sky: Color get() = p.sky       // Today
    val Butter: Color get() = p.butter // Workout
    val Pink: Color get() = p.pink     // Deload
    val Cream: Color get() = p.cream   // Progress
    val Mint: Color get() = p.mint     // Library
    val Lilac: Color get() = p.lilac   // Exercise / Plans

    // Accents
    val Orange: Color get() = p.orange
    val OrangeDeep: Color get() = p.orangeDeep
    val Peach: Color get() = p.peach
    val Lime: Color get() = p.lime
    /** Hard drop shadow under cards: ink in light skins, near-black in Tasca. */
    val Shadow: Color get() = if (SkinState.isDark) Color(0xFF05081E) else p.ink
    /** Text on a light accent fill (Tasca's gold buttons). */
    val OnAccent: Color get() = if (SkinState.isDark) Color(0xFF2A1606) else p.ink
    val Blue: Color get() = p.blue
    val Green: Color get() = p.green
    val Red: Color get() = p.red
    val InputFill: Color get() = p.inputFill
}

/**
 * Fonts. Classic uses the system sans (drop Bricolage Grotesque into res/font
 * to match the designs exactly). Swole Mates uses Jua for its rounded
 * caption titles and Black Han Sans for the sound-effect stickers; both are
 * bundled (SIL Open Font License, see android/FONTS-OFL.txt).
 */
object Fonts {
    val Display: FontFamily = FontFamily.SansSerif
    val Mono: FontFamily = FontFamily.Monospace
    val Jua: FontFamily = FontFamily(Font(R.font.jua, FontWeight.Normal))
    val BlackHan: FontFamily = FontFamily(Font(R.font.black_han_sans, FontWeight.Normal))
    /** Tasca titles: pixel font (SIL OFL, see android/FONTS-OFL.txt). */
    val Pixel: FontFamily = FontFamily(
        Font(R.font.pixelify_sans_medium, FontWeight.Medium),
        Font(R.font.pixelify_sans_bold, FontWeight.Bold),
    )
}

private fun typographyFor(skin: SkinId): Typography {
    val sans = Fonts.Display
    // Jua has one weight; asking for ExtraBold would fake-bold it.
    val (title, titleWeight) = when (skin) {
        SkinId.CLASSIC -> sans to FontWeight.ExtraBold
        SkinId.DRAMA -> Fonts.Jua to FontWeight.Normal
        SkinId.TASCA -> Fonts.Pixel to FontWeight.Bold
    }
    return Typography(
        displaySmall = TextStyle(fontFamily = title, fontWeight = titleWeight, fontSize = 36.sp, lineHeight = 38.sp, letterSpacing = if (skin == SkinId.CLASSIC) (-0.5).sp else 0.sp),
        headlineMedium = TextStyle(fontFamily = title, fontWeight = titleWeight, fontSize = 26.sp, lineHeight = 30.sp),
        titleLarge = TextStyle(fontFamily = title, fontWeight = titleWeight, fontSize = 20.sp, lineHeight = 24.sp),
        titleMedium = TextStyle(fontFamily = sans, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp, lineHeight = 20.sp),
        bodyLarge = TextStyle(fontFamily = sans, fontSize = 16.sp, lineHeight = 22.sp),
        bodyMedium = TextStyle(fontFamily = sans, fontSize = 14.sp, lineHeight = 19.sp),
        bodySmall = TextStyle(fontFamily = sans, fontSize = 12.sp, lineHeight = 16.sp, color = LB.Muted),
        labelLarge = TextStyle(fontFamily = sans, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp),
        labelSmall = TextStyle(fontFamily = sans, fontWeight = FontWeight.ExtraBold, fontSize = 11.sp, letterSpacing = 0.5.sp),
    )
}

val Numbers = TextStyle(fontFamily = Fonts.Mono, fontWeight = FontWeight.Medium, fontSize = 16.sp)

@Composable
fun LiftBuddyTheme(content: @Composable () -> Unit) {
    val skin = SkinState.id
    MaterialTheme(
        colorScheme = if (SkinState.isDark) {
            darkColorScheme(
                primary = LB.Orange,
                onPrimary = LB.OnAccent,
                secondary = LB.Lime,
                onSecondary = LB.Ink,
                background = Color(0xFF0A0E2C),
                onBackground = LB.Ink,
                surface = Color(0xFF172170),
                onSurface = LB.Ink,
                surfaceVariant = LB.White,
                onSurfaceVariant = LB.Muted,
                surfaceContainer = Color(0xFF172170),
                surfaceContainerHigh = Color(0xFF1C2A88),
                surfaceContainerHighest = LB.White,
                inverseSurface = Color(0xFFDDE4FF),
                inverseOnSurface = Color(0xFF0A0E2C),
                outline = LB.Muted,
                error = LB.Red,
            )
        } else {
            lightColorScheme(
                primary = LB.Orange,
                onPrimary = LB.Ink,
                secondary = LB.Lime,
                onSecondary = LB.Ink,
                background = LB.White,
                onBackground = LB.Ink,
                surface = LB.White,
                onSurface = LB.Ink,
                error = LB.OrangeDeep,
            )
        },
        typography = typographyFor(skin),
        content = content,
    )
}
