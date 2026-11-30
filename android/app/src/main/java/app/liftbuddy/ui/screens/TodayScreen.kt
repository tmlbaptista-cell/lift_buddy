package app.liftbuddy.ui.screens

import app.liftbuddy.ui.theme.Voice
import app.liftbuddy.ui.theme.SkinState
import app.liftbuddy.ui.components.Mascot
import app.liftbuddy.ui.components.screenBg
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.data.fmtKg
import app.liftbuddy.data.setsReps
import app.liftbuddy.rust.DecisionKind
import app.liftbuddy.rust.Plan
import app.liftbuddy.rust.QueueItem
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.ui.components.RoundButton
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.Icons
import app.liftbuddy.rust.CoachMode
import app.liftbuddy.ui.components.Bubble
import app.liftbuddy.ui.components.ChunkyButton
import app.liftbuddy.ui.components.Mood
import app.liftbuddy.ui.components.Pill
import app.liftbuddy.ui.components.ReorderableColumn
import app.liftbuddy.ui.components.ToggleChip
import app.liftbuddy.ui.components.Plato
import app.liftbuddy.ui.components.chunky
import app.liftbuddy.ui.components.outlined
import app.liftbuddy.ui.theme.LB
import app.liftbuddy.ui.theme.Numbers
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
fun TodayScreen(vm: AppViewModel, onStart: () -> Unit, onSettings: () -> Unit) {
    val plan = vm.plans.firstOrNull { it.id == vm.selectedPlanId }
    Column(
        Modifier.fillMaxSize().screenBg(LB.Sky).statusBarsPadding().padding(horizontal = 20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(Modifier.fillMaxWidth().padding(top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            Pill(LocalDate.now().format(DateTimeFormatter.ofPattern("EEE d MMM", Locale.getDefault())).uppercase())
            Spacer(Modifier.weight(1f))
            Pill("✦ Coach", color = LB.Butter, onClick = { vm.openCoach(CoachMode.NEXT_SESSION) })
            Spacer(Modifier.width(8.dp))
            RoundButton(Icons.Filled.Settings, "Settings", onSettings, size = 40.dp)
        }

        val o = vm.outlook
        if (o != null) WeekDots(o.weekDone.toInt(), o.perWeek.toInt())

        vm.justFinished?.let { n ->
            Box(
                Modifier.fillMaxWidth().chunky(LB.Lime).clickable { vm.dismissFinished() }.padding(14.dp),
            ) {
                Text(Voice.workoutDone(n), style = MaterialTheme.typography.titleMedium)
            }
        }

        Row(verticalAlignment = Alignment.Bottom) {
            Mascot(Mood.Happy, size = 100.dp)
            Bubble(platoLine(plan, vm), Modifier.weight(1f).padding(start = 6.dp, bottom = 30.dp))
        }

        if (vm.plans.isEmpty()) {
            Text("No plans yet. Make one in the Plans tab.", style = MaterialTheme.typography.titleMedium)
            return@Column
        }

        // Main plans as tabs, rotation order first; the next one is marked.
        val mains = vm.plans.filter { it.alternativeFor == null }
        val rot = vm.schedule.rotation
        val tabs = mains.sortedBy { p -> rot.indexOf(p.id).let { if (it < 0) Int.MAX_VALUE else it } }
        val shownMain = plan?.alternativeFor ?: plan?.id
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            tabs.forEach { p -> PlanTab(p, p.id == shownMain, isNext = p.id == o?.nextPlanId) { vm.selectPlan(p.id) } }
        }

        // Regular vs alternative versions of the chosen plan.
        val versions = vm.plans.filter { it.alternativeFor == shownMain }
        if (shownMain != null && versions.isNotEmpty()) {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Version:", style = MaterialTheme.typography.labelLarge)
                ToggleChip("Regular", vm.selectedPlanId == shownMain, onClick = { vm.selectPlan(shownMain) })
                versions.forEach { v -> ToggleChip(v.name, vm.selectedPlanId == v.id, onClick = { vm.selectPlan(v.id) }) }
            }
        }

        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            ReorderableColumn(
                items = vm.queue,
                keyOf = { it.exercise.id },
                onMove = vm::moveQueue,
            ) { item, _, dragging, handle -> QueueCard(item, dragging, handle) }
        }

        RotationStrip(vm)

        ChunkyButton(
            "LET'S GOOO",
            onClick = onStart,
            enabled = vm.queue.isNotEmpty(),
            fontSize = 22,
            modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp),
        )
    }
}

/** "This week ●●○○ 2/4" */
@Composable
private fun WeekDots(done: Int, target: Int) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.semantics(mergeDescendants = true) {}) {
        Text("This week", style = MaterialTheme.typography.labelLarge)
        Spacer(Modifier.width(8.dp))
        repeat(maxOf(target, done)) { i ->
            Box(
                Modifier.padding(end = 4.dp).size(14.dp)
                    .background(if (i < done) LB.Orange else LB.White, CircleShape)
                    .border(2.dp, LB.Ink, CircleShape),
            )
        }
        Spacer(Modifier.width(6.dp))
        Text(if (done >= target) "$done/$target · goal hit!" else "$done/$target", style = MaterialTheme.typography.labelLarge)
    }
}

/** "Then C → D → A" plus skip / undo. */
@Composable
private fun RotationStrip(vm: AppViewModel) {
    val o = vm.outlook ?: return
    val name = { id: String -> vm.plans.firstOrNull { it.id == id }?.letter ?: "?" }
    val skipped = o.skippedToday
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(
            if (o.after.isNotEmpty()) "Then ${o.after.joinToString(" → ") { name(it) }}" else "",
            style = MaterialTheme.typography.bodySmall,
            modifier = Modifier.weight(1f),
        )
        when {
            skipped != null -> Pill("Skipped ${name(skipped.planId)} · undo", onClick = { vm.undoSkip(skipped.id) })
            o.nextPlanId != null && o.after.isNotEmpty() ->
                Pill("Skip ${name(o.nextPlanId!!)}", onClick = vm::skipNext)
        }
    }
}

private fun platoLine(plan: Plan?, vm: AppViewModel): String {
    val name = plan?.name?.lowercase().orEmpty()
    val o = vm.outlook
    if (SkinState.isDrama || SkinState.isTasca) return when {
        plan == null -> Voice.noPlan()
        o != null && o.doneToday > 0u && plan.id == o.nextPlanId -> Voice.doneToday(plan.letter)
        plan.alternativeFor != null -> Voice.alternative(plan.name)
        else -> Voice.tonight(plan.letter, plan.name)
    }
    return when {
        plan == null -> Voice.noPlan()
        o != null && o.doneToday > 0u && plan.id == o.nextPlanId -> "Done for today! Up next: ${plan.letter}. Or go again, I won't stop you."
        plan.alternativeFor != null -> "${plan.name} version today. Making do, like a champ."
        "push" in name -> "Today we push heavy things away from us."
        "pull" in name -> "Today we pull heavy things toward us."
        "leg" in name -> "Leg day. Stairs are tomorrow's problem."
        "arm" in name -> "Arm day. Sleeves will be tested."
        "upper" in name -> "Upper body. Arms, shoulders, the works."
        else -> "Plan ${plan.letter}: ${plan.name}. Let's lift."
    }
}

@Composable
private fun PlanTab(p: Plan, selected: Boolean, isNext: Boolean, onClick: () -> Unit) {
    Column(
        Modifier
            .width(64.dp)
            .height(66.dp)
            .chunky(if (selected) LB.Ink else LB.White, radius = 16.dp, border = 2.5.dp, shadow = 4.dp, shadowColor = if (selected) LB.Blue else LB.Ink)
            .clickable(role = Role.Tab, onClick = onClick)
            .semantics { this.selected = selected },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        val c = if (selected) LB.White else LB.Ink
        Text(p.letter, color = c, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
        Text(if (isNext) "NEXT" else p.name, color = if (isNext && !selected) LB.OrangeDeep else c, fontSize = 11.sp, fontWeight = if (isNext) FontWeight.ExtraBold else FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun QueueCard(item: QueueItem, dragging: Boolean = false, handle: (@Composable () -> Unit)? = null) {
    val t = item.target
    Row(
        Modifier.fillMaxWidth()
            .then(if (dragging) Modifier.chunky(LB.White, radius = 16.dp, shadowColor = LB.Orange) else Modifier.outlined())
            .padding(start = if (handle != null) 0.dp else 12.dp, end = 12.dp, top = 6.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        handle?.invoke()
        Column(Modifier.weight(1f)) {
            Text(item.exercise.name, style = MaterialTheme.typography.titleMedium)
            Text(
                "${item.exercise.tags.firstOrNull() ?: item.exercise.muscle} · ${t.setsReps()} · ${fmtKg(t.weightKg)} kg",
                style = Numbers.copy(fontSize = 12.sp, color = LB.Muted),
            )
        }
        DecisionChip(item.chip)
    }
}

@Composable
fun DecisionChip(kind: DecisionKind?) {
    val (label, color) = when (kind) {
        DecisionKind.INCREASE -> "↑ up" to LB.Lime
        DecisionKind.HOLD -> "= hold" to LB.Grey
        DecisionKind.RETRY -> "↻ retry" to LB.Butter
        DecisionKind.DELOAD -> "↓ deload" to LB.Peach
        null -> "new" to LB.White
    }
    Box(
        Modifier.background(color, RoundedCornerShape(999.dp)).border(2.dp, LB.Ink, RoundedCornerShape(999.dp)).padding(horizontal = 10.dp, vertical = 4.dp),
    ) { Text(label, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold) }
}
