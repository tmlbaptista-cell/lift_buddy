package app.liftbuddy.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.data.fmtKg
import app.liftbuddy.rust.Calibration
import app.liftbuddy.rust.CalibrationInfo
import app.liftbuddy.rust.CalibrationResult
import app.liftbuddy.rust.EnduranceProfile
import app.liftbuddy.rust.OneRmSource
import app.liftbuddy.rust.PctRow
import app.liftbuddy.rust.TestPlan
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.ui.components.ChunkyButton
import app.liftbuddy.ui.components.ChunkyField
import app.liftbuddy.ui.components.Pill
import app.liftbuddy.ui.components.RoundButton
import app.liftbuddy.ui.components.ToggleChip
import app.liftbuddy.ui.components.chunky
import app.liftbuddy.ui.components.outlined
import app.liftbuddy.ui.components.screenBg
import app.liftbuddy.ui.theme.LB
import app.liftbuddy.ui.theme.Numbers
import kotlinx.coroutines.launch

/** Shown as the tooltip next to the test, word for word. */
const val CALIBRATION_PROTOCOL =
    "Warm up thoroughly, perform 1 max-effort set at 80% of your 1RM to technical failure, and log your reps to tailor your optimal rep range."

private fun String.kg(): Float? = trim().replace(',', '.').toFloatOrNull()

fun EnduranceProfile.label(): String = when (this) {
    EnduranceProfile.LOW_REP -> "Low-rep · fast-twitch"
    EnduranceProfile.BALANCED -> "Balanced"
    EnduranceProfile.HIGH_REP -> "High-rep · endurance"
}

fun EnduranceProfile.color(): Color = when (this) {
    EnduranceProfile.LOW_REP -> LB.Pink
    EnduranceProfile.BALANCED -> LB.Butter
    EnduranceProfile.HIGH_REP -> LB.Lime
}

/**
 * The 80% 1RM rep-range test (after Menno Henselmans): one all-out set at 80%
 * of your 1RM tells you whether this lift/muscle likes low, medium or high reps.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CalibrationScreen(vm: AppViewModel, id: String, onBack: () -> Unit) {
    val ex = vm.exercises.firstOrNull { it.id == id }
    var current by remember(id) { mutableStateOf<CalibrationInfo?>(null) }
    var tested by remember { mutableStateOf(true) }
    var oneRm by remember { mutableStateOf("") }
    var topKg by remember { mutableStateOf("") }
    var topReps by remember { mutableStateOf(1) }
    var topRir by remember { mutableStateOf(0) }
    var plan by remember { mutableStateOf<TestPlan?>(null) }
    var reps by remember { mutableStateOf("") }
    var result by remember { mutableStateOf<CalibrationResult?>(null) }
    var updatePlans by remember { mutableStateOf(true) }
    var saved by remember { mutableStateOf(false) }

    fun reload() = vm.loadCalibration(id) { current = it }
    LaunchedEffect(id, ex?.calibration) { reload() }

    fun source(): Pair<OneRmSource, Float>? = if (tested) {
        oneRm.kg()?.takeIf { it > 0f }?.let { OneRmSource.Tested to it }
    } else {
        topKg.kg()?.takeIf { it > 0f }?.let { OneRmSource.TopSet(it, topReps.toUByte(), topRir.toUByte()) to 0f }
    }
    // Any change to the inputs invalidates the later steps.
    fun reset() { plan = null; result = null; saved = false }

    Column(Modifier.fillMaxSize().screenBg(LB.Sky).statusBarsPadding().imePadding()) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                RoundButton(Icons.AutoMirrored.Filled.ArrowBack, "Back", onBack, size = 42.dp)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text("80% 1RM test", style = MaterialTheme.typography.displaySmall)
                    Text(ex?.name ?: id, style = MaterialTheme.typography.titleMedium)
                }
                ProtocolTip()
            }
            if (ex == null) {
                Text("Exercise not found.", style = MaterialTheme.typography.titleLarge)
                return@Column
            }

            current?.let { CurrentCard(it, onClear = { vm.forgetCalibration(id) { reload() } }) }

            // ---- Step 1: 1RM ----
            StepCard(1, "Your 1RM") {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    ToggleChip("I tested it", tested, onClick = { tested = true; reset() })
                    ToggleChip("From a heavy set (1–3 reps)", !tested, onClick = { tested = false; reset() })
                }
                if (tested) {
                    ChunkyField(oneRm, { oneRm = it.take(6); reset() }, label = "1RM (kg)", placeholder = "100", keyboard = KeyboardType.Decimal)
                } else {
                    ChunkyField(topKg, { topKg = it.take(6); reset() }, label = "Top set weight (kg)", placeholder = "95", keyboard = KeyboardType.Decimal)
                    Text("Reps", style = MaterialTheme.typography.labelLarge)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        (1..3).forEach { r -> ToggleChip("$r", topReps == r, onClick = { topReps = r; reset() }) }
                    }
                    Text("Reps left in the tank", style = MaterialTheme.typography.labelLarge)
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        (0..2).forEach { r -> ToggleChip(if (r == 0) "0 · failure" else "$r", topRir == r, onClick = { topRir = r; reset() }) }
                    }
                }
                ChunkyButton(
                    "WORK OUT MY TEST LOAD",
                    enabled = source() != null,
                    color = LB.White,
                    fontSize = 15,
                    onClick = { source()?.let { (s, kg) -> vm.planCalibrationTest(id, s, kg) { plan = it } } },
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            // ---- Step 2: do the set ----
            plan?.let { p ->
                StepCard(2, "Do the test") {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text("${fmtKg(p.testLoadKg)} kg", style = Numbers.copy(fontSize = 44.sp))
                        Spacer(Modifier.width(10.dp))
                        Text(
                            "80% of ${fmtKg(p.oneRmKg)} kg" + if (p.testPct != 0.8f) " (≈${Math.round(p.testPct * 100)}% after rounding)" else "",
                            style = MaterialTheme.typography.bodyMedium,
                            modifier = Modifier.padding(bottom = 8.dp),
                        )
                    }
                    Text("Warm-up", style = MaterialTheme.typography.labelLarge)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        p.warmup.forEach { Pill("${fmtKg(it.weightKg)} kg × ${it.reps}", bold = false) }
                    }
                    Text(CALIBRATION_PROTOCOL, style = MaterialTheme.typography.bodyMedium)
                    ChunkyField(
                        reps,
                        { reps = it.filter(Char::isDigit).take(2); result = null; saved = false },
                        label = "Reps to failure at ${fmtKg(p.testLoadKg)} kg (AMRAP)",
                        placeholder = "8",
                        keyboard = KeyboardType.Number,
                    )
                    ChunkyButton(
                        "SHOW MY REP RANGE",
                        enabled = reps.toIntOrNull()?.let { it in 1..60 } == true,
                        fontSize = 15,
                        onClick = {
                            val (s, kg) = source() ?: return@ChunkyButton
                            vm.calibrate(id, s, kg, reps.toInt(), save = false, updatePlans = false) { result = it }
                        },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }

            // ---- Step 3: result ----
            result?.let { r ->
                StepCard(3, "Your rep range") {
                    ResultBody(r.calibration, r.table, r.workingWeightKg)
                    r.notes.forEach { Text("• $it", style = MaterialTheme.typography.bodyMedium) }
                    if (!saved) {
                        ToggleChip(
                            if (updatePlans) "✓ Also update my plans" else "Also update my plans",
                            updatePlans,
                            onClick = { updatePlans = !updatePlans },
                        )
                        Text(
                            "Saved ranges are used for new plan entries and progression targets. Myo-rep clusters keep their 12–20 activation set.",
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
            }
        }
        result?.takeIf { !saved }?.let {
            ChunkyButton(
                "SAVE CALIBRATION",
                onClick = {
                    val (s, kg) = source() ?: return@ChunkyButton
                    vm.calibrate(id, s, kg, reps.toInt(), save = true, updatePlans = updatePlans) { r -> result = r; saved = true; reload() }
                },
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp),
            )
        }
    }
}

/** ⓘ that shows the exact protocol text (tap or long-press). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ProtocolTip() {
    val state = rememberTooltipState(isPersistent = true)
    val scope = rememberCoroutineScope()
    TooltipBox(
        positionProvider = TooltipDefaults.rememberPlainTooltipPositionProvider(),
        tooltip = { PlainTooltip { Text(CALIBRATION_PROTOCOL) } },
        state = state,
    ) {
        Box(
            Modifier.size(44.dp).background(LB.White, CircleShape).border(2.5.dp, LB.Ink, CircleShape)
                .clickable(role = Role.Button) { scope.launch { state.show() } }
                .semantics { contentDescription = "How the test works" },
            contentAlignment = Alignment.Center,
        ) { Text("i", fontWeight = FontWeight.ExtraBold, fontSize = 18.sp) }
    }
}

@Composable
private fun StepCard(n: Int, title: String, content: @Composable () -> Unit) {
    Column(
        Modifier.fillMaxWidth().chunky(LB.White, radius = 20.dp).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(28.dp).background(LB.Ink, CircleShape), contentAlignment = Alignment.Center) {
                Text("$n", color = LB.White, fontWeight = FontWeight.ExtraBold)
            }
            Spacer(Modifier.width(10.dp))
            Text(title, style = MaterialTheme.typography.titleLarge)
        }
        content()
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ResultBody(c: Calibration, table: List<PctRow>, workingKg: Float?) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Pill(c.muscleEnduranceProfile.label(), color = c.muscleEnduranceProfile.color())
        Pill("${c.testedPct80Reps()} reps @ 80%", bold = false)
    }
    Row(verticalAlignment = Alignment.Bottom) {
        Text("${c.customRepRange.minReps}–${c.customRepRange.maxReps}", style = Numbers.copy(fontSize = 44.sp))
        Spacer(Modifier.width(8.dp))
        Text("reps per set" + (workingKg?.let { " · start at ${fmtKg(it)} kg" } ?: ""), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(bottom = 8.dp))
    }
    Text(
        "You do ${"%.2f".format(c.repModifier)}× the textbook (Epley) reps at the same %1RM, so %1RM targets below use your own curve.",
        style = MaterialTheme.typography.bodySmall,
    )
    Column(Modifier.fillMaxWidth().outlined(radius = 14.dp).padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row {
            listOf("%1RM", "KG", "YOU", "TEXTBOOK").forEach { Text(it, style = MaterialTheme.typography.labelSmall, modifier = Modifier.weight(1f)) }
        }
        table.forEach { r ->
            Row {
                Text("${Math.round(r.pct * 100)}%", style = Numbers, modifier = Modifier.weight(1f))
                Text(fmtKg(r.weightKg), style = Numbers, modifier = Modifier.weight(1f))
                Text("%.0f".format(r.reps), style = Numbers.copy(fontWeight = FontWeight.ExtraBold), modifier = Modifier.weight(1f))
                Text("%.0f".format(r.textbookReps), style = Numbers.copy(color = LB.Muted), modifier = Modifier.weight(1f))
            }
        }
    }
}

private fun Calibration.testedPct80Reps(): Int = tested80pctReps.toInt()

@Composable
private fun CurrentCard(info: CalibrationInfo, onClear: () -> Unit) {
    val c = info.calibration
    Column(
        Modifier.fillMaxWidth().chunky(c.muscleEnduranceProfile.color(), radius = 20.dp).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(
            if (info.own) "Current result · ${c.date}" else "Borrowed from ${info.fromExercise} (same muscle)",
            style = MaterialTheme.typography.titleMedium,
        )
        ResultBody(c, info.table, null)
        if (info.own) Pill("Forget this result", color = LB.White, bold = false, onClick = onClear)
        else Text("Test this exercise to get its own range.", style = MaterialTheme.typography.bodySmall)
    }
}
