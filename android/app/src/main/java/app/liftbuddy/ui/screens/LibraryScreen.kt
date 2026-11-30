package app.liftbuddy.ui.screens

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.data.label
import app.liftbuddy.data.limitsLabel
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.ui.components.Pill
import app.liftbuddy.ui.components.ChunkyField
import app.liftbuddy.ui.components.RoundButton
import app.liftbuddy.ui.components.ToggleChip
import app.liftbuddy.ui.components.outlined
import app.liftbuddy.ui.theme.LB

fun muscleColor(muscle: String): Color = when (muscle.lowercase()) {
    "back", "lats", "lower back" -> LB.Sky
    "chest" -> LB.Pink
    "legs", "quads", "hamstrings", "glutes", "calves" -> LB.Butter
    "shoulders", "rear delts" -> LB.Lilac
    "arms", "biceps", "triceps", "forearms" -> LB.Lime
    "core" -> LB.Peach
    else -> LB.Grey
}

@Composable
fun LibraryScreen(vm: AppViewModel, onOpen: (String) -> Unit, onAdd: () -> Unit) {
    var query by rememberSaveable { mutableStateOf("") }
    var muscle by rememberSaveable { mutableStateOf("All") }
    val muscles = listOf("All") + vm.exercises.map { it.muscle }.distinct().sorted()
    val shown = vm.exercises.filter {
        (muscle == "All" || it.muscle == muscle) &&
            (query.isBlank() || it.name.contains(query.trim(), ignoreCase = true))
    }

    Column(
        Modifier.fillMaxSize().screenBg(LB.Mint).statusBarsPadding().padding(horizontal = 20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(Modifier.fillMaxWidth().padding(top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("The Moves", style = MaterialTheme.typography.displaySmall, modifier = Modifier.weight(1f))
            RoundButton(Icons.Filled.Add, "Add exercise", onAdd, color = LB.Orange)
        }
        ChunkyField(query, { query = it }, label = "Search", placeholder = "Search ${vm.exercises.size} exercises…")
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            muscles.forEach { m -> ToggleChip(m, m == muscle, onClick = { muscle = m }) }
        }
        LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(shown, key = { it.id }) { e ->
                Row(
                    Modifier.fillMaxWidth().outlined().clickable(role = Role.Button) { onOpen(e.id) }.padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        Modifier.size(42.dp).background(muscleColor(e.muscle), RoundedCornerShape(12.dp)).border(2.5.dp, LB.Ink, RoundedCornerShape(12.dp)),
                        contentAlignment = Alignment.Center,
                    ) { Text(e.name.take(1), fontSize = 18.sp, fontWeight = FontWeight.ExtraBold) }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(e.name, style = MaterialTheme.typography.titleMedium)
                        Text("${e.muscle} · ${e.load.label()} · ${e.limitsLabel()}", style = MaterialTheme.typography.bodySmall, maxLines = 1)
                    }
                    e.calibration?.let { c ->
                        Pill("${c.customRepRange.minReps}–${c.customRepRange.maxReps}", color = c.muscleEnduranceProfile.color(), bold = false)
                        Spacer(Modifier.width(6.dp))
                    }
                    if (e.videoUrl != null) {
                        Box(Modifier.size(30.dp).background(LB.Red, CircleShape).border(2.dp, LB.Ink, CircleShape), contentAlignment = Alignment.Center) {
                            Icon(Icons.Filled.PlayArrow, contentDescription = "Has video", tint = androidx.compose.ui.graphics.Color.White, modifier = Modifier.size(16.dp))
                        }
                    }
                }
            }
        }
    }
}
