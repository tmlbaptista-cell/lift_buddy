package app.liftbuddy.ui

import app.liftbuddy.ui.theme.Voice
import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import app.liftbuddy.LiftBuddyApp
import app.liftbuddy.data.fmtKg
import app.liftbuddy.data.friendly
import app.liftbuddy.data.clampKg
import app.liftbuddy.data.increment
import app.liftbuddy.rust.DecisionEntry
import app.liftbuddy.rust.DecisionKind
import app.liftbuddy.rust.E1rmPoint
import app.liftbuddy.rust.Exercise
import app.liftbuddy.rust.LogInput
import app.liftbuddy.rust.LogOutcome
import app.liftbuddy.rust.Plan
import app.liftbuddy.rust.Prescription
import app.liftbuddy.rust.QueueItem
import app.liftbuddy.rust.BodyWeight
import app.liftbuddy.rust.Outlook
import app.liftbuddy.rust.Schedule
import app.liftbuddy.rust.SetAdvice
import app.liftbuddy.rust.WeekVolume
import app.liftbuddy.rust.PlannedVolume
import app.liftbuddy.rust.VolumeOptimization
import app.liftbuddy.rust.SetLog
import app.liftbuddy.rust.MyoAdvice
import app.liftbuddy.rust.CoachMode
import app.liftbuddy.rust.CoachReply
import app.liftbuddy.rust.CoachRequest
import app.liftbuddy.rust.CoachSuggestion
import app.liftbuddy.rust.CoachWorkout
import app.liftbuddy.rust.CoachWorkoutItem
import app.liftbuddy.rust.AiProvider
import app.liftbuddy.rust.CoachLogEntry
import app.liftbuddy.rust.CoachProfile
import app.liftbuddy.rust.AiSettings
import app.liftbuddy.rust.AiTestResult
import app.liftbuddy.rust.SuggestionKind
import app.liftbuddy.rust.OneRmSource
import app.liftbuddy.rust.TestPlan
import app.liftbuddy.rust.CalibrationResult
import app.liftbuddy.rust.CalibrationInfo
import app.liftbuddy.rust.Totals
import kotlinx.coroutines.launch
import java.time.LocalDate

/** One row of the sets table while you're lifting. Text, because it's typed. */
data class SetRow(
    val weight: String,
    val reps: String = "",
    val done: Boolean = false,
    /** Myo-reps: reps of each mini-set after the activation set. */
    val minis: List<String> = emptyList(),
)

/** A workout in progress. */
data class ActiveWorkout(
    val planId: String,
    val planName: String,
    val letter: String,
    val total: Int,
    val finished: Int,
    val current: QueueItem,
    /** Remaining exercises, in the order you'll do them. Reorderable. */
    val upNext: List<QueueItem>,
    val targetKg: Float,
    val rows: List<SetRow>,
    val note: String = "",
    /** Wall-clock millis when the rest timer ends, if running. */
    val restEndsAt: Long? = null,
    /** At least one exercise saved: ending now still counts as a workout. */
    val loggedAny: Boolean = false,
    /** Plato's word after the last ticked set: keep going, one more, or stop. */
    val advice: SetAdvice? = null,
    /** Myo-reps: what to do next inside the cluster you're on. */
    val myoAdvice: MyoAdvice? = null,
    /** Exercise ids in plan order: the page shows every exercise in this order. */
    val order: List<String> = emptyList(),
    /** Exercises already saved this workout. */
    val done: List<DoneExercise> = emptyList(),
    /** Sets typed into an exercise you collapsed without finishing, by exercise id. */
    val drafts: Map<String, Draft> = emptyMap(),
    /** Is the current exercise's card open? */
    val expanded: Boolean = true,
)

/** A started-but-collapsed exercise: kept exactly as you left it. */
data class Draft(
    val item: QueueItem,
    val targetKg: Float,
    val rows: List<SetRow>,
    val note: String,
    val advice: SetAdvice?,
    val myoAdvice: MyoAdvice?,
)

/** A saved exercise, shown collapsed with a tick. */
data class DoneExercise(val item: QueueItem, val sets: List<SetLog>, val kind: DecisionKind?)

/** The deload/retry sheet after a rough exercise. */
data class PendingChoice(val exerciseName: String, val outcome: LogOutcome, val sets: List<SetLog> = emptyList())

/** The coach sheet: asking, an answer, or an error. */
data class CoachUi(
    val mode: CoachMode,
    val loading: Boolean = false,
    val reply: CoachReply? = null,
    val error: String? = null,
    /** Labels of suggestions already applied in this answer. */
    val applied: Set<String> = emptySet(),
)

class AppViewModel(app: Application) : AndroidViewModel(app) {
    private val repo = (app as LiftBuddyApp).repo

    var plans by mutableStateOf<List<Plan>>(emptyList()); private set
    var selectedPlanId by mutableStateOf<String?>(null); private set
    var queue by mutableStateOf<List<QueueItem>>(emptyList()); private set
    var exercises by mutableStateOf<List<Exercise>>(emptyList()); private set

    var workout by mutableStateOf<ActiveWorkout?>(null); private set
    var pendingChoice by mutableStateOf<PendingChoice?>(null); private set
    var justFinished by mutableStateOf<Int?>(null); private set

    var totals by mutableStateOf(Totals(0u, 0u, 0u)); private set
    var decisions by mutableStateOf<List<DecisionEntry>>(emptyList()); private set
    var statsExerciseId by mutableStateOf<String?>(null); private set
    var e1rm by mutableStateOf<List<E1rmPoint>>(emptyList()); private set

    /** Rotation: what's next, alternatives, how the week is going. */
    var outlook by mutableStateOf<Outlook?>(null); private set
    var schedule by mutableStateOf(Schedule(emptyList(), 3u)); private set
    /** True once you tapped a plan yourself; otherwise Today follows the rotation. */
    private var pickedByHand = false

    var bodyweights by mutableStateOf<List<BodyWeight>>(emptyList()); private set
    /** Newest week first. */
    var weeklySets by mutableStateOf<List<WeekVolume>>(emptyList()); private set
    /** Weekly sets per muscle your plans add up to, with target bands. */
    var plannedVolume by mutableStateOf<List<PlannedVolume>>(emptyList()); private set
    /** Optimizer preview while the sheet is open; null otherwise. */
    var optimization by mutableStateOf<VolumeOptimization?>(null); private set
    /** Suggestion ids you switched off in the preview. */
    var declined by mutableStateOf<Set<String>>(emptySet()); private set
    var optimizing by mutableStateOf(false); private set

    /** The chosen AI provider and its settings. */
    var ai by mutableStateOf<AiSettings?>(null); private set
    /** Open coach sheet, if any. */
    var coach by mutableStateOf<CoachUi?>(null); private set
    /** About you, for the coach. */
    var profile by mutableStateOf<CoachProfile?>(null); private set
    /** The coach's recent suggestions, newest first. */
    var coachLog by mutableStateOf<List<CoachLogEntry>>(emptyList()); private set
    /** The workout you just finished, for the coach's review. */
    var reviewWorkout by mutableStateOf<CoachWorkout?>(null); private set

    /** One-shot message for the snackbar. */
    var message by mutableStateOf<String?>(null)

    init {
        refreshAll()
        viewModelScope.launch {
            ai = repo.io { aiSettings() }.getOrNull()
            profile = repo.io { coachProfile() }.getOrNull()
        }
    }

    private fun <T> Result<T>.orReport(): T? = getOrElse { message = it.friendly(); null }

    fun refreshAll() = viewModelScope.launch {
        plans = repo.io { plans() }.orReport() ?: return@launch
        exercises = repo.io { exercises() }.orReport().orEmpty()
        loadOutlook()
        loadQueue()
        loadStats()
    }

    private fun today(): String = LocalDate.now().toString()

    /** Refresh the rotation view and, unless you picked a plan, follow it. */
    private suspend fun loadOutlook() {
        schedule = repo.io { schedule() }.getOrNull() ?: schedule
        outlook = repo.io { outlook(today()) }.orReport()
        val next = outlook?.nextPlanId
        if (!pickedByHand || plans.none { it.id == selectedPlanId }) {
            selectedPlanId = next ?: plans.firstOrNull { it.alternativeFor == null }?.id ?: plans.firstOrNull()?.id
            pickedByHand = false
        }
    }

    fun selectPlan(id: String) {
        selectedPlanId = id
        pickedByHand = id != outlook?.nextPlanId
        viewModelScope.launch { loadQueue() }
    }

    /** "Skip B, do C": moves the rotation past the plan that's up next. */
    fun skipNext() {
        val next = outlook?.nextPlanId ?: return
        viewModelScope.launch {
            repo.io { skipPlan(next, today()) }.orReport() ?: return@launch
            pickedByHand = false
            loadOutlook(); loadQueue()
            val name = plans.firstOrNull { it.id == next }?.let { "${it.letter} · ${it.name}" } ?: "it"
            message = "Skipped $name"
        }
    }

    fun undoSkip(workoutId: String) = viewModelScope.launch {
        repo.io { deleteWorkout(workoutId) }.orReport() ?: return@launch
        pickedByHand = false
        loadOutlook(); loadQueue()
    }

    /** Rotation order (plan ids, repeats allowed) and weekly target. */
    fun saveSchedule(rotation: List<String>, perWeek: Int) = viewModelScope.launch {
        repo.io { setSchedule(Schedule(rotation, perWeek.coerceIn(1, 14).toUByte())) }.orReport() ?: return@launch
        loadOutlook(); loadQueue(); loadPlannedVolume()
    }

    // ---------------- bodyweight ----------------

    fun logBodyweight(text: String) {
        val kg = text.trim().replace(',', '.').toFloatOrNull()
        if (kg == null || kg !in 20f..400f) {
            message = "Enter your weight in kg, e.g. 81.4"
            return
        }
        viewModelScope.launch {
            repo.io { logBodyweight(today(), kg) }.orReport() ?: return@launch
            bodyweights = repo.io { bodyweights(90u) }.orReport().orEmpty()
        }
    }

    fun deleteBodyweight(date: String) = viewModelScope.launch {
        repo.io { deleteBodyweight(date) }.orReport() ?: return@launch
        bodyweights = repo.io { bodyweights(90u) }.orReport().orEmpty()
    }

    private suspend fun loadQueue() {
        val id = selectedPlanId ?: run { queue = emptyList(); return }
        queue = repo.io { todayQueue(id) }.orReport().orEmpty()
    }

    /** Reorder today's exercises before starting (this session only). */
    fun moveQueue(from: Int, to: Int) {
        queue = queue.moved(from, to)
    }

    // ---------------- workout ----------------

    private fun rowsFor(item: QueueItem, kg: Float) =
        List(item.target.sets.toInt()) { SetRow(weight = fmtKg(kg)) }

    private fun SetRow.toLog(): SetLog? {
        val reps = reps.toIntOrNull() ?: return null
        val kg = weight.replace(',', '.').toFloatOrNull() ?: return null
        return SetLog(
            weightKg = kg,
            reps = reps.toUByte(),
            rir = null,
            miniReps = minis.mapNotNull { it.toIntOrNull()?.coerceIn(0, 50)?.toUInt() },
        )
    }

    /** Today's prescription with the weight you're actually using. */
    private fun ActiveWorkout.rx(): Prescription = current.target.copy(weightKg = targetKg)

    fun startWorkout() {
        val plan = plans.firstOrNull { it.id == selectedPlanId } ?: return
        val first = queue.firstOrNull() ?: run { message = "This plan has no exercises yet"; return }
        justFinished = null
        workout = ActiveWorkout(
            planId = plan.id,
            planName = plan.name,
            letter = plan.letter,
            total = queue.size,
            finished = 0,
            current = first,
            upNext = queue.drop(1),
            targetKg = first.target.weightKg,
            rows = rowsFor(first, first.target.weightKg),
            order = queue.map { it.exercise.id },
        )
        refreshMyo()
    }

    private fun ActiveWorkout.inOrder(items: List<QueueItem>): List<QueueItem> =
        items.sortedBy { order.indexOf(it.exercise.id).let { i -> if (i < 0) Int.MAX_VALUE else i } }

    private fun ActiveWorkout.draftOfCurrent() = Draft(current, targetKg, rows, note, advice, myoAdvice)

    /** Make `item` the open exercise, restoring anything you'd typed into it before. */
    private fun ActiveWorkout.switchTo(item: QueueItem, keepCurrent: Boolean): ActiveWorkout {
        val d = drafts[item.exercise.id]
        val rest = upNext.filterNot { it.exercise.id == item.exercise.id } + if (keepCurrent) listOf(current) else emptyList()
        val now = d?.item ?: item
        return copy(
            current = now,
            upNext = inOrder(rest),
            targetKg = d?.targetKg ?: now.target.weightKg,
            rows = d?.rows ?: rowsFor(now, now.target.weightKg),
            note = d?.note ?: "",
            advice = d?.advice,
            myoAdvice = d?.myoAdvice,
            drafts = (if (keepCurrent) drafts + (current.exercise.id to draftOfCurrent()) else drafts) - item.exercise.id,
            expanded = true,
        )
    }

    /**
     * Tap an exercise card. The open one collapses/expands; any other one opens
     * and the one you were on collapses with its sets kept as a draft.
     */
    fun openExercise(exerciseId: String) {
        val w = workout ?: return
        if (w.current.exercise.id == exerciseId) {
            workout = w.copy(expanded = !w.expanded)
            return
        }
        val item = w.upNext.firstOrNull { it.exercise.id == exerciseId } ?: return
        workout = w.switchTo(item, keepCurrent = true)
        refreshMyo()
    }

    fun updateRow(index: Int, row: SetRow) {
        val w = workout ?: return
        workout = w.copy(rows = w.rows.mapIndexed { i, r -> if (i == index) row else r })
        if (w.current.target.myo != null) refreshMyo()
    }

    // ----- myo-reps -----

    /** Switch the current exercise between myo-reps and straight sets (before any set is ticked). */
    fun toggleMyo() {
        val w = workout ?: return
        if (w.rows.any { it.done }) {
            message = "Finish or untick your sets first"
            return
        }
        val on = w.current.target.myo == null
        val exId = w.current.exercise.id
        viewModelScope.launch {
            val p = repo.io { myoPrescription(exId, w.rx(), on) }.orReport() ?: return@launch
            val cur = workout?.takeIf { it.current.exercise.id == exId } ?: return@launch
            val item = cur.current.copy(target = p)
            workout = cur.copy(
                current = item,
                targetKg = p.weightKg,
                rows = rowsFor(item, p.weightKg),
                advice = null,
                myoAdvice = null,
            )
            if (on) refreshMyo()
            message = if (on) "Myo-reps on: 1 activation set + quick mini-sets" else "Back to straight sets"
        }
    }

    /** Log one more mini-set on a cluster and start the short breathing pause. */
    fun addMini(index: Int, reps: String) {
        val w = workout ?: return
        val row = w.rows.getOrNull(index) ?: return
        val maxMinis = w.current.target.myo?.miniMax?.toInt() ?: return
        if (row.done || row.minis.size >= maxMinis + 2) return
        workout = w.copy(
            rows = w.rows.mapIndexed { i, r -> if (i == index) r.copy(minis = r.minis + reps) else r },
            restEndsAt = System.currentTimeMillis() + 15_000L,
        )
        refreshMyo()
    }

    fun updateMini(index: Int, mini: Int, reps: String) {
        val w = workout ?: return
        workout = w.copy(rows = w.rows.mapIndexed { i, r ->
            if (i == index) r.copy(minis = r.minis.mapIndexed { j, m -> if (j == mini) reps else m }) else r
        })
        refreshMyo()
    }

    fun removeMini(index: Int) {
        val w = workout ?: return
        workout = w.copy(rows = w.rows.mapIndexed { i, r -> if (i == index && !r.done) r.copy(minis = r.minis.dropLast(1)) else r })
        refreshMyo()
    }

    /** Coach line for the cluster you're on (first unticked row). */
    private fun refreshMyo() {
        val w = workout ?: return
        val p = w.rx()
        if (p.myo == null) return
        val row = w.rows.firstOrNull { !it.done }
        val log = row?.takeIf { it.reps.isNotBlank() }?.toLog()
        val exId = w.current.exercise.id
        viewModelScope.launch {
            val a = repo.io { myoAdvice(p, log) }.getOrNull()
            workout?.takeIf { it.current.exercise.id == exId }?.let { workout = it.copy(myoAdvice = a) }
        }
    }

    fun toggleDone(index: Int) {
        val w = workout ?: return
        val row = w.rows.getOrNull(index) ?: return
        if (!row.done) {
            val reps = row.reps.toIntOrNull()
            val kg = row.weight.replace(',', '.').toFloatOrNull()
            if (reps == null || reps !in 0..100 || kg == null || kg !in 0f..1000f) {
                message = "Fill in weight and reps first"
                return
            }
        }
        val rest = (w.current.restSeconds?.toInt() ?: 120) * 1000L
        workout = w.copy(
            rows = w.rows.mapIndexed { i, r -> if (i == index) r.copy(done = !r.done) else r },
            restEndsAt = if (!row.done) System.currentTimeMillis() + rest else w.restEndsAt,
        )
        refreshAdvice()
        if (w.current.target.myo != null) refreshMyo()
    }

    /** Ask the rules what to do after the sets ticked so far. */
    private fun refreshAdvice() {
        val w = workout ?: return
        val done = w.rows.filter { it.done }.mapNotNull { it.toLog() }
        if (done.isEmpty()) {
            workout = w.copy(advice = null)
            return
        }
        val p = w.rx()
        val exId = w.current.exercise.id
        viewModelScope.launch {
            val a = repo.io { setAdvice(exId, p, done) }.getOrNull()
            // Only apply if we're still on the same exercise.
            workout?.takeIf { it.current.exercise.id == exId }?.let { workout = it.copy(advice = a) }
        }
    }

    fun addSet() {
        val w = workout ?: return
        val weight = w.rows.lastOrNull()?.weight ?: fmtKg(w.targetKg)
        workout = w.copy(rows = w.rows + SetRow(weight = weight), advice = null)
    }

    fun adjustRest(seconds: Int) {
        val w = workout ?: return
        val end = w.restEndsAt ?: return
        workout = w.copy(restEndsAt = maxOf(System.currentTimeMillis(), end + seconds * 1000L))
    }

    fun stopRest() {
        workout = workout?.copy(restEndsAt = null)
    }

    /** Change today's target by whole weight steps (e.g. machine starts heavier). */
    fun bumpTarget(steps: Int) {
        val w = workout ?: return
        val ex = w.current.exercise
        val kg = ex.clampKg(w.targetKg + steps * ex.increment())
        workout = w.copy(
            targetKg = kg,
            rows = w.rows.map { if (it.done) it else it.copy(weight = fmtKg(kg)) },
        )
    }

    fun setNote(note: String) {
        workout = workout?.copy(note = note.take(500))
    }

    fun finishExercise() {
        val w = workout ?: return
        val sets = w.rows.filter { it.done }.mapNotNull { it.toLog() }
        if (sets.isEmpty()) {
            message = "Tick at least one set, or tap skip"
            return
        }
        val input = LogInput(
            exerciseId = w.current.exercise.id,
            date = LocalDate.now().toString(),
            prescription = w.rx(),
            sets = sets,
            note = w.note.ifBlank { null },
        )
        viewModelScope.launch {
            val out = repo.io { logSession(input) }.orReport() ?: return@launch
            if (out.needsChoice) {
                pendingChoice = PendingChoice(w.current.exercise.name, out, sets)
            } else {
                advance(sets, out.recommendation?.kind)
            }
        }
    }

    fun choose(kind: DecisionKind) {
        val p = pendingChoice ?: return
        viewModelScope.launch {
            repo.io { recordChoice(p.outcome.sessionId, kind) }.orReport()
            pendingChoice = null
            advance(p.sets, kind)
        }
    }

    /** Mark the open exercise saved and open the next one down the page. */
    private suspend fun advance(sets: List<SetLog>, kind: DecisionKind?) {
        val w = workout ?: return
        val pos = w.order.indexOf(w.current.exercise.id)
        val next = w.upNext.firstOrNull { w.order.indexOf(it.exercise.id) > pos } ?: w.upNext.firstOrNull()
        if (next == null) {
            val final = w.copy(loggedAny = true, done = w.done + DoneExercise(w.current, sets, kind))
            workout = null
            justFinished = w.total
            recordFinished(w.planId)
            reviewAfter(final)
            return
        }
        workout = w.copy(
            loggedAny = true,
            finished = w.finished + 1,
            done = w.done + DoneExercise(w.current, sets, kind),
        ).switchTo(next, keepCurrent = false)
        refreshMyo()
    }

    fun endWorkout() {
        val w = workout
        workout = null
        pendingChoice = null
        viewModelScope.launch {
            if (w != null && w.loggedAny) {
                recordFinished(w.planId)
                reviewAfter(w)
            } else { loadQueue(); loadStats() }
        }
    }

    /** Counts toward the week and moves the rotation on. */
    private suspend fun recordFinished(planId: String) {
        repo.io { finishWorkout(planId, today()) }.orReport()
        pickedByHand = false
        loadOutlook()
        loadQueue()
        loadStats()
    }

    fun dismissFinished() {
        justFinished = null
    }

    // ---------------- library & plans ----------------

    fun saveExercise(e: Exercise, then: (Exercise) -> Unit = {}) = viewModelScope.launch {
        val saved = repo.io { saveExercise(e) }.orReport() ?: return@launch
        exercises = repo.io { exercises() }.orReport().orEmpty()
        then(saved)
    }

    /** Turn myo-reps on/off for every use of an exercise in your plans. */
    fun setMyoEverywhere(exerciseId: String, on: Boolean) = viewModelScope.launch {
        var changed = 0
        for (plan in plans) {
            plan.exercises.forEachIndexed { i, pe ->
                if (pe.exerciseId == exerciseId && (pe.prescription.myo != null) != on) {
                    repo.io { setPlanMyo(plan.id, i.toUInt(), on) }.orReport() ?: return@launch
                    changed++
                }
            }
        }
        plans = repo.io { plans() }.orReport().orEmpty()
        loadQueue(); loadPlannedVolume()
        message = when {
            changed == 0 -> "Nothing to change"
            on -> "Myo-reps on in $changed plan entr${if (changed == 1) "y" else "ies"}"
            else -> "Back to straight sets in $changed plan entr${if (changed == 1) "y" else "ies"}"
        }
    }

    // ----- 80% 1RM rep-range calibration -----

    /** Step 1: 1RM → 80% test load (rounded to the equipment) and warm-ups. */
    fun planCalibrationTest(exerciseId: String, src: OneRmSource, oneRmKg: Float, onResult: (TestPlan) -> Unit) = viewModelScope.launch {
        repo.io { calibrationTestPlan(exerciseId, src, oneRmKg) }.orReport()?.let(onResult)
    }

    /** Step 2: reps at 80% → profile + range. `save` stores it (and updates plans if asked). */
    fun calibrate(
        exerciseId: String,
        src: OneRmSource,
        oneRmKg: Float,
        repsAt80: Int,
        save: Boolean,
        updatePlans: Boolean,
        onResult: (CalibrationResult) -> Unit,
    ) = viewModelScope.launch {
        val r = repo.io {
            calibrateExercise(exerciseId, src, oneRmKg, repsAt80.coerceIn(0, 100).toUByte(), today(), save, updatePlans)
        }.orReport() ?: return@launch
        if (save) {
            exercises = repo.io { exercises() }.orReport().orEmpty()
            plans = repo.io { plans() }.orReport().orEmpty()
            loadQueue(); loadPlannedVolume()
            message = if (r.plansUpdated > 0u) "Saved · ${r.plansUpdated} plan entr${if (r.plansUpdated == 1u) "y" else "ies"} updated" else "Saved"
        }
        onResult(r)
    }

    /** The calibration that applies to an exercise (own or borrowed from the same muscle). */
    fun loadCalibration(exerciseId: String, onResult: (CalibrationInfo?) -> Unit) = viewModelScope.launch {
        onResult(repo.io { exerciseCalibration(exerciseId) }.getOrNull())
    }

    fun forgetCalibration(exerciseId: String, then: () -> Unit = {}) = viewModelScope.launch {
        repo.io { clearCalibration(exerciseId) }.orReport() ?: return@launch
        exercises = repo.io { exercises() }.orReport().orEmpty()
        then()
    }

    /** Plan editor: the same entry as myo-reps or straight sets (not saved yet). */
    fun convertTechnique(exerciseId: String, p: Prescription, myo: Boolean, onResult: (Prescription) -> Unit) = viewModelScope.launch {
        repo.io { myoPrescription(exerciseId, p, myo) }.orReport()?.let(onResult)
    }

    /** Plan editor: a starting prescription, using a calibrated rep range when there is one. */
    fun startingPrescription(exerciseId: String, sets: Int, onResult: (Prescription) -> Unit) = viewModelScope.launch {
        repo.io { defaultPrescription(exerciseId, sets.coerceIn(1, 10).toUByte()) }.orReport()?.let(onResult)
    }

    fun savePlan(plan: Plan, then: () -> Unit = {}) = viewModelScope.launch {
        val saved = repo.io { savePlan(plan) }.orReport() ?: return@launch
        plans = repo.io { plans() }.orReport().orEmpty()
        selectedPlanId = saved.id
        pickedByHand = saved.id != outlook?.nextPlanId
        schedule = repo.io { schedule() }.getOrNull() ?: schedule
        loadQueue()
        loadPlannedVolume()
        then()
    }

    fun deletePlan(id: String, then: () -> Unit = {}) = viewModelScope.launch {
        repo.io { deletePlan(id) }.orReport() ?: return@launch
        refreshAll()
        then()
    }

    // ---------------- stats ----------------

    private suspend fun loadStats() {
        totals = repo.io { totals() }.orReport() ?: totals
        bodyweights = repo.io { bodyweights(90u) }.orReport().orEmpty()
        weeklySets = repo.io { weeklySets(today(), 8u) }.orReport().orEmpty()
        decisions = repo.io { recentDecisions(20u) }.orReport().orEmpty()
        loadPlannedVolume()
        if (statsExerciseId == null) {
            val name = decisions.firstOrNull()?.exerciseName
            statsExerciseId = exercises.firstOrNull { it.name == name }?.id
        }
        loadE1rm()
    }

    private suspend fun loadPlannedVolume() {
        plannedVolume = repo.io { plannedVolume() }.orReport().orEmpty()
    }

    // ---------------- volume optimizer ----------------

    fun refreshPlannedVolume() = viewModelScope.launch { loadPlannedVolume() }

    /** Run the optimizer and show its preview. Nothing is saved yet. */
    fun startOptimize() = viewModelScope.launch {
        optimizing = true
        declined = emptySet()
        optimization = repo.io { optimizeVolume(emptyList()) }.orReport()
        optimizing = false
    }

    /** Switch a suggestion on/off; the preview is recomputed to match. */
    fun toggleSuggestion(id: String) = viewModelScope.launch {
        declined = if (id in declined) declined - id else declined + id
        optimization = repo.io { optimizeVolume(declined.toList()) }.orReport() ?: optimization
    }

    fun cancelOptimize() {
        optimization = null
        declined = emptySet()
    }

    /** Save exactly what the preview shows. */
    fun applyOptimize() = viewModelScope.launch {
        val o = optimization ?: return@launch
        repo.io { applyVolumeOptimization(declined.toList()) }.orReport() ?: return@launch
        val n = o.changes.size + o.suggestions.count { it.exerciseId != null && it.id !in declined }
        optimization = null
        declined = emptySet()
        plans = repo.io { plans() }.orReport().orEmpty()
        loadQueue()
        loadPlannedVolume()
        message = "Plans updated: $n change${if (n == 1) "" else "s"}"
    }

    fun selectStatsExercise(id: String) {
        statsExerciseId = id
        viewModelScope.launch { loadE1rm() }
    }

    private suspend fun loadE1rm() {
        val id = statsExerciseId ?: run { e1rm = emptyList(); return }
        e1rm = repo.io { e1rmSeries(id, 8u) }.orReport().orEmpty()
    }

    // ---------------- AI coach ----------------

    /** A provider's saved settings, for the Settings screen (doesn't switch to it). */
    fun loadAiFor(provider: AiProvider, onResult: (AiSettings) -> Unit) = viewModelScope.launch {
        repo.io { aiSettingsFor(provider) }.orReport()?.let(onResult)
    }

    /** Check a provider without saving: key, model and what the key can use. */
    fun testAi(provider: AiProvider, key: String?, model: String, baseUrl: String?, onResult: (AiTestResult) -> Unit) = viewModelScope.launch {
        repo.io { testAi(provider, key, model, baseUrl) }.orReport()?.let(onResult)
    }

    /** Use `provider` for the coach. `key` null keeps the stored key; "" removes it. */
    fun saveAi(provider: AiProvider, key: String?, model: String, baseUrl: String?) = viewModelScope.launch {
        val s = repo.io { setAi(provider, key, model, baseUrl) }.orReport() ?: return@launch
        ai = s
        message = when {
            key == "" -> "${s.providerName} key removed"
            s.ready -> "Coach uses ${s.providerName}"
            else -> "Saved. Add a key to use ${s.providerName}"
        }
    }

    fun openCoach(mode: CoachMode) {
        coach = CoachUi(mode)
        loadCoachLog()
    }

    private fun loadCoachLog() = viewModelScope.launch {
        coachLog = repo.io { coachLog() }.getOrNull().orEmpty()
    }

    fun saveProfile(p: CoachProfile) = viewModelScope.launch {
        profile = repo.io { setCoachProfile(p) }.orReport() ?: return@launch
        message = "Saved. The coach will use this."
    }

    /** After a workout: keep what you did and, if you want, ask the coach to review it. */
    private fun reviewAfter(w: ActiveWorkout) {
        val saved = w.copy(drafts = emptyMap())
        // Only saved exercises count for the review.
        reviewWorkout = saved.snapshot().let { snap -> snap.copy(openExerciseId = null, items = snap.items.filter { it.saved }) }
            .takeIf { it.items.isNotEmpty() }
        if (reviewWorkout != null && ai?.ready == true && profile?.reviewAfterWorkout != false) {
            openCoach(CoachMode.AFTER_WORKOUT)
            askCoach("")
        }
    }

    fun closeCoach() {
        coach = null
    }

    /** What the coach sees of the running workout. */
    private fun ActiveWorkout.snapshot(): CoachWorkout {
        fun item(q: QueueItem, target: Prescription, rows: List<SetRow>, saved: Boolean) =
            CoachWorkoutItem(q.exercise.id, target, rows.filter { it.done }.mapNotNull { it.toLog() }, saved)
        val items = order.mapNotNull { id ->
            val saved = done.firstOrNull { it.item.exercise.id == id }
            val pending = upNext.firstOrNull { it.exercise.id == id }
            when {
                saved != null -> CoachWorkoutItem(id, saved.item.target, saved.sets, true)
                id == current.exercise.id -> item(current, rx(), rows, false)
                pending != null -> {
                    val d = drafts[id]
                    val q = d?.item ?: pending
                    item(q, q.target.copy(weightKg = d?.targetKg ?: q.target.weightKg), d?.rows.orEmpty(), false)
                }
                else -> null
            }
        }
        return CoachWorkout(planId, current.exercise.id.takeIf { expanded }, items)
    }

    fun askCoach(question: String) {
        val c = coach ?: return
        coach = c.copy(loading = true, error = null, reply = null, applied = emptySet())
        val req = CoachRequest(
            mode = c.mode,
            date = LocalDate.now().toString(),
            question = question.trim().takeIf { it.isNotEmpty() },
            workout = when (c.mode) {
                CoachMode.MID_SESSION -> workout?.snapshot()
                CoachMode.AFTER_WORKOUT -> reviewWorkout
                else -> null
            },
        )
        viewModelScope.launch {
            val r = repo.io { askCoach(req) }
            coach = coach?.let { now ->
                r.fold(
                    { now.copy(loading = false, reply = it) },
                    { now.copy(loading = false, error = it.friendly()) },
                )
            }
            loadCoachLog()
        }
    }

    fun applySuggestion(s: CoachSuggestion) = viewModelScope.launch {
        val change = repo.io { applySuggestion(s) }.orReport() ?: return@launch
        if (s.kind == SuggestionKind.TODAY) change.prescription?.let { applyToday(s.exerciseId, it) }
        if (change.plan != null) {
            plans = repo.io { plans() }.orReport().orEmpty()
            loadPlannedVolume()
        }
        if (workout == null) loadQueue()
        coach = coach?.let { it.copy(applied = it.applied + s.label) }
        loadCoachLog()
        message = "Applied · ${change.message}"
    }

    /** Put a coach "today" change on the running workout, keeping ticked sets. */
    private fun applyToday(exerciseId: String, p: Prescription) {
        val w = workout ?: return
        fun reshape(rows: List<SetRow>, kg: Float, sets: Int): List<SetRow> {
            val ticked = rows.filter { it.done }
            val open = rows.filterNot { it.done }.map { it.copy(weight = fmtKg(kg)) }
            val want = maxOf(sets, ticked.size)
            val fresh = (open + List(maxOf(0, want - ticked.size - open.size)) { SetRow(weight = fmtKg(kg)) }).take(want - ticked.size)
            return ticked + fresh
        }
        workout = when {
            w.current.exercise.id == exerciseId -> w.copy(
                current = w.current.copy(target = p),
                targetKg = p.weightKg,
                rows = reshape(w.rows, p.weightKg, p.sets.toInt()),
                advice = null,
            )
            else -> {
                if (w.upNext.none { it.exercise.id == exerciseId }) return
                val d = w.drafts[exerciseId]
                w.copy(
                    upNext = w.upNext.map { if (it.exercise.id == exerciseId) it.copy(target = p) else it },
                    drafts = if (d == null) w.drafts else w.drafts + (exerciseId to d.copy(
                        item = d.item.copy(target = p), targetKg = p.weightKg, rows = reshape(d.rows, p.weightKg, p.sets.toInt()),
                    )),
                )
            }
        }
        refreshMyo()
    }
}

/** Move one element, keeping the rest in order. */
fun <T> List<T>.moved(from: Int, to: Int): List<T> {
    if (from !in indices || to !in indices || from == to) return this
    val m = toMutableList()
    m.add(to, m.removeAt(from))
    return m
}
