//! The Gemini coach, minus the network: what we tell the model, the JSON
//! shape it must answer in, and the checks every suggestion goes through
//! before the app offers an Apply button.
//!
//! The model never changes anything itself. It returns at most three
//! suggestions; [`validate`] drops the ones that name unknown exercises or
//! plans, clamps numbers into sane ranges and snaps weights to what the
//! equipment can actually be set to. The phone applies one only when you tap.

use crate::model::{Exercise, Plan, Prescription, SessionResult};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// What you asked for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Mode {
    /// During a workout: tweak what's left of today.
    MidSession,
    /// After a workout or on the Today screen: targets for next time.
    NextSession,
    /// Look at the whole A/B/C… rotation.
    Plan,
    /// Right after a workout: review it and set up next time.
    AfterWorkout,
}

/// What the lifter wants out of training.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum Goal {
    #[default]
    Muscle,
    Strength,
    /// Stay fit and healthy, no extremes.
    General,
    /// Keep muscle while losing fat (lower recovery, protect performance).
    FatLoss,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum Experience {
    /// Under ~1 year of consistent training.
    Beginner,
    #[default]
    Intermediate,
    /// 4+ years, progress is slow.
    Advanced,
}

/// About the lifter. Everything optional; sent with every question.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Profile {
    #[serde(default)]
    pub goal: Goal,
    #[serde(default)]
    pub experience: Experience,
    #[serde(default)]
    pub age: Option<u8>,
    #[serde(default)]
    pub days_per_week: Option<u8>,
    #[serde(default)]
    pub session_minutes: Option<u16>,
    /// Injuries, limits, equipment notes: "left shoulder impingement, no barbell".
    #[serde(default)]
    pub limits: String,
    /// Open the coach with a review when a workout is finished.
    #[serde(default = "yes")]
    pub review_after_workout: bool,
}

fn yes() -> bool {
    true
}

impl Default for Profile {
    fn default() -> Self {
        Profile {
            goal: Goal::default(),
            experience: Experience::default(),
            age: None,
            days_per_week: None,
            session_minutes: None,
            limits: String::new(),
            review_after_workout: true,
        }
    }
}

impl Profile {
    /// Clamp everything into sane ranges.
    pub fn cleaned(mut self) -> Profile {
        self.age = self.age.filter(|a| (12..=100).contains(a));
        self.days_per_week = self.days_per_week.map(|d| d.clamp(1, 7));
        self.session_minutes = self.session_minutes.map(|m| m.clamp(10, 240));
        self.limits = self.limits.trim().chars().take(300).collect();
        self
    }
}

/// One past suggestion and what happened to it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct LogEntry {
    pub id: String,
    pub date: String,
    pub mode: Mode,
    pub label: String,
    pub reason: String,
    pub applied: bool,
}

/// How many past suggestions the coach remembers.
pub const LOG_KEEP: usize = 20;
/// How many it is shown each time.
pub const LOG_SHOW: usize = 10;

/// What a suggestion does once applied.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
    /// Change an exercise in the running workout (sets / reps / weight).
    Today,
    /// One-off target for the next time you do this exercise.
    NextSession,
    /// Change sets / reps / weight of an exercise in a plan.
    PlanUpdate,
    /// Add an exercise to a plan.
    PlanAdd,
    /// Remove an exercise from a plan.
    PlanRemove,
    /// Replace an exercise in a plan with another, keeping its sets and reps.
    PlanSwap,
}

/// One exercise of the running workout, as the phone sees it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct WorkoutItem {
    pub exercise_id: String,
    pub target: Prescription,
    /// Ticked sets so far (saved or not).
    pub sets: Vec<crate::model::SetLog>,
    /// Already saved with SAVE ✓.
    pub saved: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Workout {
    pub plan_id: String,
    /// The card that's open right now.
    pub open_exercise_id: Option<String>,
    pub items: Vec<WorkoutItem>,
}

/// Everything the model gets to see.
pub struct Context<'a> {
    pub mode: Mode,
    pub today: &'a str,
    pub question: Option<&'a str>,
    pub library: &'a [Exercise],
    pub plans: &'a [Plan],
    /// Recent sessions per exercise, oldest first (we send the last 3).
    pub history: &'a [(String, Vec<SessionResult>)],
    /// Hard sets per muscle logged this calendar week so far.
    pub weekly_sets: &'a [(String, f32)],
    /// Sets per muscle per week the plans add up to.
    pub planned_sets: &'a [(String, f32)],
    pub workout: Option<&'a Workout>,
    pub profile: Option<&'a Profile>,
    /// What the app's own rules plan next time, per exercise:
    /// (exercise id, "3×8–12 @ 62.5 kg", "up" / "hold" / "deload"…, why).
    pub app_next: &'a [(String, String, String, String)],
    /// Recent suggestions, newest last.
    pub log: &'a [LogEntry],
}

/// The model's instructions. Kept short: the context carries the facts.
pub const SYSTEM: &str = "You are the coach inside Lift Buddy, a gym logbook. Coach like an \
evidence-based hypertrophy coach (Menno Henselmans style): full-body friendly, about 10-20 hard \
sets per muscle per week (aim ~12), at most ~6 sets per muscle per session, sets taken close to \
failure, double progression (reps up to the top of the range, then weight). \
Rules: use only exercise ids from `exercises` and plan letters from `plans`. Weights in kg; \
respect each exercise's step_kg, min_kg and max_kg. Prefer small, specific changes; never more \
than 3 suggestions, and none if nothing needs changing. Read the notes (pain, poor sleep, busy \
gym) and be conservative when something hurts: suggest lighter loads or a swap, never pushing \
through pain. `reason` is one short sentence (max 140 characters) the lifter reads in the gym. \
`summary` is at most two short sentences. \
Use the `lifter` profile: their goal, experience, age, how many days and minutes they train, and \
their limits (never suggest exercises that clash with a listed injury or missing equipment). \
`app_plan_next_time` is what the app's own progression rules will do next session anyway: only \
suggest a `next_session` change when you have a reason to differ from it, and say why. \
`your_recent_advice` lists your earlier suggestions and whether the lifter applied them: don't \
repeat advice they skipped unless something changed, and follow up on applied advice (did it work?).";

fn mode_instructions(mode: Mode) -> &'static str {
    match mode {
        Mode::MidSession => "The lifter is mid-workout. Suggest changes to today's remaining work \
(kind `today`: new sets, reps or weight for an exercise in `workout` that is not saved yet), \
based on how the sets so far went. Use `next_session` only if something clearly matters for \
next time.",
        Mode::NextSession => "Suggest targets for the next session of specific exercises (kind \
`next_session`), based on the recent history and notes. Don't repeat what normal double \
progression would do anyway unless you want to change it.",
        Mode::Plan => "Review the plans as a whole: weekly volume per muscle (planned_weekly_sets \
vs. the 10-20 target), exercise choice, balance and session length against the lifter's days per \
week and minutes. Use `plan_update`, `plan_add`, `plan_remove` or `plan_swap`.",
        Mode::AfterWorkout => "The lifter just finished the workout in `workout` (all saved). Give \
honest, specific feedback in `summary`: what went well, what didn't (reps vs. targets, notes). \
Then suggest `next_session` targets only where you'd change what `app_plan_next_time` already \
plans, and a plan change only if the workout showed a clear problem (too long, pain, stalled).",
    }
}

fn rx_json(p: &Prescription) -> Value {
    json!({
        "sets": p.sets,
        "sets_max": p.sets_max,
        "rep_min": p.rep_min,
        "rep_max": p.rep_max,
        "weight_kg": p.weight_kg,
        "myo_reps": p.myo.map(|m| json!({"mini_reps": m.mini_reps, "mini_sets": m.mini_max})),
    })
}

/// The user turn: the question plus all the facts as compact JSON.
pub fn prompt(ctx: &Context) -> String {
    let in_plans: std::collections::HashSet<&str> = ctx
        .plans
        .iter()
        .flat_map(|p| p.exercises.iter().map(|e| e.exercise_id.as_str()))
        .collect();
    let exercises: Vec<Value> = ctx
        .library
        .iter()
        .map(|e| {
            let s = e.steps();
            json!({
                "id": e.id, "name": e.name, "muscle": e.muscle, "helpers": e.secondary,
                "movement": if e.is_isolation() { "isolation" } else { "compound" },
                "step_kg": s.increment_kg, "min_kg": s.min_kg, "max_kg": s.max_kg,
                "in_a_plan": in_plans.contains(e.id.as_str()),
                "calibrated_rep_range": e.calibration.as_ref().map(|c| [c.custom_rep_range.min_reps, c.custom_rep_range.max_reps]),
            })
        })
        .collect();
    let plans: Vec<Value> = ctx
        .plans
        .iter()
        .map(|p| {
            json!({
                "letter": p.letter, "name": p.name,
                "exercises": p.exercises.iter().map(|pe| {
                    let mut v = rx_json(&pe.prescription);
                    v["id"] = json!(pe.exercise_id);
                    v
                }).collect::<Vec<_>>(),
            })
        })
        .collect();
    let history: serde_json::Map<String, Value> = ctx
        .history
        .iter()
        .filter(|(_, h)| !h.is_empty())
        .map(|(id, h)| {
            let recent = h.iter().rev().take(3).rev().map(|s| {
                json!({
                    "date": s.date,
                    "target": format!("{}x{}-{} @ {} kg", s.prescription.sets, s.prescription.rep_min, s.prescription.rep_max, s.prescription.weight_kg),
                    "sets": s.sets.iter().map(|x| {
                        let mut t = format!("{}x{}", x.weight_kg, x.reps);
                        if !x.mini_reps.is_empty() {
                            t += &format!("+{}", x.mini_reps.iter().map(|r| r.to_string()).collect::<Vec<_>>().join("/"));
                        }
                        t
                    }).collect::<Vec<_>>(),
                    "note": s.note,
                })
            }).collect::<Vec<_>>();
            (id.clone(), Value::Array(recent))
        })
        .collect();
    let volume = |v: &[(String, f32)]| -> serde_json::Map<String, Value> {
        v.iter().map(|(m, s)| (m.clone(), json!((s * 10.0).round() / 10.0))).collect()
    };
    let workout = ctx.workout.map(|w| {
        json!({
            "plan": ctx.plans.iter().find(|p| p.id == w.plan_id).map(|p| p.letter.clone()),
            "open_exercise": w.open_exercise_id,
            "exercises": w.items.iter().map(|i| json!({
                "id": i.exercise_id,
                "target": rx_json(&i.target),
                "sets_done": i.sets.iter().map(|x| {
                    let mut t = format!("{}x{}", x.weight_kg, x.reps);
                    if !x.mini_reps.is_empty() {
                        t += &format!("+{}", x.mini_reps.iter().map(|r| r.to_string()).collect::<Vec<_>>().join("/"));
                    }
                    t
                }).collect::<Vec<_>>(),
                "saved": i.saved,
            })).collect::<Vec<_>>(),
        })
    });
    let facts = json!({
        "today": ctx.today,
        "exercises": exercises,
        "plans": plans,
        "recent_history": history,
        "sets_this_week_so_far": volume(ctx.weekly_sets),
        "planned_weekly_sets": volume(ctx.planned_sets),
        "workout": workout,
        "lifter": ctx.profile.map(|p| json!({
            "goal": p.goal, "experience": p.experience, "age": p.age,
            "days_per_week": p.days_per_week, "minutes_per_session": p.session_minutes,
            "limits": if p.limits.is_empty() { Value::Null } else { json!(p.limits) },
        })),
        "app_plan_next_time": ctx.app_next.iter().map(|(id, rx, call, why)| json!({
            "id": id, "target": rx, "call": call, "why": why,
        })).collect::<Vec<_>>(),
        "your_recent_advice": ctx.log.iter().rev().take(LOG_SHOW).rev().map(|l| json!({
            "date": l.date, "advice": l.label, "reason": l.reason,
            "applied": l.applied,
        })).collect::<Vec<_>>(),
    });
    let q = ctx.question.map(str::trim).filter(|q| !q.is_empty());
    format!(
        "{}\n\n{}\n\nFacts (JSON):\n{}",
        mode_instructions(ctx.mode),
        q.map(|q| format!("The lifter asks: \"{}\"", q.chars().take(500).collect::<String>()))
            .unwrap_or_else(|| "No specific question: give your best tune-up.".into()),
        facts
    )
}

/// JSON Schema for `generationConfig.responseJsonSchema`.
pub fn schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "summary": {"type": "string", "description": "One or two short sentences for the lifter."},
            "suggestions": {
                "type": "array",
                "maxItems": 3,
                "items": {
                    "type": "object",
                    "properties": {
                        "kind": {"type": "string", "enum": ["today", "next_session", "plan_update", "plan_add", "plan_remove", "plan_swap"]},
                        "plan": {"type": ["string", "null"], "description": "Plan letter, for plan_* kinds."},
                        "exercise_id": {"type": "string"},
                        "new_exercise_id": {"type": ["string", "null"], "description": "For plan_swap."},
                        "sets": {"type": ["integer", "null"], "minimum": 1, "maximum": 10},
                        "rep_min": {"type": ["integer", "null"], "minimum": 1, "maximum": 50},
                        "rep_max": {"type": ["integer", "null"], "minimum": 1, "maximum": 50},
                        "weight_kg": {"type": ["number", "null"], "minimum": 0, "maximum": 1000},
                        "reason": {"type": "string"}
                    },
                    "required": ["kind", "exercise_id", "reason"]
                }
            }
        },
        "required": ["summary", "suggestions"]
    })
}

/// The model's raw answer.
#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct RawReply {
    pub summary: String,
    #[serde(default)]
    pub suggestions: Vec<RawSuggestion>,
}

#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct RawSuggestion {
    pub kind: Kind,
    #[serde(default)]
    pub plan: Option<String>,
    pub exercise_id: String,
    #[serde(default)]
    pub new_exercise_id: Option<String>,
    #[serde(default)]
    pub sets: Option<i64>,
    #[serde(default)]
    pub rep_min: Option<i64>,
    #[serde(default)]
    pub rep_max: Option<i64>,
    #[serde(default)]
    pub weight_kg: Option<f64>,
    #[serde(default)]
    pub reason: String,
}

/// Parse the model's text. Tolerates ```json fences around it.
pub fn parse(text: &str) -> Result<RawReply, String> {
    let t = text.trim();
    let t = t
        .strip_prefix("```json")
        .or_else(|| t.strip_prefix("```"))
        .map(|x| x.trim_end().trim_end_matches("```"))
        .unwrap_or(t)
        .trim();
    serde_json::from_str(t).map_err(|e| format!("Gemini's answer wasn't in the expected format ({e})"))
}

/// A checked suggestion, ready to show with an Apply button.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Suggestion {
    /// Set by the app when the suggestion is logged; used to mark it applied.
    #[serde(default)]
    pub id: String,
    pub kind: Kind,
    pub plan_id: Option<String>,
    pub plan_letter: Option<String>,
    pub exercise_id: String,
    pub exercise_name: String,
    pub new_exercise_id: Option<String>,
    pub new_exercise_name: Option<String>,
    /// The full new prescription (None for plan_remove).
    pub prescription: Option<Prescription>,
    pub reason: String,
    /// What Apply will do, in a few words: "Next time: 3×8–12 @ 62.5 kg".
    pub label: String,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Reply {
    pub summary: String,
    pub suggestions: Vec<Suggestion>,
    /// Suggestions thrown out because they didn't check out.
    pub dropped: usize,
}

fn fmt_kg(kg: f32) -> String {
    if (kg - kg.round()).abs() < 0.01 {
        format!("{}", kg.round() as i64)
    } else {
        format!("{:.2}", kg).trim_end_matches('0').trim_end_matches('.').to_string()
    }
}

/// "3×8–12 @ 62.5 kg" (myo: "2× myo 12–20 @ 10 kg").
pub fn describe(p: &Prescription) -> String {
    let sets = match (p.myo, p.sets_max) {
        (Some(_), _) => format!("{}× myo ", p.sets),
        (None, Some(m)) if m > p.sets => format!("{}–{}×", p.sets, m),
        _ => format!("{}×", p.sets),
    };
    format!("{sets}{}–{} @ {} kg", p.rep_min, p.rep_max, fmt_kg(p.weight_kg))
}

/// Merge the model's numbers into `base`, clamped and snapped for `e`.
fn merged(base: &Prescription, s: &RawSuggestion, e: &Exercise) -> Prescription {
    let clamp_u8 = |v: Option<i64>, lo: i64, hi: i64, d: u8| v.map(|x| x.clamp(lo, hi) as u8).unwrap_or(d);
    let mut p = *base;
    p.sets = clamp_u8(s.sets, 1, 10, p.sets);
    if s.sets.is_some() {
        p.sets_max = p.sets_max.filter(|m| *m > p.sets);
    }
    p.rep_min = clamp_u8(s.rep_min, 1, 50, p.rep_min);
    p.rep_max = clamp_u8(s.rep_max, 1, 50, p.rep_max);
    if p.rep_min > p.rep_max {
        std::mem::swap(&mut p.rep_min, &mut p.rep_max);
    }
    if let Some(w) = s.weight_kg.filter(|w| w.is_finite() && *w >= 0.0) {
        p.weight_kg = e.steps().snap_nearest(w.min(1000.0) as f32);
    } else {
        p.weight_kg = e.steps().clamp(p.weight_kg);
    }
    if p.myo.is_some() {
        if !e.myo_eligible() {
            p.myo = None;
        } else {
            p.sets = p.sets.min(5);
            p.sets_max = None;
        }
    }
    p
}

/// Check every raw suggestion against the library, the plans and the
/// running workout. Bad ones are dropped (counted in `dropped`).
pub fn validate(raw: RawReply, library: &[Exercise], plans: &[Plan], workout: Option<&Workout>) -> Reply {
    let find = |id: &str| library.iter().find(|e| e.id == id);
    let plan_by_letter = |l: &Option<String>| {
        l.as_deref().and_then(|l| plans.iter().find(|p| p.letter.eq_ignore_ascii_case(l.trim())))
    };
    let mut out = Vec::new();
    let mut dropped = 0;
    for s in raw.suggestions.into_iter().take(3) {
        let Some(e) = find(&s.exercise_id) else {
            dropped += 1;
            continue;
        };
        let reason: String = s.reason.trim().chars().take(200).collect();
        let base_plan_rx = || {
            plans
                .iter()
                .flat_map(|p| &p.exercises)
                .find(|pe| pe.exercise_id == e.id)
                .map(|pe| pe.prescription)
        };
        let made = match s.kind {
            Kind::Today => workout
                .and_then(|w| w.items.iter().find(|i| i.exercise_id == e.id && !i.saved))
                .map(|i| {
                    let p = merged(&i.target, &s, e);
                    Suggestion {
                        id: String::new(),
                        kind: s.kind,
                        plan_id: workout.map(|w| w.plan_id.clone()),
                        plan_letter: None,
                        exercise_id: e.id.clone(),
                        exercise_name: e.name.clone(),
                        new_exercise_id: None,
                        new_exercise_name: None,
                        label: format!("Today: {}", describe(&p)),
                        prescription: Some(p),
                        reason: reason.clone(),
                    }
                }),
            Kind::NextSession => base_plan_rx()
                .or_else(|| workout.and_then(|w| w.items.iter().find(|i| i.exercise_id == e.id)).map(|i| i.target))
                .map(|base| {
                    let p = merged(&base, &s, e);
                    Suggestion {
                        id: String::new(),
                        kind: s.kind,
                        plan_id: None,
                        plan_letter: None,
                        exercise_id: e.id.clone(),
                        exercise_name: e.name.clone(),
                        new_exercise_id: None,
                        new_exercise_name: None,
                        label: format!("Next time: {}", describe(&p)),
                        prescription: Some(p),
                        reason: reason.clone(),
                    }
                }),
            Kind::PlanUpdate | Kind::PlanRemove | Kind::PlanSwap | Kind::PlanAdd => {
                let Some(plan) = plan_by_letter(&s.plan) else {
                    dropped += 1;
                    continue;
                };
                let entry = plan.exercises.iter().find(|pe| pe.exercise_id == e.id);
                let one = |p: Option<Prescription>, label: String, new: Option<&Exercise>| Suggestion {
                    id: String::new(),
                    kind: s.kind,
                    plan_id: Some(plan.id.clone()),
                    plan_letter: Some(plan.letter.clone()),
                    exercise_id: e.id.clone(),
                    exercise_name: e.name.clone(),
                    new_exercise_id: new.map(|n| n.id.clone()),
                    new_exercise_name: new.map(|n| n.name.clone()),
                    prescription: p,
                    reason: reason.clone(),
                    label,
                };
                match (s.kind, entry) {
                    (Kind::PlanUpdate, Some(pe)) => {
                        let p = merged(&pe.prescription, &s, e);
                        (p != pe.prescription).then(|| one(Some(p), format!("Plan {}: {} → {}", plan.letter, e.name, describe(&p)), None))
                    }
                    (Kind::PlanRemove, Some(_)) if plan.exercises.len() > 1 => {
                        Some(one(None, format!("Plan {}: remove {}", plan.letter, e.name), None))
                    }
                    (Kind::PlanSwap, Some(pe)) => s
                        .new_exercise_id
                        .as_deref()
                        .and_then(find)
                        .filter(|n| n.id != e.id && !plan.exercises.iter().any(|x| x.exercise_id == n.id))
                        .map(|n| {
                            // Keep sets/reps; weight from the model, else the lightest setting.
                            let mut base = pe.prescription;
                            base.weight_kg = n.steps().clamp(0.0);
                            let p = merged(&base, &s, n);
                            one(Some(p), format!("Plan {}: {} → {} ({})", plan.letter, e.name, n.name, describe(&p)), Some(n))
                        }),
                    (Kind::PlanAdd, None) => {
                        let base = Prescription {
                            sets: 2,
                            rep_min: 8,
                            rep_max: 12,
                            weight_kg: e.steps().clamp(0.0),
                            sets_max: None,
                            myo: None,
                        };
                        let p = merged(&base, &s, e);
                        Some(one(Some(p), format!("Plan {}: add {} {}", plan.letter, e.name, describe(&p)), None))
                    }
                    _ => None,
                }
            }
        };
        match made {
            Some(x) => out.push(x),
            None => dropped += 1,
        }
    }
    Reply {
        summary: raw.summary.trim().chars().take(400).collect(),
        suggestions: out,
        dropped,
    }
}

/// Apply a plan_* suggestion to the plans; returns the changed plan.
pub fn apply_to_plan(s: &Suggestion, plans: &[Plan]) -> Result<Plan, String> {
    let id = s.plan_id.as_deref().ok_or("no plan on this suggestion")?;
    let mut plan = plans.iter().find(|p| p.id == id).cloned().ok_or("that plan no longer exists")?;
    let pos = plan.exercises.iter().position(|pe| pe.exercise_id == s.exercise_id);
    match s.kind {
        Kind::PlanUpdate => {
            let i = pos.ok_or("that exercise is no longer in the plan")?;
            plan.exercises[i].prescription = s.prescription.ok_or("missing numbers")?;
        }
        Kind::PlanRemove => {
            let i = pos.ok_or("that exercise is no longer in the plan")?;
            if plan.exercises.len() <= 1 {
                return Err("a plan needs at least one exercise".into());
            }
            plan.exercises.remove(i);
        }
        Kind::PlanSwap => {
            let i = pos.ok_or("that exercise is no longer in the plan")?;
            let new = s.new_exercise_id.clone().ok_or("missing the new exercise")?;
            if plan.exercises.iter().any(|pe| pe.exercise_id == new) {
                return Err("the new exercise is already in that plan".into());
            }
            plan.exercises[i].exercise_id = new;
            plan.exercises[i].prescription = s.prescription.ok_or("missing numbers")?;
        }
        Kind::PlanAdd => {
            if pos.is_some() {
                return Err("that exercise is already in the plan".into());
            }
            plan.exercises.push(crate::model::PlannedExercise {
                exercise_id: s.exercise_id.clone(),
                prescription: s.prescription.ok_or("missing numbers")?,
                rest_seconds: Some(90),
            });
        }
        Kind::Today | Kind::NextSession => return Err("not a plan change".into()),
    }
    Ok(plan)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::PlannedExercise;

    fn lib() -> Vec<Exercise> {
        serde_json::from_str(include_str!("../seed/exercises.json")).unwrap()
    }
    fn rx(sets: u8, lo: u8, hi: u8, kg: f32) -> Prescription {
        Prescription { sets, rep_min: lo, rep_max: hi, weight_kg: kg, sets_max: None, myo: None }
    }
    fn plans() -> Vec<Plan> {
        vec![Plan {
            id: "p-a".into(),
            letter: "A".into(),
            name: "Full A".into(),
            exercises: vec![
                PlannedExercise { exercise_id: "leg-press".into(), prescription: rx(3, 6, 10, 120.0), rest_seconds: None },
                PlannedExercise { exercise_id: "lateral-raise-cable".into(), prescription: rx(2, 12, 20, 7.5), rest_seconds: None },
            ],
            alternative_for: None,
        }]
    }
    fn raw(kind: &str, extra: Value) -> RawReply {
        let mut s = json!({"kind": kind, "exercise_id": "leg-press", "reason": "Because."});
        for (k, v) in extra.as_object().unwrap() {
            s[k] = v.clone();
        }
        parse(&json!({"summary": "ok", "suggestions": [s]}).to_string()).unwrap()
    }

    #[test]
    fn parse_tolerates_fences_and_rejects_junk() {
        assert!(parse("```json\n{\"summary\":\"hi\",\"suggestions\":[]}\n```").is_ok());
        assert!(parse("sure! here you go").is_err());
    }

    #[test]
    fn schema_and_prompt_carry_the_facts() {
        let lib = lib();
        let p = plans();
        let ctx = Context {
            mode: Mode::Plan,
            today: "2026-11-28",
            question: Some("Is my volume ok?"),
            library: &lib,
            plans: &p,
            history: &[],
            weekly_sets: &[("Quads".into(), 6.0)],
            planned_sets: &[("Quads".into(), 12.0)],
            workout: None,
            profile: Some(&Profile { goal: Goal::Strength, limits: "left shoulder".into(), ..Profile::default() }),
            app_next: &[("leg-press".into(), "3×6–10 @ 125 kg".into(), "up".into(), "Top of the range".into())],
            log: &[LogEntry { id: "1".into(), date: "2026-11-20".into(), mode: Mode::Plan, label: "Plan A: add Cable crunch".into(), reason: "Abs low".into(), applied: false }],
        };
        let text = prompt(&ctx);
        assert!(text.contains("Is my volume ok?") && text.contains("\"leg-press\"") && text.contains("planned_weekly_sets"));
        assert!(text.contains("\"goal\":\"strength\"") && text.contains("left shoulder"));
        assert!(text.contains("3×6–10 @ 125 kg") && text.contains("Plan A: add Cable crunch"));
        assert_eq!(Profile { age: Some(5), days_per_week: Some(9), ..Profile::default() }.cleaned().days_per_week, Some(7));
        assert_eq!(schema()["properties"]["suggestions"]["maxItems"], 3);
    }

    #[test]
    fn plan_update_is_clamped_and_snapped() {
        let lib = lib();
        let r = validate(raw("plan_update", json!({"plan": "a", "sets": 40, "rep_min": 12, "rep_max": 8, "weight_kg": 123.0})), &lib, &plans(), None);
        assert_eq!(r.dropped, 0);
        let p = r.suggestions[0].prescription.unwrap();
        assert_eq!((p.sets, p.rep_min, p.rep_max), (10, 8, 12));
        let steps = lib.iter().find(|e| e.id == "leg-press").unwrap().steps();
        assert_eq!(p.weight_kg, steps.snap_nearest(123.0));
        let changed = apply_to_plan(&r.suggestions[0], &plans()).unwrap();
        assert_eq!(changed.exercises[0].prescription, p);
    }

    #[test]
    fn unknown_ids_and_plans_are_dropped() {
        let lib = lib();
        let mut r = raw("plan_update", json!({"plan": "Z", "sets": 3}));
        r.suggestions.push(RawSuggestion { exercise_id: "made-up".into(), ..r.suggestions[0].clone() });
        let v = validate(r, &lib, &plans(), None);
        assert!(v.suggestions.is_empty());
        assert_eq!(v.dropped, 2);
        // Today needs a running workout that has the exercise unsaved.
        assert_eq!(validate(raw("today", json!({"weight_kg": 100})), &lib, &plans(), None).dropped, 1);
    }

    #[test]
    fn today_and_swap_and_add() {
        let lib = lib();
        let w = Workout {
            plan_id: "p-a".into(),
            open_exercise_id: Some("leg-press".into()),
            items: vec![WorkoutItem { exercise_id: "leg-press".into(), target: rx(3, 6, 10, 120.0), sets: vec![], saved: false }],
        };
        let t = validate(raw("today", json!({"weight_kg": 110.0, "sets": 2})), &lib, &plans(), Some(&w));
        assert_eq!(t.suggestions[0].prescription.as_ref().unwrap().sets, 2);
        assert!(t.suggestions[0].label.starts_with("Today: 2×6–10 @ 110"));

        let s = validate(raw("plan_swap", json!({"plan": "A", "new_exercise_id": "back-squat", "weight_kg": 80.0})), &lib, &plans(), None);
        let changed = apply_to_plan(&s.suggestions[0], &plans()).unwrap();
        assert_eq!(changed.exercises[0].exercise_id, "back-squat");
        assert_eq!(changed.exercises[0].prescription.rep_min, 6);

        let mut a = raw("plan_add", json!({"plan": "A", "sets": 2, "rep_min": 10, "rep_max": 15}));
        a.suggestions[0].exercise_id = "cable-crunch".into();
        let added = validate(a, &lib, &plans(), None);
        let changed = apply_to_plan(&added.suggestions[0], &plans()).unwrap();
        assert_eq!(changed.exercises.len(), 3);
        // Adding something already there is dropped.
        assert_eq!(validate(raw("plan_add", json!({"plan": "A"})), &lib, &plans(), None).dropped, 1);
    }
}
