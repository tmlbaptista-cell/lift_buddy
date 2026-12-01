//! FFI-facing types. They mirror `liftbuddy-core` so the core crate stays
//! free of binding attributes; `From` impls convert both ways.

use liftbuddy_core as core;

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum LoadKind {
    Barbell,
    Dumbbell,
    /// Pin-selected weight stack.
    Machine,
    PlateLoaded,
    Cable,
    Smith,
    Kettlebell,
    Bodyweight,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Exercise {
    pub id: String,
    pub name: String,
    pub muscle: String,
    pub secondary: Vec<String>,
    /// Overrides of how much a set counts per muscle (main 1.0, others 0.5 by default).
    pub shares: Vec<MuscleShare>,
    pub load: LoadKind,
    pub focus: Focus,
    pub tags: Vec<String>,
    pub increment_kg: Option<f32>,
    /// Lightest setting (first pin, empty sled…); steps count from here.
    pub min_kg: Option<f32>,
    /// Heaviest setting (bottom of the stack…).
    pub max_kg: Option<f32>,
    pub video_url: Option<String>,
    pub instructions: Vec<String>,
    pub mistakes: Vec<String>,
    /// Compound or isolation; None = guessed from muscles and load.
    #[uniffi(default = None)]
    pub movement: Option<Movement>,
    /// Result of the 80% 1RM rep-range test.
    #[uniffi(default = None)]
    pub calibration: Option<Calibration>,
    /// Read-only: myo-reps are offered (isolation exercises only).
    #[uniffi(default = false)]
    pub myo_eligible: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum Movement {
    Compound,
    Isolation,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum EnduranceProfile {
    /// Reps at 80% ≤ 6: fast-twitch, low endurance.
    LowRep,
    /// 7–9: average.
    Balanced,
    /// ≥ 10: endurance.
    HighRep,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Record)]
pub struct RepRange {
    pub min_reps: u8,
    pub max_reps: u8,
}

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Enum)]
pub enum OneRmSource {
    Tested,
    TopSet { weight_kg: f32, reps: u8, rir: u8 },
}

/// Stored on the exercise after the 80% 1RM test.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Calibration {
    pub tested_80pct_reps: u8,
    pub muscle_endurance_profile: EnduranceProfile,
    pub custom_rep_range: RepRange,
    pub one_rm_kg: f32,
    pub one_rm_source: OneRmSource,
    pub test_load_kg: f32,
    /// Your reps ÷ textbook reps at the same %1RM (1.0 = average).
    pub rep_modifier: f32,
    pub date: String,
}

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Record)]
pub struct WarmupSet {
    pub weight_kg: f32,
    pub reps: u8,
}

/// Step 1 of the test.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct TestPlan {
    pub one_rm_kg: f32,
    /// 80% of 1RM, rounded to what the equipment allows.
    pub test_load_kg: f32,
    pub test_pct: f32,
    pub warmup: Vec<WarmupSet>,
    pub protocol: String,
}

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Record)]
pub struct PctRow {
    pub pct: f32,
    pub weight_kg: f32,
    /// Reps to failure on your curve.
    pub reps: f32,
    /// What the textbook (Epley) predicts.
    pub textbook_reps: f32,
}

/// Step 2 of the test.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct CalibrationResult {
    pub calibration: Calibration,
    pub working_weight_kg: f32,
    pub table: Vec<PctRow>,
    pub notes: Vec<String>,
    /// Plan entries whose rep range and weight changed (when saved).
    pub plans_updated: u32,
}

/// The calibration that applies to an exercise: its own, or borrowed from
/// another exercise for the same muscle.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct CalibrationInfo {
    pub calibration: Calibration,
    pub from_exercise: String,
    pub own: bool,
    pub table: Vec<PctRow>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Record)]
pub struct MyoScheme {
    /// Target reps per mini-set (3–5).
    pub mini_reps: u8,
    /// Most mini-sets per cluster.
    pub mini_max: u8,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum MyoStep {
    Activation,
    MiniSet,
    ClusterDone,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct MyoAdvice {
    pub step: MyoStep,
    pub mini_done: u8,
    pub rest_seconds: u16,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct MuscleShare {
    pub muscle: String,
    pub share: f32,
}

/// Growth: reps → sets → weight. Strength: reps → weight.
#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum Focus {
    Strength,
    Growth,
}

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Record)]
pub struct Prescription {
    /// Minimum sets (always done).
    pub sets: u8,
    pub rep_min: u8,
    pub rep_max: u8,
    pub weight_kg: f32,
    /// Most sets when reps hold up; None = fixed at `sets`.
    pub sets_max: Option<u8>,
    /// Myo-reps: each set is an activation set plus mini-sets. None = straight sets.
    #[uniffi(default = None)]
    pub myo: Option<MyoScheme>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum AdviceKind {
    /// Below the minimum sets: keep going.
    Required,
    /// Reps holding up: another set is worthwhile.
    Optional,
    /// Reps dropped off: fine to stop.
    Stop,
    /// Max sets reached.
    Complete,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct SetAdvice {
    pub kind: AdviceKind,
    pub done: u8,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct SetLog {
    pub weight_kg: f32,
    /// Reps (for myo-reps: of the activation set).
    pub reps: u8,
    pub rir: Option<u8>,
    /// Myo-reps: reps of each mini-set, in order.
    #[uniffi(default = [])]
    pub mini_reps: Vec<u32>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct PlannedExercise {
    pub exercise_id: String,
    pub prescription: Prescription,
    pub rest_seconds: Option<u16>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Plan {
    pub id: String,
    pub letter: String,
    pub name: String,
    pub exercises: Vec<PlannedExercise>,
    /// Set for a stand-in plan (e.g. "A · Hotel" for plan A).
    pub alternative_for: Option<String>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Schedule {
    /// Plan ids in rotation order.
    pub rotation: Vec<String>,
    pub per_week: u8,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Workout {
    pub id: String,
    pub date: String,
    pub plan_id: String,
    pub counts_as: String,
    pub skipped: bool,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct BodyWeight {
    pub date: String,
    pub kg: f32,
}

/// What the Today screen shows about the rotation and the week.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Outlook {
    pub next_plan_id: Option<String>,
    pub alternatives: Vec<String>,
    pub done_today: u32,
    pub week_done: u32,
    pub per_week: u8,
    /// The plans after the next one.
    pub after: Vec<String>,
    /// Today's skip, if any, so the app can offer "undo".
    pub skipped_today: Option<Workout>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct MuscleSets {
    pub muscle: String,
    pub sets: f32,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct WeekVolume {
    pub week_start: String,
    pub muscles: Vec<MuscleSets>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum DecisionKind {
    Increase,
    Hold,
    Retry,
    Deload,
}

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Enum)]
pub enum Decision {
    Increase {
        from_kg: f32,
        to_kg: f32,
    },
    Hold,
    Retry {
        shortfall: f32,
    },
    Deload {
        from_kg: f32,
        to_kg: f32,
        shortfall: f32,
        strikes: u8,
    },
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Recommendation {
    pub decision: Decision,
    pub kind: DecisionKind,
    pub next: Prescription,
    pub reason: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum NoteFlag {
    Pain,
    OffDay,
    Equipment,
}

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Record)]
pub struct Params {
    pub deload_shortfall: f32,
    pub strikes_to_deload: u8,
    pub deload_pct: f32,
    /// Growth focus: "fine to stop" once a set drops below this many reps.
    pub growth_floor: f32,
    /// Average reps in reserve that earns a double weight step.
    pub rir_double_step: f32,
}

/// One row of the Today screen / Log screen queue.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct QueueItem {
    pub exercise: Exercise,
    /// What to do today (weight already progressed or deloaded).
    pub target: Prescription,
    /// Sets from the last time you did this exercise, if any.
    pub last: Option<LastTime>,
    /// The chip on the card; None the first time you do an exercise.
    pub chip: Option<DecisionKind>,
    pub reason: Option<String>,
    pub rest_seconds: Option<u16>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct LastTime {
    pub date: String,
    pub sets: Vec<SetLog>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct LogInput {
    pub exercise_id: String,
    /// Local date from the phone, "YYYY-MM-DD".
    pub date: String,
    pub prescription: Prescription,
    pub sets: Vec<SetLog>,
    pub note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct LogOutcome {
    pub session_id: String,
    pub recommendation: Option<Recommendation>,
    pub flags: Vec<NoteFlag>,
    /// True when the app should show the deload/retry sheet.
    pub needs_choice: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, uniffi::Record)]
pub struct E1rmPoint {
    pub index: u32,
    pub e1rm_kg: f32,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct DecisionEntry {
    pub exercise_name: String,
    pub date: String,
    pub kind: DecisionKind,
    pub reason: String,
    pub from_kg: f32,
    pub to_kg: f32,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct Totals {
    pub sessions: u32,
    pub increases: u32,
    pub deloads: u32,
}

// ---------- AI coach ----------

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum CoachMode {
    /// During a workout: tweak what's left of today.
    MidSession,
    /// Targets for the next time you do an exercise.
    NextSession,
    /// Review the whole plan rotation.
    Plan,
    /// Right after finishing: feedback on the workout + next-time targets.
    AfterWorkout,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum Goal {
    Muscle,
    Strength,
    General,
    FatLoss,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum Experience {
    Beginner,
    Intermediate,
    Advanced,
}

/// About you, for the coach. Everything optional.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct CoachProfile {
    pub goal: Goal,
    pub experience: Experience,
    pub age: Option<u8>,
    pub days_per_week: Option<u8>,
    pub session_minutes: Option<u16>,
    /// Injuries, limits, missing equipment.
    pub limits: String,
    /// Open the coach with a review after each workout.
    pub review_after_workout: bool,
}

/// One past suggestion and whether you applied it.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct CoachLogEntry {
    pub date: String,
    pub label: String,
    pub reason: String,
    pub applied: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum SuggestionKind {
    Today,
    NextSession,
    PlanUpdate,
    PlanAdd,
    PlanRemove,
    PlanSwap,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct CoachWorkoutItem {
    pub exercise_id: String,
    pub target: Prescription,
    pub sets: Vec<SetLog>,
    pub saved: bool,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct CoachWorkout {
    pub plan_id: String,
    pub open_exercise_id: Option<String>,
    pub items: Vec<CoachWorkoutItem>,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct CoachRequest {
    pub mode: CoachMode,
    /// Today, "2026-11-28".
    pub date: String,
    /// Optional free text: "my shoulder feels off", "only 30 min today".
    pub question: Option<String>,
    /// Mid-session only: the running workout.
    pub workout: Option<CoachWorkout>,
}

/// A checked suggestion. Pass it back to `apply_suggestion` unchanged.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct CoachSuggestion {
    /// Used to mark the suggestion applied in the coach's log.
    pub id: String,
    pub kind: SuggestionKind,
    pub plan_id: Option<String>,
    pub plan_letter: Option<String>,
    pub exercise_id: String,
    pub exercise_name: String,
    pub new_exercise_id: Option<String>,
    pub new_exercise_name: Option<String>,
    pub prescription: Option<Prescription>,
    pub reason: String,
    /// "Next time: 3×8–12 @ 62.5 kg".
    pub label: String,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct CoachReply {
    pub summary: String,
    pub suggestions: Vec<CoachSuggestion>,
    /// Suggestions thrown out because they named unknown exercises/plans.
    pub dropped: u32,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct AppliedChange {
    pub message: String,
    /// Today: the new prescription for the running workout (the app applies it).
    pub prescription: Option<Prescription>,
    /// Plan changes: the saved plan.
    pub plan: Option<Plan>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum AiProvider {
    Gemini,
    Claude,
    OpenAi,
    /// Any OpenAI-compatible server: OpenRouter, Mistral, Groq, Ollama, LM Studio…
    Compatible,
}

/// Where an AI connection test stopped.
#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum AiTestStage {
    /// Something missing or malformed in Settings.
    Config,
    /// The key was rejected.
    Auth,
    /// The model name isn't known or allowed.
    Model,
    /// Quota, rate limit or billing.
    Quota,
    /// The provider didn't accept the request.
    Format,
    /// Couldn't reach it, or it had a server problem.
    Network,
    Ok,
}

/// Result of "Test connection" in Settings.
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct AiTestResult {
    pub ok: bool,
    pub stage: AiTestStage,
    pub provider: AiProvider,
    pub model: String,
    /// HTTP status, when there was one.
    pub status: Option<u16>,
    /// Plain-language result: "Connected to Gemini (…) in 840 ms."
    pub message: String,
    /// The provider's own error text, for when you need to dig.
    pub detail: Option<String>,
    pub latency_ms: Option<u32>,
    /// Models this key can use, best first (tap one to use it).
    pub available_models: Vec<String>,
}

/// Settings for the chosen AI provider (each provider keeps its own key and model).
#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct AiSettings {
    pub provider: AiProvider,
    /// "Gemini", "Claude", "ChatGPT", "your AI server".
    pub provider_name: String,
    pub has_key: bool,
    /// "…a1B2" so you can tell which key is in.
    pub key_hint: String,
    pub model: String,
    pub default_model: String,
    /// Compatible only: e.g. https://openrouter.ai/api/v1 or http://192.168.1.20:11434/v1.
    pub base_url: String,
    /// True when the coach can be asked (key, or for Compatible a server + model).
    pub ready: bool,
}

#[derive(Debug, uniffi::Error)]
pub enum LbError {
    Storage { msg: String },
    Network { msg: String },
    Invalid { msg: String },
    NotFound { msg: String },
}

impl std::fmt::Display for LbError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            LbError::Storage { msg } => write!(f, "storage: {msg}"),
            LbError::Network { msg } => write!(f, "network: {msg}"),
            LbError::Invalid { msg } => write!(f, "invalid: {msg}"),
            LbError::NotFound { msg } => write!(f, "not found: {msg}"),
        }
    }
}
impl std::error::Error for LbError {}

impl From<rusqlite::Error> for LbError {
    fn from(e: rusqlite::Error) -> Self {
        LbError::Storage { msg: e.to_string() }
    }
}
impl From<serde_json::Error> for LbError {
    fn from(e: serde_json::Error) -> Self {
        LbError::Storage { msg: e.to_string() }
    }
}
impl From<ureq::Error> for LbError {
    fn from(e: ureq::Error) -> Self {
        LbError::Network { msg: e.to_string() }
    }
}

// ---------- conversions ----------

impl From<core::LoadKind> for LoadKind {
    fn from(k: core::LoadKind) -> Self {
        match k {
            core::LoadKind::Barbell => LoadKind::Barbell,
            core::LoadKind::Dumbbell => LoadKind::Dumbbell,
            core::LoadKind::Machine => LoadKind::Machine,
            core::LoadKind::PlateLoaded => LoadKind::PlateLoaded,
            core::LoadKind::Kettlebell => LoadKind::Kettlebell,
            core::LoadKind::Cable => LoadKind::Cable,
            core::LoadKind::Smith => LoadKind::Smith,
            core::LoadKind::Bodyweight => LoadKind::Bodyweight,
        }
    }
}
impl From<LoadKind> for core::LoadKind {
    fn from(k: LoadKind) -> Self {
        match k {
            LoadKind::Barbell => core::LoadKind::Barbell,
            LoadKind::Dumbbell => core::LoadKind::Dumbbell,
            LoadKind::Machine => core::LoadKind::Machine,
            LoadKind::PlateLoaded => core::LoadKind::PlateLoaded,
            LoadKind::Kettlebell => core::LoadKind::Kettlebell,
            LoadKind::Cable => core::LoadKind::Cable,
            LoadKind::Smith => core::LoadKind::Smith,
            LoadKind::Bodyweight => core::LoadKind::Bodyweight,
        }
    }
}

impl From<core::Exercise> for Exercise {
    fn from(e: core::Exercise) -> Self {
        let myo_eligible = e.myo_eligible();
        Exercise {
            id: e.id,
            name: e.name,
            muscle: e.muscle,
            secondary: e.secondary,
            shares: e.shares.into_iter().map(Into::into).collect(),
            load: e.load.into(),
            focus: e.focus.into(),
            tags: e.tags,
            increment_kg: e.increment_kg,
            min_kg: e.min_kg,
            max_kg: e.max_kg,
            myo_eligible,
            video_url: e.video_url,
            instructions: e.instructions,
            mistakes: e.mistakes,
            movement: e.movement.map(Into::into),
            calibration: e.calibration.map(Into::into),
        }
    }
}
impl From<Exercise> for core::Exercise {
    fn from(e: Exercise) -> Self {
        core::Exercise {
            id: e.id,
            name: e.name,
            muscle: e.muscle,
            secondary: e.secondary,
            shares: e.shares.into_iter().map(Into::into).collect(),
            load: e.load.into(),
            focus: e.focus.into(),
            tags: e.tags,
            increment_kg: e.increment_kg,
            min_kg: e.min_kg,
            max_kg: e.max_kg,
            video_url: e.video_url,
            instructions: e.instructions,
            mistakes: e.mistakes,
            movement: e.movement.map(Into::into),
            calibration: e.calibration.map(Into::into),
        }
    }
}

impl From<core::Prescription> for Prescription {
    fn from(p: core::Prescription) -> Self {
        Prescription {
            sets: p.sets,
            rep_min: p.rep_min,
            rep_max: p.rep_max,
            weight_kg: p.weight_kg,
            sets_max: p.sets_max,
            myo: p.myo.map(|m| MyoScheme { mini_reps: m.mini_reps, mini_max: m.mini_max }),
        }
    }
}
impl From<Prescription> for core::Prescription {
    fn from(p: Prescription) -> Self {
        core::Prescription {
            sets: p.sets,
            rep_min: p.rep_min,
            rep_max: p.rep_max,
            weight_kg: p.weight_kg,
            sets_max: p.sets_max,
            myo: p.myo.map(|m| core::model::MyoScheme { mini_reps: m.mini_reps, mini_max: m.mini_max }),
        }
    }
}

impl From<core::SetLog> for SetLog {
    fn from(s: core::SetLog) -> Self {
        SetLog {
            weight_kg: s.weight_kg,
            reps: s.reps,
            rir: s.rir,
            mini_reps: s.mini_reps.into_iter().map(u32::from).collect(),
        }
    }
}
impl From<SetLog> for core::SetLog {
    fn from(s: SetLog) -> Self {
        core::SetLog {
            weight_kg: s.weight_kg,
            reps: s.reps,
            rir: s.rir,
            mini_reps: s.mini_reps.into_iter().map(|r| r.min(255) as u8).collect(),
        }
    }
}

impl From<core::PlannedExercise> for PlannedExercise {
    fn from(p: core::PlannedExercise) -> Self {
        PlannedExercise {
            exercise_id: p.exercise_id,
            prescription: p.prescription.into(),
            rest_seconds: p.rest_seconds,
        }
    }
}
impl From<PlannedExercise> for core::PlannedExercise {
    fn from(p: PlannedExercise) -> Self {
        core::PlannedExercise {
            exercise_id: p.exercise_id,
            prescription: p.prescription.into(),
            rest_seconds: p.rest_seconds,
        }
    }
}

impl From<core::MuscleShare> for MuscleShare {
    fn from(m: core::MuscleShare) -> Self {
        MuscleShare {
            muscle: m.muscle,
            share: m.share,
        }
    }
}
impl From<MuscleShare> for core::MuscleShare {
    fn from(m: MuscleShare) -> Self {
        core::MuscleShare {
            muscle: m.muscle,
            share: m.share,
        }
    }
}

impl From<core::Schedule> for Schedule {
    fn from(s: core::Schedule) -> Self {
        Schedule {
            rotation: s.rotation,
            per_week: s.per_week,
        }
    }
}
impl From<Schedule> for core::Schedule {
    fn from(s: Schedule) -> Self {
        core::Schedule {
            rotation: s.rotation,
            per_week: s.per_week,
        }
    }
}

impl From<core::Workout> for Workout {
    fn from(w: core::Workout) -> Self {
        Workout {
            id: w.id,
            date: w.date,
            plan_id: w.plan_id,
            counts_as: w.counts_as,
            skipped: w.skipped,
        }
    }
}

impl From<core::BodyWeight> for BodyWeight {
    fn from(b: core::BodyWeight) -> Self {
        BodyWeight {
            date: b.date,
            kg: b.kg,
        }
    }
}

impl From<core::volume::WeekVolume> for WeekVolume {
    fn from(w: core::volume::WeekVolume) -> Self {
        WeekVolume {
            week_start: w.week_start,
            muscles: w
                .muscles
                .into_iter()
                .map(|m| MuscleSets {
                    muscle: m.muscle,
                    sets: m.sets,
                })
                .collect(),
        }
    }
}

impl From<core::Plan> for Plan {
    fn from(p: core::Plan) -> Self {
        Plan {
            id: p.id,
            letter: p.letter,
            name: p.name,
            exercises: p.exercises.into_iter().map(Into::into).collect(),
            alternative_for: p.alternative_for,
        }
    }
}
impl From<Plan> for core::Plan {
    fn from(p: Plan) -> Self {
        core::Plan {
            id: p.id,
            letter: p.letter,
            name: p.name,
            exercises: p.exercises.into_iter().map(Into::into).collect(),
            alternative_for: p.alternative_for,
        }
    }
}

impl From<core::DecisionKind> for DecisionKind {
    fn from(k: core::DecisionKind) -> Self {
        match k {
            core::DecisionKind::Increase => DecisionKind::Increase,
            core::DecisionKind::Hold => DecisionKind::Hold,
            core::DecisionKind::Retry => DecisionKind::Retry,
            core::DecisionKind::Deload => DecisionKind::Deload,
        }
    }
}
impl From<DecisionKind> for core::DecisionKind {
    fn from(k: DecisionKind) -> Self {
        match k {
            DecisionKind::Increase => core::DecisionKind::Increase,
            DecisionKind::Hold => core::DecisionKind::Hold,
            DecisionKind::Retry => core::DecisionKind::Retry,
            DecisionKind::Deload => core::DecisionKind::Deload,
        }
    }
}

impl From<core::Decision> for Decision {
    fn from(d: core::Decision) -> Self {
        match d {
            core::Decision::Increase { from_kg, to_kg } => Decision::Increase { from_kg, to_kg },
            core::Decision::Hold => Decision::Hold,
            core::Decision::Retry { shortfall } => Decision::Retry { shortfall },
            core::Decision::Deload {
                from_kg,
                to_kg,
                shortfall,
                strikes,
            } => Decision::Deload {
                from_kg,
                to_kg,
                shortfall,
                strikes,
            },
        }
    }
}

impl From<core::Recommendation> for Recommendation {
    fn from(r: core::Recommendation) -> Self {
        Recommendation {
            kind: r.decision.kind().into(),
            decision: r.decision.into(),
            next: r.next.into(),
            reason: r.reason,
        }
    }
}

impl From<core::notes::NoteFlag> for NoteFlag {
    fn from(f: core::notes::NoteFlag) -> Self {
        match f {
            core::notes::NoteFlag::Pain => NoteFlag::Pain,
            core::notes::NoteFlag::OffDay => NoteFlag::OffDay,
            core::notes::NoteFlag::Equipment => NoteFlag::Equipment,
        }
    }
}

impl From<core::Params> for Params {
    fn from(p: core::Params) -> Self {
        Params {
            deload_shortfall: p.deload_shortfall,
            strikes_to_deload: p.strikes_to_deload,
            deload_pct: p.deload_pct,
            growth_floor: p.growth_floor,
            rir_double_step: p.rir_double_step,
        }
    }
}

impl From<core::Focus> for Focus {
    fn from(f: core::Focus) -> Self {
        match f {
            core::Focus::Strength => Focus::Strength,
            core::Focus::Growth => Focus::Growth,
        }
    }
}
impl From<Focus> for core::Focus {
    fn from(f: Focus) -> Self {
        match f {
            Focus::Strength => core::Focus::Strength,
            Focus::Growth => core::Focus::Growth,
        }
    }
}

impl From<core::SetAdvice> for SetAdvice {
    fn from(a: core::SetAdvice) -> Self {
        SetAdvice {
            kind: match a.kind {
                core::AdviceKind::Required => AdviceKind::Required,
                core::AdviceKind::Optional => AdviceKind::Optional,
                core::AdviceKind::Stop => AdviceKind::Stop,
                core::AdviceKind::Complete => AdviceKind::Complete,
            },
            done: a.done,
            message: a.message,
        }
    }
}

// ---------- weekly volume from plans + optimizer ----------

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum VolumeStatus {
    Low,
    Ok,
    High,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct PlannedVolume {
    pub muscle: String,
    /// "Lower body" / "Upper body".
    pub group: String,
    /// Fractional sets per week your plans add up to.
    pub sets: f32,
    pub min: f32,
    pub target: f32,
    pub max: f32,
    pub status: VolumeStatus,
    /// The most any single workout gives this muscle.
    pub max_session: f32,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct SetChange {
    pub plan_id: String,
    pub plan_letter: String,
    pub exercise_id: String,
    pub exercise_name: String,
    pub sets_from: u8,
    pub sets_to: u8,
    pub sets_max_from: Option<u8>,
    pub sets_max_to: Option<u8>,
    pub weight_from: f32,
    pub weight_to: f32,
    pub reason: String,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct VolumeSuggestion {
    pub id: String,
    pub muscle: String,
    pub exercise_id: Option<String>,
    pub exercise_name: Option<String>,
    pub plan_id: Option<String>,
    pub plan_letter: Option<String>,
    pub sets: u8,
    pub reason: String,
}

#[derive(Debug, Clone, PartialEq, uniffi::Record)]
pub struct VolumeOptimization {
    pub before: Vec<PlannedVolume>,
    /// With the set changes and every suggestion applied.
    pub after: Vec<PlannedVolume>,
    pub changes: Vec<SetChange>,
    pub suggestions: Vec<VolumeSuggestion>,
    pub not_measured: Vec<String>,
}

impl From<core::optimize::PlannedVolume> for PlannedVolume {
    fn from(v: core::optimize::PlannedVolume) -> Self {
        PlannedVolume {
            muscle: v.muscle,
            group: v.group,
            sets: v.sets,
            min: v.min,
            target: v.target,
            max: v.max,
            status: match v.status {
                core::optimize::VolumeStatus::Low => VolumeStatus::Low,
                core::optimize::VolumeStatus::Ok => VolumeStatus::Ok,
                core::optimize::VolumeStatus::High => VolumeStatus::High,
            },
            max_session: v.max_session,
        }
    }
}

impl From<core::optimize::Optimization> for VolumeOptimization {
    fn from(o: core::optimize::Optimization) -> Self {
        VolumeOptimization {
            before: o.before.into_iter().map(Into::into).collect(),
            after: o.after.into_iter().map(Into::into).collect(),
            changes: o
                .changes
                .into_iter()
                .map(|c| SetChange {
                    plan_id: c.plan_id,
                    plan_letter: c.plan_letter,
                    exercise_id: c.exercise_id,
                    exercise_name: c.exercise_name,
                    sets_from: c.sets_from,
                    sets_to: c.sets_to,
                    sets_max_from: c.sets_max_from,
                    sets_max_to: c.sets_max_to,
                    weight_from: c.weight_from,
                    weight_to: c.weight_to,
                    reason: c.reason,
                })
                .collect(),
            suggestions: o
                .suggestions
                .into_iter()
                .map(|s| VolumeSuggestion {
                    id: s.id,
                    muscle: s.muscle,
                    exercise_id: s.exercise_id,
                    exercise_name: s.exercise_name,
                    plan_id: s.plan_id,
                    plan_letter: s.plan_letter,
                    sets: s.sets,
                    reason: s.reason,
                })
                .collect(),
            not_measured: o.not_measured,
        }
    }
}

// ---------- myo-reps + calibration conversions ----------

impl From<core::model::Movement> for Movement {
    fn from(m: core::model::Movement) -> Self {
        match m {
            core::model::Movement::Compound => Movement::Compound,
            core::model::Movement::Isolation => Movement::Isolation,
        }
    }
}
impl From<Movement> for core::model::Movement {
    fn from(m: Movement) -> Self {
        match m {
            Movement::Compound => core::model::Movement::Compound,
            Movement::Isolation => core::model::Movement::Isolation,
        }
    }
}

use core::calibration as cal;

impl From<cal::EnduranceProfile> for EnduranceProfile {
    fn from(p: cal::EnduranceProfile) -> Self {
        match p {
            cal::EnduranceProfile::LowRep => EnduranceProfile::LowRep,
            cal::EnduranceProfile::Balanced => EnduranceProfile::Balanced,
            cal::EnduranceProfile::HighRep => EnduranceProfile::HighRep,
        }
    }
}
impl From<EnduranceProfile> for cal::EnduranceProfile {
    fn from(p: EnduranceProfile) -> Self {
        match p {
            EnduranceProfile::LowRep => cal::EnduranceProfile::LowRep,
            EnduranceProfile::Balanced => cal::EnduranceProfile::Balanced,
            EnduranceProfile::HighRep => cal::EnduranceProfile::HighRep,
        }
    }
}
impl From<cal::OneRmSource> for OneRmSource {
    fn from(s: cal::OneRmSource) -> Self {
        match s {
            cal::OneRmSource::Tested => OneRmSource::Tested,
            cal::OneRmSource::TopSet { weight_kg, reps, rir } => OneRmSource::TopSet { weight_kg, reps, rir },
        }
    }
}
impl From<OneRmSource> for cal::OneRmSource {
    fn from(s: OneRmSource) -> Self {
        match s {
            OneRmSource::Tested => cal::OneRmSource::Tested,
            OneRmSource::TopSet { weight_kg, reps, rir } => cal::OneRmSource::TopSet { weight_kg, reps, rir },
        }
    }
}
impl From<cal::Calibration> for Calibration {
    fn from(c: cal::Calibration) -> Self {
        Calibration {
            tested_80pct_reps: c.tested_80pct_reps,
            muscle_endurance_profile: c.muscle_endurance_profile.into(),
            custom_rep_range: RepRange { min_reps: c.custom_rep_range.min_reps, max_reps: c.custom_rep_range.max_reps },
            one_rm_kg: c.one_rm_kg,
            one_rm_source: c.one_rm_source.into(),
            test_load_kg: c.test_load_kg,
            rep_modifier: c.rep_modifier,
            date: c.date,
        }
    }
}
impl From<Calibration> for cal::Calibration {
    fn from(c: Calibration) -> Self {
        cal::Calibration {
            tested_80pct_reps: c.tested_80pct_reps,
            muscle_endurance_profile: c.muscle_endurance_profile.into(),
            custom_rep_range: cal::RepRange { min_reps: c.custom_rep_range.min_reps, max_reps: c.custom_rep_range.max_reps },
            one_rm_kg: c.one_rm_kg,
            one_rm_source: c.one_rm_source.into(),
            test_load_kg: c.test_load_kg,
            rep_modifier: c.rep_modifier,
            date: c.date,
        }
    }
}
impl From<cal::PctRow> for PctRow {
    fn from(r: cal::PctRow) -> Self {
        PctRow { pct: r.pct, weight_kg: r.weight_kg, reps: r.reps, textbook_reps: r.textbook_reps }
    }
}
impl From<cal::TestPlan> for TestPlan {
    fn from(t: cal::TestPlan) -> Self {
        TestPlan {
            one_rm_kg: t.one_rm_kg,
            test_load_kg: t.test_load_kg,
            test_pct: t.test_pct,
            warmup: t.warmup.into_iter().map(|(weight_kg, reps)| WarmupSet { weight_kg, reps }).collect(),
            protocol: t.protocol,
        }
    }
}
impl From<core::myo::MyoAdvice> for MyoAdvice {
    fn from(a: core::myo::MyoAdvice) -> Self {
        MyoAdvice {
            step: match a.step {
                core::myo::MyoStep::Activation => MyoStep::Activation,
                core::myo::MyoStep::MiniSet => MyoStep::MiniSet,
                core::myo::MyoStep::ClusterDone => MyoStep::ClusterDone,
            },
            mini_done: a.mini_done,
            rest_seconds: a.rest_seconds,
            message: a.message,
        }
    }
}

// ---------- coach conversions ----------

use core::coach;

impl From<coach::Kind> for SuggestionKind {
    fn from(k: coach::Kind) -> Self {
        match k {
            coach::Kind::Today => SuggestionKind::Today,
            coach::Kind::NextSession => SuggestionKind::NextSession,
            coach::Kind::PlanUpdate => SuggestionKind::PlanUpdate,
            coach::Kind::PlanAdd => SuggestionKind::PlanAdd,
            coach::Kind::PlanRemove => SuggestionKind::PlanRemove,
            coach::Kind::PlanSwap => SuggestionKind::PlanSwap,
        }
    }
}
impl From<SuggestionKind> for coach::Kind {
    fn from(k: SuggestionKind) -> Self {
        match k {
            SuggestionKind::Today => coach::Kind::Today,
            SuggestionKind::NextSession => coach::Kind::NextSession,
            SuggestionKind::PlanUpdate => coach::Kind::PlanUpdate,
            SuggestionKind::PlanAdd => coach::Kind::PlanAdd,
            SuggestionKind::PlanRemove => coach::Kind::PlanRemove,
            SuggestionKind::PlanSwap => coach::Kind::PlanSwap,
        }
    }
}
impl From<CoachMode> for coach::Mode {
    fn from(m: CoachMode) -> Self {
        match m {
            CoachMode::MidSession => coach::Mode::MidSession,
            CoachMode::NextSession => coach::Mode::NextSession,
            CoachMode::Plan => coach::Mode::Plan,
            CoachMode::AfterWorkout => coach::Mode::AfterWorkout,
        }
    }
}
impl From<coach::Suggestion> for CoachSuggestion {
    fn from(s: coach::Suggestion) -> Self {
        CoachSuggestion {
            id: s.id,
            kind: s.kind.into(),
            plan_id: s.plan_id,
            plan_letter: s.plan_letter,
            exercise_id: s.exercise_id,
            exercise_name: s.exercise_name,
            new_exercise_id: s.new_exercise_id,
            new_exercise_name: s.new_exercise_name,
            prescription: s.prescription.map(Into::into),
            reason: s.reason,
            label: s.label,
        }
    }
}
impl From<CoachSuggestion> for coach::Suggestion {
    fn from(s: CoachSuggestion) -> Self {
        coach::Suggestion {
            id: s.id,
            kind: s.kind.into(),
            plan_id: s.plan_id,
            plan_letter: s.plan_letter,
            exercise_id: s.exercise_id,
            exercise_name: s.exercise_name,
            new_exercise_id: s.new_exercise_id,
            new_exercise_name: s.new_exercise_name,
            prescription: s.prescription.map(Into::into),
            reason: s.reason,
            label: s.label,
        }
    }
}
impl From<CoachWorkout> for coach::Workout {
    fn from(w: CoachWorkout) -> Self {
        coach::Workout {
            plan_id: w.plan_id,
            open_exercise_id: w.open_exercise_id,
            items: w
                .items
                .into_iter()
                .map(|i| coach::WorkoutItem {
                    exercise_id: i.exercise_id,
                    target: i.target.into(),
                    sets: i.sets.into_iter().map(Into::into).collect(),
                    saved: i.saved,
                })
                .collect(),
        }
    }
}

impl From<crate::ai::Provider> for AiProvider {
    fn from(p: crate::ai::Provider) -> Self {
        match p {
            crate::ai::Provider::Gemini => AiProvider::Gemini,
            crate::ai::Provider::Claude => AiProvider::Claude,
            crate::ai::Provider::OpenAi => AiProvider::OpenAi,
            crate::ai::Provider::Compatible => AiProvider::Compatible,
        }
    }
}
impl From<AiProvider> for crate::ai::Provider {
    fn from(p: AiProvider) -> Self {
        match p {
            AiProvider::Gemini => crate::ai::Provider::Gemini,
            AiProvider::Claude => crate::ai::Provider::Claude,
            AiProvider::OpenAi => crate::ai::Provider::OpenAi,
            AiProvider::Compatible => crate::ai::Provider::Compatible,
        }
    }
}

impl From<coach::Profile> for CoachProfile {
    fn from(p: coach::Profile) -> Self {
        CoachProfile {
            goal: match p.goal {
                coach::Goal::Muscle => Goal::Muscle,
                coach::Goal::Strength => Goal::Strength,
                coach::Goal::General => Goal::General,
                coach::Goal::FatLoss => Goal::FatLoss,
            },
            experience: match p.experience {
                coach::Experience::Beginner => Experience::Beginner,
                coach::Experience::Intermediate => Experience::Intermediate,
                coach::Experience::Advanced => Experience::Advanced,
            },
            age: p.age,
            days_per_week: p.days_per_week,
            session_minutes: p.session_minutes,
            limits: p.limits,
            review_after_workout: p.review_after_workout,
        }
    }
}
impl From<CoachProfile> for coach::Profile {
    fn from(p: CoachProfile) -> Self {
        coach::Profile {
            goal: match p.goal {
                Goal::Muscle => coach::Goal::Muscle,
                Goal::Strength => coach::Goal::Strength,
                Goal::General => coach::Goal::General,
                Goal::FatLoss => coach::Goal::FatLoss,
            },
            experience: match p.experience {
                Experience::Beginner => coach::Experience::Beginner,
                Experience::Intermediate => coach::Experience::Intermediate,
                Experience::Advanced => coach::Experience::Advanced,
            },
            age: p.age,
            days_per_week: p.days_per_week,
            session_minutes: p.session_minutes,
            limits: p.limits,
            review_after_workout: p.review_after_workout,
        }
    }
}

impl From<crate::ai::Stage> for AiTestStage {
    fn from(s: crate::ai::Stage) -> Self {
        match s {
            crate::ai::Stage::Config => AiTestStage::Config,
            crate::ai::Stage::Auth => AiTestStage::Auth,
            crate::ai::Stage::Model => AiTestStage::Model,
            crate::ai::Stage::Quota => AiTestStage::Quota,
            crate::ai::Stage::Format => AiTestStage::Format,
            crate::ai::Stage::Network => AiTestStage::Network,
            crate::ai::Stage::Ok => AiTestStage::Ok,
        }
    }
}
