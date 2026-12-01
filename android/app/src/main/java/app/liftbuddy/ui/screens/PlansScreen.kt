package app.liftbuddy.ui.screens

import app.liftbuddy.ui.components.screenBg
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.data.fmtKg
import app.liftbuddy.data.clampKg
import app.liftbuddy.data.increment
import app.liftbuddy.data.limitsLabel
import app.liftbuddy.rust.Exercise
import app.liftbuddy.rust.Focus
import app.liftbuddy.rust.Plan
import app.liftbuddy.rust.PlannedExercise
import app.liftbuddy.rust.Prescription
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.ui.moved
import app.liftbuddy.ui.components.ReorderableColumn
import app.liftbuddy.ui.components.Pill
import app.liftbuddy.ui.components.SectionTitle
import app.liftbuddy.ui.components.ToggleChip
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material.icons.filled.Close
import app.liftbuddy.ui.components.ChunkyButton
import app.liftbuddy.ui.components.ChunkyField
import app.liftbuddy.ui.components.RoundButton
import app.liftbuddy.ui.components.chunky
import app.liftbuddy.ui.components.outlined
import app.liftbuddy.ui.theme.LB
import app.liftbuddy.ui.theme.Numbers

@Composable
fun PlansScreen(vm: AppViewModel, onEdit: (String) -> Unit, onNew: () -> Unit) {
    val names = vm.exercises.associate { it.id to it.name }
    val byId = vm.plans.associateBy { it.id }
    // Mains first, each followed by its alternatives.
    val ordered = vm.plans.filter { it.alternativeFor == null }.flatMap { m ->
        listOf(m) + vm.plans.filter { it.alternativeFor == m.id }
    } + vm.plans.filter { it.alternativeFor != null && byId[it.alternativeFor] == null }

    Column(
        Modifier.fillMaxSize().screenBg(LB.Lilac).statusBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Your plans", style = MaterialTheme.typography.displaySmall, modifier = Modifier.padding(top = 16.dp))

        RotationCard(vm)

        SectionTitle("All plans")
        ordered.forEach { p ->
            val main = p.alternativeFor?.let { byId[it] }
            Row(
                Modifier.fillMaxWidth().padding(start = if (main != null) 24.dp else 0.dp)
                    .chunky(if (main != null) LB.Butter else LB.White, radius = 18.dp)
                    .clickable(role = Role.Button) { onEdit(p.id) }.padding(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    Modifier.size(48.dp).background(LB.Ink, RoundedCornerShape(14.dp)),
                    contentAlignment = Alignment.Center,
                ) { Text(p.letter, color = LB.White, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold) }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(p.name, style = MaterialTheme.typography.titleLarge)
                    if (main != null) Text("Alternative for ${main.letter} · ${main.name}", style = MaterialTheme.typography.labelLarge)
                    Text(
                        p.exercises.joinToString(" · ") { names[it.exerciseId] ?: it.exerciseId }.ifBlank { "No exercises yet" },
                        style = MaterialTheme.typography.bodySmall,
                        maxLines = 2,
                    )
                }
            }
        }
        ChunkyButton("+ NEW PLAN", onClick = onNew, modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp))
    }
}

/** Rotation order (drag), add/remove plans, workouts per week. Saves as you go. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun RotationCard(vm: AppViewModel) {
    val byId = vm.plans.associateBy { it.id }
    val rotation = vm.schedule.rotation.filter { byId.containsKey(it) }
    val perWeek = vm.schedule.perWeek.toInt()
    // Same plan may appear twice (A B A C): key by position-of-kind.
    val rows = rotation.mapIndexed { i, id -> Slot(id, rotation.take(i).count { it == id }) }
    fun save(r: List<String>, pw: Int = perWeek) = vm.saveSchedule(r, pw)

    Column(
        Modifier.fillMaxWidth().chunky(LB.White, radius = 20.dp).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text("Rotation", style = MaterialTheme.typography.titleLarge)
        Text(
            "You do these in order, then start over. Missed a day? Nothing moves: the next plan just waits for you.",
            style = MaterialTheme.typography.bodySmall,
        )
        ReorderableColumn(
            items = rows,
            keyOf = { "${it.id}#${it.nth}" },
            onMove = { from, to -> save(rotation.moved(from, to)) },
            spacing = 6.dp,
        ) { slot, i, dragging, handle ->
            val p = byId[slot.id]
            Row(
                Modifier.fillMaxWidth()
                    .then(if (dragging) Modifier.chunky(LB.Lilac, radius = 14.dp, shadowColor = LB.Orange) else Modifier.outlined(LB.Lilac, radius = 14.dp))
                    .padding(end = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                handle()
                Text("${i + 1}.", style = Numbers, modifier = Modifier.width(28.dp))
                Text("${p?.letter} · ${p?.name}", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                IconButton(onClick = { save(rotation.filterIndexed { j, _ -> j != i }) }) {
                    Icon(Icons.Filled.Close, "Remove ${p?.letter} from rotation")
                }
            }
        }
        val mains = vm.plans.filter { it.alternativeFor == null }
        if (mains.isNotEmpty()) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Add:", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(top = 10.dp))
                mains.forEach { m -> Pill("+ ${m.letter}", onClick = { save(rotation + m.id) }) }
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Workouts per week", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            StepDot("−", "Fewer workouts per week") { if (perWeek > 1) save(rotation, perWeek - 1) }
            Text("$perWeek", style = Numbers.copy(fontSize = 20.sp), modifier = Modifier.padding(horizontal = 12.dp))
            StepDot("+", "More workouts per week") { if (perWeek < 14) save(rotation, perWeek + 1) }
        }
    }
}

private data class Slot(val id: String, val nth: Int)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PlanEditorScreen(vm: AppViewModel, id: String, onDone: () -> Unit) {
    val existing = vm.plans.firstOrNull { it.id == id }
    val nextLetter = ('A'..'Z').firstOrNull { c -> vm.plans.none { it.letter == c.toString() } }?.toString() ?: "?"
    var plan by remember(id) {
        mutableStateOf(existing ?: Plan(id = "", letter = nextLetter, name = "", exercises = emptyList(), alternativeFor = null))
    }
    var picking by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    val byId = vm.exercises.associateBy { it.id }

    fun setEntry(i: Int, pe: PlannedExercise) {
        plan = plan.copy(exercises = plan.exercises.mapIndexed { j, x -> if (j == i) pe else x })
    }
    fun move(from: Int, to: Int) {
        plan = plan.copy(exercises = plan.exercises.moved(from, to))
    }

    Column(Modifier.fillMaxSize().screenBg(LB.Lilac).statusBarsPadding()) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                RoundButton(Icons.AutoMirrored.Filled.ArrowBack, "Back without saving", onDone, size = 42.dp)
                Spacer(Modifier.weight(1f))
                if (existing != null) {
                    RoundButton(Icons.Filled.Delete, "Delete plan", { confirmDelete = true }, color = LB.Pink, size = 42.dp)
                }
            }
            Text(if (existing == null) "New plan" else "Edit plan", style = MaterialTheme.typography.displaySmall)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                ChunkyField(plan.letter, { plan = plan.copy(letter = it.take(2).uppercase()) }, label = "Letter", modifier = Modifier.width(96.dp))
                ChunkyField(plan.name, { plan = plan.copy(name = it.take(24)) }, label = "Name", placeholder = "Pull", modifier = Modifier.weight(1f))
            }

            // Stand-in for another plan (travel / home-gym version)?
            val hasOwnAlternatives = existing != null && vm.plans.any { it.alternativeFor == existing.id }
            val mains = vm.plans.filter { it.alternativeFor == null && it.id != plan.id }
            if (!hasOwnAlternatives && mains.isNotEmpty()) {
                SectionTitle("Alternative for")
                Text(
                    "For days without your usual gym. Doing it counts as that plan's turn in the rotation.",
                    style = MaterialTheme.typography.bodySmall,
                )
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    ToggleChip("No, a regular plan", plan.alternativeFor == null, onClick = { plan = plan.copy(alternativeFor = null) })
                    mains.forEach { m ->
                        ToggleChip("${m.letter} · ${m.name}", plan.alternativeFor == m.id, onClick = { plan = plan.copy(alternativeFor = m.id) })
                    }
                }
            }

            if (plan.exercises.size > 1) {
                Text("Drag ≡ to change the order.", style = MaterialTheme.typography.bodySmall)
            }
            // Same exercise twice in a plan is allowed, so key by position + id.
            ReorderableColumn(
                items = plan.exercises.mapIndexed { i, pe -> Keyed(pe, plan.exercises.take(i).count { it.exerciseId == pe.exerciseId }) },
                keyOf = { "${it.pe.exerciseId}#${it.nth}" },
                onMove = ::move,
                spacing = 12.dp,
            ) { keyed, i, dragging, handle ->
                val pe = keyed.pe
                val ex = byId[pe.exerciseId]
                val p = pe.prescription
                Column(
                    Modifier.fillMaxWidth()
                        .then(if (dragging) Modifier.chunky(LB.White, radius = 18.dp, shadowColor = LB.Orange) else Modifier.outlined(radius = 18.dp))
                        .padding(start = 4.dp, end = 12.dp, top = 8.dp, bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        handle()
                        Text("${i + 1}. ${ex?.name ?: pe.exerciseId}", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        IconButton(onClick = { plan = plan.copy(exercises = plan.exercises.filterIndexed { j, _ -> j != i }) }) {
                            Icon(Icons.Filled.Delete, "Remove ${ex?.name ?: "exercise"}")
                        }
                    }
                    Column(Modifier.padding(start = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (ex?.myoEligible == true) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                Text("Technique", style = MaterialTheme.typography.labelLarge)
                                ToggleChip("Straight sets", p.myo == null, onClick = {
                                    if (p.myo != null) vm.convertTechnique(ex.id, p, false) { np -> setEntry(i, pe.copy(prescription = np)) }
                                })
                                ToggleChip("Myo-reps", p.myo != null, onClick = {
                                    if (p.myo == null) vm.convertTechnique(ex.id, p, true) { np ->
                                        setEntry(i, pe.copy(prescription = np, restSeconds = maxOf(pe.restSeconds?.toInt() ?: 90, 90).toUShort()))
                                    }
                                })
                            }
                        }
                        val myo = p.myo
                        if (myo != null) {
                            Text(
                                "Each cluster: 1 activation set (${p.repMin}–${p.repMax} reps, ~1 rep left), then up to ${myo.miniMax} mini-sets of ${myo.miniReps} with 3–5 breaths between. Counts as ≈${"%.1f".format(1 + 0.5 * myo.miniMax.toInt())} sets.",
                                style = MaterialTheme.typography.bodySmall,
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Stepper("Clusters", p.sets.toString(), Modifier.weight(1f),
                                    { if (p.sets > 1u) setEntry(i, pe.copy(prescription = p.copy(sets = (p.sets - 1u).toUByte(), setsMax = null))) },
                                    { if (p.sets < 5u) setEntry(i, pe.copy(prescription = p.copy(sets = (p.sets + 1u).toUByte(), setsMax = null))) })
                                Stepper("Mini-sets", myo.miniMax.toString(), Modifier.weight(1f),
                                    { if (myo.miniMax > 1u) setEntry(i, pe.copy(prescription = p.copy(myo = myo.copy(miniMax = (myo.miniMax - 1u).toUByte())))) },
                                    { if (myo.miniMax < 8u) setEntry(i, pe.copy(prescription = p.copy(myo = myo.copy(miniMax = (myo.miniMax + 1u).toUByte())))) })
                            }
                            Stepper("Reps per mini-set", myo.miniReps.toString(), Modifier.fillMaxWidth(),
                                { if (myo.miniReps > 1u) setEntry(i, pe.copy(prescription = p.copy(myo = myo.copy(miniReps = (myo.miniReps - 1u).toUByte())))) },
                                { if (myo.miniReps < 10u) setEntry(i, pe.copy(prescription = p.copy(myo = myo.copy(miniReps = (myo.miniReps + 1u).toUByte())))) })
                        }
                        // Sets: a range for growth (reps → sets → weight), or fixed.
                        val maxSets = p.setsMax?.takeIf { it > p.sets } ?: p.sets
                        fun withSets(min: UByte, max: UByte) = pe.copy(
                            prescription = p.copy(sets = min, setsMax = if (max > min) max else null),
                        )
                        if (myo == null) Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Stepper("Min sets", p.sets.toString(), Modifier.weight(1f),
                                { if (p.sets > 1u) setEntry(i, withSets((p.sets - 1u).toUByte(), maxSets)) },
                                { if (p.sets < 10u) setEntry(i, withSets((p.sets + 1u).toUByte(), maxOf(maxSets, (p.sets + 1u).toUByte()))) })
                            Stepper("Max sets", maxSets.toString(), Modifier.weight(1f),
                                { if (maxSets > p.sets) setEntry(i, withSets(p.sets, (maxSets - 1u).toUByte())) },
                                { if (maxSets < 10u) setEntry(i, withSets(p.sets, (maxSets + 1u).toUByte())) })
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Stepper(if (myo != null) "Activation min" else "Min reps", p.repMin.toString(), Modifier.weight(1f),
                                { if (p.repMin > 1u) setEntry(i, pe.copy(prescription = p.copy(repMin = (p.repMin - 1u).toUByte()))) },
                                { if (p.repMin < p.repMax) setEntry(i, pe.copy(prescription = p.copy(repMin = (p.repMin + 1u).toUByte()))) })
                            Stepper(if (myo != null) "Activation max" else "Max reps", p.repMax.toString(), Modifier.weight(1f),
                                { if (p.repMax > p.repMin) setEntry(i, pe.copy(prescription = p.copy(repMax = (p.repMax - 1u).toUByte()))) },
                                { if (p.repMax < 30u) setEntry(i, pe.copy(prescription = p.copy(repMax = (p.repMax + 1u).toUByte()))) })
                        }
                        val inc = ex?.increment() ?: 2.5f
                        val clamp = { kg: Float -> ex?.clampKg(kg) ?: maxOf(0f, kg) }
                        Stepper("Starting kg", fmtKg(p.weightKg), Modifier.fillMaxWidth(),
                            { setEntry(i, pe.copy(prescription = p.copy(weightKg = clamp(p.weightKg - inc)))) },
                            { setEntry(i, pe.copy(prescription = p.copy(weightKg = clamp(p.weightKg + inc)))) })
                        ex?.let { Text(it.limitsLabel(), style = MaterialTheme.typography.bodySmall) }
                    }
                }
            }
            Box(
                Modifier.fillMaxWidth().heightIn(min = 48.dp).border(2.dp, LB.Ink, RoundedCornerShape(14.dp)).clickable(role = Role.Button) { picking = true },
                contentAlignment = Alignment.Center,
            ) { Text("+ Add exercise", fontWeight = FontWeight.SemiBold) }
        }
        ChunkyButton(
            "SAVE PLAN",
            enabled = plan.letter.isNotBlank() && plan.name.isNotBlank(),
            onClick = { vm.savePlan(plan.copy(name = plan.name.trim()), then = onDone) },
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp),
        )
    }

    if (picking) {
        ExercisePicker(vm.exercises, onDismiss = { picking = false }) { ex ->
            picking = false
            // Calibrated rep range (own test or same-muscle profile) when there is one.
            vm.startingPrescription(ex.id, if (ex.focus == Focus.STRENGTH) 3 else 2) { start ->
                val p = start.copy(weightKg = ex.clampKg(start.weightKg.takeIf { it > 0f } ?: 20f))
                plan = plan.copy(exercises = plan.exercises + PlannedExercise(exerciseId = ex.id, prescription = p, restSeconds = 120u))
            }
        }
    }
    if (confirmDelete && existing != null) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text("Delete plan ${existing.letter}?") },
            text = { Text("Your logged history stays. Only the plan goes.") },
            confirmButton = { TextButton(onClick = { confirmDelete = false; vm.deletePlan(existing.id, then = onDone) }) { Text("Delete") } },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Keep") } },
        )
    }
}

@Composable
private fun Stepper(label: String, value: String, modifier: Modifier, onMinus: () -> Unit, onPlus: () -> Unit) {
    Row(
        modifier.background(LB.InputFill, RoundedCornerShape(12.dp)).border(2.dp, LB.Ink, RoundedCornerShape(12.dp)).padding(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        StepDot("−", "$label down", onMinus)
        Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(value, style = Numbers)
            Text(label, fontSize = 10.sp, color = LB.Muted)
        }
        StepDot("+", "$label up", onPlus)
    }
}

@Composable
internal fun StepDot(text: String, description: String, onClick: () -> Unit) {
    Box(
        Modifier.size(36.dp).background(LB.White, CircleShape).border(2.dp, LB.Ink, CircleShape)
            .clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = description },
        contentAlignment = Alignment.Center,
    ) { Text(text, fontWeight = FontWeight.ExtraBold, fontSize = 18.sp) }
}

@Composable
private fun ExercisePicker(all: List<Exercise>, onDismiss: () -> Unit, onPick: (Exercise) -> Unit) {
    var q by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Add exercise") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ChunkyField(q, { q = it }, label = "Search")
                LazyColumn(Modifier.heightIn(max = 360.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(all.filter { q.isBlank() || it.name.contains(q.trim(), ignoreCase = true) }, key = { it.id }) { e ->
                        Row(
                            Modifier.fillMaxWidth().outlined(muscleColor(e.muscle), radius = 12.dp, border = 2.dp)
                                .clickable(role = Role.Button) { onPick(e) }.padding(10.dp),
                        ) { Text("${e.name} · ${e.muscle}", fontWeight = FontWeight.SemiBold) }
                    }
                }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = onDismiss) { Text("Close") } },
    )
}

/** A plan row plus which copy of that exercise it is, for a stable drag key. */
private data class Keyed(val pe: PlannedExercise, val nth: Int)
