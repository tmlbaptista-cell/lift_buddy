package app.liftbuddy.ui.screens

import app.liftbuddy.ui.theme.Voice
import app.liftbuddy.ui.components.screenBg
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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import app.liftbuddy.data.setsReps
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.data.label
import app.liftbuddy.data.limitsLabel
import app.liftbuddy.rust.CalibrationInfo
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.ui.components.ChunkyField
import app.liftbuddy.ui.components.Pill
import app.liftbuddy.ui.components.RoundButton
import app.liftbuddy.ui.components.chunky
import app.liftbuddy.ui.components.outlined
import app.liftbuddy.ui.theme.LB

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ExerciseScreen(vm: AppViewModel, id: String, onBack: () -> Unit, onEdit: (String) -> Unit, onCalibrate: (String) -> Unit = {}) {
    val e = vm.exercises.firstOrNull { it.id == id }
    var cal by remember(id) { mutableStateOf<CalibrationInfo?>(null) }
    LaunchedEffect(id, e?.calibration) { vm.loadCalibration(id) { cal = it } }
    var editingLink by remember { mutableStateOf(false) }
    val uri = LocalUriHandler.current

    Column(
        Modifier.fillMaxSize().screenBg(LB.Lilac).statusBarsPadding().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            RoundButton(Icons.AutoMirrored.Filled.ArrowBack, "Back", onBack, size = 42.dp)
            Spacer(Modifier.weight(1f))
            if (e != null) Pill("Edit", color = LB.White, onClick = { onEdit(e.id) })
        }
        if (e == null) {
            Text("Exercise not found.", style = MaterialTheme.typography.titleLarge)
            return@Column
        }
        Text(e.name, style = MaterialTheme.typography.displaySmall)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Pill(e.muscle.uppercase(), color = muscleColor(e.muscle))
            Pill(e.load.label(), bold = false)
            Pill(e.limitsLabel(), bold = false)
            if (e.myoEligible) Pill("myo-reps OK", color = LB.Butter, bold = false)
            e.tags.forEach { Pill(it, bold = false) }
        }

        // Rep range: 80% 1RM calibration
        Row(
            Modifier.fillMaxWidth().chunky(cal?.calibration?.muscleEnduranceProfile?.color() ?: LB.White, radius = 18.dp)
                .clickable(role = Role.Button) { onCalibrate(e.id) }
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                val c = cal?.calibration
                if (c == null) {
                    Text("Find your rep range", style = MaterialTheme.typography.titleMedium)
                    Text("One all-out set at 80% of your 1RM shows whether this lift likes low, medium or high reps.", style = MaterialTheme.typography.bodySmall)
                } else {
                    Text("${c.customRepRange.minReps}–${c.customRepRange.maxReps} reps · ${c.muscleEnduranceProfile.label()}", style = MaterialTheme.typography.titleMedium)
                    Text(
                        if (cal?.own == true) "${c.tested80pctReps} reps at 80% on ${c.date}. Tap to retest."
                        else "From ${cal?.fromExercise} (same muscle). Tap to test this one.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
            Pill(if (cal?.own == true) "Retest" else "80% test")
        }

        MyoCard(vm, e)

        // Video card
        Box(
            Modifier.fillMaxWidth().height(180.dp).chunky(Color(0xFF2B2B33), radius = 20.dp)
                .clickable(role = Role.Button) { e.videoUrl?.let { runCatching { uri.openUri(it) } } ?: run { editingLink = true } },
        ) {
            Box(
                Modifier.align(Alignment.Center).size(64.dp).background(LB.Red, CircleShape).border(3.dp, LB.Ink, CircleShape),
                contentAlignment = Alignment.Center,
            ) { Icon(Icons.Filled.PlayArrow, contentDescription = null, tint = androidx.compose.ui.graphics.Color.White, modifier = Modifier.size(30.dp)) }
            Row(Modifier.align(Alignment.BottomStart).fillMaxWidth().padding(10.dp)) {
                Pill(if (e.videoUrl != null) "Watch the video" else "Add a video link")
                Spacer(Modifier.weight(1f))
                if (e.videoUrl != null) Pill("change link", color = LB.Butter, onClick = { editingLink = true })
            }
        }

        if (e.secondary.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Also works:", style = MaterialTheme.typography.labelLarge)
                e.secondary.forEach { Pill(it, bold = false) }
            }
        }

        if (e.instructions.isNotEmpty()) {
            Column(Modifier.fillMaxWidth().outlined(radius = 20.dp, border = 3.dp).padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("How to do it", style = MaterialTheme.typography.titleMedium)
                e.instructions.forEachIndexed { i, step ->
                    Row(verticalAlignment = Alignment.Top) {
                        Box(
                            Modifier.size(26.dp).background(LB.Lilac, CircleShape).border(2.dp, LB.Ink, CircleShape),
                            contentAlignment = Alignment.Center,
                        ) { Text("${i + 1}", fontSize = 12.sp, fontWeight = FontWeight.ExtraBold) }
                        Spacer(Modifier.width(10.dp))
                        Text(step, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                    }
                }
            }
        }
        if (e.mistakes.isNotEmpty()) {
            Column(Modifier.fillMaxWidth().outlined(LB.Pink).padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("${Voice.coach} says don't:", style = MaterialTheme.typography.titleMedium)
                e.mistakes.forEach { Text("• $it", style = MaterialTheme.typography.bodyMedium) }
            }
        }
    }

    if (editingLink && e != null) {
        var link by remember { mutableStateOf(e.videoUrl.orEmpty()) }
        AlertDialog(
            onDismissRequest = { editingLink = false },
            title = { Text("Video link") },
            text = { ChunkyField(link, { link = it }, label = "YouTube or any https link", placeholder = "https://youtube.com/watch?v=…") },
            confirmButton = {
                TextButton(onClick = {
                    vm.saveExercise(e.copy(videoUrl = link.trim().ifBlank { null })) { editingLink = false }
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { editingLink = false }) { Text("Cancel") } },
        )
    }
}

/**
 * Myo-reps for this exercise across all your plans. Only isolation exercises
 * get the switch; compound lifts explain why not.
 */
@Composable
private fun MyoCard(vm: AppViewModel, e: app.liftbuddy.rust.Exercise) {
    val uses = vm.plans.flatMap { p -> p.exercises.filter { it.exerciseId == e.id }.map { p.letter to it } }
    val myoCount = uses.count { it.second.prescription.myo != null }
    val on = uses.isNotEmpty() && myoCount == uses.size
    Column(
        Modifier.fillMaxWidth().chunky(if (on) LB.Butter else LB.White, radius = 18.dp).padding(horizontal = 14.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(end = 10.dp)) {
                Text("Myo-reps", style = MaterialTheme.typography.titleMedium)
                Text(
                    when {
                        !e.myoEligible -> "Not offered: ${e.name} is a compound lift. Mini-sets would end from whole-body fatigue, not the target muscle. (Change Movement in Edit if it's really an isolation exercise.)"
                        uses.isEmpty() -> "Not in any plan yet. Add it to a plan, then switch it on here."
                        on -> "On in ${uses.size} plan entr${if (uses.size == 1) "y" else "ies"}: 1 activation set (12–20 reps) + up to 4 mini-sets of 3–5 with 3–5 breaths between."
                        myoCount > 0 -> "On in $myoCount of ${uses.size} plan entries. Switch to use it everywhere."
                        else -> "Same growth in less time: 1 activation set, then quick mini-sets. Used in ${uses.size} plan entr${if (uses.size == 1) "y" else "ies"}."
                    },
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            if (e.myoEligible && uses.isNotEmpty()) {
                androidx.compose.material3.Switch(
                    checked = on,
                    onCheckedChange = { vm.setMyoEverywhere(e.id, it) },
                    modifier = Modifier.semantics { contentDescription = "Myo-reps for ${e.name}" },
                    colors = androidx.compose.material3.SwitchDefaults.colors(
                        checkedTrackColor = LB.Orange,
                        checkedThumbColor = LB.White,
                        checkedBorderColor = LB.Ink,
                        uncheckedTrackColor = LB.Grey,
                        uncheckedBorderColor = LB.Ink,
                        uncheckedThumbColor = LB.Ink,
                    ),
                )
            }
        }
        if (uses.isNotEmpty() && e.myoEligible) {
            Text(
                uses.joinToString("  ·  ") { (letter, pe) -> "$letter: ${pe.prescription.setsReps()}" },
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}
