package app.liftbuddy.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import app.liftbuddy.rust.CoachMode
import app.liftbuddy.rust.CoachSuggestion
import app.liftbuddy.rust.SuggestionKind
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.ui.components.ChunkyButton
import app.liftbuddy.ui.components.ChunkyField
import app.liftbuddy.ui.components.Pill
import app.liftbuddy.ui.components.ToggleChip
import app.liftbuddy.ui.components.chunky
import app.liftbuddy.ui.components.outlined
import app.liftbuddy.ui.theme.LB

private fun CoachMode.title() = when (this) {
    CoachMode.MID_SESSION -> "Today's workout"
    CoachMode.NEXT_SESSION -> "Next session"
    CoachMode.PLAN -> "My plan"
    CoachMode.AFTER_WORKOUT -> "Workout review"
}

private fun SuggestionKind.badge() = when (this) {
    SuggestionKind.TODAY -> "today"
    SuggestionKind.NEXT_SESSION -> "next time"
    SuggestionKind.PLAN_UPDATE -> "plan"
    SuggestionKind.PLAN_ADD -> "plan · add"
    SuggestionKind.PLAN_REMOVE -> "plan · remove"
    SuggestionKind.PLAN_SWAP -> "plan · swap"
}

/**
 * Ask the AI coach, read its answer, apply what you like. Nothing changes until you
 * tap Apply on a suggestion.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CoachSheet(vm: AppViewModel, onSettings: () -> Unit) {
    val c = vm.coach ?: return
    var question by remember(c.mode) { mutableStateOf("") }
    val inWorkout = vm.workout != null
    val quick = when (c.mode) {
        CoachMode.MID_SESSION -> listOf("I'm tired today", "Only 20 min left", "Something hurts", "Felt too easy")
        CoachMode.NEXT_SESSION -> listOf("I've stalled", "Recovering badly", "Push me harder")
        CoachMode.PLAN -> listOf("Is my volume right?", "Shorter sessions", "Bring up my weak points")
        CoachMode.AFTER_WORKOUT -> listOf("Was that enough?", "Why did I stall?", "How do I beat this next time?")
    }

    Dialog(onDismissRequest = vm::closeCoach, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Column(
            Modifier.fillMaxWidth().padding(14.dp).heightIn(max = 680.dp).chunky(LB.White, radius = 22.dp)
                .verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("✦ Coach", style = MaterialTheme.typography.headlineSmall, modifier = Modifier.weight(1f))
                Pill("Close", color = LB.White, bold = false, onClick = vm::closeCoach)
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                CoachMode.entries.filter {
                    when (it) {
                        CoachMode.MID_SESSION -> inWorkout
                        CoachMode.AFTER_WORKOUT -> vm.reviewWorkout != null
                        else -> true
                    }
                }.forEach { m ->
                    ToggleChip(m.title(), c.mode == m, onClick = { if (c.mode != m) vm.openCoach(m) })
                }
            }

            val ai = vm.ai
            if (ai?.ready != true) {
                Text("Pick an AI (Gemini, Claude, ChatGPT or your own server) and add its key in Settings to use the coach.", style = MaterialTheme.typography.bodyLarge)
                ChunkyButton("OPEN SETTINGS", onClick = { vm.closeCoach(); onSettings() }, modifier = Modifier.fillMaxWidth())
                return@Column
            }

            ChunkyField(question, { question = it.take(300) }, label = "Ask something (optional)", placeholder = "e.g. my left knee feels off")
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                quick.forEach { q -> Pill(q, color = LB.Butter, bold = false, onClick = { question = q }) }
            }
            ChunkyButton(
                if (c.reply == null) "ASK ${(ai?.providerName ?: "AI").uppercase()}" else "ASK AGAIN",
                enabled = !c.loading,
                onClick = { vm.askCoach(question) },
                modifier = Modifier.fillMaxWidth(),
            )

            when {
                c.loading -> Row(verticalAlignment = Alignment.CenterVertically) {
                    CircularProgressIndicator(Modifier.size(22.dp), color = LB.Ink, strokeWidth = 3.dp)
                    Spacer(Modifier.width(10.dp))
                    Text("Reading your logs…", style = MaterialTheme.typography.bodyMedium)
                }
                c.error != null -> Column(
                    Modifier.fillMaxWidth().chunky(LB.Pink).padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(c.error, style = MaterialTheme.typography.bodyMedium)
                    Pill("Test & fix in Settings", color = LB.White, onClick = { vm.closeCoach(); onSettings() })
                }
                c.reply != null -> {
                    Text(c.reply.summary, style = MaterialTheme.typography.titleMedium)
                    if (c.reply.suggestions.isEmpty()) {
                        Text("No changes needed. Keep going as planned.", style = MaterialTheme.typography.bodyMedium)
                    }
                    c.reply.suggestions.forEach { s -> SuggestionCard(s, applied = s.label in c.applied, onApply = { vm.applySuggestion(s) }) }
                    if (c.reply.dropped > 0u) {
                        Text("${c.reply.dropped} suggestion(s) skipped: they named exercises or plans you don't have.", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            RecentAdvice(vm.coachLog.filterNot { e -> c.reply?.suggestions?.any { it.label == e.label } == true })
        }
    }
}

@Composable
private fun SuggestionCard(s: CoachSuggestion, applied: Boolean, onApply: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().outlined(radius = 16.dp).padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(s.label, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            Pill(s.kind.badge(), bold = false)
        }
        Text(s.reason, style = MaterialTheme.typography.bodyMedium)
        ChunkyButton(
            if (applied) "APPLIED ✓" else "APPLY",
            enabled = !applied,
            color = if (applied) LB.Lime else LB.Orange,
            fontSize = 15,
            onClick = onApply,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

/** What the coach suggested before and whether you took it. It sees this too. */
@Composable
private fun RecentAdvice(log: List<app.liftbuddy.rust.CoachLogEntry>) {
    if (log.isEmpty()) return
    var open by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Pill(if (open) "Recent advice ▾" else "Recent advice (${minOf(log.size, 8)}) ▸", color = LB.White, bold = false, onClick = { open = !open })
        if (open) {
            log.take(8).forEach { e ->
                Row(verticalAlignment = Alignment.Top) {
                    Text(if (e.applied) "✓" else "–", style = MaterialTheme.typography.titleMedium, modifier = Modifier.width(22.dp))
                    Column(Modifier.weight(1f)) {
                        Text(e.label, style = MaterialTheme.typography.bodyMedium)
                        Text("${e.date} · ${if (e.applied) "applied" else "not applied"}", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}
