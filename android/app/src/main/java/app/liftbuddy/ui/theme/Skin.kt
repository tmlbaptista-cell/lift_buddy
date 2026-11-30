package app.liftbuddy.ui.theme

import android.content.Context
import android.provider.Settings
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color

/** The looks you can pick in Settings. Same screens and logic, different skin. */
enum class SkinId(val label: String, val blurb: String) {
    CLASSIC("Classic", "Plato · chunky pastel"),
    DRAMA("Swole Mates", "dating-show drama"),
    TASCA("Tasca", "bigodes, minis e azulejos"),
}

@Immutable
data class Palette(
    val ink: Color, val muted: Color, val white: Color, val grey: Color,
    val sky: Color, val butter: Color, val pink: Color, val cream: Color, val mint: Color, val lilac: Color,
    val orange: Color, val orangeDeep: Color, val peach: Color, val lime: Color,
    val blue: Color, val green: Color, val red: Color, val inputFill: Color,
)

object Palettes {
    val classic = Palette(
        ink = Color(0xFF111111), muted = Color(0xFF4A4A4A), white = Color(0xFFFFFFFF), grey = Color(0xFFEDEDED),
        sky = Color(0xFFCDE4FA), butter = Color(0xFFFBE07A), pink = Color(0xFFFAC9D1), cream = Color(0xFFFFF8E1),
        mint = Color(0xFFCFEFD9), lilac = Color(0xFFDCD3FA),
        orange = Color(0xFFF08A5D), orangeDeep = Color(0xFFC2501F), peach = Color(0xFFFFB38A), lime = Color(0xFFC8E86B),
        blue = Color(0xFF2F6FE4), green = Color(0xFF3BB273), red = Color(0xFFFF5A5A), inputFill = Color(0xFFFFF6D6),
    )

    /** Sunset island: plum ink, hot pink for "go", caption yellow for "yes". */
    /**
     * Tasca Musculada: a dark tavern / game-menu look. Here "ink" is the light
     * text and border colour and "white" is the navy panel, so every screen
     * flips to light-on-dark with no screen changes. Accent fills are deep
     * tints that keep light text readable; gold is the "go" colour.
     */
    val tasca = Palette(
        ink = Color(0xFFF4F6FF), muted = Color(0xFFAFC4FF), white = Color(0xFF22339A), grey = Color(0xFF2A3270),
        sky = Color(0xFF1A2470), butter = Color(0xFF5A4410), pink = Color(0xFF5E1E3C), cream = Color(0xFF1A2470),
        mint = Color(0xFF14523A), lilac = Color(0xFF2A2A7A),
        orange = Color(0xFFFFD54A), orangeDeep = Color(0xFFFFB020), peach = Color(0xFF8A4A20), lime = Color(0xFF1E6B3A),
        blue = Color(0xFF6A9BFF), green = Color(0xFF2E9A4E), red = Color(0xFFFF8A98), inputFill = Color(0xFF0C1240),
    )

    val drama = Palette(
        ink = Color(0xFF2A1033), muted = Color(0xFF6B4A6E), white = Color(0xFFFFFDF8), grey = Color(0xFFEFE6F2),
        sky = Color(0xFFFFD7C2), butter = Color(0xFFFFF0B8), pink = Color(0xFFFFD1E1), cream = Color(0xFFFFF6EC),
        mint = Color(0xFFD6F5E8), lilac = Color(0xFFEBDDF7),
        orange = Color(0xFFFF3D7F), orangeDeep = Color(0xFFC2185B), peach = Color(0xFFFFB59A), lime = Color(0xFFFFE14D),
        blue = Color(0xFF19A7C6), green = Color(0xFF1E9E6E), red = Color(0xFFE0457B), inputFill = Color(0xFFFFF6EC),
    )
}

/** Which skin is on, and whether the animated background runs. Saved on the phone. */
object SkinState {
    var id by mutableStateOf(SkinId.CLASSIC)
        private set

    /** The user's switch. */
    var motionSetting by mutableStateOf(true)
        private set

    /** Off when the phone asks for no animations (Accessibility → Remove animations). */
    var systemAllowsMotion by mutableStateOf(true)
        private set

    val motion: Boolean get() = motionSetting && systemAllowsMotion
    val isDrama: Boolean get() = id == SkinId.DRAMA
    val isTasca: Boolean get() = id == SkinId.TASCA

    /** Light text on dark grounds (status bar icons, Material dark scheme). */
    val isDark: Boolean get() = id == SkinId.TASCA

    /** Skins that paint their own background behind every screen. */
    val paintsBackground: Boolean get() = id != SkinId.CLASSIC

    val palette: Palette
        get() = when (id) {
            SkinId.CLASSIC -> Palettes.classic
            SkinId.DRAMA -> Palettes.drama
            SkinId.TASCA -> Palettes.tasca
        }

    private const val PREFS = "look"

    fun load(context: Context) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        id = runCatching { SkinId.valueOf(prefs.getString("skin", null) ?: "") }.getOrDefault(SkinId.CLASSIC)
        motionSetting = prefs.getBoolean("motion", true)
        refreshSystemMotion(context)
    }

    fun refreshSystemMotion(context: Context) {
        val scale = runCatching {
            Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
        }.getOrDefault(1f)
        systemAllowsMotion = scale > 0f
    }

    fun setSkin(context: Context, skin: SkinId) {
        id = skin
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("skin", skin.name).apply()
    }

    fun setMotion(context: Context, on: Boolean) {
        motionSetting = on
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean("motion", on).apply()
    }
}

/**
 * Everything the app says that has personality. Logic and numbers stay the
 * same; only the voice changes with the skin. Tasca speaks Portuguese.
 */
object Voice {
    private val skin get() = SkinState.id
    private inline fun <T> pick(classic: T, drama: T, tasca: T): T = when (skin) {
        SkinId.CLASSIC -> classic
        SkinId.DRAMA -> drama
        SkinId.TASCA -> tasca
    }

    /** Who makes the calls: "Plato", "Coach" or "o Tasqueiro". */
    val coach: String get() = pick("Plato", "Coach", "O Tasqueiro")
    val coachPicks: String get() = pick("PLATO PICKS", "COACH PICK", "ESCOLHA DA CASA")
    val decidedTitle: String get() = pick("What Plato decided", "Who chose whom 💘", "O que a casa decidiu")

    fun workoutDone(n: Int): String = pick(
        "Workout done! $n exercises crushed. Plato is proud. Tap to close.",
        "That's a wrap on tonight's episode! $n dates, zero regrets. Tap to close.",
        "ISSO É QUE É! $n exercícios despachados. A próxima mini é por conta da casa. Toca para fechar.",
    )

    // Today greeting
    fun noPlan(): String = pick("Hi! I'm Plato. Let's make a plan.", "Welcome to the island! First, make a plan.", "Bem-vindo à tasca! Primeiro, faz um plano.")
    fun doneToday(letter: String): String = pick(
        "Done for today! Up next: $letter. Or go again, I won't stop you.",
        "Tonight's episode is over. Next week on… Plan $letter ♥",
        "Hoje já está, amigo. A seguir: $letter. Senta-te, bebe uma água.",
    )
    fun alternative(name: String): String = pick(
        "$name version today. Making do, like a champ.",
        "Surprise date location tonight: $name.",
        "Hoje é à moda de $name. Desenrasca-te!",
    )
    fun tonight(letter: String, name: String): String = pick(
        "Tonight's date is… Plan $letter: $name ♥",
        "Tonight's date is… Plan $letter: $name ♥",
        "Hoje há Plano $letter: $name. BORA!",
    )

    // Set advice banner: title and the little sticker.
    val adviceOneMore: String get() = pick("One more?", "One more set…?", "MAIS UMA, CARALHO!")
    val adviceStop: String get() = pick("Fine to stop here", "It's okay to walk away", "Chega, amigo. Já está.")
    val adviceComplete: String get() = pick("All sets done", "A perfect match!", "ISSO É QUE É! 🍺")
    val sfxOneMore: String get() = pick("두근두근", "두근두근", "30, CARALHO!")
    val sfxStop: String get() = pick("헉…", "헉…", "ufa…")
    val sfxComplete: String get() = pick("대박!", "대박!", "SAÚDE!")

    // Deload sheet
    fun roughHeadline(exercise: String, offDay: Boolean): String = when {
        skin == SkinId.TASCA && offDay -> "Dia mau na tasca. Acontece."
        skin == SkinId.TASCA -> "O $exercise deu-te uma coça."
        skin == SkinId.DRAMA && offDay -> "Bad day on the island. It happens."
        skin == SkinId.DRAMA -> "$exercise sent you a late-night text 💌"
        offDay -> "Rough day noted. It happens."
        else -> "Oof. That one fought back."
    }
    val nextTimePrompt: String get() = pick("So next time we…", "Your reply…", "Então para a próxima…")
    fun deloadCta(deload: Boolean): String = when (skin) {
        SkinId.TASCA -> if (deload) "OK, ALIVIA LÁ O PESO" else "OK, VOLTAMOS A TENTAR"
        SkinId.DRAMA -> if (deload) "OKAY, LET'S TAKE IT SLOW 💌" else "ONE MORE CHANCE 💌"
        SkinId.CLASSIC -> if (deload) "OK, DELOAD ME" else "OK, AGAIN NEXT TIME"
    }
}
