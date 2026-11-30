package app.liftbuddy.data

import app.liftbuddy.rust.LbException
import app.liftbuddy.rust.LiftBuddy
import app.liftbuddy.rust.LoadKind
import app.liftbuddy.rust.Exercise
import app.liftbuddy.rust.Prescription
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Thin coroutine wrapper over the Rust core. Every call runs off the main
 * thread (the core does disk I/O, and network I/O for sync).
 */
class Repo(private val core: LiftBuddy) {
    suspend fun <T> io(block: LiftBuddy.() -> T): Result<T> =
        withContext(Dispatchers.IO) { runCatching { core.block() } }
}

/** A message a person can read. */
fun Throwable.friendly(): String = when (this) {
    is LbException.Network -> msg.take(200)
    is LbException.Invalid -> msg
    is LbException.NotFound -> "Not found: $msg"
    is LbException.Storage -> "Storage problem: $msg"
    else -> message ?: "Something went wrong"
}

/** "62.5", "60" — no trailing zeros. */
fun fmtKg(kg: Float): String {
    val r = Math.round(kg * 100f) / 100f
    return if (r % 1f == 0f) r.toInt().toString() else r.toString().trimEnd('0').trimEnd('.')
}

/** Same defaults as liftbuddy-core's LoadKind::default_increment. */
fun LoadKind.defaultIncrement(): Float = when (this) {
    LoadKind.DUMBBELL -> 2.0f
    LoadKind.KETTLEBELL -> 4.0f
    else -> 2.5f
}

fun Exercise.increment(): Float = incrementKg?.takeIf { it > 0f } ?: load.defaultIncrement()

/** Keep a weight inside what the equipment allows. */
fun Exercise.clampKg(kg: Float): Float {
    val lo = (minKg ?: 0f).coerceAtLeast(0f)
    val hi = maxKg?.takeIf { it >= lo }
    return if (hi != null) kg.coerceIn(lo, hi) else kg.coerceAtLeast(lo)
}

/** "2.5 kg steps · 5–120 kg" */
fun Exercise.limitsLabel(): String {
    val range = when {
        minKg != null && maxKg != null -> " · ${fmtKg(minKg!!)}–${fmtKg(maxKg!!)} kg"
        maxKg != null -> " · up to ${fmtKg(maxKg!!)} kg"
        minKg != null && minKg!! > 0f -> " · from ${fmtKg(minKg!!)} kg"
        else -> ""
    }
    return "${fmtKg(increment())} kg steps$range"
}

fun LoadKind.label(): String = when (this) {
    LoadKind.BARBELL -> "Barbell"
    LoadKind.DUMBBELL -> "Dumbbells"
    LoadKind.MACHINE -> "Machine (pin stack)"
    LoadKind.PLATE_LOADED -> "Plate-loaded machine"
    LoadKind.KETTLEBELL -> "Kettlebell"
    LoadKind.CABLE -> "Cable"
    LoadKind.SMITH -> "Smith machine"
    LoadKind.BODYWEIGHT -> "Bodyweight"
}

/** "2–4×8–12" or "3×6–8"; myo-reps: "2× myo 12–20 + 4×4". */
fun Prescription.setsReps(): String {
    myo?.let { return "$sets× myo $repMin–$repMax + ${it.miniMax}×${it.miniReps}" }
    val max = setsMax?.takeIf { it > sets }
    val s = if (max != null) "$sets–$max" else "$sets"
    return "$s×$repMin–$repMax"
}
