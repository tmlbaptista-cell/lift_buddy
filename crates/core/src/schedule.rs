//! Rotation: which plan is up next, and how the week is going.
//!
//! The rotation is driven by what you *did*, not by the calendar: the next
//! plan is the one after the last workout that filled a rotation slot. Skip
//! a day and nothing moves — Friday's A simply waits for Saturday. Use
//! "skip this plan" (a skipped workout) to move past a plan on purpose.

use crate::dates::{day_number, week_start};
use crate::model::{Plan, Schedule, Workout};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Outlook {
    /// Plan the rotation says to do next (None: no rotation set up).
    pub next_plan_id: Option<String>,
    /// Plans you can do instead of it (travel versions etc.).
    pub alternatives: Vec<String>,
    /// Workouts already finished today (not counting skips).
    pub done_today: u32,
    /// Workouts finished this week (Monday–Sunday), skips excluded.
    pub week_done: u32,
    pub per_week: u8,
    /// Plans after the next one, for a "coming up" strip.
    pub after: Vec<String>,
}

/// `workouts` in any order; sorted here by date, then their order in the slice.
pub fn outlook(schedule: &Schedule, plans: &[Plan], workouts: &[Workout], today: &str) -> Outlook {
    let rotation: Vec<&String> = schedule
        .rotation
        .iter()
        .filter(|id| plans.iter().any(|p| &p.id == *id))
        .collect();

    let mut ordered: Vec<(i64, usize, &Workout)> = workouts
        .iter()
        .enumerate()
        .filter_map(|(i, w)| day_number(&w.date).map(|d| (d, i, w)))
        .collect();
    ordered.sort_by_key(|(d, i, _)| (*d, *i));

    let next_index = if rotation.is_empty() {
        None
    } else {
        let last_slot = ordered
            .iter()
            .rev()
            .find_map(|(_, _, w)| rotation.iter().position(|id| **id == w.counts_as));
        Some(match last_slot {
            Some(i) => (i + 1) % rotation.len(),
            None => 0,
        })
    };

    let next_plan_id = next_index.map(|i| rotation[i].clone());
    let after = match next_index {
        Some(i) if rotation.len() > 1 => (1..rotation.len())
            .map(|k| rotation[(i + k) % rotation.len()].clone())
            .take(3)
            .collect(),
        _ => Vec::new(),
    };
    let alternatives = next_plan_id
        .as_ref()
        .map(|id| {
            plans
                .iter()
                .filter(|p| p.alternative_for.as_deref() == Some(id.as_str()))
                .map(|p| p.id.clone())
                .collect()
        })
        .unwrap_or_default();

    let today_n = day_number(today);
    let done_today = ordered
        .iter()
        .filter(|(d, _, w)| Some(*d) == today_n && !w.skipped)
        .count() as u32;
    let week_done = match today_n {
        Some(t) => {
            let ws = week_start(t);
            ordered
                .iter()
                .filter(|(d, _, w)| *d >= ws && *d <= t && !w.skipped)
                .count() as u32
        }
        None => 0,
    };

    Outlook {
        next_plan_id,
        alternatives,
        done_today,
        week_done,
        per_week: schedule.per_week,
        after,
    }
}

/// The rotation slot a plan fills: itself, or the plan it stands in for.
pub fn counts_as(plan: &Plan) -> String {
    plan.alternative_for
        .clone()
        .unwrap_or_else(|| plan.id.clone())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn plan(id: &str, alt: Option<&str>) -> Plan {
        Plan {
            id: id.into(),
            letter: id.to_uppercase(),
            name: id.into(),
            exercises: vec![],
            alternative_for: alt.map(Into::into),
        }
    }
    fn w(date: &str, plan_id: &str, counts_as: &str, skipped: bool) -> Workout {
        Workout {
            id: format!("{date}-{plan_id}"),
            date: date.into(),
            plan_id: plan_id.into(),
            counts_as: counts_as.into(),
            skipped,
        }
    }
    fn setup() -> (Schedule, Vec<Plan>) {
        (
            Schedule {
                rotation: vec!["a".into(), "b".into(), "c".into(), "d".into()],
                per_week: 4,
            },
            vec![
                plan("a", None),
                plan("b", None),
                plan("c", None),
                plan("d", None),
                plan("a-hotel", Some("a")),
            ],
        )
    }

    #[test]
    fn starts_at_the_top_and_wraps() {
        let (s, p) = setup();
        let o = outlook(&s, &p, &[], "2026-10-05");
        assert_eq!(o.next_plan_id.as_deref(), Some("a"));
        assert_eq!(o.after, ["b", "c", "d"]);
        assert_eq!(o.alternatives, ["a-hotel"]);

        let ws = [
            w("2026-09-28", "a", "a", false),
            w("2026-09-29", "b", "b", false),
            w("2026-09-30", "c", "c", false),
            w("2026-10-01", "d", "d", false),
        ];
        let o = outlook(&s, &p, &ws, "2026-10-02");
        assert_eq!(o.next_plan_id.as_deref(), Some("a"));
        assert_eq!(o.week_done, 4);
    }

    #[test]
    fn a_missed_day_just_waits() {
        let (s, p) = setup();
        // Mon A, Tue B, Wed C, Thu D, Fri nothing → Saturday is still A.
        let ws = [
            w("2026-09-28", "a", "a", false),
            w("2026-09-29", "b", "b", false),
            w("2026-09-30", "c", "c", false),
            w("2026-10-01", "d", "d", false),
        ];
        let o = outlook(&s, &p, &ws, "2026-10-03");
        assert_eq!(o.next_plan_id.as_deref(), Some("a"));
        assert_eq!(o.done_today, 0);
    }

    #[test]
    fn alternatives_and_skips_move_the_rotation() {
        let (s, p) = setup();
        // Travelling: did the hotel version of A → next is B.
        let mut ws = vec![w("2026-10-05", "a-hotel", "a", false)];
        assert_eq!(
            outlook(&s, &p, &ws, "2026-10-06").next_plan_id.as_deref(),
            Some("b")
        );
        // Skip B on purpose → C, and the skip doesn't count toward the week.
        ws.push(w("2026-10-06", "b", "b", true));
        let o = outlook(&s, &p, &ws, "2026-10-06");
        assert_eq!(o.next_plan_id.as_deref(), Some("c"));
        assert_eq!((o.week_done, o.done_today), (1, 0));
    }

    #[test]
    fn week_resets_on_monday_and_ignores_unknown_plans() {
        let (mut s, p) = setup();
        let ws = [
            w("2026-10-03", "a", "a", false), // Saturday
            w("2026-10-04", "b", "b", false), // Sunday
        ];
        assert_eq!(outlook(&s, &p, &ws, "2026-10-04").week_done, 2);
        assert_eq!(outlook(&s, &p, &ws, "2026-10-05").week_done, 0);

        // A deleted plan left in the rotation is ignored.
        s.rotation.insert(1, "gone".into());
        assert_eq!(
            outlook(&s, &p, &ws, "2026-10-05").next_plan_id.as_deref(),
            Some("c")
        );
        // No rotation → nothing suggested.
        let none = Schedule::default();
        assert_eq!(outlook(&none, &p, &ws, "2026-10-05").next_plan_id, None);
    }
}
