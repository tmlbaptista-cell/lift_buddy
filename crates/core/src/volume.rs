//! Weekly sets per muscle, counted fractionally.
//!
//! Each logged set counts 1.0 for the exercise's main muscle and 0.5 for
//! each secondary muscle by default — the "fractional" method used by
//! Pelland et al. (2024) in their meta-regression on weekly volume, which
//! found it predicted growth better than counting only direct sets.
//! Shares can be changed per exercise (`Exercise::shares`).
//!
//! Only sets with at least one rep count. Warm-ups aren't logged in
//! Lift Buddy, so every logged set is a working set.

use crate::dates::{day_number, from_day_number, week_start};
use crate::model::{Exercise, SessionResult};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MuscleSets {
    pub muscle: String,
    pub sets: f32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct WeekVolume {
    /// Monday of the week, "2026-09-28".
    pub week_start: String,
    /// Most sets first.
    pub muscles: Vec<MuscleSets>,
}

/// The last `weeks` weeks up to and including the one containing `today`,
/// newest first. Weeks with no training are included (empty).
pub fn weekly_sets(
    sessions: &[SessionResult],
    exercises: &[Exercise],
    today: &str,
    weeks: u32,
) -> Vec<WeekVolume> {
    let Some(t) = day_number(today) else {
        return Vec::new();
    };
    let this_week = week_start(t);
    let shares: HashMap<&str, Vec<_>> = exercises
        .iter()
        .map(|e| (e.id.as_str(), e.muscle_shares()))
        .collect();

    let mut buckets: Vec<HashMap<String, f32>> = vec![HashMap::new(); weeks as usize];
    for s in sessions {
        let Some(d) = day_number(&s.date) else {
            continue;
        };
        if d > t {
            continue;
        }
        let back = ((this_week - week_start(d)) / 7) as usize;
        if back >= buckets.len() {
            continue;
        }
        let Some(ms) = shares.get(s.exercise_id.as_str()) else {
            continue;
        };
        // A myo-rep cluster counts 1 + ½ per mini-set (see `model::MINI_SET_SHARE`).
        let n: f32 = s.sets.iter().map(|x| x.volume()).sum();
        for m in ms {
            // Same names as the targets ("Back" → "Lats"); unknown ones stay as written.
            let name = crate::optimize::canonical(&m.muscle)
                .map(str::to_string)
                .unwrap_or_else(|| m.muscle.clone());
            *buckets[back].entry(name).or_default() += n * m.share;
        }
    }

    buckets
        .into_iter()
        .enumerate()
        .map(|(i, b)| {
            let mut muscles: Vec<MuscleSets> = b
                .into_iter()
                .map(|(muscle, sets)| MuscleSets { muscle, sets })
                .collect();
            muscles.sort_by(|a, b| b.sets.total_cmp(&a.sets).then(a.muscle.cmp(&b.muscle)));
            WeekVolume {
                week_start: from_day_number(this_week - 7 * i as i64),
                muscles,
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{LoadKind, MuscleShare, Prescription, SetLog};

    fn ex(id: &str, muscle: &str, secondary: &[&str]) -> Exercise {
        Exercise {
            id: id.into(),
            name: id.into(),
            muscle: muscle.into(),
            secondary: secondary.iter().map(|s| s.to_string()).collect(),
            shares: vec![],
            load: LoadKind::Barbell,
            focus: Default::default(),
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
    fn sess(ex: &str, date: &str, sets: usize) -> SessionResult {
        SessionResult {
            id: format!("{ex}{date}"),
            exercise_id: ex.into(),
            date: date.into(),
            prescription: Prescription {
                sets: sets as u8,
                rep_min: 8,
                rep_max: 10,
                weight_kg: 100.0,
                sets_max: None,
                myo: None,
            },
            sets: vec![
                SetLog {
                    weight_kg: 100.0,
                    reps: 8,
                    rir: None,
                    mini_reps: Vec::new(),
                };
                sets
            ],
            accepted: None,
            note: None,
            flags: None,
        }
    }
    fn get(w: &WeekVolume, m: &str) -> f32 {
        w.muscles
            .iter()
            .find(|x| x.muscle == m)
            .map(|x| x.sets)
            .unwrap_or(0.0)
    }

    #[test]
    fn squat_counts_fractionally() {
        let exs = [
            ex("squat", "Quads", &["Glutes", "Lower back"]),
            ex("rdl", "Hamstrings", &["Glutes"]),
        ];
        let ss = [
            sess("squat", "2026-09-29", 3),
            sess("squat", "2026-10-02", 3),
            sess("rdl", "2026-10-01", 3),
            sess("squat", "2026-09-22", 4), // previous week
        ];
        let w = weekly_sets(&ss, &exs, "2026-10-04", 2);
        assert_eq!(w[0].week_start, "2026-09-28");
        assert_eq!(get(&w[0], "Quads"), 6.0);
        assert_eq!(get(&w[0], "Glutes"), 4.5); // 6 × 0.5 + 3 × 0.5
        assert_eq!(get(&w[0], "Lower Back"), 3.0);
        assert_eq!(get(&w[0], "Hamstrings"), 3.0);
        assert_eq!(w[0].muscles[0].muscle, "Quads");
        assert_eq!(w[1].week_start, "2026-09-21");
        assert_eq!(get(&w[1], "Quads"), 4.0);
    }

    #[test]
    fn custom_shares_and_empty_weeks() {
        let mut hip_thrust = ex("ht", "Glutes", &["Hamstrings"]);
        hip_thrust.shares = vec![MuscleShare {
            muscle: "Hamstrings".into(),
            share: 0.25,
        }];
        let ss = [sess("ht", "2026-10-04", 4)];
        let w = weekly_sets(&ss, &[hip_thrust], "2026-10-04", 3);
        assert_eq!(w.len(), 3);
        assert_eq!(get(&w[0], "Hamstrings"), 1.0);
        assert!(w[1].muscles.is_empty() && w[2].muscles.is_empty());
        // Future and unknown exercises are ignored.
        let ss = [sess("ht", "2026-10-05", 4), sess("nope", "2026-10-04", 4)];
        assert!(weekly_sets(&ss, &[], "2026-10-04", 1)[0].muscles.is_empty());
    }
}
