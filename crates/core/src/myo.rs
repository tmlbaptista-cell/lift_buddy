//! Myo-reps (Børge Fagerli): one activation set to 1–2 reps in reserve,
//! then mini-sets of 3–5 reps separated by 3–5 deep breaths (~15 s), until a
//! mini-set falls short of the target or the maximum is reached.
//!
//! Trials comparing rest-pause/myo-reps with straight sets find similar
//! growth in much less time (Prestes et al. 2019; myo-reps vs 3 straight sets
//! in trained men, 2025). It is offered only for isolation exercises: see
//! [`Exercise::myo_eligible`].

use crate::calibration;
use crate::model::{Exercise, MyoScheme, Prescription, SetLog};
use serde::{Deserialize, Serialize};

/// Activation-set rep range for myo-reps.
pub const ACTIVATION: (u8, u8) = (12, 20);
/// Mini-sets per cluster, at most.
pub const MINI_MAX: u8 = 4;
/// Rest between mini-sets: 3–5 deep breaths.
pub const MINI_REST_SECONDS: u16 = 15;

/// Mini-set target: about a quarter of the activation reps, 3–5.
pub fn mini_target(rep_min: u8) -> u8 {
    ((rep_min as f32 / 4.0).round() as u8).clamp(3, 5)
}

/// The myo-rep version of a straight-set prescription: 12–20 rep activation
/// set at the matching (lighter) weight, one cluster per ~3 straight sets.
/// Returns `None` when the exercise isn't eligible.
pub fn to_myo(p: &Prescription, e: &Exercise) -> Option<Prescription> {
    if !e.myo_eligible() {
        return None;
    }
    if p.myo.is_some() {
        return Some(*p);
    }
    let per = 1.0 + crate::model::MINI_SET_SHARE * MINI_MAX as f32;
    let clusters = ((p.sets as f32 / per).round() as u8).clamp(1, 3);
    let (lo, hi) = ACTIVATION;
    Some(Prescription {
        sets: clusters,
        rep_min: lo,
        rep_max: hi,
        weight_kg: reload(p, lo.saturating_add(hi) / 2, e),
        sets_max: None,
        myo: Some(MyoScheme { mini_reps: mini_target(lo), mini_max: MINI_MAX }),
    })
}

/// Back to straight sets: ~3 sets per cluster, your calibrated rep range
/// (or 8–12), weight to match.
pub fn to_straight(p: &Prescription, e: &Exercise) -> Prescription {
    if p.myo.is_none() {
        return *p;
    }
    let (lo, hi) = e.calibration.as_ref().map(|c| (c.custom_rep_range.min_reps, c.custom_rep_range.max_reps)).unwrap_or((8, 12));
    let sets = (p.sets as f32 * p.volume_per_set()).round().clamp(2.0, 5.0) as u8;
    Prescription {
        sets,
        rep_min: lo,
        rep_max: hi,
        weight_kg: reload(p, (lo + hi) / 2, e),
        sets_max: Some((sets + 1).min(6)),
        myo: None,
    }
}

/// Weight for a new rep target, from the old one, via the estimated 1RM
/// (personal rep curve if this exercise has been calibrated).
fn reload(p: &Prescription, target_reps: u8, e: &Exercise) -> f32 {
    if p.weight_kg <= 0.0 {
        return p.weight_kg;
    }
    let k = e.calibration.as_ref().map(|c| c.rep_modifier).unwrap_or(1.0);
    // Old prescription's mid-range, ~1 rep in reserve.
    let old_reps = (p.rep_min + p.rep_max) / 2 + 1;
    let one_rm = calibration::e1rm(p.weight_kg, old_reps, k);
    let w = one_rm * calibration::pct_for_reps(target_reps + 1, k);
    e.steps().snap_down(w)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MyoStep {
    /// Do the activation set.
    Activation,
    /// Breathe 3–5 times, then a mini-set.
    MiniSet,
    /// This cluster is over (a mini-set fell short, or the maximum is done).
    ClusterDone,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MyoAdvice {
    pub step: MyoStep,
    /// Mini-sets done in this cluster.
    pub mini_done: u8,
    pub rest_seconds: u16,
    pub message: String,
}

/// What to do next inside one cluster, given what's logged so far.
pub fn advice(p: &Prescription, set: Option<&SetLog>) -> MyoAdvice {
    let m = p.myo.unwrap_or(MyoScheme { mini_reps: mini_target(p.rep_min), mini_max: MINI_MAX });
    let mk = |step, n: usize, rest, message: String| MyoAdvice { step, mini_done: n as u8, rest_seconds: rest, message };
    let Some(s) = set.filter(|s| s.reps > 0) else {
        return mk(
            MyoStep::Activation,
            0,
            0,
            format!("Activation set: {}–{} reps, stop 1–2 reps before failure.", p.rep_min, p.rep_max),
        );
    };
    let minis: Vec<u8> = s.mini_reps.iter().copied().filter(|r| *r > 0).collect();
    let n = minis.len();
    if let Some(&last) = minis.last() {
        if last < m.mini_reps {
            return mk(MyoStep::ClusterDone, n, 0, format!("Mini-set fell to {last}: that's the cluster. Done."));
        }
    }
    if n >= m.mini_max as usize {
        let top = s.reps >= p.rep_max;
        return mk(
            MyoStep::ClusterDone,
            n,
            0,
            if top { format!("All {} mini-sets and a top activation set: heavier next time.", m.mini_max) } else { format!("All {} mini-sets done.", m.mini_max) },
        );
    }
    let short = s.reps < p.rep_min;
    mk(
        MyoStep::MiniSet,
        n,
        MINI_REST_SECONDS,
        if n == 0 && short {
            format!("Activation came in under {} (lighter next time?). Still: 3–5 deep breaths, then {} reps.", p.rep_min, m.mini_reps)
        } else {
            format!("3–5 deep breaths, then mini-set {} of up to {}: {} reps.", n + 1, m.mini_max, m.mini_reps)
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Focus, LoadKind, Movement};

    fn ex(id: &str, load: LoadKind, secondary: &[&str], movement: Option<Movement>) -> Exercise {
        Exercise {
            id: id.into(),
            name: id.into(),
            muscle: "Target".into(),
            secondary: secondary.iter().map(|s| s.to_string()).collect(),
            shares: vec![],
            load,
            focus: Focus::Growth,
            tags: vec![],
            increment_kg: Some(2.5),
            min_kg: None,
            max_kg: None,
            video_url: None,
            instructions: vec![],
            mistakes: vec![],
            movement,
            calibration: None,
        }
    }

    #[test]
    fn only_isolation_exercises_get_myo_reps() {
        assert!(ex("curl", LoadKind::Cable, &[], None).myo_eligible());
        assert!(ex("hammer", LoadKind::Dumbbell, &["Forearms"], None).myo_eligible());
        // Barbell / Smith / sled / bodyweight are never guessed as isolation.
        assert!(!ex("squat", LoadKind::Barbell, &["Glutes", "Lower Back"], None).myo_eligible());
        assert!(!ex("bench", LoadKind::Barbell, &["Triceps"], None).myo_eligible());
        // Two helper muscles = compound, even on a machine.
        assert!(!ex("row", LoadKind::Machine, &["Biceps", "Rear Delts"], None).myo_eligible());
        // An explicit label always wins.
        assert!(!ex("press", LoadKind::Machine, &[], Some(Movement::Compound)).myo_eligible());
        assert!(ex("smith-calf", LoadKind::Smith, &[], Some(Movement::Isolation)).myo_eligible());
        let p = Prescription { sets: 3, rep_min: 8, rep_max: 12, weight_kg: 40.0, sets_max: Some(4), myo: None };
        assert!(to_myo(&p, &ex("squat", LoadKind::Barbell, &["Glutes"], None)).is_none());
    }

    #[test]
    fn converting_to_myo_and_back() {
        let e = ex("curl", LoadKind::Cable, &[], None);
        let p = Prescription { sets: 3, rep_min: 8, rep_max: 12, weight_kg: 30.0, sets_max: Some(4), myo: None };
        let m = to_myo(&p, &e).unwrap();
        assert_eq!((m.sets, m.rep_min, m.rep_max), (1, 12, 20));
        assert_eq!(m.myo, Some(MyoScheme { mini_reps: 3, mini_max: 4 }));
        assert!(m.weight_kg < p.weight_kg && m.weight_kg >= 20.0, "{}", m.weight_kg);
        assert_eq!(m.volume_per_set(), 3.0);
        let back = to_straight(&m, &e);
        assert!(back.myo.is_none());
        assert_eq!(back.sets, 3);
        assert!((back.weight_kg - 30.0).abs() <= 5.0, "{}", back.weight_kg);
    }

    #[test]
    fn advice_walks_through_a_cluster() {
        let p = Prescription { sets: 1, rep_min: 12, rep_max: 20, weight_kg: 20.0, sets_max: None, myo: Some(MyoScheme { mini_reps: 4, mini_max: 4 }) };
        assert_eq!(advice(&p, None).step, MyoStep::Activation);
        let mut s = SetLog::new(20.0, 15, Some(1));
        let a = advice(&p, Some(&s));
        assert_eq!((a.step, a.rest_seconds), (MyoStep::MiniSet, 15));
        s.mini_reps = vec![5, 4];
        assert_eq!(advice(&p, Some(&s)).step, MyoStep::MiniSet);
        s.mini_reps = vec![5, 4, 3];
        let a = advice(&p, Some(&s));
        assert_eq!((a.step, a.mini_done), (MyoStep::ClusterDone, 3));
        s.mini_reps = vec![5, 5, 4, 4];
        assert_eq!(advice(&p, Some(&s)).step, MyoStep::ClusterDone);
        assert!((s.volume() - 3.0).abs() < 1e-6);
    }
}
