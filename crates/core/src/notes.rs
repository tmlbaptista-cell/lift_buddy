//! Free-text set notes → flags that adjust the pure rules.
//!
//! [`classify`] is a small keyword matcher that runs on the phone: "pain",
//! "slept badly", "machine taken"… stop a bad session counting as a strike.

use crate::engine::{decide, Decision, Params, Profile, Recommendation};
use crate::model::SessionResult;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NoteFlag {
    /// Pain or injury: never push weight up.
    Pain,
    /// Poor sleep, illness, stress: an off day, so no deload from it.
    OffDay,
    /// Technique or equipment issue (slipping grip, different machine).
    Equipment,
}

const PAIN: &[&str] = &["pain", "hurt", "injur", "tweak", "strain", "pijn", "sharp"];
const OFF_DAY: &[&str] = &[
    "slept", "sleep", "tired", "sick", "hangover", "stress", "moe", "ziek",
];
const EQUIPMENT: &[&str] = &[
    "grip",
    "slip",
    "machine",
    "broken",
    "different",
    "busy",
    "taken",
];

pub fn classify(note: &str) -> Vec<NoteFlag> {
    let n = note.to_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| n.contains(w));
    let mut out = Vec::new();
    if has(PAIN) {
        out.push(NoteFlag::Pain);
    }
    if has(OFF_DAY) {
        out.push(NoteFlag::OffDay);
    }
    if has(EQUIPMENT) {
        out.push(NoteFlag::Equipment);
    }
    out
}

/// Apply note flags on top of a rules-based recommendation.
pub fn adjust(mut rec: Recommendation, flags: &[NoteFlag]) -> Recommendation {
    if flags.contains(&NoteFlag::Pain) {
        if let Decision::Increase { from_kg, .. } = rec.decision {
            rec.decision = Decision::Hold;
            rec.next.weight_kg = from_kg;
            rec.reason =
                "You noted pain, so no weight increase this time. Check in with it.".into();
        }
    } else if flags.contains(&NoteFlag::OffDay) {
        if let Decision::Deload {
            from_kg, shortfall, ..
        } = rec.decision
        {
            rec.decision = Decision::Retry { shortfall };
            rec.next.weight_kg = from_kg;
            rec.reason = "Rough day noted — doesn’t count. Same weight next time.".into();
        }
    }
    rec
}

/// The full decision as the app shows it: rules, then the last note's flags.
/// `classifier` lets the NAS plug in a model; pass [`classify`] otherwise.
pub fn decide_noted(
    history: &[SessionResult],
    profile: impl Into<Profile>,
    params: Params,
    classifier: impl Fn(&str) -> Vec<NoteFlag>,
) -> (Option<Recommendation>, Vec<NoteFlag>) {
    let flags = match history.last() {
        // Stored flags win: they may come from the NAS model.
        Some(last) => match (&last.flags, last.note.as_deref()) {
            (Some(f), _) => f.clone(),
            (None, Some(n)) => classifier(n),
            (None, None) => Vec::new(),
        },
        None => Vec::new(),
    };
    let rec = decide(history, profile, params).map(|r| adjust(r, &flags));
    (rec, flags)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_up_flags() {
        assert_eq!(classify("Knee hurt on last set"), vec![NoteFlag::Pain]);
        assert_eq!(classify("slept 4h"), vec![NoteFlag::OffDay]);
        assert!(classify("felt great, will do more").is_empty());
    }
}
