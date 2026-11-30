use serde::{Deserialize, Serialize};

/// How the load is produced. Drives the default weight increment.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LoadKind {
    Barbell,
    Dumbbell,
    /// Selectorized machine: a pin in a weight stack.
    Machine,
    /// Machine you load with plates (leg press sled, hack squat…).
    PlateLoaded,
    Cable,
    Smith,
    Kettlebell,
    Bodyweight,
}

impl LoadKind {
    /// Sensible default jump in kg when you hit the top of the rep range.
    pub fn default_increment(self) -> f32 {
        match self {
            LoadKind::Barbell | LoadKind::Smith | LoadKind::PlateLoaded => 2.5,
            LoadKind::Dumbbell => 2.0,
            LoadKind::Machine | LoadKind::Cable => 2.5,
            LoadKind::Kettlebell => 4.0,
            LoadKind::Bodyweight => 2.5, // added load on a belt
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Exercise {
    pub id: String,
    pub name: String,
    /// Primary muscle, e.g. "Quads". Counts as 1 set per set done.
    pub muscle: String,
    /// Muscles worked indirectly. Count as `share` sets each (0.5 by default:
    /// the "fractional" method of Pelland et al., 2024).
    #[serde(default)]
    pub secondary: Vec<String>,
    /// Optional per-muscle overrides of the default shares.
    #[serde(default)]
    pub shares: Vec<MuscleShare>,
    pub load: LoadKind,
    #[serde(default)]
    pub focus: Focus,
    /// Free-text equipment tags shown as chips: "Wide bar", "Seat pin 4".
    #[serde(default)]
    pub tags: Vec<String>,
    /// Override of [`LoadKind::default_increment`] (e.g. a 5 kg pin stack).
    #[serde(default)]
    pub increment_kg: Option<f32>,
    /// Lightest weight the equipment allows (first pin, empty sled…).
    /// Weights are counted in steps of `increment` from here.
    #[serde(default)]
    pub min_kg: Option<f32>,
    /// Heaviest weight it allows (last pin in the stack…).
    #[serde(default)]
    pub max_kg: Option<f32>,
    #[serde(default)]
    pub video_url: Option<String>,
    #[serde(default)]
    pub instructions: Vec<String>,
    #[serde(default)]
    pub mistakes: Vec<String>,
    /// Compound (many joints, e.g. squat, bench) or isolation (one joint,
    /// e.g. curl, lateral raise). `None` = guess from the muscles and load.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub movement: Option<Movement>,
    /// Result of the 80% 1RM rep-range test, if you've done it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub calibration: Option<crate::calibration::Calibration>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Movement {
    Compound,
    Isolation,
}

/// What an exercise is mainly for. Decides how it progresses.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Focus {
    /// Reps → weight. Extra sets only while reps stay in range.
    Strength,
    /// Reps → sets → weight. Keep adding sets while reps hold up; once
    /// every set of the maximum hits the top, go heavier and start again.
    #[default]
    Growth,
}

/// How much one set of an exercise counts for a muscle (1.0 = a full set).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct MuscleShare {
    pub muscle: String,
    pub share: f32,
}

/// Default credit for a secondary muscle.
pub const INDIRECT_SHARE: f32 = 0.5;

impl Exercise {
    /// Every muscle this exercise trains with its share per set:
    /// primary 1.0, secondaries 0.5, unless `shares` says otherwise.
    pub fn muscle_shares(&self) -> Vec<MuscleShare> {
        let pick = |m: &str, default: f32| {
            self.shares
                .iter()
                .find(|s| s.muscle.eq_ignore_ascii_case(m))
                .map(|s| s.share.clamp(0.0, 1.0))
                .unwrap_or(default)
        };
        let mut out = vec![MuscleShare {
            muscle: self.muscle.clone(),
            share: pick(&self.muscle, 1.0),
        }];
        for m in &self.secondary {
            if out.iter().any(|o| o.muscle.eq_ignore_ascii_case(m)) {
                continue;
            }
            out.push(MuscleShare {
                muscle: m.clone(),
                share: pick(m, INDIRECT_SHARE),
            });
        }
        out.retain(|s| s.share > 0.0);
        out
    }

    /// One-joint exercise? Set explicitly, or guessed: no barbell, Smith,
    /// sled or bodyweight movement, and helpers adding up to at most ½ a set.
    pub fn is_isolation(&self) -> bool {
        match self.movement {
            Some(m) => m == Movement::Isolation,
            None => {
                let heavy = matches!(
                    self.load,
                    LoadKind::Barbell | LoadKind::Smith | LoadKind::PlateLoaded | LoadKind::Bodyweight
                );
                let helpers: f32 = self.muscle_shares().iter().skip(1).map(|s| s.share).sum();
                !heavy && helpers <= 0.5
            }
        }
    }

    /// Myo-reps are offered for isolation exercises only: a near-failure
    /// rest-pause cluster is safe and effective on a curl or a leg extension,
    /// but a poor idea on squats, deadlifts or bench presses, where fatigue
    /// breaks technique and the whole body has to recover.
    pub fn myo_eligible(&self) -> bool {
        self.is_isolation()
    }

    pub fn increment(&self) -> f32 {
        self.increment_kg
            .filter(|i| *i > 0.0)
            .unwrap_or_else(|| self.load.default_increment())
    }

    /// Checks shared by the phone and the NAS. Returns a readable reason.
    pub fn validate(&self) -> Result<(), String> {
        if self.name.trim().is_empty() {
            return Err("name is empty".into());
        }
        if self.name.chars().count() > 60 {
            return Err("name is too long (60 max)".into());
        }
        if let Some(i) = self.increment_kg {
            if !(i > 0.0 && i <= 50.0) {
                return Err("weight step must be between 0 and 50 kg".into());
            }
        }
        for (what, v) in [("lightest", self.min_kg), ("heaviest", self.max_kg)] {
            if let Some(v) = v {
                if !(0.0..=1000.0).contains(&v) {
                    return Err(format!("{what} weight must be 0–1000 kg"));
                }
            }
        }
        if let (Some(lo), Some(hi)) = (self.min_kg, self.max_kg) {
            if lo > hi {
                return Err("lightest weight is above the heaviest".into());
            }
        }
        if let Some(url) = &self.video_url {
            if !(url.starts_with("https://") || url.starts_with("http://")) {
                return Err("video link must start with https://".into());
            }
        }
        if let Some(c) = &self.calibration {
            c.validate()?;
        }
        Ok(())
    }

    /// Everything the rules need to know about this exercise.
    pub fn profile(&self) -> crate::engine::Profile {
        crate::engine::Profile {
            steps: self.steps(),
            focus: self.focus,
        }
    }

    /// The weights this equipment can actually be set to.
    pub fn steps(&self) -> crate::engine::Steps {
        crate::engine::Steps {
            increment_kg: self.increment(),
            min_kg: self.min_kg.unwrap_or(0.0).max(0.0),
            max_kg: self.max_kg,
        }
    }
}

/// What you are supposed to do for one exercise today.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Prescription {
    /// Sets you always do (the minimum).
    pub sets: u8,
    pub rep_min: u8,
    pub rep_max: u8,
    pub weight_kg: f32,
    /// Most sets you'll do when reps hold up. `None` = fixed at `sets`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sets_max: Option<u8>,
    /// Set = myo-rep cluster: `sets` activation sets in `rep_min`–`rep_max`,
    /// each followed by mini-sets. `None` = ordinary straight sets.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub myo: Option<MyoScheme>,
}

/// Myo-reps (Fagerli): an activation set close to failure (1–2 reps in
/// reserve), then mini-sets of a few reps with 3–5 deep breaths between them,
/// until a mini-set falls short or the maximum is reached.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct MyoScheme {
    /// Target reps per mini-set (3–5 is typical).
    pub mini_reps: u8,
    /// Most mini-sets per cluster.
    pub mini_max: u8,
}

/// Each completed mini-set counts as this much of a set for weekly volume.
/// Conservative: one activation set + 3–4 mini-sets ≈ 2.5–3 sets, in line
/// with trials comparing a myo-rep cluster to three straight sets.
pub const MINI_SET_SHARE: f32 = 0.5;

impl Prescription {
    /// The fewest total reps over the minimum sets that counts as "in range".
    pub fn min_total_reps(&self) -> u32 {
        self.sets as u32 * self.rep_min as u32
    }

    pub fn max_sets(&self) -> u8 {
        self.sets_max.unwrap_or(self.sets).max(self.sets)
    }

    /// How many "sets" one planned set (or cluster) is worth for volume.
    pub fn volume_per_set(&self) -> f32 {
        match self.myo {
            Some(m) => 1.0 + MINI_SET_SHARE * m.mini_max as f32,
            None => 1.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SetLog {
    pub weight_kg: f32,
    /// Reps of the set (for a myo-rep cluster: of the activation set).
    pub reps: u8,
    /// Reps in reserve, if you logged it.
    #[serde(default)]
    pub rir: Option<u8>,
    /// Myo-reps: reps of each mini-set after the activation set, in order.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub mini_reps: Vec<u8>,
}

impl SetLog {
    pub fn new(weight_kg: f32, reps: u8, rir: Option<u8>) -> Self {
        SetLog { weight_kg, reps, rir, mini_reps: Vec::new() }
    }

    /// Mini-sets with at least one rep.
    pub fn mini_sets(&self) -> usize {
        self.mini_reps.iter().filter(|r| **r > 0).count()
    }

    /// Volume this set is worth: 1, plus ½ per mini-set for a myo cluster.
    pub fn volume(&self) -> f32 {
        if self.reps == 0 {
            return 0.0;
        }
        1.0 + MINI_SET_SHARE * self.mini_sets() as f32
    }
}

/// One exercise performed in one session.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SessionResult {
    /// Client-generated id so offline logs sync idempotently.
    pub id: String,
    pub exercise_id: String,
    /// ISO date, "2026-10-03".
    pub date: String,
    pub prescription: Prescription,
    pub sets: Vec<SetLog>,
    /// What you picked on the suggestion sheet afterwards, if anything.
    /// This is the feedback signal the tuner learns from.
    #[serde(default)]
    pub accepted: Option<crate::engine::DecisionKind>,
    #[serde(default)]
    pub note: Option<String>,
    /// What the note means for the rules (pain, off day…). Set by the phone's
    /// keyword matcher, then replaced by the NAS decision model on sync.
    /// `None` = not classified yet.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub flags: Option<Vec<crate::notes::NoteFlag>>,
}

impl SessionResult {
    /// Sets done at (or above) the prescribed weight, in order. Going
    /// lighter doesn't count as hitting the prescription.
    pub fn working_sets(&self) -> impl Iterator<Item = &SetLog> {
        let w = self.prescription.weight_kg - 0.01;
        self.sets
            .iter()
            .filter(move |s| s.weight_kg >= w && s.reps > 0)
    }

    /// Reps over the minimum sets only: extra sets don't hide a miss.
    pub fn counted_reps(&self) -> u32 {
        self.working_sets()
            .take(self.prescription.sets as usize)
            .map(|s| s.reps as u32)
            .sum()
    }

    /// Every one of the minimum sets reached the top of the range.
    pub fn hit_top(&self) -> bool {
        self.top_sets() >= self.prescription.sets as usize
    }

    /// Every set up to the maximum reached the top of the range.
    pub fn hit_top_all_sets(&self) -> bool {
        self.top_sets() >= self.prescription.max_sets() as usize
    }

    /// A set "at the top": reps at the top of the range, and for a myo-rep
    /// cluster also every mini-set done at the target reps.
    fn top_sets(&self) -> usize {
        let p = self.prescription;
        self.working_sets()
            .filter(|s| {
                s.reps >= p.rep_max
                    && p.myo.is_none_or(|m| {
                        s.mini_reps.iter().filter(|r| **r >= m.mini_reps).count() >= m.mini_max as usize
                    })
            })
            .count()
    }

    /// Average reps in reserve over working sets, if you logged it on all of them.
    pub fn avg_rir(&self) -> Option<f32> {
        let rirs: Vec<u8> = self.working_sets().map(|s| s.rir).collect::<Option<_>>()?;
        if rirs.is_empty() {
            return None;
        }
        Some(rirs.iter().map(|&r| r as f32).sum::<f32>() / rirs.len() as f32)
    }

    /// 0.0 when in range; 0.38 means 38% below the minimum total reps.
    pub fn shortfall(&self) -> f32 {
        let need = self.prescription.min_total_reps();
        if need == 0 {
            return 0.0;
        }
        let got = self.counted_reps();
        if got >= need {
            0.0
        } else {
            1.0 - got as f32 / need as f32
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PlannedExercise {
    pub exercise_id: String,
    pub prescription: Prescription,
    #[serde(default)]
    pub rest_seconds: Option<u16>,
}

/// One of your day plans: A, B, C, D, E…
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Plan {
    pub id: String,
    /// Short letter shown on the tab, "B".
    pub letter: String,
    /// "Pull".
    pub name: String,
    pub exercises: Vec<PlannedExercise>,
    /// Set when this plan is a stand-in for another one (e.g. "A · Hotel"
    /// for plan A): doing it fills that plan's place in the rotation.
    #[serde(default)]
    pub alternative_for: Option<String>,
}

/// Your training rhythm: plans in a cycle, and how often you aim to train.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Schedule {
    /// Plan ids in order: A, B, C, D, then back to A.
    #[serde(default)]
    pub rotation: Vec<String>,
    /// Workouts you aim for per week (Monday–Sunday).
    #[serde(default = "default_per_week")]
    pub per_week: u8,
}

fn default_per_week() -> u8 {
    3
}

impl Default for Schedule {
    fn default() -> Self {
        Schedule {
            rotation: Vec::new(),
            per_week: default_per_week(),
        }
    }
}

/// One finished (or deliberately skipped) workout. Drives the rotation.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Workout {
    pub id: String,
    /// "2026-10-04".
    pub date: String,
    /// The plan you actually did (may be an alternative).
    pub plan_id: String,
    /// The rotation slot it filled: `plan_id`, or the plan it stands in for.
    pub counts_as: String,
    /// "Skip this plan": moves the rotation on without training.
    #[serde(default)]
    pub skipped: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BodyWeight {
    /// One entry per day; logging again the same day replaces it.
    pub date: String,
    pub kg: f32,
}
