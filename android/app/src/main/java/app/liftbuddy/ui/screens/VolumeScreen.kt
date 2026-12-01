package app.liftbuddy.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Info
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.data.fmtKg
import app.liftbuddy.rust.PlannedVolume
import app.liftbuddy.rust.SetChange
import app.liftbuddy.rust.VolumeOptimization
import app.liftbuddy.rust.VolumeStatus
import app.liftbuddy.rust.VolumeSuggestion
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.ui.components.ChunkyButton
import app.liftbuddy.ui.components.Pill
import app.liftbuddy.ui.components.RoundButton
import app.liftbuddy.ui.components.chunky
import app.liftbuddy.ui.components.outlined
import app.liftbuddy.ui.components.screenBg
import app.liftbuddy.ui.theme.LB
import app.liftbuddy.ui.theme.Numbers

/** "12.25", "10.5", "6". */
private fun fmtSets(v: Float): String = fmtKg(v)

private fun statusLabel(s: VolumeStatus) = when (s) {
    VolumeStatus.LOW -> "below target"
    VolumeStatus.OK -> "in range"
    VolumeStatus.HIGH -> "above target"
}

/**
 * Weekly sets per muscle that your plans add up to, with an Optimize button
 * that balances sets (and weights) and suggests exercises for gaps.
 */
@Composable
fun VolumeScreen(vm: AppViewModel, onBack: () -> Unit) {
    LaunchedEffect(Unit) { vm.refreshPlannedVolume() }
    var showInfo by remember { mutableStateOf(false) }
    val opt = vm.optimization
    val after = opt?.after?.associateBy { it.muscle }
    val rows = opt?.before ?: vm.plannedVolume

    Box(Modifier.fillMaxSize().screenBg(LB.Cream)) {
        LazyColumn(
            Modifier.fillMaxSize().statusBarsPadding().padding(horizontal = 20.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            item {
                Row(Modifier.fillMaxWidth().padding(top = 16.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    RoundButton(Icons.AutoMirrored.Filled.ArrowBack, "Back", onBack, size = 42.dp)
                    Spacer(Modifier.width(10.dp))
                    Text("Muscle volume", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.weight(1f))
                    RoundButton(Icons.Filled.Info, if (showInfo) "Hide how this works" else "How this works", { showInfo = !showInfo }, size = 38.dp)
                }
            }
            if (showInfo) item { InfoCard() }
            if (opt == null) {
                item {
                    val ok = rows.count { it.status == VolumeStatus.OK }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            "$ok of ${rows.size} muscles in range",
                            style = MaterialTheme.typography.titleMedium,
                            modifier = Modifier.weight(1f),
                        )
                        ChunkyButton(
                            if (vm.optimizing) "Thinking…" else "✦ Optimize",
                            onClick = { vm.startOptimize() },
                            enabled = !vm.optimizing && rows.isNotEmpty(),
                            height = 46.dp,
                            fontSize = 16,
                        )
                    }
                }
            } else {
                item { PreviewHeader(opt) }
                if (opt.changes.isNotEmpty()) {
                    item { Text("Set changes", style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(top = 6.dp)) }
                    items(opt.changes, key = { "c:${it.planId}:${it.exerciseId}" }) { ChangeRow(it) }
                }
                if (opt.suggestions.isNotEmpty() || vm.declined.isNotEmpty()) {
                    item { Text("Suggestions", style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(top = 6.dp)) }
                    items(opt.suggestions, key = { "s:${it.id}" }) { s ->
                        SuggestionRow(s, on = s.id !in vm.declined, onToggle = { vm.toggleSuggestion(s.id) })
                    }
                    // Declined suggestions drop out of the preview; keep them visible so you can turn them back on.
                    items(vm.declined.toList(), key = { "d:$it" }) { id ->
                        DeclinedRow(id, onToggle = { vm.toggleSuggestion(id) })
                    }
                }
                item { Text("Weekly sets after", style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(top = 6.dp)) }
            }

            val groups = rows.groupBy { it.group }
            groups.forEach { (group, muscles) ->
                item(key = "g:$group") { Text(group, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 10.dp)) }
                items(muscles, key = { "m:${it.muscle}" }) { v -> VolumeRow(v, after?.get(v.muscle)) }
            }
            val notMeasured = opt?.notMeasured.orEmpty()
            if (notMeasured.isNotEmpty()) {
                item { Text("Not measured by your plans", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(top = 10.dp)) }
                items(notMeasured, key = { "n:$it" }) { name ->
                    Text(name, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.fillMaxWidth().outlined(LB.White.copy(alpha = 0.7f)).padding(12.dp))
                }
            }
            item { Spacer(Modifier.height(if (opt != null) 120.dp else 24.dp)) }
        }

        if (opt != null) {
            Row(
                Modifier.align(Alignment.BottomCenter).fillMaxWidth().navigationBarsPadding().padding(16.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                ChunkyButton("Cancel", onClick = { vm.cancelOptimize() }, color = LB.White, modifier = Modifier.weight(1f))
                ChunkyButton(
                    "Apply",
                    onClick = { vm.applyOptimize() },
                    enabled = opt.changes.isNotEmpty() || opt.suggestions.any { it.exerciseId != null },
                    modifier = Modifier.weight(1.4f),
                )
            }
        }
    }
}

@Composable
private fun InfoCard() {
    Column(Modifier.fillMaxWidth().chunky(LB.White, radius = 16.dp).padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("How this works", style = MaterialTheme.typography.titleMedium)
        Text(
            "Planned sets per week from your plans, your rotation and workouts per week. A set counts 1 for the main muscle and ½ for helpers (fractional counting, Pelland et al. 2024). The extra sets the growth rules add when your reps hold up come on top.",
            style = MaterialTheme.typography.bodyMedium,
        )
        Text(
            "Target: 10–20 sets a week for most muscles, aiming at 12 (lower for upper traps, lower back and abs, which get lots of indirect work). No workout gives one muscle more than about 11 sets: beyond that, extra sets in the same session add little (Remmert, Pelland et al. 2025).",
            style = MaterialTheme.typography.bodyMedium,
        )
        Text(
            "Optimize moves sets where they're needed and adjusts the weight to match: more sets, a little lighter; fewer, a little heavier. Your rep ranges stay the same, since heavy and light ranges grow muscle about equally when sets are taken close to failure.",
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun PreviewHeader(o: VolumeOptimization) {
    val okBefore = o.before.count { it.status == VolumeStatus.OK }
    val okAfter = o.after.count { it.status == VolumeStatus.OK }
    val adds = o.suggestions.count { it.exerciseId != null }
    Column(Modifier.fillMaxWidth().chunky(LB.Lime, radius = 16.dp).padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text("Preview · nothing saved yet", style = MaterialTheme.typography.labelSmall)
        Text("$okBefore → $okAfter of ${o.after.size} muscles in range", style = MaterialTheme.typography.titleLarge)
        Text(
            buildString {
                append("${o.changes.size} set change${if (o.changes.size == 1) "" else "s"}")
                if (adds > 0) append(" · $adds exercise${if (adds == 1) "" else "s"} to add")
            },
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun ChangeRow(c: SetChange) {
    val setsFrom = setsLabel(c.setsFrom.toInt(), c.setsMaxFrom?.toInt())
    val setsTo = setsLabel(c.setsTo.toInt(), c.setsMaxTo?.toInt())
    val weight = if (c.weightTo != c.weightFrom) "${fmtKg(c.weightFrom)} → ${fmtKg(c.weightTo)} kg" else "${fmtKg(c.weightFrom)} kg"
    Column(
        Modifier.fillMaxWidth().outlined(LB.White).padding(12.dp).semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Pill(c.planLetter)
            Spacer(Modifier.width(8.dp))
            Text(c.exerciseName, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
        }
        Text("$setsFrom → $setsTo sets · $weight", style = Numbers.copy(fontSize = 15.sp))
        Text(c.reason, style = MaterialTheme.typography.bodySmall)
    }
}

private fun setsLabel(sets: Int, max: Int?): String = if (max != null && max > sets) "$sets–$max" else "$sets"

@Composable
private fun SuggestionRow(s: VolumeSuggestion, on: Boolean, onToggle: () -> Unit) {
    val actionable = s.exerciseId != null
    val base = Modifier.fillMaxWidth().outlined(if (actionable) LB.White else LB.Butter)
    Row(
        (if (actionable) base.toggleable(value = on, role = Role.Checkbox, onValueChange = { onToggle() }) else base).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (actionable) {
            Checkbox(checked = on, onCheckedChange = null, colors = CheckboxDefaults.colors(checkedColor = LB.Ink, checkmarkColor = LB.White, uncheckedColor = LB.Ink))
            Spacer(Modifier.width(8.dp))
        }
        Column(Modifier.weight(1f)) {
            Text(
                if (actionable) "${s.exerciseName} · plan ${s.planLetter} · ${s.sets} sets" else s.muscle,
                style = MaterialTheme.typography.titleMedium,
            )
            Text(s.reason, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun DeclinedRow(id: String, onToggle: () -> Unit) {
    // id = "add:<exercise>:<plan>"
    val name = id.removePrefix("add:").substringBefore(':').replace('-', ' ').replaceFirstChar { it.uppercase() }
    Row(
        Modifier.fillMaxWidth().outlined(LB.White.copy(alpha = 0.6f)).toggleable(value = false, role = Role.Checkbox, onValueChange = { onToggle() }).padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(checked = false, onCheckedChange = null, colors = CheckboxDefaults.colors(uncheckedColor = LB.Ink))
        Spacer(Modifier.width(8.dp))
        Text("$name (left out)", style = MaterialTheme.typography.bodyMedium)
    }
}

/** One muscle: weekly sets, the target band, and the optimized value if previewing. */
@Composable
private fun VolumeRow(v: PlannedVolume, after: PlannedVolume?) {
    val fill = when (v.status) {
        VolumeStatus.LOW -> LB.Peach
        VolumeStatus.OK -> LB.Lime
        VolumeStatus.HIGH -> LB.Orange
    }
    val desc = buildString {
        append("${v.muscle}: ${fmtSets(v.sets)} sets a week, ${statusLabel(v.status)}, target ${fmtSets(v.min)} to ${fmtSets(v.max)}")
        if (after != null && after.sets != v.sets) append(". After optimizing: ${fmtSets(after.sets)}, ${statusLabel(after.status)}")
    }
    Column(
        Modifier.fillMaxWidth().outlined(LB.White).padding(horizontal = 12.dp, vertical = 10.dp).clearAndSetSemantics { contentDescription = desc },
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(v.muscle, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
            Text("${fmtSets(v.sets)} sets", style = Numbers)
            if (after != null && after.sets != v.sets) {
                Text("  →  ${fmtSets(after.sets)}", style = Numbers, fontWeight = FontWeight.Bold)
            }
        }
        val scale = maxOf(24f, v.sets, after?.sets ?: 0f)
        Canvas(Modifier.fillMaxWidth().height(14.dp)) {
            val r = CornerRadius(size.height / 2)
            fun x(s: Float) = size.width * (s / scale).coerceIn(0f, 1f)
            // track, target band, value, target tick
            drawRoundRect(LB.Grey, Offset.Zero, size, r)
            drawRect(LB.Lime.copy(alpha = 0.35f), Offset(x(v.min), 0f), Size(x(v.max) - x(v.min), size.height))
            drawRoundRect(fill, Offset.Zero, Size(x(v.sets).coerceAtLeast(size.height), size.height), r)
            drawLine(LB.Ink, Offset(x(v.target), 0f), Offset(x(v.target), size.height), strokeWidth = 2.dp.toPx())
            if (after != null && after.sets != v.sets) {
                val ax = x(after.sets)
                drawLine(LB.Ink, Offset(ax, -2.dp.toPx()), Offset(ax, size.height + 2.dp.toPx()), strokeWidth = 3.dp.toPx())
            }
            drawRoundRect(LB.Ink, Offset.Zero, size, r, style = Stroke(1.5.dp.toPx()))
        }
        if (v.maxSession > 11.01f) {
            Text("One workout gives this muscle ${fmtSets(v.maxSession)} sets; past ~11 in a session adds little.", style = MaterialTheme.typography.bodySmall)
        }
    }
}
