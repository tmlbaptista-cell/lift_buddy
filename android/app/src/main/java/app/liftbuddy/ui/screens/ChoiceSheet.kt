package app.liftbuddy.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.liftbuddy.data.fmtKg
import app.liftbuddy.rust.Decision
import app.liftbuddy.rust.DecisionKind
import app.liftbuddy.rust.NoteFlag
import app.liftbuddy.ui.PendingChoice
import app.liftbuddy.ui.components.ChunkyButton
import app.liftbuddy.ui.components.Mood
import app.liftbuddy.ui.components.Pill
import app.liftbuddy.ui.components.Mascot
import app.liftbuddy.ui.components.Caption
import app.liftbuddy.ui.components.IslandBackground
import app.liftbuddy.ui.components.TascaBackground
import app.liftbuddy.ui.components.popIn
import app.liftbuddy.ui.theme.SkinState
import app.liftbuddy.ui.theme.Voice
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.shape.RoundedCornerShape
import app.liftbuddy.ui.components.chunky
import app.liftbuddy.ui.components.outlined
import app.liftbuddy.ui.theme.LB

private data class Option(val kind: DecisionKind, val title: String, val detail: String)

/** "Your legs filed a complaint." Full-screen sheet after a rough exercise. */
@Composable
fun ChoiceSheet(p: PendingChoice, onChoose: (DecisionKind) -> Unit) {
    val rec = p.outcome.recommendation ?: return
    val weight = rec.next.weightKg
    val options = when (val d = rec.decision) {
        is Decision.Deload -> listOf(
            Option(DecisionKind.DELOAD, "Back off to ${fmtKg(d.toKg)} kg", "Then climb back up. ${Voice.coach}'s pick."),
            Option(DecisionKind.RETRY, "Try ${fmtKg(d.fromKg)} kg again", "Bad day? One more shot."),
        )
        else -> listOf(
            Option(DecisionKind.RETRY, "Try ${fmtKg(weight)} kg again", "One rough session doesn't count. ${Voice.coach}'s pick."),
            Option(DecisionKind.DELOAD, "Back off a bit", "If it felt way too heavy."),
        )
    }
    var picked by remember { mutableStateOf(options.first().kind) }
    val offDay = NoteFlag.OFF_DAY in p.outcome.flags

    val drama = SkinState.isDrama
    Box(Modifier.fillMaxSize().background(LB.Pink)) {
        if (drama) IslandBackground(night = true)
        if (SkinState.isTasca) TascaBackground()
        Column(
            Modifier.fillMaxSize().statusBarsPadding().verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Pill(p.exerciseName.uppercase())
            if (drama) {
                Caption(
                    Voice.roughHeadline(p.exerciseName, offDay),
                    Modifier.fillMaxWidth().popIn(p.exerciseName),
                    fontSize = 28.sp,
                    textAlign = TextAlign.Center,
                )
                Mascot(Mood.Tired, size = 110.dp, modifier = Modifier.align(Alignment.CenterHorizontally))
                TextMessage(p.exerciseName, rec.reason)
                Caption(Voice.nextTimePrompt, fontSize = 20.sp, fill = Color.White)
            } else {
                Box(Modifier.fillMaxWidth().chunky(LB.White, radius = 22.dp).padding(16.dp)) {
                    Text(
                        Voice.roughHeadline(p.exerciseName, offDay),
                        style = MaterialTheme.typography.headlineMedium,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                Mascot(Mood.Tired, size = 140.dp, modifier = Modifier.align(Alignment.CenterHorizontally))
                Text(rec.reason, style = MaterialTheme.typography.bodyLarge)
                Text(Voice.nextTimePrompt, style = MaterialTheme.typography.titleMedium)
            }
            Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                options.forEachIndexed { i, o ->
                    val selected = o.kind == picked
                    Row(
                        Modifier.fillMaxWidth()
                            .then(if (selected) Modifier.chunky(LB.White, radius = 16.dp) else Modifier.outlined(LB.White.copy(alpha = 0.6f)))
                            .selectable(selected = selected, role = Role.RadioButton) { picked = o.kind }
                            .padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RadioButton(selected = selected, onClick = null, colors = RadioButtonDefaults.colors(selectedColor = LB.Ink, unselectedColor = LB.Ink))
                        Column(Modifier.weight(1f).padding(start = 8.dp)) {
                            Text(o.title, style = MaterialTheme.typography.titleMedium)
                            Text(o.detail, style = MaterialTheme.typography.bodySmall)
                        }
                        if (i == 0) Pill(Voice.coachPicks, color = LB.Lime)
                    }
                }
            }
            Spacer(Modifier.padding(top = 4.dp))
            ChunkyButton(
                Voice.deloadCta(picked == DecisionKind.DELOAD),
                onClick = { onChoose(picked) },
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}

/** Swole Mates: the coach's reasoning arrives as a late-night text from the exercise. */
@Composable
private fun TextMessage(from: String, body: String) {
    Column(
        Modifier.fillMaxWidth().chunky(LB.White, radius = 26.dp).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(from, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            Text("23:47", style = MaterialTheme.typography.bodySmall)
        }
        Box(
            Modifier
                .background(LB.Grey, RoundedCornerShape(topStart = 16.dp, topEnd = 16.dp, bottomEnd = 16.dp, bottomStart = 4.dp))
                .padding(horizontal = 12.dp, vertical = 8.dp),
        ) {
            Text("$body 🥺", style = MaterialTheme.typography.bodyMedium)
        }
    }
}
