//! The 80% 1RM rep-range calibration test (after Menno Henselmans'
//! %1RM programming).
//!
//! How many reps you can do at a given %1RM varies a lot between people and
//! between exercises: fast-twitch-dominant muscles fatigue quickly, endurant
//! ones keep going. Population formulas (Epley, Brzycki) assume ~7–8 reps at
//! 80%. This test measures yours:
//!
//! 1. Get a 1RM: tested, or estimated from a heavy top set of 1–3 reps.
//! 2. Warm up, then one all-out set at 80% of it, to technical failure.
//! 3. The reps you got (`R80`) set your profile and rep range, and a
//!    per-exercise modifier that bends the %1RM ↔ reps curve to fit you.
//!
//! Profiles: `R80 ≤ 6` low-rep (fast-twitch), `7–9` balanced, `≥ 10`
//! high-rep (endurance).
//!
//! The curve: Epley predicts `reps = 30 · (1/p − 1)` at fraction `p` of 1RM.
//! We scale it by `k = R80 / reps_Epley(test %)`, so `reps(p) = k · 30 · (1/p − 1)`
//! goes through your measured point; `k = 1` is the textbook lifter.

use crate::model::{Exercise, Plan, Prescription};
use serde::{Deserialize, Serialize};

pub const TEST_PCT: f32 = 0.80;

pub const PROTOCOL: &str = "Warm up thoroughly, perform 1 max-effort set at 80% of your 1RM to technical failure, and log your reps to tailor your optimal rep range.";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EnduranceProfile {
    /// R80 ≤ 6: fast-twitch, low endurance.
    LowRep,
    /// R80 7–9: average.
    Balanced,
    /// R80 ≥ 10: endurance, high capillary density.
    HighRep,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct RepRange {
    pub min_reps: u8,
    pub max_reps: u8,
}

/// Where the 1RM came from.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum OneRmSource {
    Tested,
    TopSet { weight_kg: f32, reps: u8, rir: u8 },
}

/// Stored on the exercise.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Calibration {
    pub tested_80pct_reps: u8,
    pub muscle_endurance_profile: EnduranceProfile,
    pub custom_rep_range: RepRange,
    pub one_rm_kg: f32,
    pub one_rm_source: OneRmSource,
    /// The load actually used (80% rounded to the equipment).
    pub test_load_kg: f32,
    /// Your reps ÷ textbook reps at the test load. 1.0 = average.
    pub rep_modifier: f32,
    /// "2026-11-17".
    pub date: String,
}

impl Calibration {
    pub fn validate(&self) -> Result<(), String> {
        if !(1..=40).contains(&self.tested_80pct_reps) {
            return Err("reps at 80% must be 1–40".into());
        }
        if !(self.one_rm_kg > 0.0 && self.one_rm_kg <= 1000.0) {
            return Err("1RM must be 0–1000 kg".into());
        }
        let r = self.custom_rep_range;
        if r.min_reps == 0 || r.min_reps > r.max_reps || r.max_reps > 50 {
            return Err("calibrated rep range is invalid".into());
        }
        if !(0.2..=5.0).contains(&self.rep_modifier) {
            return Err("rep modifier out of range".into());
        }
        Ok(())
    }

    /// Reps to failure you'd expect at `pct` of 1RM (0.5–1.0).
    pub fn reps_at(&self, pct: f32) -> f32 {
        reps_at(pct, self.rep_modifier)
    }
}

/// Reps to failure at fraction `pct` of 1RM, on a curve scaled by `k`.
pub fn reps_at(pct: f32, k: f32) -> f32 {
    if pct >= 1.0 {
        return 1.0;
    }
    (30.0 * (1.0 / pct.max(0.3) - 1.0) * k).max(1.0)
}

/// Fraction of 1RM at which you'd reach failure at `reps` (inverse of [`reps_at`]).
pub fn pct_for_reps(reps: u8, k: f32) -> f32 {
    if reps <= 1 {
        return 1.0;
    }
    1.0 / (1.0 + reps as f32 / (30.0 * k.max(0.05)))
}

/// Estimated 1RM from `reps` to failure at `weight`, on your curve (`k`).
pub fn e1rm(weight_kg: f32, reps: u8, k: f32) -> f32 {
    if reps <= 1 {
        return weight_kg;
    }
    weight_kg * (1.0 + reps as f32 / (30.0 * k.max(0.05)))
}

/// 1RM from a heavy top set of 1–3 reps (reps in reserve count as reps
/// you could have done). Epley; at 1–3 reps the formulas barely differ.
pub fn one_rm_from_top_set(weight_kg: f32, reps: u8, rir: u8) -> Result<f32, String> {
    if !(1..=3).contains(&reps) {
        return Err("use a heavy top set of 1–3 reps".into());
    }
    if rir > 2 {
        return Err("the top set should be close to max (0–2 reps in reserve)".into());
    }
    if !(weight_kg > 0.0 && weight_kg <= 1000.0) {
        return Err("weight must be 0–1000 kg".into());
    }
    Ok(e1rm(weight_kg, reps + rir, 1.0))
}

/// Profile and default rep range for training at ~80% from your reps at 80%.
pub fn classify(r80: u8) -> (EnduranceProfile, RepRange) {
    match r80 {
        0..=6 => (
            EnduranceProfile::LowRep,
            if r80 >= 5 { RepRange { min_reps: 4, max_reps: 6 } } else { RepRange { min_reps: r80.saturating_sub(1).max(1), max_reps: r80.max(2) } },
        ),
        7..=9 => (EnduranceProfile::Balanced, RepRange { min_reps: 7, max_reps: 9 }),
        _ => (EnduranceProfile::HighRep, RepRange { min_reps: (r80 - 1).max(10), max_reps: r80.max(12) }),
    }
}

/// Step 1: the test plan for a 1RM.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TestPlan {
    pub one_rm_kg: f32,
    /// 80% of it, rounded to the nearest weight your equipment allows.
    pub test_load_kg: f32,
    /// The test load as a fraction of 1RM after rounding (≈ 0.8).
    pub test_pct: f32,
    /// Suggested warm-up sets: (kg, reps).
    pub warmup: Vec<(f32, u8)>,
    pub protocol: String,
}

pub fn test_plan(e: &Exercise, one_rm_kg: f32) -> Result<TestPlan, String> {
    if !(one_rm_kg > 0.0 && one_rm_kg <= 1000.0) {
        return Err("1RM must be 0–1000 kg".into());
    }
    let steps = e.steps();
    let test = steps.snap_nearest(one_rm_kg * TEST_PCT);
    let mut warmup: Vec<(f32, u8)> = Vec::new();
    for (pct, reps) in [(0.4, 10u8), (0.6, 5), (0.7, 2)] {
        let w = steps.snap_down(one_rm_kg * pct);
        if w > 0.0 && w < test && warmup.last().is_none_or(|(lw, _)| w > *lw) {
            warmup.push((w, reps));
        }
    }
    Ok(TestPlan { one_rm_kg, test_load_kg: test, test_pct: test / one_rm_kg, warmup, protocol: PROTOCOL.into() })
}

/// %1RM ↔ reps for one row of the comparison table.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct PctRow {
    pub pct: f32,
    pub weight_kg: f32,
    /// Reps to failure on your curve.
    pub reps: f32,
    /// What the textbook (Epley) predicts.
    pub textbook_reps: f32,
}

/// Step 2: the result of the test.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CalibrationResult {
    pub calibration: Calibration,
    /// Weight that puts you in your new range with ~1 rep in reserve.
    pub working_weight_kg: f32,
    pub table: Vec<PctRow>,
    pub notes: Vec<String>,
}

pub fn calibrate(e: &Exercise, one_rm_kg: f32, source: OneRmSource, r80: u8, date: &str) -> Result<CalibrationResult, String> {
    if !(1..=40).contains(&r80) {
        return Err("reps at 80% must be 1–40".into());
    }
    let plan = test_plan(e, one_rm_kg)?;
    let textbook = reps_at(plan.test_pct, 1.0);
    let k = (r80 as f32 / textbook).clamp(0.2, 5.0);
    let (profile, range) = classify(r80);
    let cal = Calibration {
        tested_80pct_reps: r80,
        muscle_endurance_profile: profile,
        custom_rep_range: range,
        one_rm_kg,
        one_rm_source: source,
        test_load_kg: plan.test_load_kg,
        rep_modifier: (k * 100.0).round() / 100.0,
        date: date.into(),
    };
    let steps = e.steps();
    let table = [0.70, 0.75, 0.80, 0.85, 0.90]
        .iter()
        .map(|&p| PctRow {
            pct: p,
            weight_kg: steps.snap_nearest(one_rm_kg * p),
            reps: (reps_at(p, cal.rep_modifier) * 10.0).round() / 10.0,
            textbook_reps: (reps_at(p, 1.0) * 10.0).round() / 10.0,
        })
        .collect();
    let mut notes = Vec::new();
    match profile {
        EnduranceProfile::LowRep => {
            notes.push(format!("Low-rep profile: {} reps at 80% (textbook ~{}). Heavier, lower-rep work suits this muscle.", r80, textbook.round()));
            notes.push("High-rep sets (>12) may cost disproportionate recovery fatigue here.".into());
        }
        EnduranceProfile::Balanced => notes.push(format!("Balanced profile: {} reps at 80%, close to the textbook ~{}.", r80, textbook.round())),
        EnduranceProfile::HighRep => notes.push(format!("High-rep profile: {} reps at 80% (textbook ~{}). This muscle tolerates and needs more reps per set.", r80, textbook.round())),
    }
    if e.myo_eligible() && profile != EnduranceProfile::LowRep {
        notes.push("A good fit for myo-reps.".into());
    }
    Ok(CalibrationResult { working_weight_kg: working_weight(&cal, e), calibration: cal, table, notes })
}

/// Weight for your calibrated range: failure at `max_reps + 1`, so the top of
/// the range is ~1 rep short of failure.
pub fn working_weight(c: &Calibration, e: &Exercise) -> f32 {
    e.steps().snap_down(c.one_rm_kg * pct_for_reps(c.custom_rep_range.max_reps + 1, c.rep_modifier))
}

/// Calibration that applies to `e`: its own, or else the most recent one of
/// another exercise for the same main muscle (a muscle-group profile).
/// Returns it with the name of the exercise it came from.
pub fn effective<'a>(e: &'a Exercise, library: &'a [Exercise]) -> Option<(&'a Calibration, &'a str)> {
    if let Some(c) = &e.calibration {
        return Some((c, e.name.as_str()));
    }
    let m = crate::optimize::canonical(&e.muscle);
    library
        .iter()
        .filter(|x| x.id != e.id && m.is_some() && crate::optimize::canonical(&x.muscle) == m)
        .filter_map(|x| x.calibration.as_ref().map(|c| (c, x.name.as_str())))
        .max_by(|a, b| a.0.date.cmp(&b.0.date))
}

/// A fresh straight-set prescription for `e`: calibrated rep range (own or
/// muscle profile) if there is one, else 8–12.
pub fn default_prescription(e: &Exercise, library: &[Exercise], sets: u8) -> Prescription {
    let (lo, hi, w) = match effective(e, library) {
        Some((c, _)) if e.calibration.is_some() => (c.custom_rep_range.min_reps, c.custom_rep_range.max_reps, working_weight(c, e)),
        Some((c, _)) => (c.custom_rep_range.min_reps, c.custom_rep_range.max_reps, e.steps().clamp(e.min_kg.unwrap_or(0.0))),
        None if e.focus == crate::model::Focus::Strength => (5, 8, e.steps().clamp(e.min_kg.unwrap_or(0.0))),
        None => (8, 12, e.steps().clamp(e.min_kg.unwrap_or(0.0))),
    };
    let heavy = e.focus == crate::model::Focus::Strength && hi <= 8;
    let sets_max = if heavy { None } else { Some((sets + 2).min(6)) };
    Prescription { sets, rep_min: lo, rep_max: hi, weight_kg: w, sets_max, myo: None }
}

/// Plans with the calibrated range (and matching weight) on every straight-set
/// use of the exercise. Myo-rep clusters keep their 12–20 activation range.
pub fn apply_to_plans(plans: &[Plan], e: &Exercise) -> Vec<Plan> {
    let Some(c) = &e.calibration else { return plans.to_vec() };
    let w = working_weight(c, e);
    plans
        .iter()
        .map(|p| {
            let mut p = p.clone();
            for pe in p.exercises.iter_mut().filter(|pe| pe.exercise_id == e.id && pe.prescription.myo.is_none()) {
                pe.prescription.rep_min = c.custom_rep_range.min_reps;
                pe.prescription.rep_max = c.custom_rep_range.max_reps;
                pe.prescription.weight_kg = w;
            }
            p
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Focus, LoadKind, PlannedExercise};

    fn bench() -> Exercise {
        Exercise {
            id: "bench".into(),
            name: "Bench press".into(),
            muscle: "Chest".into(),
            secondary: vec!["Triceps".into()],
            shares: vec![],
            load: LoadKind::Barbell,
            focus: Focus::Growth,
            tags: vec![],
            increment_kg: None,
            min_kg: Some(20.0),
            max_kg: None,
            video_url: None,
            instructions: vec![],
            mistakes: vec![],
            movement: None,
            calibration: None,
        }
    }

    #[test]
    fn profiles_follow_the_spec() {
        assert_eq!(classify(5), (EnduranceProfile::LowRep, RepRange { min_reps: 4, max_reps: 6 }));
        assert_eq!(classify(6).0, EnduranceProfile::LowRep);
        assert_eq!(classify(3).1, RepRange { min_reps: 2, max_reps: 3 });
        assert_eq!(classify(7), (EnduranceProfile::Balanced, RepRange { min_reps: 7, max_reps: 9 }));
        assert_eq!(classify(9).0, EnduranceProfile::Balanced);
        assert_eq!(classify(10), (EnduranceProfile::HighRep, RepRange { min_reps: 10, max_reps: 12 }));
        assert_eq!(classify(15).1, RepRange { min_reps: 14, max_reps: 15 });
    }

    #[test]
    fn test_load_is_rounded_to_the_plates() {
        let p = test_plan(&bench(), 101.0).unwrap();
        assert_eq!(p.test_load_kg, 80.0); // 80.8 → nearest 2.5 kg step
        assert!(p.warmup.iter().all(|(w, _)| *w < 80.0));
        assert!((one_rm_from_top_set(100.0, 2, 0).unwrap() - 106.67).abs() < 0.01);
        assert!(one_rm_from_top_set(100.0, 5, 0).is_err());
    }

    #[test]
    fn the_curve_goes_through_your_point() {
        let e = bench();
        let r = calibrate(&e, 100.0, OneRmSource::Tested, 5, "2026-11-17").unwrap();
        let c = &r.calibration;
        assert_eq!(c.muscle_endurance_profile, EnduranceProfile::LowRep);
        assert!((c.reps_at(0.8) - 5.0).abs() < 0.1, "{}", c.reps_at(0.8));
        assert!(c.rep_modifier < 1.0);
        // Fewer reps than the textbook everywhere on the curve.
        assert!(r.table.iter().all(|row| row.reps <= row.textbook_reps));
        assert!(r.notes.iter().any(|n| n.contains(">12")));
        // Working weight for 4–6 with a rep in reserve: failure at 7 reps on
        // this lifter's curve ≈ 74% of 1RM, snapped down to 2.5 kg steps.
        assert_eq!(r.working_weight_kg, 72.5);

        let hi = calibrate(&e, 100.0, OneRmSource::Tested, 12, "2026-11-17").unwrap();
        assert_eq!(hi.calibration.custom_rep_range, RepRange { min_reps: 11, max_reps: 12 });
        assert!(hi.calibration.rep_modifier > 1.5);
        // Same %1RM, more reps: the 12-rep weight is heavier for this lifter.
        let lo_w = working_weight(&calibrate(&e, 100.0, OneRmSource::Tested, 7, "x").unwrap().calibration, &e);
        assert!(hi.working_weight_kg <= lo_w + 10.0);
    }

    #[test]
    fn calibration_reaches_plans_and_new_prescriptions() {
        let mut e = bench();
        e.calibration = Some(calibrate(&e, 100.0, OneRmSource::Tested, 11, "2026-11-17").unwrap().calibration);
        let plan = Plan {
            id: "a".into(),
            letter: "A".into(),
            name: "Push".into(),
            alternative_for: None,
            exercises: vec![PlannedExercise {
                exercise_id: "bench".into(),
                prescription: Prescription { sets: 3, rep_min: 6, rep_max: 8, weight_kg: 80.0, sets_max: None, myo: None },
                rest_seconds: None,
            }],
        };
        let out = apply_to_plans(&[plan], &e);
        let p = out[0].exercises[0].prescription;
        assert_eq!((p.rep_min, p.rep_max), (10, 12));
        assert!(p.weight_kg < 80.0);

        // Another chest exercise with no test of its own borrows the range.
        let mut fly = bench();
        fly.id = "fly".into();
        fly.name = "Cable fly".into();
        fly.calibration = None;
        let lib = vec![e.clone(), fly.clone()];
        assert_eq!(effective(&fly, &lib).map(|(_, from)| from), Some("Bench press"));
        let d = default_prescription(&fly, &lib, 3);
        assert_eq!((d.rep_min, d.rep_max), (10, 12));
    }
}
