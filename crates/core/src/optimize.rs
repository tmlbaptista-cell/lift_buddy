//! Weekly volume per muscle from your *plans*, and an optimizer that nudges
//! sets per exercise towards a target band, adjusts the weight to match,
//! and suggests exercises for muscles your plans don't reach.
//!
//! Targets (fractional sets per muscle per week: main muscle 1, helpers ½):
//! * 10–20 sets is where most hypertrophy programs land. Pelland et al.
//!   (2024) found growth keeps rising with weekly volume, with diminishing
//!   returns. We aim for 12: inside the band, leaving room for the extra sets
//!   the growth rules add when your reps hold up.
//! * Per session, gains flatten out around 11 fractional sets per muscle
//!   (Remmert, Pelland et al., 2025), so no single workout goes above that.
//! * Lower back, abs and upper traps get lots of indirect work from squats,
//!   hinges, rows and bracing, so their targets are lower.
//!
//! Changing sets also changes the weight: more sets → a bit lighter, so the
//! extra sets stay in your rep range; fewer sets → a bit heavier. The rep
//! range stays put: across studies, rep ranges from heavy to light grow muscle
//! about equally when sets are taken close to failure (Plotkin et al., 2022),
//! so the load is what we adjust.

use crate::model::{Exercise, Plan, PlannedExercise, Prescription, Schedule};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct MuscleTarget {
    pub muscle: &'static str,
    pub group: &'static str,
    pub min: f32,
    pub target: f32,
    pub max: f32,
}

const fn t(
    muscle: &'static str,
    group: &'static str,
    min: f32,
    target: f32,
    max: f32,
) -> MuscleTarget {
    MuscleTarget {
        muscle,
        group,
        min,
        target,
        max,
    }
}

pub const LOWER: &str = "Lower body";
pub const UPPER: &str = "Upper body";

/// The muscles Lift Buddy tracks, in display order.
pub const TARGETS: [MuscleTarget; 14] = [
    t("Quads", LOWER, 10.0, 12.0, 20.0),
    t("Hamstrings", LOWER, 10.0, 12.0, 20.0),
    t("Glutes", LOWER, 10.0, 12.0, 20.0),
    t("Calves (Gastrocnemius)", LOWER, 10.0, 12.0, 20.0),
    t("Calves (Soleus)", LOWER, 10.0, 12.0, 20.0),
    t("Lats", UPPER, 10.0, 12.0, 20.0),
    t("Chest", UPPER, 10.0, 12.0, 20.0),
    t("Biceps", UPPER, 10.0, 12.0, 20.0),
    t("Triceps", UPPER, 10.0, 12.0, 20.0),
    t("Rear Delts", UPPER, 10.0, 12.0, 20.0),
    t("Side Delts", UPPER, 10.0, 12.0, 20.0),
    t("Upper Traps", UPPER, 6.0, 8.0, 16.0),
    t("Lower Back", UPPER, 4.0, 6.0, 10.0),
    t("Abs", UPPER, 6.0, 8.0, 16.0),
];

/// Fractional sets per muscle in one workout above which more doesn't help.
pub const SESSION_CAP: f32 = 11.0;
/// Sets one exercise may be given (the minimum sets of its prescription).
/// Past ~4 sets of one exercise a second exercise or a second day is usually
/// the better deal, so sets above 4 cost extra.
pub const SETS_RANGE: (u8, u8) = (1, 5);
/// Planned sets per workout above which sessions get long; soft limit.
pub const SESSION_SETS: f32 = 20.0;

/// Map a free-text muscle name to a tracked one ("Back" → "Lats", "lower back" → "Lower Back").
pub fn canonical(name: &str) -> Option<&'static str> {
    let n = name.trim().to_lowercase();
    if let Some(t) = TARGETS.iter().find(|t| t.muscle.to_lowercase() == n) {
        return Some(t.muscle);
    }
    Some(match n.as_str() {
        "quadriceps" | "quad" => "Quads",
        "hamstring" | "hams" => "Hamstrings",
        "glute" | "glutes max" | "gluteus" => "Glutes",
        "calves" | "calf" | "gastrocnemius" | "gastrocs" => "Calves (Gastrocnemius)",
        "soleus" => "Calves (Soleus)",
        "back" | "lat" | "latissimus" | "upper back" => "Lats",
        "pecs" | "pectorals" => "Chest",
        "bicep" => "Biceps",
        "tricep" => "Triceps",
        "rear delt" | "rear delts" | "rear shoulders" => "Rear Delts",
        "shoulders" | "delts" | "side delt" | "lateral delts" => "Side Delts",
        "traps" | "trapezius" | "upper trap" => "Upper Traps",
        "lower back" | "erectors" | "spinal erectors" => "Lower Back",
        "core" | "abdominals" | "ab" => "Abs",
        _ => return None,
    })
}

/// (tracked muscle, share per set) for an exercise; untracked muscles are dropped.
fn tracked_shares(e: &Exercise) -> Vec<(&'static str, f32)> {
    let mut out: Vec<(&'static str, f32)> = Vec::new();
    for s in e.muscle_shares() {
        if let Some(m) = canonical(&s.muscle) {
            match out.iter_mut().find(|(x, _)| *x == m) {
                Some(slot) => slot.1 = slot.1.max(s.share),
                None => out.push((m, s.share)),
            }
        }
    }
    out
}

/// How many times per week each plan comes round, from the rotation and
/// workouts per week. Alternatives stand in for their main plan and get 0.
pub fn plan_frequency(plans: &[Plan], schedule: &Schedule) -> HashMap<String, f32> {
    let mains: Vec<&Plan> = plans
        .iter()
        .filter(|p| p.alternative_for.is_none())
        .collect();
    let rotation: Vec<&str> = if schedule.rotation.is_empty() {
        mains.iter().map(|p| p.id.as_str()).collect()
    } else {
        schedule
            .rotation
            .iter()
            .map(String::as_str)
            .filter(|id| mains.iter().any(|p| p.id == *id))
            .collect()
    };
    let mut f = HashMap::new();
    if rotation.is_empty() {
        return f;
    }
    let per_slot = schedule.per_week.max(1) as f32 / rotation.len() as f32;
    for id in rotation {
        *f.entry(id.to_string()).or_insert(0.0) += per_slot;
    }
    f
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum VolumeStatus {
    Low,
    Ok,
    High,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlannedVolume {
    pub muscle: String,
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

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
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

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Suggestion {
    /// Stable id so the app can say which suggestions to apply.
    pub id: String,
    pub muscle: String,
    /// `None` when your library has nothing for this muscle yet.
    pub exercise_id: Option<String>,
    pub exercise_name: Option<String>,
    pub plan_id: Option<String>,
    pub plan_letter: Option<String>,
    pub sets: u8,
    pub reason: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Optimization {
    pub before: Vec<PlannedVolume>,
    /// With the set changes and every suggestion applied.
    pub after: Vec<PlannedVolume>,
    pub changes: Vec<SetChange>,
    pub suggestions: Vec<Suggestion>,
    /// Exercises in your plans that train none of the tracked muscles.
    pub not_measured: Vec<String>,
}

/// Weekly fractional sets per tracked muscle from the plans as they are.
pub fn planned_volume(
    plans: &[Plan],
    exercises: &[Exercise],
    schedule: &Schedule,
) -> Vec<PlannedVolume> {
    let freq = plan_frequency(plans, schedule);
    let ex: HashMap<&str, &Exercise> = exercises.iter().map(|e| (e.id.as_str(), e)).collect();
    let mut week: HashMap<&str, f32> = HashMap::new();
    let mut session: HashMap<&str, f32> = HashMap::new();
    for p in plans {
        let f = freq.get(&p.id).copied().unwrap_or(0.0);
        if f == 0.0 {
            continue;
        }
        let mut this: HashMap<&str, f32> = HashMap::new();
        for pe in &p.exercises {
            if let Some(e) = ex.get(pe.exercise_id.as_str()) {
                for (m, share) in tracked_shares(e) {
                    *this.entry(m).or_default() +=
                        pe.prescription.sets as f32 * pe.prescription.volume_per_set() * share;
                }
            }
        }
        for (m, v) in this {
            *week.entry(m).or_default() += v * f;
            let s = session.entry(m).or_default();
            *s = s.max(v);
        }
    }
    TARGETS
        .iter()
        .map(|t| {
            let sets = (week.get(t.muscle).copied().unwrap_or(0.0) * 100.0).round() / 100.0;
            PlannedVolume {
                muscle: t.muscle.into(),
                group: t.group.into(),
                sets,
                min: t.min,
                target: t.target,
                max: t.max,
                status: if sets < t.min - 0.01 {
                    VolumeStatus::Low
                } else if sets > t.max + 0.01 {
                    VolumeStatus::High
                } else {
                    VolumeStatus::Ok
                },
                max_session: session.get(t.muscle).copied().unwrap_or(0.0),
            }
        })
        .collect()
}

/// One adjustable slot: an exercise in a plan that comes round in the rotation.
struct Slot {
    plan: usize,
    item: usize,
    freq: f32,
    shares: Vec<(usize, f32)>, // (index into TARGETS, share)
    sets0: u8,
    /// Volume one set is worth (a myo-rep cluster counts more than 1).
    per_set: f32,
    /// Most sets (clusters) this slot may get.
    max: u8,
}

fn muscle_cost(v: f32, t: &MuscleTarget) -> f32 {
    let band = if v < t.min {
        6.0 * (t.min - v).powi(2)
    } else if v > t.max {
        6.0 * (v - t.max).powi(2)
    } else {
        0.0
    };
    band + 0.35 * (v - t.target).powi(2)
}

const CHANGE_COST: f32 = 0.8;

/// Cost of a full assignment of sets.
fn cost(slots: &[Slot], sets: &[u8], n_plans: usize) -> f32 {
    let mut week = [0f32; TARGETS.len()];
    let mut sess = vec![[0f32; TARGETS.len()]; n_plans];
    for (s, &n) in slots.iter().zip(sets) {
        for &(m, share) in &s.shares {
            week[m] += n as f32 * s.per_set * share * s.freq;
            sess[s.plan][m] += n as f32 * s.per_set * share;
        }
    }
    let mut c: f32 = TARGETS
        .iter()
        .enumerate()
        .filter(|(i, _)| slots.iter().any(|s| s.shares.iter().any(|(m, _)| m == i)))
        .map(|(i, t)| muscle_cost(week[i], t))
        .sum();
    for p in &sess {
        for v in p {
            if *v > SESSION_CAP + 0.01 {
                c += 40.0 * (v - SESSION_CAP).powi(2) + 20.0;
            }
        }
    }
    let mut per_plan = vec![0f32; n_plans];
    for (s, &n) in slots.iter().zip(sets) {
        c += CHANGE_COST * (n as f32 - s.sets0 as f32).abs();
        if n > 4 && n > s.sets0 {
            c += 1.2 * (n - 4.max(s.sets0)) as f32;
        }
        per_plan[s.plan] += n as f32;
    }
    for t in per_plan {
        if t > SESSION_SETS {
            c += 1.5 * (t - SESSION_SETS).powi(2);
        }
    }
    c
}

/// New weight after a change in sets: −2.5% per added set (at most −7.5%),
/// +2% per removed set (at most +5%), snapped to what the equipment allows.
pub fn adjusted_weight(p: &Prescription, sets_to: u8, e: &Exercise) -> f32 {
    let d = sets_to as i32 - p.sets as i32;
    if d == 0 || p.weight_kg <= 0.0 {
        return p.weight_kg;
    }
    let factor = if d > 0 {
        1.0 - (0.025 * d as f32).min(0.075)
    } else {
        1.0 + (0.02 * (-d) as f32).min(0.05)
    };
    let steps = e.steps();
    let target = p.weight_kg * factor;
    let lo = steps.snap_down(target);
    let hi = steps.clamp(lo + steps.increment_kg);
    let mut w = if (hi - target).abs() < (target - lo).abs() {
        hi
    } else {
        lo
    };
    // Adding sets never makes it heavier, removing never lighter, and a big
    // equipment step (say 5 → 3.75 kg) isn't worth it: keep the weight.
    w = if d > 0 {
        w.min(p.weight_kg)
    } else {
        w.max(p.weight_kg)
    };
    if (w - p.weight_kg).abs() > 0.15 * p.weight_kg + 0.01 {
        w = p.weight_kg;
    }
    w
}

fn apply_sets(pe: &mut PlannedExercise, sets_to: u8, e: &Exercise) {
    let p = &mut pe.prescription;
    let gap = p.sets_max.map(|m| m.saturating_sub(p.sets));
    let w = adjusted_weight(p, sets_to, e);
    p.sets = sets_to;
    p.sets_max = gap
        .filter(|g| *g > 0)
        .map(|g| (sets_to + g).min(SETS_RANGE.1 + 1))
        .filter(|m| *m > sets_to);
    p.weight_kg = w;
}

/// Optimize sets per exercise, then suggest exercises for muscles that are
/// still short. Pure: returns what would change; see [`apply`].
pub fn optimize(plans: &[Plan], exercises: &[Exercise], schedule: &Schedule) -> Optimization {
    optimize_with(plans, exercises, schedule, &[])
}

/// Like [`optimize`], leaving out the suggestions whose ids are in `declined`
/// (so the preview always matches what [`apply`] saves).
pub fn optimize_with(
    plans: &[Plan],
    exercises: &[Exercise],
    schedule: &Schedule,
    declined: &[String],
) -> Optimization {
    run(plans, exercises, schedule, declined).0
}

/// Build the adjustable slots of `cur`; baselines come from `base` (same plans, same order).
fn slots_for(
    cur: &[Plan],
    base: &[Plan],
    ex: &HashMap<&str, &Exercise>,
    freq: &HashMap<String, f32>,
) -> Vec<Slot> {
    let idx = |m: &str| TARGETS.iter().position(|t| t.muscle == m);
    let mut slots = Vec::new();
    for (pi, p) in cur.iter().enumerate() {
        let f = freq.get(&p.id).copied().unwrap_or(0.0);
        if f <= 0.0 {
            continue;
        }
        for (ii, pe) in p.exercises.iter().enumerate() {
            let Some(e) = ex.get(pe.exercise_id.as_str()) else {
                continue;
            };
            let shares: Vec<(usize, f32)> = tracked_shares(e)
                .into_iter()
                .filter_map(|(m, s)| idx(m).map(|i| (i, s)))
                .collect();
            if shares.is_empty() {
                continue;
            }
            let sets0 = base[pi]
                .exercises
                .get(ii)
                .map(|b| b.prescription.sets)
                .unwrap_or(pe.prescription.sets);
            let myo = pe.prescription.myo.is_some();
            slots.push(Slot {
                plan: pi,
                item: ii,
                freq: f,
                shares,
                sets0,
                per_set: pe.prescription.volume_per_set(),
                // A myo cluster is 2–3 sets' worth: at most 3 clusters.
                max: if myo { 3.max(sets0) } else { SETS_RANGE.1.max(sets0) },
            });
        }
    }
    slots
}

/// Hill-climb one set at a time from `sets`: cheap, deterministic, and it keeps
/// changes small because every set moved away from the baseline costs a little.
fn climb(slots: &[Slot], mut sets: Vec<u8>, n_plans: usize) -> Vec<u8> {
    let mut best = cost(slots, &sets, n_plans);
    for _ in 0..600 {
        let mut step: Option<(usize, u8, f32)> = None;
        for i in 0..slots.len() {
            let hi = slots[i].max;
            for d in [-1i8, 1] {
                let n = sets[i] as i8 + d;
                if n < SETS_RANGE.0 as i8 || n > hi as i8 {
                    continue;
                }
                let old = sets[i];
                sets[i] = n as u8;
                let c = cost(slots, &sets, n_plans);
                sets[i] = old;
                if c < best - 1e-4 && step.is_none_or(|(_, _, sc)| c < sc) {
                    step = Some((i, n as u8, c));
                }
            }
        }
        match step {
            Some((i, n, c)) => {
                sets[i] = n;
                best = c;
            }
            None => break,
        }
    }
    sets
}

/// `base` with each slot's sets changed to `sets` (weights adjusted from the base).
fn with_sets(
    base: &[Plan],
    slots: &[Slot],
    sets: &[u8],
    ex: &HashMap<&str, &Exercise>,
) -> Vec<Plan> {
    let mut out = base.to_vec();
    for (s, &n) in slots.iter().zip(sets) {
        let pe = &mut out[s.plan].exercises[s.item];
        if n != pe.prescription.sets {
            if let Some(e) = ex.get(pe.exercise_id.as_str()) {
                apply_sets(pe, n, e);
            }
        }
    }
    out
}

fn run(
    plans: &[Plan],
    exercises: &[Exercise],
    schedule: &Schedule,
    declined: &[String],
) -> (Optimization, Vec<Plan>) {
    let before = planned_volume(plans, exercises, schedule);
    let freq = plan_frequency(plans, schedule);
    let ex: HashMap<&str, &Exercise> = exercises.iter().map(|e| (e.id.as_str(), e)).collect();

    let mut not_measured = Vec::new();
    for p in plans {
        for pe in &p.exercises {
            if let Some(e) = ex.get(pe.exercise_id.as_str()) {
                if tracked_shares(e).is_empty() && !not_measured.contains(&e.name) {
                    not_measured.push(e.name.clone());
                }
            }
        }
    }

    // 1. Balance the sets of what's already in your plans.
    let slots = slots_for(plans, plans, &ex, &freq);
    let init: Vec<u8> = slots.iter().map(|s| s.sets0).collect();
    let sets = climb(&slots, init, plans.len());
    let after_plans = with_sets(plans, &slots, &sets, &ex);

    // 2. Suggest exercises for muscles that are still short, then 3. balance
    // again with them in. Repeat while that frees room for more (≤ 3 rounds),
    // so one press of Optimize gets all the way.
    let mut work = after_plans;
    let mut suggestions: Vec<Suggestion> = Vec::new();
    let mut no_room_final: Vec<String> = Vec::new();
    let mut fin = work.clone();
    for _round in 0..3 {
        let mid = planned_volume(&work, exercises, schedule);
        let in_plans: Vec<&str> = work
            .iter()
            .flat_map(|p| p.exercises.iter().map(|e| e.exercise_id.as_str()))
            .collect();
        let mut cur = work.clone();
        let mut short: Vec<&PlannedVolume> = mid
            .iter()
            .filter(|v| v.status == VolumeStatus::Low)
            .collect();
        // Furthest behind first: they get first pick of the room that's left.
        short.sort_by(|a, b| {
            ((b.target - b.sets) / b.target).total_cmp(&((a.target - a.sets) / a.target))
        });
        let adds_before = suggestions
            .iter()
            .filter(|s| s.exercise_id.is_some())
            .count();
        let mut no_room: Vec<String> = Vec::new();
        for v in short {
            let now = planned_volume(&cur, exercises, schedule);
            let Some(nv) = now.iter().find(|x| x.muscle == v.muscle) else {
                continue;
            };
            if nv.sets >= nv.min - 0.01 {
                continue; // an earlier suggestion already covered it
            }
            let deficit = nv.target - nv.sets;
            let direct = |e: &Exercise| {
                tracked_shares(e)
                    .iter()
                    .find(|(m, _)| *m == v.muscle)
                    .map(|x| x.1)
                    .unwrap_or(0.0)
            };
            let group = v.group.as_str();
            let room_for = |p: &Plan, e: &Exercise| -> u8 {
                // Sets this exercise could get in this plan without passing the
                // per-session cap for any muscle, or making the workout too long.
                let mut room = 4u8;
                let mut sess: HashMap<&str, f32> = HashMap::new();
                for pe in &p.exercises {
                    if let Some(x) = ex.get(pe.exercise_id.as_str()) {
                        for (m, sh) in tracked_shares(x) {
                            *sess.entry(m).or_default() +=
                                pe.prescription.sets as f32 * pe.prescription.volume_per_set() * sh;
                        }
                    }
                }
                for (m, sh) in tracked_shares(e) {
                    let left = SESSION_CAP - sess.get(m).copied().unwrap_or(0.0);
                    room = room.min((left / sh).floor().max(0.0) as u8);
                }
                let total: f32 = p
                    .exercises
                    .iter()
                    .map(|pe| pe.prescription.sets as f32)
                    .sum();
                room.min((SESSION_SETS + 4.0 - total).max(0.0) as u8)
            };
            let fits_group = |p: &Plan| {
                p.exercises
                    .iter()
                    .filter_map(|pe| ex.get(pe.exercise_id.as_str()))
                    .filter(|e| {
                        canonical(&e.muscle)
                            .and_then(|m| TARGETS.iter().find(|t| t.muscle == m))
                            .is_some_and(|t| t.group == group)
                    })
                    .count() as f32
            };
            // Best (exercise, plan, sets): unused exercises first, then a used one
            // on another day; plans that train the same half of the body first.
            let mut best: Option<(f32, &Exercise, usize, u8)> = None;
            for e in exercises
                .iter()
                .filter(|e| canonical(&e.muscle) == Some(v.muscle.as_str()))
            {
                let used = in_plans.contains(&e.id.as_str())
                    || cur
                        .iter()
                        .any(|p| p.exercises.iter().any(|pe| pe.exercise_id == e.id));
                for (pi, p) in cur.iter().enumerate() {
                    let f = freq.get(&p.id).copied().unwrap_or(0.0);
                    if f <= 0.0 || p.exercises.iter().any(|pe| pe.exercise_id == e.id) {
                        continue;
                    }
                    if declined.contains(&format!("add:{}:{}", e.id, p.id)) {
                        continue;
                    }
                    let room = room_for(p, e);
                    if room < 2 {
                        continue;
                    }
                    let need = ((deficit / (f * direct(e))).ceil() as u8).clamp(2, 4);
                    let sets = need.min(room);
                    let score = direct(e) * 2.0 + fits_group(p)
                        - 0.4 * p.exercises.len() as f32
                        - if used { 1.5 } else { 0.0 }
                        - 0.1 * pi as f32;
                    if best.is_none_or(|(b, ..)| score > b) {
                        best = Some((score, e, pi, sets));
                    }
                }
            }
            match best {
                Some((_, e, hi, sets)) => {
                    let f = freq.get(&cur[hi].id).copied().unwrap_or(1.0);
                    let plan = &cur[hi];
                    let also = plans
                        .iter()
                        .any(|p| p.exercises.iter().any(|pe| pe.exercise_id == e.id));
                    suggestions.push(Suggestion {
                        id: format!("add:{}:{}", e.id, plan.id),
                        muscle: v.muscle.clone(),
                        exercise_id: Some(e.id.clone()),
                        exercise_name: Some(e.name.clone()),
                        plan_id: Some(plan.id.clone()),
                        plan_letter: Some(plan.letter.clone()),
                        sets,
                        reason: format!(
                            "{} gets {} of {} sets a week. {} {} to plan {}: {} sets{}.",
                            v.muscle,
                            fmt(nv.sets),
                            fmt(nv.target),
                            if also { "Also add" } else { "Add" },
                            e.name,
                            plan.letter,
                            sets,
                            if f > 1.01 {
                                format!(", {}× a week", fmt(f))
                            } else {
                                String::new()
                            }
                        ),
                    });
                    let pe = PlannedExercise {
                        exercise_id: e.id.clone(),
                        prescription: starter_prescription(e, exercises, sets),
                        rest_seconds: Some(90),
                    };
                    cur[hi].exercises.push(pe);
                }
                None => {
                    let has_any = exercises
                        .iter()
                        .any(|e| canonical(&e.muscle) == Some(v.muscle.as_str()));
                    if has_any {
                        no_room.push(v.muscle.clone());
                    } else if !suggestions
                        .iter()
                        .any(|s| s.id == format!("need:{}", v.muscle))
                    {
                        suggestions.push(Suggestion {
                        id: format!("need:{}", v.muscle),
                        muscle: v.muscle.clone(),
                        exercise_id: None,
                        exercise_name: None,
                        plan_id: None,
                        plan_letter: None,
                        sets: 0,
                        reason: format!("{} gets {} of {} sets a week, and your library has no exercise for it yet. Add one in the Library.", v.muscle, fmt(nv.sets), fmt(nv.target)),
                    })
                    }
                }
            }
        }
        no_room_final = no_room;
        // 3. Balance again with the suggestions in, so everything fits together.
        let mut base3 = plans.to_vec();
        for (pi, p) in cur.iter().enumerate() {
            for pe in p.exercises.iter().skip(plans[pi].exercises.len()) {
                base3[pi].exercises.push(pe.clone());
            }
        }
        let slots3 = slots_for(&cur, &base3, &ex, &freq);
        let init3: Vec<u8> = slots3
            .iter()
            .map(|s| cur[s.plan].exercises[s.item].prescription.sets)
            .collect();
        let sets3 = climb(&slots3, init3, cur.len());
        fin = with_sets(&base3, &slots3, &sets3, &ex);

        work = fin.clone();
        if suggestions
            .iter()
            .filter(|s| s.exercise_id.is_some())
            .count()
            == adds_before
        {
            break;
        }
    }
    if !no_room_final.is_empty() {
        let refs: Vec<&str> = no_room_final.iter().map(String::as_str).collect();
        suggestions.push(Suggestion {
            id: "need:room".into(),
            muscle: no_room_final.join(", "),
            exercise_id: None,
            exercise_name: None,
            plan_id: None,
            plan_letter: None,
            sets: 0,
            reason: format!(
                "{} {} still short, and your {} workouts a week are full (about {} sets each). Train {}× a week, or give these muscles sets from ones that are above target.",
                and_list(&refs),
                if refs.len() > 1 { "are" } else { "is" },
                schedule.per_week.max(1),
                SESSION_SETS as u32,
                schedule.per_week.max(1) + 1
            ),
        });
    }

    // Suggested exercises take their final set counts.
    for sg in suggestions.iter_mut() {
        let (Some(eid), Some(pid)) = (&sg.exercise_id, &sg.plan_id) else {
            continue;
        };
        if let Some(pe) = fin
            .iter()
            .find(|p| &p.id == pid)
            .and_then(|p| p.exercises.iter().find(|pe| &pe.exercise_id == eid))
        {
            if pe.prescription.sets != sg.sets {
                sg.reason = sg.reason.replace(
                    &format!(": {} sets", sg.sets),
                    &format!(": {} sets", pe.prescription.sets),
                );
                sg.sets = pe.prescription.sets;
            }
        }
    }

    // What changed in the exercises you already had.
    let mut changes = Vec::new();
    for (pi, plan) in plans.iter().enumerate() {
        for (ii, pe) in plan.exercises.iter().enumerate() {
            let new_pe = &fin[pi].exercises[ii];
            if new_pe.prescription.sets == pe.prescription.sets {
                continue;
            }
            let Some(s) = slots.iter().find(|s| s.plan == pi && s.item == ii) else {
                continue;
            };
            let e = ex[pe.exercise_id.as_str()];
            let n = new_pe.prescription.sets;
            let up = n > s.sets0;
            let wk = planned_volume(plans, exercises, schedule);
            let muscles: Vec<&str> = s
                .shares
                .iter()
                .filter(|(_, sh)| *sh >= 0.5)
                .map(|(m, _)| TARGETS[*m].muscle)
                .filter(|m| {
                    wk.iter().any(|v| {
                        v.muscle == *m
                            && if up {
                                v.sets < v.target
                            } else {
                                v.sets > v.target
                            }
                    })
                })
                .collect();
            let muscles = if muscles.is_empty() {
                vec![TARGETS[s.shares[0].0].muscle]
            } else {
                muscles
            };
            let reason = format!(
                "{} {} {}; weight {}.",
                and_list(&muscles),
                match (up, muscles.len() > 1) {
                    (true, false) => "is under target:",
                    (true, true) => "are under target:",
                    (false, false) => "is over target:",
                    (false, true) => "are over target:",
                },
                if up {
                    format!(
                        "+{} set{}",
                        n - s.sets0,
                        if n - s.sets0 > 1 { "s" } else { "" }
                    )
                } else {
                    format!(
                        "−{} set{}",
                        s.sets0 - n,
                        if s.sets0 - n > 1 { "s" } else { "" }
                    )
                },
                if new_pe.prescription.weight_kg < pe.prescription.weight_kg {
                    "a little lighter so the extra sets stay in your rep range"
                } else if new_pe.prescription.weight_kg > pe.prescription.weight_kg {
                    "a little heavier now you're fresher for each set"
                } else {
                    "unchanged (the next step is too big for this change)"
                }
            );
            changes.push(SetChange {
                plan_id: plan.id.clone(),
                plan_letter: plan.letter.clone(),
                exercise_id: e.id.clone(),
                exercise_name: e.name.clone(),
                sets_from: s.sets0,
                sets_to: n,
                sets_max_from: pe.prescription.sets_max,
                sets_max_to: new_pe.prescription.sets_max,
                weight_from: pe.prescription.weight_kg,
                weight_to: new_pe.prescription.weight_kg,
                reason,
            });
        }
    }

    let opt = Optimization {
        before,
        after: planned_volume(&fin, exercises, schedule),
        changes,
        suggestions,
        not_measured,
    };
    (opt, fin)
}

/// A sensible first prescription for a newly suggested exercise.
/// Uses the exercise's calibrated rep range (or its muscle's) when there is one.
pub fn starter_prescription(e: &Exercise, library: &[Exercise], sets: u8) -> Prescription {
    if crate::calibration::effective(e, library).is_some() {
        return crate::calibration::default_prescription(e, library, sets);
    }
    let (lo, hi) = match canonical(&e.muscle) {
        Some(
            "Calves (Gastrocnemius)"
            | "Calves (Soleus)"
            | "Abs"
            | "Side Delts"
            | "Rear Delts"
            | "Upper Traps",
        ) => (12, 15),
        Some("Quads" | "Hamstrings" | "Glutes" | "Lats" | "Chest") => (8, 12),
        _ => (10, 12),
    };
    Prescription {
        sets,
        rep_min: lo,
        rep_max: hi,
        weight_kg: e.steps().clamp(e.min_kg.unwrap_or(0.0)),
        sets_max: Some((sets + 2).min(6)),
        myo: None,
    }
}

/// The plans with the set changes and every suggestion applied, except the
/// suggestions whose ids are in `declined`. Same result as the preview.
pub fn apply(
    plans: &[Plan],
    exercises: &[Exercise],
    schedule: &Schedule,
    declined: &[String],
) -> Vec<Plan> {
    run(plans, exercises, schedule, declined).1
}

fn and_list(xs: &[&str]) -> String {
    match xs {
        [] => String::new(),
        [a] => a.to_string(),
        [a, b] => format!("{a} and {b}"),
        _ => format!("{} and {}", xs[..xs.len() - 1].join(", "), xs[xs.len() - 1]),
    }
}

fn fmt(v: f32) -> String {
    let r = (v * 10.0).round() / 10.0;
    if r.fract() == 0.0 {
        format!("{}", r as i32)
    } else {
        format!("{r}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Focus, LoadKind, MuscleShare};

    fn ex(
        id: &str,
        muscle: &str,
        secondary: &[&str],
        shares: &[(&str, f32)],
        load: LoadKind,
    ) -> Exercise {
        Exercise {
            id: id.into(),
            name: id.into(),
            muscle: muscle.into(),
            secondary: secondary.iter().map(|s| s.to_string()).collect(),
            shares: shares
                .iter()
                .map(|(m, s)| MuscleShare {
                    muscle: m.to_string(),
                    share: *s,
                })
                .collect(),
            load,
            focus: Focus::Growth,
            tags: vec![],
            increment_kg: None,
            min_kg: None,
            max_kg: None,
            video_url: None,
            instructions: vec![],
            mistakes: vec![],
            calibration: None,
            movement: None,
        }
    }
    fn pe(id: &str, sets: u8, kg: f32) -> PlannedExercise {
        PlannedExercise {
            exercise_id: id.into(),
            prescription: Prescription {
                sets,
                rep_min: 8,
                rep_max: 12,
                weight_kg: kg,
                sets_max: Some(sets + 2),
                myo: None,
            },
            rest_seconds: None,
        }
    }
    fn plan(id: &str, letter: &str, items: Vec<PlannedExercise>) -> Plan {
        Plan {
            id: id.into(),
            letter: letter.into(),
            name: letter.into(),
            exercises: items,
            alternative_for: None,
        }
    }
    fn library() -> Vec<Exercise> {
        use LoadKind::*;
        vec![
            ex("squat", "Quads", &["Glutes", "Lower back"], &[], Barbell),
            ex("rdl", "Hamstrings", &["Glutes", "Lower back"], &[], Barbell),
            ex("bench", "Chest", &["Triceps"], &[], Barbell),
            ex("row", "Back", &["Biceps", "Rear delts"], &[], Machine),
            ex("lateral", "Shoulders", &[], &[], Cable),
            ex("curl", "Biceps", &[], &[], Dumbbell),
            ex("calf", "Calves", &["Calves (Soleus)"], &[], Machine),
            ex("crunch", "Abs", &[], &[], Cable),
            ex("hip-ext", "Hyperextension thing", &[], &[], Bodyweight),
        ]
    }
    fn get<'a>(v: &'a [PlannedVolume], m: &str) -> &'a PlannedVolume {
        v.iter().find(|x| x.muscle == m).unwrap()
    }

    #[test]
    fn aliases_map_to_tracked_muscles() {
        assert_eq!(canonical("Back"), Some("Lats"));
        assert_eq!(canonical("lower back"), Some("Lower Back"));
        assert_eq!(canonical("Calves"), Some("Calves (Gastrocnemius)"));
        assert_eq!(canonical("Shoulders"), Some("Side Delts"));
        assert_eq!(canonical("Forearms"), None);
        assert_eq!(TARGETS.len(), 14);
    }

    #[test]
    fn frequency_follows_rotation_and_per_week() {
        let plans = vec![plan("a", "A", vec![]), plan("b", "B", vec![])];
        let sc = Schedule {
            rotation: vec!["a".into(), "b".into(), "a".into()],
            per_week: 3,
        };
        let f = plan_frequency(&plans, &sc);
        assert!((f["a"] - 2.0).abs() < 1e-5 && (f["b"] - 1.0).abs() < 1e-5);
    }

    #[test]
    fn planned_volume_counts_fractionally_per_week() {
        // Upper/lower split, each twice a week.
        let plans = vec![
            plan("l", "A", vec![pe("squat", 3, 100.0), pe("rdl", 3, 80.0)]),
            plan("u", "B", vec![pe("bench", 3, 80.0), pe("row", 3, 60.0)]),
        ];
        let sc = Schedule {
            rotation: vec!["l".into(), "u".into()],
            per_week: 4,
        };
        let v = planned_volume(&plans, &library(), &sc);
        assert_eq!(get(&v, "Quads").sets, 6.0);
        assert_eq!(get(&v, "Glutes").sets, 6.0); // (3 + 3) × 0.5 × 2
        assert_eq!(get(&v, "Lower Back").sets, 6.0);
        assert_eq!(get(&v, "Lats").sets, 6.0);
        assert_eq!(get(&v, "Rear Delts").sets, 3.0);
        assert_eq!(get(&v, "Quads").status, VolumeStatus::Low);
        assert_eq!(get(&v, "Lower Back").status, VolumeStatus::Ok);
        assert_eq!(get(&v, "Quads").max_session, 3.0);
    }

    #[test]
    fn optimizer_fills_low_muscles_lightens_and_suggests() {
        let plans = vec![
            plan(
                "l",
                "A",
                vec![
                    pe("squat", 2, 100.0),
                    pe("rdl", 2, 80.0),
                    pe("calf", 2, 60.0),
                ],
            ),
            plan(
                "u",
                "B",
                vec![
                    pe("bench", 2, 80.0),
                    pe("row", 2, 60.0),
                    pe("lateral", 2, 10.0),
                    pe("curl", 2, 12.0),
                    pe("hip-ext", 3, 0.0),
                ],
            ),
        ];
        let sc = Schedule {
            rotation: vec!["l".into(), "u".into()],
            per_week: 4,
        };
        let lib = library();
        let o = optimize(&plans, &lib, &sc);

        // Squats were at 4 sets/week for quads: they go up, and get lighter.
        let sq = o
            .changes
            .iter()
            .find(|c| c.exercise_id == "squat")
            .expect("squat changes");
        assert!(sq.sets_to > sq.sets_from);
        assert!(
            sq.weight_to < sq.weight_from && sq.weight_to >= 92.5,
            "{sq:?}"
        );
        assert_eq!(sq.sets_max_to, Some((sq.sets_to + 2).min(SETS_RANGE.1 + 1))); // gap kept, capped
                                                                                  // Every set stays inside the per-session cap.
        assert!(o.after.iter().all(|v| v.max_session <= SESSION_CAP + 0.01));
        // Quads land in band, and nothing tracked is pushed over the top.
        assert!(get(&o.after, "Quads").sets >= 10.0);
        assert!(o.after.iter().all(|v| v.status != VolumeStatus::High));
        // Abs: an exercise exists but isn't in a plan → suggested; triceps only
        // gets half sets from bench; the hyperextension isn't measured.
        let abs = o
            .suggestions
            .iter()
            .find(|s| s.muscle == "Abs")
            .expect("abs suggestion");
        assert_eq!(abs.exercise_id.as_deref(), Some("crunch"));
        assert_eq!(abs.plan_letter.as_deref(), Some("B"));
        assert_eq!(o.not_measured, vec!["hip-ext".to_string()]);
        assert!(get(&o.after, "Abs").sets >= 6.0);

        // Applying gives the same plans the preview promised.
        let applied = apply(&plans, &lib, &sc, &[]);
        let v = planned_volume(&applied, &lib, &sc);
        for (a, b) in v.iter().zip(&o.after) {
            assert!(
                (a.sets - b.sets).abs() < 0.01,
                "{} {} vs {}",
                a.muscle,
                a.sets,
                b.sets
            );
        }
        // Declining a suggestion: the preview and the result both leave it out.
        let no_abs = optimize_with(&plans, &lib, &sc, std::slice::from_ref(&abs.id));
        assert!(no_abs.suggestions.iter().all(
            |s| s.exercise_id.as_deref() != Some("crunch") || s.plan_id.as_deref() != Some("u")
        ));
        let applied2 = apply(&plans, &lib, &sc, std::slice::from_ref(&abs.id));
        assert!(!applied2[1]
            .exercises
            .iter()
            .any(|e| e.exercise_id == "crunch"));
        let v2 = planned_volume(&applied2, &lib, &sc);
        for (a, b) in v2.iter().zip(&no_abs.after) {
            assert!(
                (a.sets - b.sets).abs() < 0.01,
                "{} {} vs {}",
                a.muscle,
                a.sets,
                b.sets
            );
        }
        // And optimizing again is a no-op: it settles.
        let again = optimize(&applied, &lib, &sc);
        assert!(again.changes.is_empty(), "{:?}", again.changes);
    }

    #[test]
    fn too_much_volume_comes_down_and_gets_heavier() {
        let plans = vec![plan("a", "A", vec![pe("curl", 6, 12.0)])];
        let sc = Schedule {
            rotation: vec!["a".into()],
            per_week: 4,
        }; // 24 biceps sets a week
        let o = optimize(&plans, &library(), &sc);
        let c = &o.changes[0];
        assert!(c.sets_to < 6);
        assert!(get(&o.after, "Biceps").sets <= 20.0);
        assert!(c.weight_to >= c.weight_from); // dumbbells: 2 kg steps, so may stay
    }

    #[test]
    fn weight_adjustment_respects_equipment() {
        let mut e = ex("m", "Quads", &[], &[], LoadKind::Machine);
        e.increment_kg = Some(5.0);
        e.min_kg = Some(5.0);
        let p = Prescription {
            sets: 2,
            rep_min: 8,
            rep_max: 12,
            weight_kg: 60.0,
            sets_max: None,
            myo: None,
        };
        assert_eq!(adjusted_weight(&p, 4, &e), 55.0); // −5% → 57 → snaps to 55
        assert_eq!(adjusted_weight(&p, 1, &e), 60.0); // +2% → 61.2 → snaps back to 60
        assert_eq!(adjusted_weight(&p, 2, &e), 60.0);
    }
}

#[cfg(test)]
mod starter_check {
    use super::*;
    use crate::model::Exercise;

    #[test]
    fn starter_plans_get_sensible_advice() {
        let lib: Vec<Exercise> =
            serde_json::from_str(include_str!("../seed/exercises.json")).unwrap();
        let pe = |id: &str, sets: u8, max: u8, lo: u8, hi: u8, kg: f32| PlannedExercise {
            exercise_id: id.into(),
            prescription: Prescription {
                sets,
                rep_min: lo,
                rep_max: hi,
                weight_kg: kg,
                sets_max: (max > sets).then_some(max),
                myo: None,
            },
            rest_seconds: None,
        };
        let plans = vec![
            Plan {
                id: "a".into(),
                letter: "A".into(),
                name: "Push".into(),
                alternative_for: None,
                exercises: vec![
                    pe("bench-press", 3, 3, 6, 8, 40.0),
                    pe("shoulder-press-machine", 2, 4, 8, 10, 20.0),
                    pe("lateral-raise-cable", 2, 4, 12, 15, 5.0),
                    pe("triceps-pushdown", 2, 3, 10, 12, 15.0),
                ],
            },
            Plan {
                id: "b".into(),
                letter: "B".into(),
                name: "Pull".into(),
                alternative_for: None,
                exercises: vec![
                    pe("lat-pulldown", 2, 4, 8, 10, 40.0),
                    pe("seated-row", 2, 4, 8, 10, 35.0),
                    pe("hammer-curl", 2, 3, 10, 12, 10.0),
                ],
            },
            Plan {
                id: "c".into(),
                letter: "C".into(),
                name: "Legs".into(),
                alternative_for: None,
                exercises: vec![
                    pe("back-squat", 3, 3, 6, 8, 40.0),
                    pe("romanian-deadlift", 3, 3, 8, 10, 40.0),
                    pe("leg-curl", 2, 4, 10, 12, 25.0),
                    pe("calf-raise", 2, 4, 12, 15, 40.0),
                ],
            },
        ];
        let sc = Schedule {
            rotation: vec!["a".into(), "b".into(), "c".into()],
            per_week: 3,
        };
        let o = optimize(&plans, &lib, &sc);
        for (b, a) in o.before.iter().zip(&o.after) {
            println!(
                "{:24} {:5.2} -> {:5.2}  (max/session {:4.1})",
                b.muscle, b.sets, a.sets, a.max_session
            );
        }
        for c in &o.changes {
            println!(
                "CHANGE {} {}: {}→{} sets, {}→{} kg — {}",
                c.plan_letter,
                c.exercise_name,
                c.sets_from,
                c.sets_to,
                c.weight_from,
                c.weight_to,
                c.reason
            );
        }
        for s in &o.suggestions {
            println!("SUGGEST {}", s.reason);
        }
        let applied = apply(&plans, &lib, &sc, &[]);
        let again = optimize(&applied, &lib, &sc);
        for c in &again.changes {
            println!(
                "AGAIN-CHANGE {} {}: {}→{}",
                c.plan_letter, c.exercise_name, c.sets_from, c.sets_to
            );
        }
        for s in &again.suggestions {
            println!("AGAIN-SUGGEST {}", s.reason);
        }
        // Once a week per plan, 11 sets/session can't reach 10/week for every muscle,
        // so it should both raise sets and suggest; and never exceed the cap.
        assert!(!o.changes.is_empty() && !o.suggestions.is_empty());
        assert!(o.after.iter().all(|v| v.max_session <= SESSION_CAP + 0.01));
        assert!(
            o.after
                .iter()
                .filter(|v| v.status == VolumeStatus::Low)
                .count()
                < o.before
                    .iter()
                    .filter(|v| v.status == VolumeStatus::Low)
                    .count()
        );
    }

    #[test]
    fn a_myo_cluster_counts_as_more_than_one_set() {
        let lib: Vec<Exercise> = serde_json::from_str(include_str!("../seed/exercises.json")).unwrap();
        let curl = lib.iter().find(|e| e.id == "hammer-curl").unwrap();
        let straight = Prescription { sets: 3, rep_min: 8, rep_max: 12, weight_kg: 14.0, sets_max: None, myo: None };
        let myo = crate::myo::to_myo(&straight, curl).unwrap();
        let plan = |p: Prescription| vec![Plan {
            id: "a".into(),
            letter: "A".into(),
            name: "Arms".into(),
            alternative_for: None,
            exercises: vec![PlannedExercise { exercise_id: "hammer-curl".into(), prescription: p, rest_seconds: None }],
        }];
        let sc = Schedule { rotation: vec!["a".into()], per_week: 2 };
        let b = |p| planned_volume(&plan(p), &lib, &sc).into_iter().find(|v| v.muscle == "Biceps").unwrap().sets;
        assert_eq!(b(straight), 6.0);
        assert_eq!(b(myo), 6.0); // 1 cluster (activation + 4 mini-sets) ≈ 3 sets
        // And the seed library marks squats and bench as not eligible.
        for id in ["back-squat", "bench-press", "romanian-deadlift", "leg-press", "lat-pulldown"] {
            assert!(!lib.iter().find(|e| e.id == id).unwrap().myo_eligible(), "{id}");
        }
        for id in ["lateral-raise-cable", "leg-extension", "cable-fly", "incline-db-curl"] {
            assert!(lib.iter().find(|e| e.id == id).unwrap().myo_eligible(), "{id}");
        }
    }
}
