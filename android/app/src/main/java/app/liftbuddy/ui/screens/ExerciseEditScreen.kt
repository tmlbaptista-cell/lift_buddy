package app.liftbuddy.ui.screens

import app.liftbuddy.ui.theme.Voice
import app.liftbuddy.ui.components.screenBg
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.liftbuddy.data.defaultIncrement
import app.liftbuddy.data.fmtKg
import app.liftbuddy.data.label
import app.liftbuddy.rust.Exercise
import app.liftbuddy.rust.Focus
import app.liftbuddy.rust.LoadKind
import app.liftbuddy.rust.Movement
import app.liftbuddy.rust.MuscleShare
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.ui.components.ChunkyButton
import app.liftbuddy.ui.components.ChunkyField
import app.liftbuddy.ui.components.RoundButton
import app.liftbuddy.ui.components.SectionTitle
import app.liftbuddy.ui.components.ToggleChip
import app.liftbuddy.ui.components.chunky
import app.liftbuddy.ui.theme.LB

/** The muscles the volume screen tracks (same names as liftbuddy-core's `optimize::TARGETS`). */
val MUSCLES = listOf(
    "Quads", "Hamstrings", "Glutes", "Calves (Gastrocnemius)", "Calves (Soleus)",
    "Lats", "Chest", "Biceps", "Triceps", "Rear Delts", "Side Delts", "Upper Traps", "Lower Back", "Abs",
    "Forearms",
)

/** Tap cycles: ½ → ¼ → ¾ → 1 → ½ … */
private val SHARE_STEPS = listOf(0.5f, 0.25f, 0.75f, 1f)

fun shareLabel(x: Float): String = when (x) {
    1f -> "1"
    0.5f -> "½"
    0.25f -> "¼"
    0.75f -> "¾"
    else -> fmtKg(x)
}

private fun String.kg(): Float? = trim().replace(',', '.').toFloatOrNull()
private fun Float?.text(): String = this?.let { fmtKg(it) }.orEmpty()

/** Add (`id` = "new") or edit an exercise in the library. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ExerciseEditScreen(vm: AppViewModel, id: String, onDone: (savedId: String?) -> Unit) {
    val existing = vm.exercises.firstOrNull { it.id == id }
    val start = existing ?: Exercise(
        id = "", name = "", muscle = "Quads", secondary = emptyList(), shares = emptyList(), load = LoadKind.MACHINE, focus = Focus.GROWTH,
        tags = emptyList(), incrementKg = null, minKg = null, maxKg = null, videoUrl = null,
        instructions = emptyList(), mistakes = emptyList(),
    )

    var name by remember { mutableStateOf(start.name) }
    var muscle by remember { mutableStateOf(start.muscle) }
    var secondary by remember { mutableStateOf(start.secondary) }
    // Share per secondary muscle; default ½ (fractional set counting).
    var shares by remember {
        mutableStateOf(start.secondary.associateWith { m -> start.shares.firstOrNull { it.muscle == m }?.share ?: 0.5f })
    }
    var load by remember { mutableStateOf(start.load) }
    var focus by remember { mutableStateOf(start.focus) }
    // null = let the app guess from muscles + equipment.
    var movement by remember { mutableStateOf(start.movement) }
    var step by remember { mutableStateOf(start.incrementKg.text()) }
    var min by remember { mutableStateOf(start.minKg.text()) }
    var max by remember { mutableStateOf(start.maxKg.text()) }
    var tags by remember { mutableStateOf(start.tags.joinToString(", ")) }
    var video by remember { mutableStateOf(start.videoUrl.orEmpty()) }
    var howTo by remember { mutableStateOf(start.instructions.joinToString("\n")) }
    var donts by remember { mutableStateOf(start.mistakes.joinToString("\n")) }

    val stepKg = step.kg()?.takeIf { it > 0f } ?: load.defaultIncrement()
    val minKg = min.kg()
    val maxKg = max.kg()
    val problem = when {
        name.isBlank() -> "Give it a name"
        step.isNotBlank() && (step.kg() == null || step.kg()!! <= 0f || step.kg()!! > 50f) -> "Weight step must be between 0 and 50 kg"
        min.isNotBlank() && minKg == null -> "Lightest weight isn't a number"
        max.isNotBlank() && maxKg == null -> "Heaviest weight isn't a number"
        minKg != null && maxKg != null && minKg > maxKg -> "Lightest is above heaviest"
        video.isNotBlank() && !video.trim().startsWith("http") -> "Video link must start with https://"
        else -> null
    }

    Column(Modifier.fillMaxSize().screenBg(LB.Lilac).statusBarsPadding().imePadding()) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row { RoundButton(Icons.AutoMirrored.Filled.ArrowBack, "Back without saving", { onDone(null) }, size = 42.dp) }
            Text(if (existing == null) "New exercise" else "Edit exercise", style = MaterialTheme.typography.displaySmall)

            ChunkyField(name, { name = it.take(60) }, label = "Name", placeholder = "Hack squat")

            SectionTitle("Main muscle")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                (MUSCLES + listOf(muscle)).distinct().forEach { m -> ToggleChip(m, m == muscle, onClick = { muscle = m }) }
            }

            SectionTitle("Also works")
            Text(
                "Each set counts 1 for the main muscle and ½ for these (the fractional method from Pelland et al., 2024). Tap a number to change it.",
                style = MaterialTheme.typography.bodySmall,
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                (MUSCLES + secondary).distinct().filter { it != muscle }.forEach { m ->
                    val on = m in secondary
                    ToggleChip(if (on) "$m · ${shareLabel(shares[m] ?: 0.5f)}" else m, on, onClick = {
                        if (!on) {
                            secondary = secondary + m
                            shares = shares + (m to 0.5f)
                        } else {
                            // Cycle the share; after 1, remove it.
                            val cur = shares[m] ?: 0.5f
                            val i = SHARE_STEPS.indexOf(cur)
                            if (i == SHARE_STEPS.lastIndex) {
                                secondary = secondary - m
                                shares = shares - m
                            } else {
                                shares = shares + (m to SHARE_STEPS[(i + 1).coerceAtLeast(0)])
                            }
                        }
                    })
                }
            }
            Text(
                "Per set: $muscle 1" + secondary.filter { it != muscle }.joinToString("") { " · $it ${shareLabel(shares[it] ?: 0.5f)}" },
                style = MaterialTheme.typography.labelLarge,
            )

            SectionTitle("Goal")
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                ToggleChip("Growth", focus == Focus.GROWTH, onClick = { focus = Focus.GROWTH })
                ToggleChip("Strength", focus == Focus.STRENGTH, onClick = { focus = Focus.STRENGTH })
            }
            Text(
                if (focus == Focus.GROWTH) {
                    "Reps → sets → weight. ${Voice.coach} adds sets while your reps hold up, and goes heavier once every set hits the top of the range."
                } else {
                    "Reps → weight. Goes heavier as soon as your planned sets hit the top of the range. Extra sets only while reps stay in range."
                },
                style = MaterialTheme.typography.bodySmall,
            )

            SectionTitle("Movement")
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                ToggleChip("Auto", movement == null, onClick = { movement = null })
                ToggleChip("Compound", movement == Movement.COMPOUND, onClick = { movement = Movement.COMPOUND })
                ToggleChip("Isolation", movement == Movement.ISOLATION, onClick = { movement = Movement.ISOLATION })
            }
            Text(
                "Isolation exercises get the myo-reps option. Big compound lifts (squats, bench) don't: the mini-sets would be limited by fatigue and technique, not the target muscle.",
                style = MaterialTheme.typography.bodySmall,
            )

            SectionTitle("Equipment")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                LoadKind.entries.forEach { k -> ToggleChip(k.label(), k == load, onClick = { load = k }) }
            }

            SectionTitle("Weights this machine can do")
            ChunkyField(
                step, { step = it }, label = "Weight step (kg)",
                placeholder = "${fmtKg(load.defaultIncrement())} (default for ${load.label().lowercase()})",
                keyboard = KeyboardType.Decimal,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                ChunkyField(min, { min = it }, label = "Lightest (kg)", placeholder = "e.g. 5", keyboard = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                ChunkyField(max, { max = it }, label = "Heaviest (kg)", placeholder = "e.g. 120", keyboard = KeyboardType.Decimal, modifier = Modifier.weight(1f))
            }
            Text(
                weightsPreview(stepKg, minKg, maxKg),
                style = MaterialTheme.typography.bodyMedium,
                modifier = Modifier.fillMaxWidth().chunky(LB.White, radius = 14.dp, shadow = 3.dp).padding(12.dp),
            )

            ChunkyField(tags, { tags = it }, label = "Setup notes (comma separated)", placeholder = "Wide bar, Seat pin 4")
            ChunkyField(video, { video = it }, label = "Video link (optional)", placeholder = "https://youtube.com/watch?v=…", keyboard = KeyboardType.Uri)
            ChunkyField(howTo, { howTo = it }, label = "How to do it (one step per line)", singleLine = false)
            ChunkyField(donts, { donts = it }, label = "Don't (one per line)", singleLine = false)
            Spacer(Modifier.padding(4.dp))
        }

        problem?.let {
            Text(it, color = LB.OrangeDeep, style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(horizontal = 20.dp))
        }
        ChunkyButton(
            "SAVE",
            enabled = problem == null,
            onClick = {
                val lines = { t: String -> t.lines().map { it.trim() }.filter { it.isNotEmpty() } }
                vm.saveExercise(
                    start.copy(
                        name = name.trim(),
                        muscle = muscle,
                        secondary = secondary.filter { it != muscle },
                        // Only store shares that differ from the ½ default.
                        shares = secondary.filter { it != muscle }
                            .mapNotNull { m -> shares[m]?.takeIf { it != 0.5f }?.let { MuscleShare(m, it) } },
                        load = load,
                        focus = focus,
                        movement = movement,
                        incrementKg = step.kg(),
                        minKg = minKg,
                        maxKg = maxKg,
                        tags = tags.split(',').map { it.trim() }.filter { it.isNotEmpty() },
                        videoUrl = video.trim().ifBlank { null },
                        instructions = lines(howTo),
                        mistakes = lines(donts),
                    ),
                ) { saved -> onDone(saved.id) }
            },
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp),
        )
    }
}

/** "Plato will use: 5, 10, 15 … 120 kg" */
private fun weightsPreview(step: Float, min: Float?, max: Float?): String {
    val lo = (min ?: 0f).coerceAtLeast(0f)
    val first = (0 until 3).map { lo + it * step }.filter { max == null || it <= max + 0.001f }
    val shown = first.joinToString(", ") { fmtKg(it) }
    val tail = when {
        max == null -> " … no upper limit"
        first.lastOrNull()?.let { it < max - 0.001f } == true -> " … ${fmtKg(max)} kg"
        else -> " kg"
    }
    return "${Voice.coach} will pick from: $shown$tail"
}
