package app.liftbuddy.ui.screens

import app.liftbuddy.ui.theme.Voice
import app.liftbuddy.ui.components.screenBg
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.text.input.KeyboardType
import app.liftbuddy.ui.components.ChunkyField
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.data.fmtKg
import app.liftbuddy.rust.DecisionEntry
import app.liftbuddy.rust.DecisionKind
import app.liftbuddy.rust.E1rmPoint
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.ui.components.Pill
import app.liftbuddy.ui.components.ToggleChip
import app.liftbuddy.ui.components.chunky
import app.liftbuddy.ui.components.outlined
import app.liftbuddy.ui.theme.LB
import app.liftbuddy.ui.theme.Numbers

@Composable
fun ProgressScreen(vm: AppViewModel, onVolume: () -> Unit = {}) {
    val withHistory = vm.decisions.map { it.exerciseName }.distinct()
        .mapNotNull { name -> vm.exercises.firstOrNull { it.name == name } }
    val selected = vm.exercises.firstOrNull { it.id == vm.statsExerciseId }

    LazyColumn(
        Modifier.fillMaxSize().screenBg(LB.Cream).statusBarsPadding().padding(horizontal = 20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Column(Modifier.padding(top = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Pill("LAST 8 SESSIONS")
                Text(if (vm.totals.sessions > 0u) "Look at you go." else "Nothing logged yet.", style = MaterialTheme.typography.displaySmall)
            }
        }
        if (withHistory.isNotEmpty()) {
            item {
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    withHistory.forEach { e -> ToggleChip(e.name, e.id == vm.statsExerciseId, onClick = { vm.selectStatsExercise(e.id) }) }
                }
            }
        }
        if (selected != null && vm.e1rm.isNotEmpty()) {
            item { E1rmCard(selected.name, vm.e1rm) }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Stat("${vm.totals.sessions}", "exercises logged", LB.Sky, Modifier.weight(1f))
                Stat("${vm.totals.increases}", "weight ups", LB.Lime, Modifier.weight(1f))
                Stat("${vm.totals.deloads}", "deloads", LB.Pink, Modifier.weight(1f))
            }
        }
        item { SetsPerMuscleCard(vm, onVolume) }
        item { BodyweightCard(vm) }
        if (vm.decisions.isNotEmpty()) {
            item { Text(Voice.decidedTitle, style = MaterialTheme.typography.titleLarge) }
            items(vm.decisions) { DecisionRow(it) }
        }
        item { Spacer(Modifier.height(12.dp)) }
    }
}

@Composable
private fun E1rmCard(name: String, points: List<E1rmPoint>) {
    val first = points.first().e1rmKg
    val last = points.last().e1rmKg
    val change = if (first > 0f) ((last - first) / first * 100f) else 0f
    Column(Modifier.fillMaxWidth().chunky(LB.White, radius = 20.dp).padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("$name · est. 1RM", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            if (points.size > 1) Pill("%+.0f%%".format(change), color = if (change >= 0) LB.Lime else LB.Peach)
        }
        Text("${fmtKg(last)} kg", style = Numbers.copy(fontSize = 32.sp))
        val lo = points.minOf { it.e1rmKg } * 0.95f
        val hi = points.maxOf { it.e1rmKg }
        Canvas(
            Modifier.fillMaxWidth().height(110.dp).semantics {
                contentDescription = "Estimated 1RM over the last ${points.size} sessions, from ${fmtKg(first)} to ${fmtKg(last)} kg"
            },
        ) {
            val n = points.size
            val gap = 8.dp.toPx()
            val w = (size.width - gap * (n - 1)) / n
            points.forEachIndexed { i, p ->
                val frac = if (hi > lo) (p.e1rmKg - lo) / (hi - lo) else 1f
                val h = 16.dp.toPx() + frac * (size.height - 16.dp.toPx())
                val tl = Offset(i * (w + gap), size.height - h)
                val sz = Size(w, h)
                val r = CornerRadius(8.dp.toPx())
                drawRoundRect(if (i == n - 1) LB.Orange else LB.Lime, tl, sz, r)
                drawRoundRect(LB.Ink, tl, sz, r, style = Stroke(2.5.dp.toPx()))
            }
        }
    }
}

@Composable
private fun Stat(value: String, label: String, color: Color, modifier: Modifier) {
    Column(modifier.outlined(color).padding(10.dp)) {
        Text(value, style = Numbers.copy(fontSize = 24.sp))
        Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun DecisionRow(d: DecisionEntry) {
    val (sym, color) = when (d.kind) {
        DecisionKind.INCREASE -> "↑" to LB.Lime
        DecisionKind.HOLD -> "=" to LB.Grey
        DecisionKind.RETRY -> "↻" to LB.Butter
        DecisionKind.DELOAD -> "↓" to LB.Peach
    }
    Row(Modifier.fillMaxWidth().outlined().padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(34.dp).background(color, CircleShape).border(2.5.dp, LB.Ink, CircleShape), contentAlignment = Alignment.Center) {
            Text(sym, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
        }
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f)) {
            Text(d.exerciseName, style = MaterialTheme.typography.titleMedium)
            Text(d.reason, style = MaterialTheme.typography.bodySmall, maxLines = 2)
        }
        Spacer(Modifier.width(8.dp))
        Text(
            if (d.fromKg != d.toKg) "${fmtKg(d.fromKg)}→${fmtKg(d.toKg)}" else "${fmtKg(d.fromKg)} kg",
            style = Numbers.copy(fontSize = 12.sp),
        )
    }
}

// ---------------- sets per muscle ----------------

@Composable
private fun SetsPerMuscleCard(vm: AppViewModel, onVolume: () -> Unit) {
    val weeks = vm.weeklySets
    if (weeks.isEmpty()) return
    var picked by remember { mutableIntStateOf(0) }
    val week = weeks.getOrNull(picked) ?: weeks.first()
    val prev = weeks.getOrNull(picked + 1)
    val max = weeks.flatMap { it.muscles }.maxOfOrNull { it.sets }?.coerceAtLeast(1f) ?: 1f

    Column(Modifier.fillMaxWidth().chunky(LB.White, radius = 20.dp).padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Sets per muscle", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
            Pill("Plan & optimize ✦", color = LB.Lime, onClick = onVolume)
        }
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            weeks.take(4).forEachIndexed { i, _ ->
                val label = when (i) { 0 -> "This week"; 1 -> "Last week"; else -> "$i weeks ago" }
                ToggleChip(label, i == picked, onClick = { picked = i })
            }
        }
        if (week.muscles.isEmpty()) {
            Text("No sets logged this week yet.", style = MaterialTheme.typography.bodyMedium)
        }
        week.muscles.forEach { m ->
            val before = prev?.muscles?.firstOrNull { it.muscle == m.muscle }?.sets ?: 0f
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.semantics(mergeDescendants = true) {},
            ) {
                Text(m.muscle, style = MaterialTheme.typography.labelLarge, modifier = Modifier.width(92.dp))
                Box(Modifier.weight(1f).height(18.dp)) {
                    Box(
                        Modifier.fillMaxWidth(m.sets / max).height(18.dp)
                            .background(muscleColor(m.muscle), RoundedCornerShape(6.dp))
                            .border(2.dp, LB.Ink, RoundedCornerShape(6.dp)),
                    )
                }
                Text(fmtSets(m.sets), style = Numbers.copy(fontSize = 14.sp), modifier = Modifier.width(44.dp).padding(start = 8.dp))
                Text(
                    if (prev != null) "${if (m.sets >= before) "▲" else "▼"}${fmtSets(before)}" else "",
                    style = Numbers.copy(fontSize = 11.sp, color = LB.Muted),
                    modifier = Modifier.width(44.dp),
                )
            }
        }
        Text(
            "Main muscle = 1 set, helpers = ½ (fractional counting, Pelland et al. 2024). Right column: the week before.",
            style = MaterialTheme.typography.bodySmall,
        )
    }
}

private fun fmtSets(x: Float): String =
    if (x % 1f == 0f) x.toInt().toString() else "%.1f".format(x).trimEnd('0').trimEnd('.')

// ---------------- bodyweight ----------------

@Composable
private fun BodyweightCard(vm: AppViewModel) {
    var input by remember { mutableStateOf("") }
    val pts = vm.bodyweights
    Column(Modifier.fillMaxWidth().chunky(LB.White, radius = 20.dp).padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Bodyweight", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
            if (pts.size > 1) {
                val change = pts.last().kg - pts.first().kg
                Pill("%+.1f kg".format(change), color = LB.Grey)
            }
        }
        if (pts.isNotEmpty()) {
            Text("${fmtKg(pts.last().kg)} kg", style = Numbers.copy(fontSize = 32.sp))
        }
        if (pts.size > 1) {
            val lo = pts.minOf { it.kg } - 0.5f
            val hi = pts.maxOf { it.kg } + 0.5f
            Canvas(
                Modifier.fillMaxWidth().height(100.dp).semantics {
                    contentDescription = "Bodyweight over ${pts.size} entries, from ${fmtKg(pts.first().kg)} to ${fmtKg(pts.last().kg)} kg"
                },
            ) {
                val stepX = size.width / (pts.size - 1)
                fun y(kg: Float) = size.height - (kg - lo) / (hi - lo) * size.height
                val path = Path()
                pts.forEachIndexed { i, p -> if (i == 0) path.moveTo(0f, y(p.kg)) else path.lineTo(i * stepX, y(p.kg)) }
                drawPath(path, LB.Ink, style = Stroke(3.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
                pts.forEachIndexed { i, p ->
                    drawCircle(if (i == pts.lastIndex) LB.Orange else LB.Lime, 5.dp.toPx(), Offset(i * stepX, y(p.kg)))
                    drawCircle(LB.Ink, 5.dp.toPx(), Offset(i * stepX, y(p.kg)), style = Stroke(2.dp.toPx()))
                }
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            ChunkyField(input, { input = it.take(6) }, label = "Today (kg)", placeholder = "81.4", keyboard = KeyboardType.Decimal, modifier = Modifier.weight(1f))
            Pill("Save", color = LB.Orange, onClick = { vm.logBodyweight(input); input = "" })
        }
        pts.takeLast(3).reversed().forEach { b ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(b.date, style = Numbers.copy(fontSize = 13.sp, color = LB.Muted), modifier = Modifier.weight(1f))
                Text("${fmtKg(b.kg)} kg", style = Numbers.copy(fontSize = 13.sp))
                IconButton(onClick = { vm.deleteBodyweight(b.date) }) { Icon(Icons.Filled.Delete, "Delete ${b.date}") }
            }
        }
    }
}
