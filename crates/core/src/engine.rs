//! Progression rules ("Plato").
//!
//! Every exercise has a rep range and a set range (min–max sets):
//!
//! * **Growth focus** — reps → sets → weight. Do the minimum sets, then keep
//!   adding sets while reps hold up (see [`set_advice`]). When *every* set up
//!   to the maximum reaches the top of the rep range, go one step heavier;
//!   the drop in reps at the new weight brings the set count back down by itself.
//! * **Strength focus** — reps → weight. When the minimum sets all reach the
//!   top of the range, go heavier. Extra sets only while reps stay in range.
//!
//! Lots of reps left in the tank (high logged RIR) earns a double step.
//! Clearly short of the range once → retry; `strikes` times in a row at the
//! same weight → deload. Misses are judged on the minimum sets only, so
//! stopping extra sets early is never held against you.
//!
//! The set-stopping rule is about managing fatigue, not "junk volume": hard
//! sets close to failure still build muscle (Robinson et al. 2024), but more
//! volume has diminishing returns (Pelland et al. 2024) and costs recovery.

use crate::model::{Focus, Prescription, SessionResult, SetLog};
use serde::{Deserialize, Serialize};

/// The rule knobs. Fixed at their defaults.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Params {
    /// Shortfall (fraction of minimum reps) that counts as a "strike".
    pub deload_shortfall: f32,
    /// Consecutive strikes before a deload is suggested.
    pub strikes_to_deload: u8,
    /// How much weight to drop on a deload (0.125 = −12.5%).
    pub deload_pct: f32,
    /// Growth focus: suggest stopping once a set falls below this many reps
    /// (or the bottom of the rep range, if that's lower).
    #[serde(default = "default_growth_floor")]
    pub growth_floor: f32,
    /// Average reps in reserve at or above this on a "top of the range"
    /// session earns a double weight step.
    #[serde(default = "default_rir_double_step")]
    pub rir_double_step: f32,
}

fn default_growth_floor() -> f32 {
    5.0
}
fn default_rir_double_step() -> f32 {
    3.0
}

impl Default for Params {
    fn default() -> Self {
        Params {
            deload_shortfall: 0.25,
            strikes_to_deload: 2,
            deload_pct: 0.125,
            growth_floor: default_growth_floor(),
            rir_double_step: default_rir_double_step(),
        }
    }
}

impl Params {
    /// Clamp into sane ranges so a bad tune can never do something silly.
    pub fn sanitized(self) -> Self {
        Params {
            deload_shortfall: self.deload_shortfall.clamp(0.05, 0.6),
            strikes_to_deload: self.strikes_to_deload.clamp(1, 4),
            deload_pct: self.deload_pct.clamp(0.05, 0.3),
            growth_floor: self.growth_floor.clamp(1.0, 12.0),
            rir_double_step: self.rir_double_step.clamp(2.0, 6.0),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DecisionKind {
    Increase,
    Hold,
    Retry,
    Deload,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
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

impl Decision {
    pub fn kind(&self) -> DecisionKind {
        match self {
            Decision::Increase { .. } => DecisionKind::Increase,
            Decision::Hold => DecisionKind::Hold,
            Decision::Retry { .. } => DecisionKind::Retry,
            Decision::Deload { .. } => DecisionKind::Deload,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Recommendation {
    pub decision: Decision,
    pub next: Prescription,
    /// Human, slightly silly, explanation shown in the app.
    pub reason: String,
}

/// The weights an exercise can be set to: `min_kg`, `min_kg + increment`, …
/// up to `max_kg`.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Steps {
    pub increment_kg: f32,
    pub min_kg: f32,
    pub max_kg: Option<f32>,
}

impl Steps {
    /// No limits, just an increment (barbell with small plates).
    pub fn plain(increment_kg: f32) -> Self {
        Steps {
            increment_kg,
            min_kg: 0.0,
            max_kg: None,
        }
    }

    pub fn clamp(&self, kg: f32) -> f32 {
        let lo = self.min_kg;
        match self.max_kg {
            Some(hi) if hi >= lo => kg.clamp(lo, hi),
            _ => kg.max(lo),
        }
    }

    /// Nearest loadable weight at or below `kg`, within the limits.
    pub fn snap_down(&self, kg: f32) -> f32 {
        let lo = self.min_kg;
        let snapped = if self.increment_kg > 0.0 && kg > lo {
            lo + round_down(kg - lo, self.increment_kg)
        } else {
            kg
        };
        self.clamp(snapped)
    }

    /// Nearest loadable weight to `kg` (up or down), within the limits.
    pub fn snap_nearest(&self, kg: f32) -> f32 {
        let lo = self.snap_down(kg);
        let hi = self.clamp(lo + self.increment_kg);
        if (hi - kg).abs() < (kg - lo).abs() { hi } else { lo }
    }

    /// True when one more increment would go past the heaviest setting.
    pub fn maxed_at(&self, kg: f32) -> bool {
        self.max_kg
            .is_some_and(|hi| kg + self.increment_kg > hi + 0.001)
    }
}

/// What the rules need to know about an exercise.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Profile {
    pub steps: Steps,
    pub focus: Focus,
}

impl From<Steps> for Profile {
    fn from(steps: Steps) -> Self {
        Profile {
            steps,
            focus: Focus::default(),
        }
    }
}

/// Round down to the nearest step the equipment can actually load.
pub fn round_down(kg: f32, step: f32) -> f32 {
    if step <= 0.0 {
        return kg;
    }
    ((kg / step) + 1e-4).floor() * step
}

/// Epley estimated one-rep max.
pub fn e1rm(weight_kg: f32, reps: u8) -> f32 {
    if reps == 0 {
        return 0.0;
    }
    if reps == 1 {
        return weight_kg;
    }
    weight_kg * (1.0 + reps as f32 / 30.0)
}

/// Decide the next prescription from an exercise's history (oldest first).
///
/// Returns `None` for an empty history.
pub fn decide(
    history: &[SessionResult],
    profile: impl Into<Profile>,
    params: Params,
) -> Option<Recommendation> {
    let Profile { steps, focus } = profile.into();
    let params = params.sanitized();
    let last = history.last()?;
    let p = last.prescription;
    let done = last.working_sets().count();

    let ready = match focus {
        Focus::Strength => last.hit_top(),
        Focus::Growth => last.hit_top_all_sets(),
    };
    if ready {
        if steps.maxed_at(p.weight_kg) {
            return Some(Recommendation {
                decision: Decision::Hold,
                next: p,
                reason: format!(
                    "Top of the range — and that's the heaviest setting ({} kg). Add a rep or a set, or switch to a heavier variation.",
                    trim(p.weight_kg)
                ),
            });
        }
        let easy = last.avg_rir().is_some_and(|r| r >= params.rir_double_step);
        let to = if easy {
            steps.clamp(p.weight_kg + 2.0 * steps.increment_kg)
        } else {
            steps.clamp(p.weight_kg + steps.increment_kg)
        };
        let jump = to - p.weight_kg;
        let mut reason = match (focus, p.myo) {
            (_, Some(m)) => format!(
                "Activation set at the top and all {} mini-sets done. +{} kg",
                m.mini_max,
                trim(jump)
            ),
            (Focus::Strength, None) => format!("Top of the range on every set. +{} kg", trim(jump)),
            (Focus::Growth, None) if p.max_sets() > p.sets => format!(
                "All {} sets at the top. +{} kg: start at {} sets again and build back up",
                p.max_sets(),
                trim(jump),
                p.sets
            ),
            (Focus::Growth, None) => format!("Top of the range on every set. +{} kg", trim(jump)),
        };
        reason.push_str(if easy {
            " (double step: you had plenty left in the tank)."
        } else {
            " — blame Plato."
        });
        return Some(Recommendation {
            decision: Decision::Increase {
                from_kg: p.weight_kg,
                to_kg: to,
            },
            next: Prescription { weight_kg: to, ..p },
            reason,
        });
    }

    let shortfall = last.shortfall();
    if shortfall < params.deload_shortfall {
        let reason = if shortfall > 0.0 {
            "A little short. Same weight, you’ve got this.".to_string()
        } else if focus == Focus::Growth && p.max_sets() > p.sets {
            format!(
                "In range. Same weight: {} sets, then keep adding sets (up to {}) while reps hold up.",
                p.sets,
                p.max_sets()
            )
        } else {
            "In range. Same weight, squeeze out another rep.".to_string()
        };
        return Some(Recommendation {
            decision: Decision::Hold,
            next: p,
            reason,
        });
    }

    // Short, but stopped with reps to spare: not a real miss.
    if done >= p.sets as usize && last.avg_rir().is_some_and(|r| r >= 2.0) {
        return Some(Recommendation {
            decision: Decision::Hold,
            next: p,
            reason: "Short on reps, but you logged reps left in the tank. Same weight — push closer to failure.".into(),
        });
    }

    // Count consecutive strikes at this same weight, newest first.
    let strikes = history
        .iter()
        .rev()
        .take_while(|s| {
            (s.prescription.weight_kg - p.weight_kg).abs() < 0.01
                && s.shortfall() >= params.deload_shortfall
        })
        .count()
        .min(u8::MAX as usize) as u8;

    if strikes >= params.strikes_to_deload {
        let to = steps.snap_down(p.weight_kg * (1.0 - params.deload_pct));
        if to >= p.weight_kg - 0.001 {
            return Some(Recommendation {
                decision: Decision::Retry { shortfall },
                next: p,
                reason: format!(
                    "{}× well short, but {} kg is already the lightest setting. Same weight; aim for the bottom of the rep range.",
                    strikes,
                    trim(p.weight_kg)
                ),
            });
        }
        let pct = ((1.0 - to / p.weight_kg) * 100.0).round();
        Some(Recommendation {
            decision: Decision::Deload {
                from_kg: p.weight_kg,
                to_kg: to,
                shortfall,
                strikes,
            },
            next: Prescription { weight_kg: to, ..p },
            reason: format!(
                "{}× well short ({}% under). Back off to {} kg (−{}%) and build up again.",
                strikes,
                (shortfall * 100.0).round(),
                trim(to),
                pct
            ),
        })
    } else {
        Some(Recommendation {
            decision: Decision::Retry { shortfall },
            next: p,
            reason: format!(
                "{}% under target. Bad day? One more shot at {} kg.",
                (shortfall * 100.0).round(),
                trim(p.weight_kg)
            ),
        })
    }
}

/// The prescription to use next time, honouring the choice you made on the
/// suggestion sheet (`accepted`) over the rules' own recommendation.
pub fn next_prescription(
    rec: &Recommendation,
    last: Prescription,
    accepted: Option<DecisionKind>,
    profile: impl Into<Profile>,
    params: Params,
) -> Prescription {
    let steps = profile.into().steps;
    let params = params.sanitized();
    match accepted {
        None => rec.next,
        Some(DecisionKind::Increase) if rec.decision.kind() == DecisionKind::Increase => rec.next,
        Some(DecisionKind::Increase) => Prescription {
            weight_kg: steps.clamp(last.weight_kg + steps.increment_kg),
            ..last
        },
        Some(DecisionKind::Hold) | Some(DecisionKind::Retry) => last,
        Some(DecisionKind::Deload) => Prescription {
            weight_kg: steps.snap_down(last.weight_kg * (1.0 - params.deload_pct)),
            ..last
        },
    }
}

/// What Plato says after each set during a workout.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AdviceKind {
    /// Still below the minimum sets: keep going.
    Required,
    /// Above the minimum, reps holding up: another set is worth it.
    Optional,
    /// Reps dropped off: fine to stop here.
    Stop,
    /// Reached the maximum sets.
    Complete,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SetAdvice {
    pub kind: AdviceKind,
    /// Sets done so far (with at least one rep).
    pub done: u8,
    pub message: String,
}

/// The rep count below which Plato suggests stopping extra sets.
pub fn stop_floor(p: &Prescription, focus: Focus, params: Params) -> f32 {
    let params = params.sanitized();
    match focus {
        Focus::Strength => p.rep_min as f32,
        Focus::Growth => params.growth_floor.min(p.rep_min as f32),
    }
}

/// Advice after the sets done so far in this workout (in order).
pub fn set_advice(p: &Prescription, focus: Focus, params: Params, done: &[SetLog]) -> SetAdvice {
    let sets: Vec<&SetLog> = done.iter().filter(|s| s.reps > 0).collect();
    let n = sets.len();
    let (min, max) = (p.sets as usize, p.max_sets() as usize);
    let mk = |kind, message: String| SetAdvice {
        kind,
        done: n.min(u8::MAX as usize) as u8,
        message,
    };
    if n < min {
        return mk(AdviceKind::Required, format!("Set {} of {}.", n + 1, min));
    }
    if n >= max {
        return mk(
            AdviceKind::Complete,
            if max > min {
                format!("All {max} sets done. Nice.")
            } else {
                "That's the sets for today.".into()
            },
        );
    }
    let last = sets.last().map(|s| s.reps).unwrap_or(0);
    let floor = stop_floor(p, focus, params);
    if (last as f32) < floor {
        mk(
            AdviceKind::Stop,
            format!(
                "Reps dropped to {last}. Fine to stop here — more sets now cost recovery for little extra."
            ),
        )
    } else {
        mk(
            AdviceKind::Optional,
            format!("Still {last} reps. One more set? (up to {max})"),
        )
    }
}

fn trim(x: f32) -> String {
    let s = format!("{:.2}", x);
    s.trim_end_matches('0').trim_end_matches('.').to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::SetLog;

    fn st() -> Steps {
        Steps::plain(2.5)
    }
    use crate::model::Focus;

    fn sess(id: &str, kg: f32, reps: &[u8]) -> SessionResult {
        SessionResult {
            id: id.into(),
            exercise_id: "lat".into(),
            date: "2026-10-03".into(),
            prescription: Prescription {
                sets: 3,
                rep_min: 8,
                rep_max: 10,
                weight_kg: kg,
                sets_max: None,
                myo: None,
            },
            sets: reps
                .iter()
                .map(|&r| SetLog {
                    weight_kg: kg,
                    reps: r,
                    rir: None,
                    mini_reps: Vec::new(),
                })
                .collect(),
            accepted: None,
            note: None,
            flags: None,
        }
    }

    #[test]
    fn empty_history_gives_nothing() {
        assert!(decide(&[], st(), Params::default()).is_none());
    }

    #[test]
    fn top_of_range_increases() {
        let r = decide(&[sess("1", 60.0, &[10, 10, 10])], st(), Params::default()).unwrap();
        assert_eq!(r.decision.kind(), DecisionKind::Increase);
        assert_eq!(r.next.weight_kg, 62.5);
    }

    #[test]
    fn in_range_holds() {
        let r = decide(&[sess("1", 60.0, &[10, 10, 9])], st(), Params::default()).unwrap();
        assert_eq!(r.decision, Decision::Hold);
        assert_eq!(r.next.weight_kg, 60.0);
    }

    #[test]
    fn one_bad_session_retries() {
        let r = decide(&[sess("1", 160.0, &[6, 5, 4])], st(), Params::default()).unwrap();
        assert_eq!(r.decision.kind(), DecisionKind::Retry);
    }

    #[test]
    fn two_bad_sessions_deload() {
        let h = [sess("1", 160.0, &[6, 6, 5]), sess("2", 160.0, &[6, 5, 4])];
        let r = decide(&h, st(), Params::default()).unwrap();
        match r.decision {
            Decision::Deload { to_kg, strikes, .. } => {
                assert_eq!(strikes, 2);
                assert_eq!(to_kg, 140.0); // 160 × 0.875
            }
            other => panic!("expected deload, got {other:?}"),
        }
    }

    #[test]
    fn strikes_only_count_at_same_weight() {
        let h = [sess("1", 155.0, &[5, 5, 5]), sess("2", 160.0, &[6, 5, 4])];
        let r = decide(&h, st(), Params::default()).unwrap();
        assert_eq!(r.decision.kind(), DecisionKind::Retry);
    }

    #[test]
    fn lighter_sets_do_not_count() {
        let mut s = sess("1", 60.0, &[10, 10, 10]);
        s.sets[2].weight_kg = 50.0;
        assert!(!s.hit_top());
    }

    #[test]
    fn rounding_and_e1rm() {
        assert_eq!(round_down(61.9, 2.5), 60.0);
        assert_eq!(round_down(62.5, 2.5), 62.5);
        assert!((e1rm(62.5, 10) - 83.333).abs() < 0.01);
    }

    #[test]
    fn choice_overrides_rules() {
        let h = [sess("1", 160.0, &[6, 6, 5]), sess("2", 160.0, &[6, 5, 4])];
        let r = decide(&h, st(), Params::default()).unwrap();
        let last = h[1].prescription;
        let p = Params::default();
        assert_eq!(next_prescription(&r, last, None, st(), p).weight_kg, 140.0);
        assert_eq!(
            next_prescription(&r, last, Some(DecisionKind::Retry), st(), p).weight_kg,
            160.0
        );
        let r = decide(&h[..1], st(), p).unwrap();
        assert_eq!(
            next_prescription(&r, last, Some(DecisionKind::Deload), st(), p).weight_kg,
            140.0
        );
    }

    #[test]
    fn machine_limits() {
        // Pin stack: 5 kg steps from 10 kg up to 80 kg.
        let stack = Steps {
            increment_kg: 5.0,
            min_kg: 10.0,
            max_kg: Some(80.0),
        };
        assert_eq!(stack.snap_down(67.0), 65.0);
        assert_eq!(stack.snap_down(3.0), 10.0);
        assert_eq!(stack.snap_down(200.0), 80.0);

        // At the top of the stack: hold instead of increasing.
        let r = decide(&[sess("1", 80.0, &[10, 10, 10])], stack, Params::default()).unwrap();
        assert_eq!(r.decision, Decision::Hold);
        assert_eq!(r.next.weight_kg, 80.0);
        // One step below the top still goes up.
        let r = decide(&[sess("1", 75.0, &[10, 10, 10])], stack, Params::default()).unwrap();
        assert_eq!(r.next.weight_kg, 80.0);

        // Deload snaps to a real pin: 60 × 0.875 = 52.5 → 50.
        let h = [sess("1", 60.0, &[5, 5, 5]), sess("2", 60.0, &[5, 5, 4])];
        let r = decide(&h, stack, Params::default()).unwrap();
        assert_eq!(r.next.weight_kg, 50.0);

        // Already on the lightest pin: retry, never "deload" to the same weight.
        let h = [sess("1", 10.0, &[5, 5, 5]), sess("2", 10.0, &[5, 5, 4])];
        let r = decide(&h, stack, Params::default()).unwrap();
        assert_eq!(r.decision.kind(), DecisionKind::Retry);
    }

    fn hip(kg: f32, reps: &[u8]) -> SessionResult {
        let mut s = sess("h", kg, reps);
        s.prescription = Prescription {
            sets: 2,
            rep_min: 8,
            rep_max: 12,
            weight_kg: kg,
            sets_max: Some(4),
            myo: None,
        };
        s
    }
    fn growth() -> Profile {
        Profile {
            steps: Steps::plain(5.0),
            focus: Focus::Growth,
        }
    }

    #[test]
    fn hip_thrust_walkthrough() {
        let p = Params::default();
        // 2 sets at the top isn't enough for growth focus: build sets first.
        let r = decide(&[hip(100.0, &[12, 12])], growth(), p).unwrap();
        assert_eq!(r.decision, Decision::Hold);
        assert!(r.reason.contains("keep adding sets"));
        let r = decide(&[hip(100.0, &[12, 12, 12])], growth(), p).unwrap();
        assert_eq!(r.decision, Decision::Hold);
        // All 4 at the top → +5 kg, back to 2 sets.
        let r = decide(&[hip(100.0, &[12, 12, 12, 12])], growth(), p).unwrap();
        assert_eq!(r.next.weight_kg, 105.0);
        assert!(r.reason.contains("start at 2 sets again"));
        // New weight: 8, 6 → only the 2 minimum sets count; 8 + 6 = 14 of 16 → hold.
        let r = decide(&[hip(105.0, &[8, 6])], growth(), p).unwrap();
        assert_eq!(r.decision.kind(), DecisionKind::Hold);
        // Extra sets that fall off never count as a miss.
        let r = decide(&[hip(105.0, &[10, 9, 4])], growth(), p).unwrap();
        assert_eq!(r.decision, Decision::Hold);
    }

    #[test]
    fn strength_focus_goes_heavier_on_minimum_sets() {
        let strength = Profile {
            steps: Steps::plain(5.0),
            focus: Focus::Strength,
        };
        let r = decide(&[hip(100.0, &[12, 12])], strength, Params::default()).unwrap();
        assert_eq!(r.next.weight_kg, 105.0);
    }

    #[test]
    fn rir_double_step_and_sandbag_hold() {
        let mut s = sess("1", 60.0, &[10, 10, 10]);
        for x in &mut s.sets {
            x.rir = Some(4);
        }
        let r = decide(&[s.clone()], st(), Params::default()).unwrap();
        assert_eq!(r.next.weight_kg, 65.0); // two 2.5 kg steps
        assert!(r.reason.contains("double step"));
        // RIR missing on one set → normal step.
        s.sets[2].rir = None;
        assert_eq!(
            decide(&[s], st(), Params::default())
                .unwrap()
                .next
                .weight_kg,
            62.5
        );

        // Way short but 3 reps in reserve logged: not a strike.
        let mut s = sess("1", 60.0, &[5, 5, 5]);
        for x in &mut s.sets {
            x.rir = Some(3);
        }
        let h = [s.clone(), s];
        assert_eq!(
            decide(&h, st(), Params::default()).unwrap().decision,
            Decision::Hold
        );
    }

    #[test]
    fn set_advice_during_a_workout() {
        let p = Prescription {
            sets: 2,
            rep_min: 8,
            rep_max: 12,
            weight_kg: 105.0,
            sets_max: Some(4),
            myo: None,
        };
        let set = |r: u8| SetLog {
            weight_kg: 105.0,
            reps: r,
            rir: None,
            mini_reps: Vec::new(),
        };
        let adv = |focus, reps: &[u8]| {
            let done: Vec<SetLog> = reps.iter().map(|&r| set(r)).collect();
            set_advice(&p, focus, Params::default(), &done).kind
        };
        use AdviceKind::*;
        assert_eq!(adv(Focus::Growth, &[]), Required);
        assert_eq!(adv(Focus::Growth, &[8]), Required);
        // Growth: 6 reps is still a hard, useful set (floor 5) → offer another.
        assert_eq!(adv(Focus::Growth, &[8, 6]), Optional);
        assert_eq!(adv(Focus::Growth, &[8, 6, 4]), Stop);
        assert_eq!(adv(Focus::Growth, &[12, 12, 12, 12]), Complete);
        // Strength: below the rep range → stop.
        assert_eq!(adv(Focus::Strength, &[8, 6]), Stop);
        assert_eq!(adv(Focus::Strength, &[9, 8]), Optional);
        // Fixed sets: done after the minimum.
        let fixed = Prescription {
            sets_max: None,
            ..p
        };
        let done = [set(10), set(10)];
        assert_eq!(
            set_advice(&fixed, Focus::Growth, Params::default(), &done).kind,
            Complete
        );
        // A tuned floor changes the call.
        let picky = Params {
            growth_floor: 7.0,
            ..Params::default()
        };
        assert_eq!(
            set_advice(&p, Focus::Growth, picky, &[set(8), set(6)]).kind,
            Stop
        );
    }

    #[test]
    fn old_params_json_still_loads() {
        let p: Params = serde_json::from_str(
            r#"{"deload_shortfall":0.3,"strikes_to_deload":2,"deload_pct":0.1}"#,
        )
        .unwrap();
        assert_eq!((p.growth_floor, p.rir_double_step), (5.0, 3.0));
    }

    #[test]
    fn json_round_trip() {
        let r = decide(&[sess("1", 60.0, &[10, 10, 10])], st(), Params::default()).unwrap();
        let j = serde_json::to_string(&r).unwrap();
        assert!(j.contains("\"kind\":\"increase\""));
        let back: Recommendation = serde_json::from_str(&j).unwrap();
        assert_eq!(back, r);
    }

    #[test]
    fn myo_reps_progress_on_activation_and_mini_sets() {
        use crate::model::MyoScheme;
        let p = Prescription { sets: 1, rep_min: 12, rep_max: 20, weight_kg: 20.0, sets_max: None, myo: Some(MyoScheme { mini_reps: 4, mini_max: 4 }) };
        let session = |reps: u8, minis: Vec<u8>| SessionResult {
            id: "m".into(),
            exercise_id: "curl".into(),
            date: "2026-11-17".into(),
            prescription: p,
            sets: vec![SetLog { weight_kg: 20.0, reps, rir: Some(1), mini_reps: minis }],
            accepted: None,
            note: None,
            flags: None,
        };
        let steps = Steps::plain(2.5);
        // Top activation but the cluster ran out early: not yet.
        let r = decide(&[session(20, vec![5, 4, 3])], steps, Params::default()).unwrap();
        assert_eq!(r.decision.kind(), DecisionKind::Hold);
        // Top activation and every mini-set at target: heavier.
        let r = decide(&[session(20, vec![5, 5, 4, 4])], steps, Params::default()).unwrap();
        assert_eq!(r.decision.kind(), DecisionKind::Increase);
        assert!(r.reason.contains("mini-sets"));
        assert_eq!(r.next.myo, p.myo);
    }
}
