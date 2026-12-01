package app.liftbuddy.ui.screens

import app.liftbuddy.ui.components.popIn
import app.liftbuddy.ui.components.Sticker
import app.liftbuddy.ui.components.Caption
import app.liftbuddy.ui.components.RecBadge
import app.liftbuddy.ui.theme.Voice
import app.liftbuddy.ui.theme.SkinState
import app.liftbuddy.ui.components.screenBg
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import app.liftbuddy.ui.components.ToggleChip
import app.liftbuddy.rust.CoachMode
import app.liftbuddy.data.clampKg
import app.liftbuddy.data.increment
import app.liftbuddy.rust.Exercise
import app.liftbuddy.ui.components.Wheel
import androidx.compose.ui.window.Dialog
import app.liftbuddy.rust.QueueItem
import app.liftbuddy.ui.DoneExercise
import app.liftbuddy.ui.Draft
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.liftbuddy.data.fmtKg
import app.liftbuddy.data.label
import app.liftbuddy.data.setsReps
import app.liftbuddy.rust.AdviceKind
import app.liftbuddy.rust.MyoAdvice
import app.liftbuddy.rust.MyoStep
import app.liftbuddy.rust.SetAdvice
import app.liftbuddy.ui.AppViewModel
import app.liftbuddy.ui.SetRow
import app.liftbuddy.ui.ActiveWorkout
import app.liftbuddy.ui.components.ChunkyButton
import app.liftbuddy.ui.components.ChunkyField
import app.liftbuddy.ui.components.Pill
import app.liftbuddy.ui.components.RoundButton
import app.liftbuddy.ui.components.chunky
import app.liftbuddy.ui.components.outlined
import app.liftbuddy.ui.theme.LB
import app.liftbuddy.ui.theme.Numbers
import kotlinx.coroutines.delay

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WorkoutScreen(vm: AppViewModel, onExit: () -> Unit, onHowTo: (String) -> Unit) {
    val w = vm.workout
    var confirmEnd by remember { mutableStateOf(false) }

    // Workout finished (or never started): back to Today.
    LaunchedEffect(w == null) { if (w == null) onExit() }
    if (w == null) return

    BackHandler { confirmEnd = true }

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().screenBg(LB.Butter).statusBarsPadding().imePadding()) {
            Header(w, onBack = { confirmEnd = true }, onCoach = { vm.openCoach(CoachMode.MID_SESSION) })
            if (SkinState.isDrama) RecBadge(Modifier.padding(start = 20.dp, bottom = 8.dp))

            // One page: every exercise is a card. Tap to open; the open one has the set log.
            Column(
                Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                w.order.forEach { id ->
                    val done = w.done.firstOrNull { it.item.exercise.id == id }
                    val pending = w.upNext.firstOrNull { it.exercise.id == id }
                    when {
                        done != null -> DoneCard(done)
                        id == w.current.exercise.id -> OpenCard(w, vm, onHowTo)
                        pending != null -> ClosedCard(pending, w.drafts[id], onOpen = { vm.openExercise(id) })
                    }
                }
                Spacer(Modifier.height(8.dp))
            }

            w.restEndsAt?.let {
                Box(Modifier.padding(horizontal = 20.dp).padding(top = 8.dp)) { RestCard(it, onAdjust = vm::adjustRest, onStop = vm::stopRest) }
            }
            ChunkyButton(
                text = if (w.upNext.isEmpty()) "SAVE & FINISH WORKOUT" else "SAVE ${w.current.exercise.name.uppercase()} ✓",
                onClick = vm::finishExercise,
                fontSize = 17,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp),
            )
        }

        vm.pendingChoice?.let { ChoiceSheet(it, onChoose = vm::choose) }
    }

    if (confirmEnd) {
        AlertDialog(
            onDismissRequest = { confirmEnd = false },
            title = { Text("End workout?") },
            text = { Text("Exercises with a tick are saved. Sets on exercises you haven't saved are dropped.") },
            confirmButton = { TextButton(onClick = { confirmEnd = false; vm.endWorkout() }) { Text("End it") } },
            dismissButton = { TextButton(onClick = { confirmEnd = false }) { Text("Keep lifting") } },
        )
    }
}

/** Card title row shared by every state: name, today's target, open/closed arrow. */
@Composable
private fun CardTitle(name: String, sub: String, open: Boolean, onClick: () -> Unit, trailing: @Composable () -> Unit = {}) {
    Row(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = 14.dp, vertical = 12.dp)
            .semantics(mergeDescendants = true) { contentDescription = "$name, $sub, ${if (open) "open, tap to collapse" else "tap to open"}" },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.titleLarge)
            Text(sub, style = Numbers.copy(fontSize = 13.sp, color = LB.Muted))
        }
        trailing()
        Spacer(Modifier.width(8.dp))
        Text(if (open) "▾" else "▸", fontSize = 22.sp, fontWeight = FontWeight.ExtraBold)
    }
}

/** Not started (or started and collapsed): one line, tap to log it. */
@Composable
private fun ClosedCard(q: QueueItem, draft: Draft?, onOpen: () -> Unit) {
    val ticked = draft?.rows?.count { it.done } ?: 0
    Column(Modifier.fillMaxWidth().outlined(radius = 16.dp)) {
        CardTitle(
            q.exercise.name,
            "${(draft?.item ?: q).target.setsReps()} · ${fmtKg(draft?.targetKg ?: q.target.weightKg)} kg",
            open = false,
            onClick = onOpen,
        ) { if (ticked > 0) Pill("$ticked ✓ not saved", color = LB.Butter, bold = false) }
    }
}

/** Saved: tick, what you did and what happens next time. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DoneCard(d: DoneExercise) {
    Column(
        Modifier.fillMaxWidth().chunky(LB.Mint, radius = 16.dp, shadow = 3.dp).padding(horizontal = 14.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("✓ ", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = if (SkinState.isDark) app.liftbuddy.ui.components.TascaGold else LB.Green)
            Text(d.item.exercise.name, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            DecisionChip(d.kind)
        }
        Text(
            d.sets.joinToString("  ") { s ->
                "${fmtKg(s.weightKg)}×${s.reps}" + if (s.miniReps.isNotEmpty()) "+" + s.miniReps.joinToString("/") else ""
            },
            style = Numbers.copy(fontSize = 13.sp),
        )
    }
}

/** The exercise you're logging: everything the old full page had, inside the card. */
@OptIn(ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)
@Composable
private fun OpenCard(w: ActiveWorkout, vm: AppViewModel, onHowTo: (String) -> Unit) {
    val ex = w.current.exercise
    val bring = remember { BringIntoViewRequester() }
    // Scroll the card into view when it opens.
    LaunchedEffect(ex.id, w.expanded) { if (w.expanded) bring.bringIntoView() }
    Column(
        Modifier.fillMaxWidth().bringIntoViewRequester(bring)
            .chunky(LB.White, radius = 18.dp, shadowColor = LB.Orange),
    ) {
        CardTitle(ex.name, "${w.current.target.setsReps()} · ${fmtKg(w.targetKg)} kg", open = w.expanded, onClick = { vm.openExercise(ex.id) }) {
            val ticked = w.rows.count { it.done }
            if (!w.expanded && ticked > 0) Pill("$ticked ✓ not saved", color = LB.Butter, bold = false)
            else if (w.expanded) Pill("?", bold = false, onClick = { onHowTo(ex.id) })
        }
        if (w.expanded) {
            var noteOpen by remember(ex.id) { mutableStateOf(w.note.isNotEmpty()) }
            Column(
                Modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, bottom = 14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                TargetLine(w, onBump = vm::bumpTarget, myoEligible = ex.myoEligible, onMyo = vm::toggleMyo)
                w.myoAdvice?.let { MyoLine(it) }
                SetsTable(w, vm)
                w.advice?.let { AdviceBanner(it, onMore = vm::addSet) }
                if (noteOpen) {
                    ChunkyField(w.note, vm::setNote, label = "Note", placeholder = "grip slipped, slept badly…")
                } else {
                    Text(
                        "+ Add a note",
                        style = MaterialTheme.typography.labelLarge,
                        color = LB.Muted,
                        modifier = Modifier.clickable(role = Role.Button) { noteOpen = true }.padding(vertical = 6.dp),
                    )
                }
            }
        }
    }
}

/** Today's target in one line, with −/+ and (isolation only) a myo-reps chip. */
@Composable
private fun TargetLine(w: ActiveWorkout, onBump: (Int) -> Unit, myoEligible: Boolean, onMyo: () -> Unit) {
    val t = w.current.target
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(
                w.current.reason ?: "First time: pick a weight you could do ${t.repMax} times with good form.",
                style = MaterialTheme.typography.bodySmall,
                maxLines = 2,
            )
            if (myoEligible) {
                Spacer(Modifier.height(6.dp))
                ToggleChip(if (t.myo != null) "Myo-reps ✓" else "Myo-reps", t.myo != null, onClick = onMyo)
            }
        }
        StepButton("−", "Lighter") { onBump(-1) }
        StepButton("+", "Heavier") { onBump(1) }
    }
}

/** Myo-reps coach line: plain text, no card. */
@Composable
private fun MyoLine(a: MyoAdvice) {
    Text(
        when (a.step) {
            MyoStep.ACTIVATION -> "① Activation set · "
            MyoStep.MINI_SET -> "Mini-set ${a.miniDone.toInt() + 1} · ${a.restSeconds}s rest · "
            MyoStep.CLUSTER_DONE -> "✓ Cluster done · "
        } + a.message,
        style = MaterialTheme.typography.bodySmall,
        fontWeight = FontWeight.SemiBold,
    )
}

@Composable
private fun Header(w: ActiveWorkout, onBack: () -> Unit, onCoach: () -> Unit) {
    Row(Modifier.padding(20.dp), verticalAlignment = Alignment.CenterVertically) {
        RoundButton(Icons.AutoMirrored.Filled.ArrowBack, "End workout", onBack, size = 42.dp)
        Spacer(Modifier.width(12.dp))
        val progress = (w.done.size.toFloat() / w.total).coerceIn(0f, 1f)
        Box(
            Modifier.weight(1f).height(16.dp).background(LB.White, RoundedCornerShape(999.dp)).border(2.5.dp, LB.Ink, RoundedCornerShape(999.dp)),
        ) {
            if (progress > 0f) {
                Box(Modifier.fillMaxHeight().fillMaxWidth(progress).background(LB.Orange, RoundedCornerShape(999.dp)))
            }
        }
        Spacer(Modifier.width(12.dp))
        Text("${w.done.size}/${w.total}", fontWeight = FontWeight.ExtraBold)
        Spacer(Modifier.width(10.dp))
        Pill("✦ Coach", color = LB.Butter, onClick = onCoach)
    }
}


@Composable
private fun StepButton(text: String, description: String, onClick: () -> Unit) {
    Box(
        Modifier.padding(start = 6.dp).size(44.dp).background(LB.White, CircleShape).border(2.5.dp, LB.Ink, CircleShape)
            .clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = description },
        contentAlignment = Alignment.Center,
    ) { Text(text, fontSize = 22.sp, fontWeight = FontWeight.ExtraBold) }
}

@Composable
private fun SetsTable(w: ActiveWorkout, vm: AppViewModel) {
    val last = w.current.last?.sets.orEmpty()
    val t = w.current.target
    // Which set's wheels are open (row index), if any.
    var wheelFor by remember(w.current.exercise.id) { mutableStateOf<Int?>(null) }
    fun open(i: Int) {
        val row = w.rows[i]
        // Start the reps wheel somewhere sensible: last time's reps for this set, else the bottom of the range.
        if (row.reps.isBlank()) vm.updateRow(i, row.copy(reps = (last.getOrNull(i)?.reps ?: t.repMin).toString()))
        wheelFor = i
    }
    wheelFor?.let { i ->
        w.rows.getOrNull(i)?.takeIf { !it.done }?.let { row ->
            SetWheels(
                title = "${if (t.myo != null) "Cluster" else "Set"} ${i + 1}",
                row = row,
                weights = weightChoices(w.current.exercise, w.targetKg, row.weight),
                repsLabel = if (t.myo != null) "Activation reps" else "Reps",
                onChange = { vm.updateRow(i, it) },
                onTick = { wheelFor = null; vm.toggleDone(i) },
                onDismiss = { wheelFor = null },
            )
        }
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.padding(horizontal = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val myo = t.myo != null
            listOf((if (myo) "CLU" else "SET") to 30, "LAST" to 0, "KG" to 76, (if (myo) "ACT" else "REPS") to 64, "" to 44).forEach { (h, width) ->
                val m = if (width == 0) Modifier.weight(1f) else Modifier.width(width.dp)
                Text(h, style = MaterialTheme.typography.labelSmall, modifier = m)
            }
        }
        w.rows.forEachIndexed { i, row ->
            val active = !row.done && w.rows.take(i).all { it.done }
            val prev = last.getOrNull(i)?.let { s ->
                "${fmtKg(s.weightKg)}×${s.reps}" + if (s.miniReps.isNotEmpty()) "+" + s.miniReps.joinToString("/") else ""
            } ?: "–"
            Column(
                Modifier.fillMaxWidth()
                    .then(if (active) Modifier.chunky(LB.White, radius = 14.dp, shadow = 4.dp, shadowColor = LB.Orange) else Modifier.outlined(radius = 14.dp)),
            ) {
            Row(
                Modifier.fillMaxWidth().padding(6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text("${i + 1}", style = Numbers, textAlign = TextAlign.Center, color = if (active) LB.OrangeDeep else LB.Ink, modifier = Modifier.width(30.dp))
                Text(prev, style = Numbers.copy(fontSize = 12.sp, color = LB.Muted), modifier = Modifier.weight(1f))
                WheelCell(row.weight, "Weight, set ${i + 1}", 76, row.done) { open(i) }
                WheelCell(row.reps, "Reps, set ${i + 1}", 64, row.done, placeholder = "${t.repMin}–${t.repMax}") { open(i) }
                Box(
                    Modifier.size(44.dp)
                        .background(if (row.done) LB.Green else LB.White, RoundedCornerShape(12.dp))
                        .border(2.5.dp, LB.Ink, RoundedCornerShape(12.dp))
                        .clickable(role = Role.Checkbox) { vm.toggleDone(i) }
                        .semantics { contentDescription = if (row.done) "Set ${i + 1} done, tap to undo" else "Mark set ${i + 1} done" },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Filled.Check, contentDescription = null, tint = if (row.done) androidx.compose.ui.graphics.Color.White else LB.Muted)
                }
            }
            w.current.target.myo?.let { m -> MiniSets(row, i, m.miniReps.toInt(), m.miniMax.toInt(), vm) }
            }
        }
        Box(
            Modifier.fillMaxWidth().height(44.dp).border(2.dp, LB.Ink, RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClick = vm::addSet),
            contentAlignment = Alignment.Center,
        ) { Text("+ Add set", fontWeight = FontWeight.SemiBold) }
    }
}

/** A number you set with the wheel: tap to open it. Locked once the set is ticked. */
@Composable
private fun WheelCell(value: String, description: String, width: Int, locked: Boolean, placeholder: String = "", onOpen: () -> Unit) {
    Box(
        Modifier.width(width.dp).height(44.dp)
            .background(if (locked) LB.White else LB.InputFill, RoundedCornerShape(10.dp))
            .border(if (locked) 0.dp else 2.dp, LB.Ink, RoundedCornerShape(10.dp))
            .then(if (locked) Modifier else Modifier.clickable(role = Role.Button, onClick = onOpen))
            .semantics { contentDescription = "$description: ${value.ifBlank { "not set" }}" + if (locked) "" else ", tap to change" },
        contentAlignment = Alignment.Center,
    ) {
        if (value.isEmpty()) Text(placeholder, style = Numbers.copy(fontSize = 13.sp, color = LB.Muted))
        else Text(value, style = Numbers.copy(textAlign = TextAlign.Center))
    }
}

/** Every weight the equipment allows around today's target, plus whatever is in the cell now. */
private fun weightChoices(ex: Exercise, targetKg: Float, current: String): List<Float> {
    val step = ex.increment()
    val lo = ex.clampKg(0f)
    val top = ex.maxKg ?: maxOf(targetKg * 2f, targetKg + 40f, lo + 40f)
    val list = generateSequence(lo) { it + step }.takeWhile { it <= top + 0.001f }.take(600).map { Math.round(it * 100f) / 100f }.toMutableList()
    current.replace(',', '.').toFloatOrNull()?.let { if (list.none { v -> kotlin.math.abs(v - it) < 0.01f }) list += it }
    return list.sorted()
}

/** Weight + reps wheels for one set, side by side, with a tick button. */
@Composable
private fun SetWheels(
    title: String,
    row: SetRow,
    weights: List<Float>,
    repsLabel: String,
    onChange: (SetRow) -> Unit,
    onTick: () -> Unit,
    onDismiss: () -> Unit,
) {
    val kg = row.weight.replace(',', '.').toFloatOrNull()
    val wIndex = weights.indexOfFirst { kg != null && kotlin.math.abs(it - kg) < 0.01f }.coerceAtLeast(0)
    val reps = (0..60).toList()
    val rIndex = (row.reps.toIntOrNull() ?: 8).coerceIn(0, 60)
    // Keep the latest row so the two wheels don't overwrite each other's change.
    val latest by androidx.compose.runtime.rememberUpdatedState(row)
    Dialog(onDismissRequest = onDismiss) {
        Column(
            Modifier.fillMaxWidth().chunky(LB.White, radius = 22.dp).padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(title, style = MaterialTheme.typography.titleLarge)
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Wheel(weights.map(::fmtKg), wIndex, { onChange(latest.copy(weight = fmtKg(weights[it]))) }, "Kg", width = 110.dp)
                Wheel(reps.map { it.toString() }, rIndex, { onChange(latest.copy(reps = reps[it].toString())) }, repsLabel, width = 96.dp)
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                ChunkyButton("Done", onClick = onDismiss, color = LB.White, fontSize = 16, modifier = Modifier.weight(1f))
                ChunkyButton("TICK SET ✓", onClick = onTick, fontSize = 16, modifier = Modifier.weight(1.4f))
            }
        }
    }
}

/** One wheel for a mini-set's reps. */
@Composable
private fun MiniWheel(title: String, value: String, onChange: (String) -> Unit, onRemove: (() -> Unit)?, onDismiss: () -> Unit) {
    val reps = (0..30).toList()
    Dialog(onDismissRequest = onDismiss) {
        Column(
            Modifier.fillMaxWidth().chunky(LB.White, radius = 22.dp).padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(title, style = MaterialTheme.typography.titleLarge)
            Wheel(reps.map { it.toString() }, (value.toIntOrNull() ?: 4).coerceIn(0, 30), { onChange(reps[it].toString()) }, "Reps")
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                onRemove?.let { ChunkyButton("Remove", onClick = it, color = LB.White, fontSize = 16, modifier = Modifier.weight(1f)) }
                ChunkyButton("Done", onClick = onDismiss, fontSize = 16, modifier = Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun RestCard(endsAt: Long, onAdjust: (Int) -> Unit, onStop: () -> Unit) {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(endsAt) {
        while (now < endsAt) {
            delay(250)
            now = System.currentTimeMillis()
        }
    }
    val left = ((endsAt - now) / 1000).coerceAtLeast(0)
    Row(
        Modifier.fillMaxWidth().chunky(if (left == 0L) LB.Lime else LB.White).padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Text(if (left == 0L) "Rest over. Go get it." else "Rest. Breathe. Don't open Instagram.", style = MaterialTheme.typography.bodySmall.copy(color = LB.Ink))
            Text("%d:%02d".format(left / 60, left % 60), style = Numbers.copy(fontSize = 34.sp))
        }
        Pill("−15", color = LB.Butter, onClick = { onAdjust(-15) })
        Pill("+15", color = LB.Butter, onClick = { onAdjust(15) })
        Pill("✕", onClick = onStop)
    }
}

/** The coach's call after each ticked set. Required gets no banner (just keep going). */
@Composable
private fun AdviceBanner(a: SetAdvice, onMore: () -> Unit) {
    val (color, title) = when (a.kind) {
        AdviceKind.REQUIRED -> return
        AdviceKind.OPTIONAL -> LB.Lime to Voice.adviceOneMore
        AdviceKind.STOP -> LB.Pink to Voice.adviceStop
        AdviceKind.COMPLETE -> LB.Lime to Voice.adviceComplete
    }
    if (SkinState.isDrama) {
        DramaAdvice(a, title, color, onMore)
        return
    }
    Row(
        Modifier.fillMaxWidth().chunky(color, radius = 16.dp).padding(start = 14.dp, end = 10.dp, top = 10.dp, bottom = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            if (SkinState.isTasca) {
                Text(
                    when (a.kind) {
                        AdviceKind.OPTIONAL -> Voice.sfxOneMore
                        AdviceKind.STOP -> Voice.sfxStop
                        else -> Voice.sfxComplete
                    },
                    fontFamily = app.liftbuddy.ui.theme.Fonts.Pixel,
                    fontWeight = FontWeight.Bold,
                    fontSize = 22.sp,
                    color = app.liftbuddy.ui.components.TascaGold,
                )
            }
            Text(title, style = MaterialTheme.typography.titleMedium)
            Text(a.message, style = MaterialTheme.typography.bodyMedium)
        }
        when (a.kind) {
            AdviceKind.OPTIONAL -> Pill("+ Set", color = LB.White, onClick = onMore)
            AdviceKind.STOP -> Pill("One more anyway", color = LB.White, bold = false, onClick = onMore)
            else -> {}
        }
    }
}

/** Swole Mates: the same advice as a show caption with a sound-effect sticker. */
@Composable
private fun DramaAdvice(a: SetAdvice, title: String, color: androidx.compose.ui.graphics.Color, onMore: () -> Unit) {
    val sfx = when (a.kind) {
        AdviceKind.OPTIONAL -> Voice.sfxOneMore
        AdviceKind.STOP -> Voice.sfxStop
        else -> Voice.sfxComplete
    }
    Column(
        Modifier.fillMaxWidth().popIn(a.kind to a.message).semantics(mergeDescendants = true) { },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Sticker(sfx, Modifier.align(Alignment.Start))
        Caption(title, fontSize = 28.sp, textAlign = TextAlign.Center)
        Box(Modifier.chunky(color, radius = 999.dp, border = 2.5.dp, shadow = 3.dp).padding(horizontal = 14.dp, vertical = 6.dp)) {
            Text(a.message, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
        }
        when (a.kind) {
            AdviceKind.OPTIONAL -> Pill("+ One more set ♥", color = LB.White, onClick = onMore)
            AdviceKind.STOP -> Pill("One more anyway", color = LB.White, bold = false, onClick = onMore)
            else -> {}
        }
    }
}


/** Mini-set reps for one cluster: chips you type into, plus a + to add the next one. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MiniSets(row: SetRow, i: Int, target: Int, max: Int, vm: AppViewModel) {
    // Which mini-set's wheel is open.
    var wheel by remember(i) { mutableStateOf<Int?>(null) }
    wheel?.let { j ->
        row.minis.getOrNull(j)?.takeIf { !row.done }?.let { reps ->
            MiniWheel(
                title = "Mini-set ${j + 1}",
                value = reps,
                onChange = { vm.updateMini(i, j, it) },
                onRemove = if (j == row.minis.lastIndex) ({ wheel = null; vm.removeMini(i) }) else null,
                onDismiss = { wheel = null },
            )
        }
    }
    FlowRow(
        Modifier.fillMaxWidth().padding(start = 44.dp, end = 6.dp, bottom = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text("MINI", style = MaterialTheme.typography.labelSmall, modifier = Modifier.align(Alignment.CenterVertically))
        row.minis.forEachIndexed { j, reps ->
            WheelCell(reps, "Mini-set ${j + 1} reps, cluster ${i + 1}", 44, row.done, placeholder = "$target") { wheel = j }
        }
        if (!row.done && row.minis.size < max + 2) {
            // Adds a mini-set at the target reps and opens its wheel (plus the 15 s breathing timer).
            Pill(if (row.minis.isEmpty()) "+ mini-set" else "+", color = LB.Butter, onClick = {
                vm.addMini(i, "$target")
                wheel = row.minis.size
            })
        }
        if (row.minis.isEmpty() && row.done) Text("none", style = Numbers.copy(fontSize = 12.sp, color = LB.Muted))
    }
}

