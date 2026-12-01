//! liftbuddy-mobile — what the Android app links against.
//!
//! One object, [`LiftBuddy`], owns the on-device database. Everything works
//! offline except [`LiftBuddy::ask_coach`], which calls Gemini.
//!
//! Kotlin calls these on a background dispatcher (they do disk and, for the
//! coach, network I/O).

uniffi::setup_scaffolding!();

mod ai;
mod store;
pub mod types;

use liftbuddy_core as core;
use liftbuddy_core::notes;
use rusqlite::Connection;
use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use types::*;

#[derive(uniffi::Object)]
pub struct LiftBuddy {
    db: Mutex<Connection>,
}

impl LiftBuddy {
    fn conn(&self) -> MutexGuard<'_, Connection> {
        self.db.lock().unwrap_or_else(|p| p.into_inner())
    }

    fn record_workout(
        &self,
        plan_id: String,
        date: String,
        skipped: bool,
    ) -> Result<Workout, LbError> {
        check_date(&date)?;
        let conn = self.conn();
        let plan = store::plan(&conn, &plan_id)?.ok_or_else(|| not_found("plan"))?;
        let w = core::Workout {
            id: new_id("w"),
            date,
            counts_as: core::schedule::counts_as(&plan),
            plan_id,
            skipped,
        };
        store::put_workout(&conn, &w, false)?;
        Ok(w.into())
    }
}

fn invalid(msg: impl Into<String>) -> LbError {
    LbError::Invalid { msg: msg.into() }
}
fn not_found(msg: impl Into<String>) -> LbError {
    LbError::NotFound { msg: msg.into() }
}

/// Unique enough for a single user's devices: time + counter + per-process randomness.
fn new_id(prefix: &str) -> String {
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0);
    let mut h = RandomState::new().build_hasher();
    h.write_u64(nanos);
    h.write_u64(COUNTER.fetch_add(1, Ordering::Relaxed));
    format!("{prefix}-{nanos:x}-{:x}", h.finish())
}

fn check_prescription(p: &Prescription) -> Result<(), LbError> {
    if p.sets == 0 || p.sets > 20 || p.rep_min == 0 || p.rep_min > p.rep_max || p.rep_max > 100 {
        return Err(invalid("sets 1–20 and reps min ≤ max"));
    }
    if p.sets_max.is_some_and(|m| m < p.sets || m > 20) {
        return Err(invalid("max sets must be between the minimum and 20"));
    }
    if !(0.0..=1000.0).contains(&p.weight_kg) {
        return Err(invalid("weight must be 0–1000 kg"));
    }
    if let Some(m) = p.myo {
        if !(1..=10).contains(&m.mini_reps) || !(1..=8).contains(&m.mini_max) || p.sets > 5 {
            return Err(invalid("myo-reps: 1–10 reps per mini-set, 1–8 mini-sets, at most 5 clusters"));
        }
    }
    Ok(())
}

fn ai_provider(conn: &rusqlite::Connection) -> Result<ai::Provider, LbError> {
    Ok(store::get_meta(conn, "ai_provider")?.as_deref().and_then(ai::Provider::from_id).unwrap_or(ai::Provider::Gemini))
}

/// (key, model, base) for a provider. Old single-Gemini settings still count.
fn ai_config(conn: &rusqlite::Connection, p: ai::Provider) -> Result<(String, String, String), LbError> {
    let id = p.id();
    let mut key = store::get_meta(conn, &format!("ai_key:{id}"))?;
    let mut model = store::get_meta(conn, &format!("ai_model:{id}"))?;
    if p == ai::Provider::Gemini {
        key = key.or(store::get_meta(conn, "gemini_key")?);
        model = model.or(store::get_meta(conn, "gemini_model")?);
    }
    let base = if p == ai::Provider::Compatible {
        store::get_meta(conn, "ai_base:compatible")?.unwrap_or_default()
    } else {
        store::get_meta(conn, "ai_base_override")?.unwrap_or_else(|| p.default_base().to_string())
    };
    Ok((key.unwrap_or_default(), model.unwrap_or_else(|| p.default_model().to_string()), base))
}

fn settings_for(conn: &rusqlite::Connection, p: ai::Provider) -> Result<AiSettings, LbError> {
    let (key, model, base) = ai_config(conn, p)?;
    let tail: String = key.chars().rev().take(4).collect::<Vec<_>>().into_iter().rev().collect();
    let ready = if p.needs_key() { !key.is_empty() } else { !base.is_empty() && !model.is_empty() };
    Ok(AiSettings {
        provider: p.into(),
        provider_name: p.name().to_string(),
        has_key: !key.is_empty(),
        key_hint: if key.is_empty() { String::new() } else { format!("…{tail}") },
        model,
        default_model: p.default_model().to_string(),
        base_url: if p == ai::Provider::Compatible { base } else { String::new() },
        ready,
    })
}


fn load_profile(conn: &rusqlite::Connection) -> Result<core::coach::Profile, LbError> {
    Ok(store::get_meta(conn, "coach_profile")?
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default())
}

fn load_log(conn: &rusqlite::Connection) -> Result<Vec<core::coach::LogEntry>, LbError> {
    Ok(store::get_meta(conn, "coach_log")?
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default())
}

fn save_log(conn: &rusqlite::Connection, log: &[core::coach::LogEntry]) -> Result<(), LbError> {
    store::set_meta(conn, "coach_log", &serde_json::to_string(log).map_err(|e| invalid(e.to_string()))?)?;
    Ok(())
}

fn resolve_one_rm(src: OneRmSource, one_rm_kg: f32) -> Result<f32, LbError> {
    match src {
        OneRmSource::Tested => {
            if one_rm_kg > 0.0 && one_rm_kg <= 1000.0 {
                Ok(one_rm_kg)
            } else {
                Err(invalid("1RM must be 0–1000 kg"))
            }
        }
        OneRmSource::TopSet { weight_kg, reps, rir } => core::calibration::one_rm_from_top_set(weight_kg, reps, rir).map_err(invalid),
    }
}

fn check_date(d: &str) -> Result<(), LbError> {
    let b = d.as_bytes();
    let digits = |r: std::ops::Range<usize>| b[r].iter().all(u8::is_ascii_digit);
    if b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && digits(0..4)
        && digits(5..7)
        && digits(8..10)
    {
        Ok(())
    } else {
        Err(invalid("date must be YYYY-MM-DD"))
    }
}

/// One past decision, replayed from history.
struct Replayed {
    exercise_name: String,
    date: String,
    kind: core::DecisionKind,
    reason: String,
    from_kg: f32,
    to_kg: f32,
}

fn replay_all(conn: &Connection) -> Result<Vec<Replayed>, LbError> {
    let params = store::get_params(conn)?;
    let mut out = Vec::new();
    for ex in store::exercises(conn)? {
        let hist = store::history(conn, &ex.id)?;
        for i in 0..hist.len() {
            let (rec, _) = notes::decide_noted(&hist[..=i], ex.profile(), params, notes::classify);
            let Some(rec) = rec else { continue };
            let s = &hist[i];
            let next =
                core::next_prescription(&rec, s.prescription, s.accepted, ex.profile(), params);
            let kind = s.accepted.unwrap_or(rec.decision.kind());
            out.push(Replayed {
                exercise_name: ex.name.clone(),
                date: s.date.clone(),
                kind,
                reason: if s.accepted.is_some_and(|a| a != rec.decision.kind()) {
                    "Your call on the suggestion sheet.".into()
                } else {
                    rec.reason
                },
                from_kg: s.prescription.weight_kg,
                to_kg: next.weight_kg,
            });
        }
    }
    Ok(out)
}

#[uniffi::export]
impl LiftBuddy {
    /// Open (or create) the database at `db_path`, e.g.
    /// `context.filesDir.resolve("liftbuddy.db").path`.
    #[uniffi::constructor]
    pub fn new(db_path: String) -> Result<Arc<Self>, LbError> {
        let conn = store::open(&db_path)?;
        Ok(Arc::new(LiftBuddy {
            db: Mutex::new(conn),
        }))
    }

    // ----- library -----

    pub fn exercises(&self) -> Result<Vec<Exercise>, LbError> {
        Ok(store::exercises(&self.conn())?
            .into_iter()
            .map(Into::into)
            .collect())
    }

    pub fn exercise(&self, id: String) -> Result<Option<Exercise>, LbError> {
        Ok(store::exercise(&self.conn(), &id)?.map(Into::into))
    }

    /// Add or edit an exercise. Pass an empty `id` to create one.
    pub fn save_exercise(&self, exercise: Exercise) -> Result<Exercise, LbError> {
        let mut e: core::Exercise = exercise.into();
        e.name = e.name.trim().to_string();
        e.video_url = e
            .video_url
            .map(|u| u.trim().to_string())
            .filter(|u| !u.is_empty());
        e.tags.retain(|t| !t.trim().is_empty());
        e.instructions.retain(|t| !t.trim().is_empty());
        e.mistakes.retain(|t| !t.trim().is_empty());
        e.validate().map_err(invalid)?;
        if e.id.is_empty() {
            e.id = new_id("ex");
        }
        store::put_exercise(&self.conn(), &e, true)?;
        Ok(e.into())
    }

    // ----- myo-reps -----

    /// Today's prescription switched to myo-reps (`on`) or back to straight
    /// sets, with a matching weight. Refused for non-isolation exercises.
    pub fn myo_prescription(&self, exercise_id: String, prescription: Prescription, on: bool) -> Result<Prescription, LbError> {
        let e = store::exercise(&self.conn(), &exercise_id)?.ok_or_else(|| not_found("exercise"))?;
        let p: core::Prescription = prescription.into();
        let out = if on {
            core::myo::to_myo(&p, &e).ok_or_else(|| invalid(format!("Myo-reps are for isolation exercises; {} is a compound lift.", e.name)))?
        } else {
            core::myo::to_straight(&p, &e)
        };
        Ok(out.into())
    }

    /// Switch one exercise in a plan to myo-reps or back, and save the plan.
    pub fn set_plan_myo(&self, plan_id: String, index: u32, on: bool) -> Result<Plan, LbError> {
        let conn = self.conn();
        let mut plan = store::plans(&conn)?.into_iter().find(|p| p.id == plan_id).ok_or_else(|| not_found("plan"))?;
        let pe = plan.exercises.get_mut(index as usize).ok_or_else(|| not_found("exercise in plan"))?;
        let e = store::exercise(&conn, &pe.exercise_id)?.ok_or_else(|| not_found("exercise"))?;
        pe.prescription = if on {
            core::myo::to_myo(&pe.prescription, &e).ok_or_else(|| invalid(format!("Myo-reps are for isolation exercises; {} is a compound lift.", e.name)))?
        } else {
            core::myo::to_straight(&pe.prescription, &e)
        };
        if on {
            pe.rest_seconds = Some(pe.rest_seconds.unwrap_or(90).max(90));
        }
        store::put_plan(&conn, &plan, true)?;
        Ok(plan.into())
    }

    /// What to do next inside a myo-rep cluster.
    pub fn myo_advice(&self, prescription: Prescription, set: Option<SetLog>) -> MyoAdvice {
        let p: core::Prescription = prescription.into();
        let s: Option<core::SetLog> = set.map(Into::into);
        core::myo::advice(&p, s.as_ref()).into()
    }

    // ----- 80% 1RM calibration test -----

    /// Step 1: 1RM (tested, or from a 1–3 rep top set) → the 80% test load
    /// rounded to the equipment, plus warm-ups and the protocol.
    pub fn calibration_test_plan(&self, exercise_id: String, one_rm: OneRmSource, one_rm_kg: f32) -> Result<TestPlan, LbError> {
        let e = store::exercise(&self.conn(), &exercise_id)?.ok_or_else(|| not_found("exercise"))?;
        let one = resolve_one_rm(one_rm, one_rm_kg)?;
        Ok(core::calibration::test_plan(&e, one).map_err(invalid)?.into())
    }

    /// Step 2: reps at 80% → profile, rep range and curve. With `save`, stores
    /// it on the exercise and (with `update_plans`) puts the new range and
    /// weight on every straight-set use of the exercise in your plans.
    #[allow(clippy::too_many_arguments)]
    pub fn calibrate_exercise(
        &self,
        exercise_id: String,
        one_rm: OneRmSource,
        one_rm_kg: f32,
        reps_at_80: u8,
        date: String,
        save: bool,
        update_plans: bool,
    ) -> Result<CalibrationResult, LbError> {
        check_date(&date)?;
        let conn = self.conn();
        let mut e = store::exercise(&conn, &exercise_id)?.ok_or_else(|| not_found("exercise"))?;
        let one = resolve_one_rm(one_rm, one_rm_kg)?;
        let r = core::calibration::calibrate(&e, one, one_rm.into(), reps_at_80, &date).map_err(invalid)?;
        let mut updated = 0u32;
        if save {
            e.calibration = Some(r.calibration.clone());
            store::put_exercise(&conn, &e, true)?;
            if update_plans {
                let before = store::plans(&conn)?;
                let after = core::calibration::apply_to_plans(&before, &e);
                for (old, new) in before.iter().zip(&after) {
                    if old != new {
                        updated += old.exercises.iter().zip(&new.exercises).filter(|(a, b)| a != b).count() as u32;
                        store::put_plan(&conn, new, true)?;
                    }
                }
            }
        }
        Ok(CalibrationResult {
            calibration: r.calibration.into(),
            working_weight_kg: r.working_weight_kg,
            table: r.table.into_iter().map(Into::into).collect(),
            notes: r.notes,
            plans_updated: updated,
        })
    }

    /// The calibration that applies to this exercise: its own, or one
    /// borrowed from another exercise for the same main muscle.
    pub fn exercise_calibration(&self, exercise_id: String) -> Result<Option<CalibrationInfo>, LbError> {
        let conn = self.conn();
        let lib = store::exercises(&conn)?;
        let e = lib.iter().find(|x| x.id == exercise_id).ok_or_else(|| not_found("exercise"))?;
        Ok(core::calibration::effective(e, &lib).map(|(c, from)| CalibrationInfo {
            table: [0.70, 0.75, 0.80, 0.85, 0.90]
                .iter()
                .map(|&p| PctRow {
                    pct: p,
                    weight_kg: e.steps().snap_nearest(c.one_rm_kg * p),
                    reps: (c.reps_at(p) * 10.0).round() / 10.0,
                    textbook_reps: (core::calibration::reps_at(p, 1.0) * 10.0).round() / 10.0,
                })
                .collect(),
            calibration: c.clone().into(),
            from_exercise: from.to_string(),
            own: e.calibration.is_some(),
        }))
    }

    /// Forget an exercise's test result (plans keep their current ranges).
    pub fn clear_calibration(&self, exercise_id: String) -> Result<(), LbError> {
        let conn = self.conn();
        let mut e = store::exercise(&conn, &exercise_id)?.ok_or_else(|| not_found("exercise"))?;
        e.calibration = None;
        store::put_exercise(&conn, &e, true)?;
        Ok(())
    }

    /// A fresh prescription for adding an exercise to a plan: calibrated rep
    /// range (own or muscle profile) and weight when known, else 8–12.
    pub fn default_prescription(&self, exercise_id: String, sets: u8) -> Result<Prescription, LbError> {
        let conn = self.conn();
        let lib = store::exercises(&conn)?;
        let e = lib.iter().find(|x| x.id == exercise_id).ok_or_else(|| not_found("exercise"))?;
        Ok(core::calibration::default_prescription(e, &lib, sets.clamp(1, 10)).into())
    }

    // ----- Gemini coach -----

    /// Settings of the chosen provider.
    pub fn ai_settings(&self) -> Result<AiSettings, LbError> {
        let conn = self.conn();
        let p = ai_provider(&conn)?;
        settings_for(&conn, p)
    }

    /// Settings for a provider without switching to it (for the Settings screen).
    pub fn ai_settings_for(&self, provider: AiProvider) -> Result<AiSettings, LbError> {
        settings_for(&self.conn(), provider.into())
    }

    /// Choose a provider and save its settings. `api_key`: None keeps the
    /// stored key, Some("") removes it. `model`: blank = the default.
    /// `base_url`: Compatible only.
    pub fn set_ai(&self, provider: AiProvider, api_key: Option<String>, model: String, base_url: Option<String>) -> Result<AiSettings, LbError> {
        let p: ai::Provider = provider.into();
        let id = p.id();
        let conn = self.conn();
        if let Some(k) = api_key {
            let k = k.trim().to_string();
            if k.is_empty() {
                store::del_meta(&conn, &format!("ai_key:{id}"))?;
                if p == ai::Provider::Gemini {
                    store::del_meta(&conn, "gemini_key")?;
                }
            } else if k.len() < 8 || k.len() > 300 || k.chars().any(char::is_whitespace) {
                return Err(invalid("That doesn't look like an API key."));
            } else {
                store::set_meta(&conn, &format!("ai_key:{id}"), &k)?;
            }
        }
        let m = model.trim();
        if m.is_empty() {
            store::del_meta(&conn, &format!("ai_model:{id}"))?;
            if p == ai::Provider::Gemini {
                store::del_meta(&conn, "gemini_model")?;
            }
        } else if m.len() > 120 || !m.chars().all(|c| c.is_ascii_alphanumeric() || "-._:/@".contains(c)) {
            return Err(invalid("That doesn't look like a model name (e.g. gemini-3.8-flash, llama3.1:8b)."));
        } else {
            store::set_meta(&conn, &format!("ai_model:{id}"), m)?;
        }
        if p == ai::Provider::Compatible {
            if let Some(b) = base_url {
                let b = b.trim().trim_end_matches('/').to_string();
                if b.is_empty() {
                    store::del_meta(&conn, "ai_base:compatible")?;
                } else if !(b.starts_with("https://") || b.starts_with("http://")) || b.len() > 300 || b.contains(char::is_whitespace) {
                    return Err(invalid("The server address should start with https:// (or http:// on your home network)."));
                } else {
                    store::set_meta(&conn, "ai_base:compatible", &b)?;
                }
            }
        }
        store::set_meta(&conn, "ai_provider", id)?;
        settings_for(&conn, p)
    }

    /// Check an AI provider before (or after) saving: key, model, and the
    /// models this key can use. `api_key` / `base_url` None = use the saved
    /// ones; `model` blank = the saved one (or the default). Saves nothing.
    pub fn test_ai(&self, provider: AiProvider, api_key: Option<String>, model: String, base_url: Option<String>) -> AiTestResult {
        let p: ai::Provider = provider.into();
        let (saved_key, saved_model, saved_base) = ai_config(&self.conn(), p).unwrap_or_default();
        let key = api_key.map(|k| k.trim().to_string()).filter(|k| !k.is_empty()).unwrap_or(saved_key);
        let model = Some(model.trim().to_string()).filter(|m| !m.is_empty()).unwrap_or(saved_model);
        let base = if p == ai::Provider::Compatible {
            base_url.map(|b| b.trim().trim_end_matches('/').to_string()).unwrap_or(saved_base)
        } else {
            saved_base
        };
        let config = |message: String| AiTestResult {
            ok: false,
            stage: AiTestStage::Config,
            provider,
            model: model.clone(),
            status: None,
            message,
            detail: None,
            latency_ms: None,
            available_models: vec![],
        };
        if p.needs_key() && key.is_empty() {
            return config(format!("Paste a {} API key first (or save one).", p.name()));
        }
        if !key.is_empty() && (key.len() < 8 || key.len() > 300 || key.chars().any(char::is_whitespace)) {
            return config("That doesn't look like a whole API key (check for spaces or a partial copy).".into());
        }
        if model.is_empty() || model.len() > 120 || !model.chars().all(|c| c.is_ascii_alphanumeric() || "-._:/@".contains(c)) {
            return config(format!("Enter a model name (e.g. {}).", Some(p.default_model()).filter(|m| !m.is_empty()).unwrap_or("llama3.1:8b")));
        }
        if !(base.starts_with("https://") || base.starts_with("http://")) {
            return config("The server address should start with https:// (or http:// on your home network).".into());
        }
        let t = ai::test(p, &base, &key, &model);
        AiTestResult {
            ok: t.ok,
            stage: t.stage.into(),
            provider,
            model,
            status: t.status,
            message: t.message,
            detail: t.detail,
            latency_ms: t.latency_ms,
            available_models: t.models,
        }
    }

    /// About you, for the coach (defaults until you save one).
    pub fn coach_profile(&self) -> Result<CoachProfile, LbError> {
        Ok(load_profile(&self.conn())?.into())
    }

    pub fn set_coach_profile(&self, profile: CoachProfile) -> Result<CoachProfile, LbError> {
        let p = core::coach::Profile::from(profile).cleaned();
        store::set_meta(&self.conn(), "coach_profile", &serde_json::to_string(&p).map_err(|e| invalid(e.to_string()))?)?;
        Ok(p.into())
    }

    /// The coach's recent suggestions, newest first.
    pub fn coach_log(&self) -> Result<Vec<CoachLogEntry>, LbError> {
        Ok(load_log(&self.conn())?
            .into_iter()
            .rev()
            .map(|l| CoachLogEntry { date: l.date, label: l.label, reason: l.reason, applied: l.applied })
            .collect())
    }

    /// Ask the chosen AI for tune-ups. Nothing changes until you apply one.
    pub fn ask_coach(&self, request: CoachRequest) -> Result<CoachReply, LbError> {
        check_date(&request.date)?;
        let (provider, key, model, base, prompt, library, plans, workout) = {
            let conn = self.conn();
            let provider = ai_provider(&conn)?;
            let (key, model, base) = ai_config(&conn, provider)?;
            if provider.needs_key() && key.is_empty() {
                return Err(invalid(format!("Add your {} API key in Settings first.", provider.name())));
            }
            if base.is_empty() || model.is_empty() {
                return Err(invalid("Add your AI server's address and model in Settings first."));
            }
            let library = store::exercises(&conn)?;
            let plans = store::plans(&conn)?;
            let mut ids: Vec<String> = plans.iter().flat_map(|p| p.exercises.iter().map(|e| e.exercise_id.clone())).collect();
            if let Some(w) = &request.workout {
                ids.extend(w.items.iter().map(|i| i.exercise_id.clone()));
            }
            ids.sort();
            ids.dedup();
            let mut history = Vec::new();
            for id in ids {
                history.push((id.clone(), store::history(&conn, &id)?));
            }
            drop(conn);
            let week: Vec<(String, f32)> = self
                .weekly_sets(request.date.clone(), 1)?
                .into_iter()
                .last()
                .map(|w| w.muscles.into_iter().map(|m| (m.muscle, m.sets)).collect())
                .unwrap_or_default();
            let planned: Vec<(String, f32)> = self.planned_volume()?.into_iter().map(|v| (v.muscle, v.sets)).collect();
            // What the app's own rules plan next time, per exercise.
            let mut app_next: Vec<(String, String, String, String)> = Vec::new();
            for p in &plans {
                for q in self.today_queue(p.id.clone()).unwrap_or_default() {
                    if app_next.iter().any(|(id, ..)| *id == q.exercise.id) {
                        continue;
                    }
                    let call = q.chip.map(|c| format!("{c:?}").to_lowercase()).unwrap_or_else(|| "new".into());
                    let rx: core::Prescription = q.target.into();
                    app_next.push((q.exercise.id.clone(), core::coach::describe(&rx), call, q.reason.unwrap_or_default()));
                }
            }
            let (profile, log) = {
                let conn = self.conn();
                (load_profile(&conn)?, load_log(&conn)?)
            };
            let workout: Option<core::coach::Workout> = request.workout.clone().map(Into::into);
            let ctx = core::coach::Context {
                mode: request.mode.into(),
                today: &request.date,
                question: request.question.as_deref(),
                library: &library,
                plans: &plans,
                history: &history,
                weekly_sets: &week,
                planned_sets: &planned,
                workout: workout.as_ref(),
                profile: Some(&profile),
                app_next: &app_next,
                log: &log,
            };
            let prompt = core::coach::prompt(&ctx);
            (provider, key, model, base, prompt, library, plans, workout)
        };
        let text = ai::generate(&ai::Request {
            provider,
            base: &base,
            key: &key,
            model: &model,
            system: core::coach::SYSTEM,
            user: &prompt,
            schema: core::coach::schema(),
        })?;
        let raw = core::coach::parse(&text).map_err(|m| LbError::Network { msg: m })?;
        let mut r = core::coach::validate(raw, &library, &plans, workout.as_ref());
        // Remember what was suggested, so next time the coach can follow up.
        {
            let conn = self.conn();
            let mut log = load_log(&conn)?;
            let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
            for (i, sug) in r.suggestions.iter_mut().enumerate() {
                sug.id = format!("{stamp}-{i}");
                log.push(core::coach::LogEntry {
                    id: sug.id.clone(),
                    date: request.date.clone(),
                    mode: request.mode.into(),
                    label: sug.label.clone(),
                    reason: sug.reason.clone(),
                    applied: false,
                });
            }
            let keep = log.len().saturating_sub(core::coach::LOG_KEEP);
            log.drain(..keep);
            save_log(&conn, &log)?;
        }
        Ok(CoachReply {
            summary: r.summary,
            suggestions: r.suggestions.into_iter().map(Into::into).collect(),
            dropped: r.dropped as u32,
        })
    }

    /// Apply one suggestion. Plan changes are saved; "next session" targets
    /// are kept for the next time that exercise comes up; "today" changes
    /// are returned for the running workout to apply.
    pub fn apply_suggestion(&self, suggestion: CoachSuggestion) -> Result<AppliedChange, LbError> {
        let s: core::coach::Suggestion = suggestion.into();
        let conn = self.conn();
        store::exercise(&conn, &s.exercise_id)?.ok_or_else(|| not_found("exercise"))?;
        // Mark it applied in the coach's log.
        let mut log = load_log(&conn)?;
        if let Some(e) = log.iter_mut().find(|e| !s.id.is_empty() && e.id == s.id) {
            e.applied = true;
            save_log(&conn, &log)?;
        }
        match s.kind {
            core::coach::Kind::Today => {
                let p = s.prescription.ok_or_else(|| invalid("missing numbers"))?;
                check_prescription(&p.into())?;
                Ok(AppliedChange { message: format!("{}: {}", s.exercise_name, core::coach::describe(&p)), prescription: Some(p.into()), plan: None })
            }
            core::coach::Kind::NextSession => {
                let p = s.prescription.ok_or_else(|| invalid("missing numbers"))?;
                check_prescription(&p.into())?;
                let stored = serde_json::json!({"rx": p, "reason": s.reason});
                store::set_meta(&conn, &format!("next_rx:{}", s.exercise_id), &stored.to_string())?;
                Ok(AppliedChange { message: format!("Next {}: {}", s.exercise_name, core::coach::describe(&p)), prescription: Some(p.into()), plan: None })
            }
            _ => {
                if let Some(n) = &s.new_exercise_id {
                    store::exercise(&conn, n)?.ok_or_else(|| not_found("exercise"))?;
                }
                if let Some(p) = &s.prescription {
                    check_prescription(&(*p).into())?;
                }
                let plans = store::plans(&conn)?;
                let plan = core::coach::apply_to_plan(&s, &plans).map_err(invalid)?;
                store::put_plan(&conn, &plan, true)?;
                Ok(AppliedChange { message: s.label.clone(), prescription: None, plan: Some(plan.into()) })
            }
        }
    }

    // ----- plans -----

    pub fn plans(&self) -> Result<Vec<Plan>, LbError> {
        Ok(store::plans(&self.conn())?
            .into_iter()
            .map(Into::into)
            .collect())
    }

    /// Add or edit a plan. Pass an empty `id` to create one.
    pub fn save_plan(&self, plan: Plan) -> Result<Plan, LbError> {
        let mut p: core::Plan = plan.into();
        if p.letter.trim().is_empty() || p.letter.chars().count() > 2 {
            return Err(invalid("letter must be 1–2 characters"));
        }
        let conn = self.conn();
        for pe in &p.exercises {
            check_prescription(&pe.prescription.into())?;
            if store::exercise(&conn, &pe.exercise_id)?.is_none() {
                return Err(not_found(format!("exercise {}", pe.exercise_id)));
            }
        }
        if p.id.is_empty() {
            p.id = new_id("plan");
        }
        p.alternative_for = p.alternative_for.filter(|a| !a.is_empty());
        if let Some(main) = &p.alternative_for {
            if *main == p.id {
                return Err(invalid("a plan can't be an alternative for itself"));
            }
            let target = store::plan(&conn, main)?.ok_or_else(|| not_found("main plan"))?;
            if target.alternative_for.is_some() {
                return Err(invalid("pick a regular plan, not another alternative"));
            }
            if store::plans(&conn)?
                .iter()
                .any(|x| x.alternative_for.as_deref() == Some(p.id.as_str()))
            {
                return Err(invalid("other plans are alternatives for this one"));
            }
        }
        store::put_plan(&conn, &p, true)?;

        // Keep the rotation tidy: new regular plans join at the end,
        // alternatives never sit in it themselves.
        let mut sc = store::get_schedule(&conn)?;
        let before = sc.clone();
        if p.alternative_for.is_some() {
            sc.rotation.retain(|id| *id != p.id);
        } else if !sc.rotation.contains(&p.id) {
            sc.rotation.push(p.id.clone());
        }
        if sc != before {
            store::set_schedule(&conn, &sc, true)?;
        }
        Ok(p.into())
    }

    pub fn delete_plan(&self, id: String) -> Result<(), LbError> {
        let conn = self.conn();
        store::delete_plan(&conn, &id)?;
        let mut sc = store::get_schedule(&conn)?;
        if sc.rotation.contains(&id) {
            sc.rotation.retain(|x| *x != id);
            store::set_schedule(&conn, &sc, true)?;
        }
        Ok(())
    }

    // ----- schedule -----

    pub fn schedule(&self) -> Result<Schedule, LbError> {
        Ok(store::get_schedule(&self.conn())?.into())
    }

    /// Set the rotation order and weekly target. Same plan twice is allowed
    /// (e.g. A, B, A, C).
    pub fn set_schedule(&self, schedule: Schedule) -> Result<(), LbError> {
        if schedule.per_week == 0 || schedule.per_week > 14 {
            return Err(invalid("workouts per week must be 1–14"));
        }
        if schedule.rotation.len() > 30 {
            return Err(invalid("rotation is too long (30 max)"));
        }
        let conn = self.conn();
        for id in &schedule.rotation {
            let p = store::plan(&conn, id)?.ok_or_else(|| not_found(format!("plan {id}")))?;
            if p.alternative_for.is_some() {
                return Err(invalid(
                    "alternatives fill their main plan's spot; add the main plan instead",
                ));
            }
        }
        store::set_schedule(&conn, &schedule.into(), true)
    }

    /// Next plan in the rotation, its alternatives and how the week is going.
    /// `today` is the phone's local date, "YYYY-MM-DD".
    pub fn outlook(&self, today: String) -> Result<Outlook, LbError> {
        check_date(&today)?;
        let conn = self.conn();
        let workouts = store::workouts(&conn)?;
        let o = core::schedule::outlook(
            &store::get_schedule(&conn)?,
            &store::plans(&conn)?,
            &workouts,
            &today,
        );
        let skipped_today = workouts
            .into_iter()
            .rev()
            .find(|w| w.skipped && w.date == today)
            .map(Into::into);
        Ok(Outlook {
            next_plan_id: o.next_plan_id,
            alternatives: o.alternatives,
            done_today: o.done_today,
            week_done: o.week_done,
            per_week: o.per_week,
            after: o.after,
            skipped_today,
        })
    }

    /// Record a finished workout. Doing an alternative fills its main plan's
    /// spot; doing any other plan out of order moves the rotation past it.
    pub fn finish_workout(&self, plan_id: String, date: String) -> Result<Workout, LbError> {
        self.record_workout(plan_id, date, false)
    }

    /// Move past a plan without doing it ("skip B, do C today").
    pub fn skip_plan(&self, plan_id: String, date: String) -> Result<Workout, LbError> {
        self.record_workout(plan_id, date, true)
    }

    /// Undo a finish or a skip.
    pub fn delete_workout(&self, id: String) -> Result<(), LbError> {
        store::delete_workout(&self.conn(), &id)
    }

    /// Newest first.
    pub fn workouts(&self, limit: u32) -> Result<Vec<Workout>, LbError> {
        let mut all = store::workouts(&self.conn())?;
        all.reverse();
        Ok(all
            .into_iter()
            .take(limit as usize)
            .map(Into::into)
            .collect())
    }

    // ----- bodyweight -----

    /// One entry per day; logging the same day again replaces it.
    pub fn log_bodyweight(&self, date: String, kg: f32) -> Result<(), LbError> {
        check_date(&date)?;
        if !(20.0..=400.0).contains(&kg) {
            return Err(invalid("bodyweight must be 20–400 kg"));
        }
        store::put_bodyweight(&self.conn(), &core::BodyWeight { date, kg }, false)
    }

    pub fn delete_bodyweight(&self, date: String) -> Result<(), LbError> {
        store::delete_bodyweight(&self.conn(), &date)
    }

    /// Oldest first, last `limit` entries.
    pub fn bodyweights(&self, limit: u32) -> Result<Vec<BodyWeight>, LbError> {
        let all = store::bodyweights(&self.conn())?;
        let skip = all.len().saturating_sub(limit as usize);
        Ok(all.into_iter().skip(skip).map(Into::into).collect())
    }

    // ----- volume -----

    /// Sets per muscle for the last `weeks` weeks (Monday–Sunday), newest
    /// first, counted fractionally: main muscle 1, others 0.5 per set.
    pub fn weekly_sets(&self, today: String, weeks: u32) -> Result<Vec<WeekVolume>, LbError> {
        check_date(&today)?;
        let conn = self.conn();
        let weeks = weeks.clamp(1, 52);
        Ok(core::volume::weekly_sets(
            &store::all_sessions(&conn)?,
            &store::exercises(&conn)?,
            &today,
            weeks,
        )
        .into_iter()
        .map(Into::into)
        .collect())
    }

    /// Weekly sets per tracked muscle that your plans add up to (rotation ×
    /// workouts per week), with the target band for each.
    pub fn planned_volume(&self) -> Result<Vec<PlannedVolume>, LbError> {
        let conn = self.conn();
        Ok(core::optimize::planned_volume(
            &store::plans(&conn)?,
            &store::exercises(&conn)?,
            &store::get_schedule(&conn)?,
        )
        .into_iter()
        .map(Into::into)
        .collect())
    }

    /// Preview of the optimizer: set changes (with matching weights),
    /// exercise suggestions, and the volume before and after. Changes nothing.
    /// `declined`: suggestion ids you turned off; the preview leaves them out.
    pub fn optimize_volume(&self, declined: Vec<String>) -> Result<VolumeOptimization, LbError> {
        let conn = self.conn();
        Ok(core::optimize::optimize_with(
            &store::plans(&conn)?,
            &store::exercises(&conn)?,
            &store::get_schedule(&conn)?,
            &declined,
        )
        .into())
    }

    /// Apply exactly what [`Self::optimize_volume`] showed for the same
    /// `declined` list. Saves the plans that changed .
    pub fn apply_volume_optimization(&self, declined: Vec<String>) -> Result<Vec<Plan>, LbError> {
        let conn = self.conn();
        let before = store::plans(&conn)?;
        let after = core::optimize::apply(
            &before,
            &store::exercises(&conn)?,
            &store::get_schedule(&conn)?,
            &declined,
        );
        for (old, new) in before.iter().zip(&after) {
            if old != new {
                for pe in &new.exercises {
                    check_prescription(&pe.prescription.into())?;
                }
                store::put_plan(&conn, new, true)?;
            }
        }
        Ok(after.into_iter().map(Into::into).collect())
    }

    // ----- training -----

    /// The exercises of a plan with today's targets, in plan order.
    /// The app may reorder this list freely during a workout.
    pub fn today_queue(&self, plan_id: String) -> Result<Vec<QueueItem>, LbError> {
        let conn = self.conn();
        let plan = store::plan(&conn, &plan_id)?.ok_or_else(|| not_found("plan"))?;
        let params = store::get_params(&conn)?;
        let mut out = Vec::with_capacity(plan.exercises.len());
        for pe in plan.exercises {
            let Some(ex) = store::exercise(&conn, &pe.exercise_id)? else {
                continue;
            };
            let hist = store::history(&conn, &ex.id)?;
            // A "next session" target you applied from the coach wins once.
            if let Some(o) = store::get_meta(&conn, &format!("next_rx:{}", ex.id))? {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(&o) {
                    if let Ok(rx) = serde_json::from_value::<core::Prescription>(v["rx"].clone()) {
                        out.push(QueueItem {
                            target: rx.into(),
                            last: hist.last().map(|last| LastTime {
                                date: last.date.clone(),
                                sets: last.sets.iter().cloned().map(Into::into).collect(),
                            }),
                            chip: None,
                            reason: Some(format!("Coach: {}", v["reason"].as_str().unwrap_or("your applied tune-up"))),
                            rest_seconds: pe.rest_seconds,
                            exercise: ex.into(),
                        });
                        continue;
                    }
                }
            }
            let (rec, _) = notes::decide_noted(&hist, ex.profile(), params, notes::classify);
            let item = match (rec, hist.last()) {
                (Some(rec), Some(last)) => {
                    let next = core::next_prescription(
                        &rec,
                        last.prescription,
                        last.accepted,
                        ex.profile(),
                        params,
                    );
                    let chip = last.accepted.unwrap_or(rec.decision.kind());
                    let reason = if last.accepted.is_some_and(|a| a != rec.decision.kind()) {
                        "Your call last time.".to_string()
                    } else {
                        rec.reason
                    };
                    QueueItem {
                        target: Prescription {
                            weight_kg: next.weight_kg,
                            ..pe.prescription.into()
                        },
                        last: Some(LastTime {
                            date: last.date.clone(),
                            sets: last.sets.iter().cloned().map(Into::into).collect(),
                        }),
                        chip: Some(chip.into()),
                        reason: Some(reason),
                        rest_seconds: pe.rest_seconds,
                        exercise: ex.into(),
                    }
                }
                _ => QueueItem {
                    target: Prescription {
                        weight_kg: ex.steps().clamp(pe.prescription.weight_kg),
                        ..pe.prescription.into()
                    },
                    last: None,
                    chip: None,
                    reason: None,
                    rest_seconds: pe.rest_seconds,
                    exercise: ex.into(),
                },
            };
            out.push(item);
        }
        Ok(out)
    }

    /// Save a finished exercise and get the suggestion for next time.
    pub fn log_session(&self, input: LogInput) -> Result<LogOutcome, LbError> {
        check_date(&input.date)?;
        check_prescription(&input.prescription)?;
        if input.sets.is_empty() || input.sets.len() > 20 {
            return Err(invalid("log between 1 and 20 sets"));
        }
        if input
            .sets
            .iter()
            .any(|s| {
                !(0.0..=1000.0).contains(&s.weight_kg)
                    || s.reps > 100
                    || s.mini_reps.len() > 10
                    || s.mini_reps.iter().any(|r| *r > 50)
            })
        {
            return Err(invalid("a set is out of range"));
        }
        let conn = self.conn();
        let ex =
            store::exercise(&conn, &input.exercise_id)?.ok_or_else(|| not_found("exercise"))?;
        let session = core::SessionResult {
            id: new_id("s"),
            exercise_id: ex.id.clone(),
            date: input.date,
            prescription: input.prescription.into(),
            sets: input.sets.into_iter().map(Into::into).collect(),
            accepted: None,
            note: input.note.filter(|n| !n.trim().is_empty()),
            flags: None,
        };
        // Notes → flags with the on-phone keyword check.
        let session = core::SessionResult {
            flags: session.note.as_deref().map(notes::classify),
            ..session
        };
        store::put_session(&conn, &session, store::UNSYNCED)?;
        // The coach's one-off target has been used.
        store::del_meta(&conn, &format!("next_rx:{}", ex.id))?;

        let hist = store::history(&conn, &ex.id)?;
        let (rec, flags) = notes::decide_noted(
            &hist,
            ex.profile(),
            store::get_params(&conn)?,
            notes::classify,
        );
        let needs_choice = rec.as_ref().is_some_and(|r| {
            matches!(
                r.decision.kind(),
                core::DecisionKind::Retry | core::DecisionKind::Deload
            )
        });
        Ok(LogOutcome {
            session_id: session.id,
            recommendation: rec.map(Into::into),
            flags: flags.into_iter().map(Into::into).collect(),
            needs_choice,
        })
    }

    /// After each set: keep going, one more, or fine to stop? `sets` are the
    /// sets done so far this workout, in order.
    pub fn set_advice(
        &self,
        exercise_id: String,
        prescription: Prescription,
        sets: Vec<SetLog>,
    ) -> Result<SetAdvice, LbError> {
        let conn = self.conn();
        let ex = store::exercise(&conn, &exercise_id)?.ok_or_else(|| not_found("exercise"))?;
        let done: Vec<core::SetLog> = sets.into_iter().map(Into::into).collect();
        Ok(core::set_advice(
            &prescription.into(),
            ex.focus,
            store::get_params(&conn)?,
            &done,
        )
        .into())
    }

    /// What you picked on the suggestion sheet. Steers next time's target and
    /// is recorded with the session.
    pub fn record_choice(&self, session_id: String, choice: DecisionKind) -> Result<(), LbError> {
        let conn = self.conn();
        let mut s = store::session(&conn, &session_id)?.ok_or_else(|| not_found("session"))?;
        s.accepted = Some(choice.into());
        store::put_session(&conn, &s, store::UNSYNCED)
    }

    // ----- stats -----

    /// Best estimated 1RM per session, oldest first, last `limit` sessions.
    pub fn e1rm_series(&self, exercise_id: String, limit: u32) -> Result<Vec<E1rmPoint>, LbError> {
        let hist = store::history(&self.conn(), &exercise_id)?;
        let skip = hist.len().saturating_sub(limit as usize);
        Ok(hist[skip..]
            .iter()
            .enumerate()
            .map(|(i, s)| E1rmPoint {
                index: i as u32,
                e1rm_kg: s
                    .sets
                    .iter()
                    .map(|x| core::e1rm(x.weight_kg, x.reps))
                    .fold(0.0, f32::max),
            })
            .collect())
    }

    /// Newest first.
    pub fn recent_decisions(&self, limit: u32) -> Result<Vec<DecisionEntry>, LbError> {
        let mut all = replay_all(&self.conn())?;
        all.sort_by(|a, b| b.date.cmp(&a.date));
        Ok(all
            .into_iter()
            .take(limit as usize)
            .map(|r| DecisionEntry {
                exercise_name: r.exercise_name,
                date: r.date,
                kind: r.kind.into(),
                reason: r.reason,
                from_kg: r.from_kg,
                to_kg: r.to_kg,
            })
            .collect())
    }

    pub fn totals(&self) -> Result<Totals, LbError> {
        let conn = self.conn();
        let all = replay_all(&conn)?;
        Ok(Totals {
            sessions: store::count_sessions(&conn)?,
            increases: all
                .iter()
                .filter(|r| r.kind == core::DecisionKind::Increase)
                .count() as u32,
            deloads: all
                .iter()
                .filter(|r| r.kind == core::DecisionKind::Deload)
                .count() as u32,
        })
    }

    pub fn params(&self) -> Result<Params, LbError> {
        Ok(store::get_params(&self.conn())?.into())
    }

}

#[cfg(test)]
mod tests {
    use super::*;

    /// Plan C no longer starts with the leg press; find it by id.
    fn leg(lb: &LiftBuddy) -> QueueItem {
        let mut c = lb
            .plans()
            .unwrap()
            .into_iter()
            .find(|p| p.letter == "C")
            .unwrap();
        if !c.exercises.iter().any(|e| e.exercise_id == "leg-press") {
            c.exercises.insert(
                0,
                PlannedExercise {
                    exercise_id: "leg-press".into(),
                    prescription: Prescription {
                        sets: 3,
                        rep_min: 8,
                        rep_max: 10,
                        weight_kg: 80.0,
                        sets_max: None,
                        myo: None,
                    },
                    rest_seconds: None,
                },
            );
            lb.save_plan(c.clone()).unwrap();
        }
        lb.today_queue(c.id)
            .unwrap()
            .into_iter()
            .find(|q| q.exercise.id == "leg-press")
            .unwrap()
    }

    fn lb() -> Arc<LiftBuddy> {
        LiftBuddy::new(":memory:".into()).unwrap()
    }

    fn log(lb: &LiftBuddy, ex: &str, date: &str, kg: f32, reps: [u8; 3]) -> LogOutcome {
        lb.log_session(LogInput {
            exercise_id: ex.into(),
            date: date.into(),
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
            note: None,
        })
        .unwrap()
    }

    #[test]
    fn first_launch_has_library_and_starter_plans() {
        let lb = lb();
        assert!(lb.exercises().unwrap().len() >= 8);
        let plans = lb.plans().unwrap();
        assert_eq!(
            plans.iter().map(|p| p.letter.as_str()).collect::<Vec<_>>(),
            ["A", "B", "C"]
        );
        let q = lb.today_queue("starter-b".into()).unwrap();
        assert_eq!(q[0].exercise.name, "Lat pulldown");
        assert_eq!(q[0].chip, None);
        assert_eq!(q[0].target.weight_kg, 40.0);
    }

    #[test]
    fn progression_flows_into_todays_queue() {
        let lb = lb();
        let out = log(&lb, "lat-pulldown", "2026-10-01", 40.0, [10, 10, 10]);
        assert_eq!(out.recommendation.unwrap().kind, DecisionKind::Increase);
        assert!(!out.needs_choice);
        let q = lb.today_queue("starter-b".into()).unwrap();
        assert_eq!(q[0].chip, Some(DecisionKind::Increase));
        assert_eq!(q[0].target.weight_kg, 45.0); // 5 kg pin stack
        assert_eq!(q[0].last.as_ref().unwrap().sets.len(), 3);
    }

    #[test]
    fn deload_sheet_and_choice_override() {
        let lb = lb();
        log(&lb, "leg-press", "2026-09-28", 80.0, [6, 6, 5]);
        let out = log(&lb, "leg-press", "2026-10-01", 80.0, [6, 5, 4]);
        assert!(out.needs_choice);
        assert_eq!(
            out.recommendation.as_ref().unwrap().kind,
            DecisionKind::Deload
        );
        // leg press steps in 5 kg: 80 × 0.875 = 70
        assert_eq!(leg(&lb).target.weight_kg, 70.0);

        lb.record_choice(out.session_id, DecisionKind::Retry)
            .unwrap();
        let q0 = leg(&lb);
        assert_eq!(q0.target.weight_kg, 80.0);
        assert_eq!(q0.chip, Some(DecisionKind::Retry));
    }

    #[test]
    fn stats() {
        let lb = lb();
        log(&lb, "lat-pulldown", "2026-09-24", 40.0, [10, 10, 10]);
        log(&lb, "lat-pulldown", "2026-09-27", 45.0, [10, 9, 9]);
        log(&lb, "lat-pulldown", "2026-10-01", 45.0, [10, 10, 10]);
        let s = lb.e1rm_series("lat-pulldown".into(), 8).unwrap();
        assert_eq!(s.len(), 3);
        assert!(s[2].e1rm_kg > s[0].e1rm_kg);
        let t = lb.totals().unwrap();
        assert_eq!((t.sessions, t.increases, t.deloads), (3, 2, 0));
        let d = lb.recent_decisions(10).unwrap();
        assert_eq!(d[0].date, "2026-10-01");
        assert_eq!((d[0].from_kg, d[0].to_kg), (45.0, 50.0));
    }

    #[test]
    fn plan_editing_and_validation() {
        let lb = lb();
        let saved = lb
            .save_plan(Plan {
                id: String::new(),
                letter: "D".into(),
                name: "Upper".into(),
                exercises: vec![PlannedExercise {
                    exercise_id: "bench-press".into(),
                    prescription: Prescription {
                        sets: 3,
                        rep_min: 6,
                        rep_max: 8,
                        weight_kg: 60.0,
                        sets_max: None,
                        myo: None,
                    },
                    rest_seconds: Some(150),
                }],
                alternative_for: None,
            })
            .unwrap();
        assert!(saved.id.starts_with("plan-"));
        assert_eq!(lb.plans().unwrap().len(), 4);
        lb.delete_plan(saved.id).unwrap();
        assert_eq!(lb.plans().unwrap().len(), 3);

        let bad = Plan {
            id: String::new(),
            letter: "E".into(),
            name: "x".into(),
            exercises: vec![PlannedExercise {
                exercise_id: "unicorn".into(),
                prescription: Prescription {
                    sets: 3,
                    rep_min: 8,
                    rep_max: 10,
                    weight_kg: 1.0,
                    sets_max: None,
                    myo: None,
                },
                rest_seconds: None,
            }],
            alternative_for: None,
        };
        assert!(matches!(lb.save_plan(bad), Err(LbError::NotFound { .. })));
        let e = lb.exercise("lat-pulldown".into()).unwrap().unwrap();
        let mut e2 = e.clone();
        e2.video_url = Some("javascript:alert(1)".into());
        assert!(matches!(lb.save_exercise(e2), Err(LbError::Invalid { .. })));
        let mut e3 = e;
        e3.video_url = Some("https://www.youtube.com/watch?v=example".into());
        assert!(lb.save_exercise(e3).is_ok());
    }

    #[test]
    fn machine_settings_shape_targets() {
        let lb = lb();
        let mut e = lb.exercise("seated-row".into()).unwrap().unwrap();
        e.load = LoadKind::Machine;
        e.increment_kg = Some(5.0);
        e.min_kg = Some(10.0);
        e.max_kg = Some(40.0);
        lb.save_exercise(e.clone()).unwrap();

        // Starter plan says 35 kg; top of range → 40 = top of the stack.
        log(&lb, "seated-row", "2026-10-01", 35.0, [10, 10, 10]);
        assert_eq!(
            lb.today_queue("starter-b".into()).unwrap()[1]
                .target
                .weight_kg,
            40.0
        );
        // At the top and crushing it: Plato holds instead of inventing a 45 kg pin.
        let out = log(&lb, "seated-row", "2026-10-03", 40.0, [10, 10, 10]);
        assert_eq!(out.recommendation.unwrap().kind, DecisionKind::Hold);
        assert_eq!(
            lb.today_queue("starter-b".into()).unwrap()[1]
                .target
                .weight_kg,
            40.0
        );

        let mut bad = e.clone();
        bad.min_kg = Some(50.0);
        assert!(matches!(
            lb.save_exercise(bad),
            Err(LbError::Invalid { .. })
        ));
        let mut bad = e;
        bad.increment_kg = Some(0.0);
        assert!(matches!(
            lb.save_exercise(bad),
            Err(LbError::Invalid { .. })
        ));
    }

    #[test]
    fn notes_are_flagged_offline() {
        let lb = lb();
        let out = lb
            .log_session(LogInput {
                exercise_id: "bench-press".into(),
                date: "2026-10-04".into(),
                prescription: Prescription {
                    sets: 3,
                    rep_min: 6,
                    rep_max: 8,
                    weight_kg: 40.0,
                    sets_max: None,
                    myo: None,
                },
                sets: vec![
                    SetLog {
                        weight_kg: 40.0,
                        reps: 8,
                        rir: None,
                        mini_reps: Vec::new(),
                    };
                    3
                ],
                note: Some("shoulder hurt on the last set".into()),
            })
            .unwrap();
        assert_eq!(out.flags, vec![NoteFlag::Pain]);
        // Pain blocks the increase the reps would have earned.
        assert_eq!(out.recommendation.unwrap().kind, DecisionKind::Hold);
    }

    #[test]
    fn rotation_alternatives_and_skips() {
        let lb = lb();
        let sc = lb.schedule().unwrap();
        assert_eq!(sc.rotation, ["starter-a", "starter-b", "starter-c"]);
        let ids = |l: &str| {
            lb.plans()
                .unwrap()
                .into_iter()
                .find(|p| p.letter == l)
                .unwrap()
                .id
        };

        // Add D: joins the rotation. Add "A · Hotel": an alternative, not in it.
        let d = lb
            .save_plan(Plan {
                id: String::new(),
                letter: "D".into(),
                name: "Upper".into(),
                exercises: vec![],
                alternative_for: None,
            })
            .unwrap();
        let hotel = lb
            .save_plan(Plan {
                id: String::new(),
                letter: "A2".into(),
                name: "Hotel".into(),
                exercises: vec![PlannedExercise {
                    exercise_id: "hammer-curl".into(),
                    prescription: Prescription {
                        sets: 3,
                        rep_min: 10,
                        rep_max: 15,
                        weight_kg: 10.0,
                        sets_max: None,
                        myo: None,
                    },
                    rest_seconds: None,
                }],
                alternative_for: Some(ids("A")),
            })
            .unwrap();
        assert_eq!(lb.schedule().unwrap().rotation.len(), 4);

        let o = lb.outlook("2026-10-05".into()).unwrap();
        assert_eq!(o.next_plan_id, Some(ids("A")));
        assert_eq!(o.alternatives, std::slice::from_ref(&hotel.id));
        assert_eq!(o.after, [ids("B"), ids("C"), d.id.clone()]);

        // Monday: travelling, do the hotel version → Tuesday is B.
        lb.finish_workout(hotel.id.clone(), "2026-10-05".into())
            .unwrap();
        let o = lb.outlook("2026-10-05".into()).unwrap();
        assert_eq!((o.done_today, o.week_done), (1, 1));
        assert_eq!(
            lb.outlook("2026-10-06".into()).unwrap().next_plan_id,
            Some(ids("B"))
        );

        // Tuesday: rest (nothing logged) → Wednesday still B.
        // Wednesday: skip B on purpose → C, then undo the skip → B again.
        assert_eq!(
            lb.outlook("2026-10-07".into()).unwrap().next_plan_id,
            Some(ids("B"))
        );
        let skip = lb.skip_plan(ids("B"), "2026-10-07".into()).unwrap();
        let o = lb.outlook("2026-10-07".into()).unwrap();
        assert_eq!(o.next_plan_id, Some(ids("C")));
        assert_eq!(
            o.skipped_today.as_ref().map(|w| w.id.clone()),
            Some(skip.id.clone())
        );
        assert_eq!(o.week_done, 1, "skips don't count as workouts");
        lb.delete_workout(skip.id).unwrap();
        assert_eq!(
            lb.outlook("2026-10-07".into()).unwrap().next_plan_id,
            Some(ids("B"))
        );

        // Can't make an alternative of an alternative, or put one in the rotation.
        let mut bad = hotel.clone();
        bad.id = String::new();
        bad.alternative_for = Some(hotel.id.clone());
        assert!(lb.save_plan(bad).is_err());
        let mut sc = lb.schedule().unwrap();
        sc.rotation.push(hotel.id.clone());
        assert!(lb.set_schedule(sc).is_err());

        // Deleting a plan takes it out of the rotation.
        lb.delete_plan(d.id.clone()).unwrap();
        assert!(!lb.schedule().unwrap().rotation.contains(&d.id));
    }

    #[test]
    fn bodyweight_and_weekly_sets() {
        let lb = lb();
        lb.log_bodyweight("2026-10-01".into(), 82.4).unwrap();
        lb.log_bodyweight("2026-10-04".into(), 81.9).unwrap();
        lb.log_bodyweight("2026-10-04".into(), 81.6).unwrap(); // same day replaces
        assert!(lb.log_bodyweight("2026-10-05".into(), 2.0).is_err());
        let bw = lb.bodyweights(30).unwrap();
        assert_eq!(bw.len(), 2);
        assert!((bw[1].kg - 81.6).abs() < 0.01);
        lb.delete_bodyweight("2026-10-01".into()).unwrap();
        assert_eq!(lb.bodyweights(30).unwrap().len(), 1);

        // Back squat: Quads 1, Glutes ½, Lower back ½ per set.
        let squat = |d: &str| {
            lb.log_session(LogInput {
                exercise_id: "back-squat".into(),
                date: d.into(),
                prescription: Prescription {
                    sets: 3,
                    rep_min: 6,
                    rep_max: 8,
                    weight_kg: 60.0,
                    sets_max: None,
                    myo: None,
                },
                sets: vec![
                    SetLog {
                        weight_kg: 60.0,
                        reps: 6,
                        rir: None,
                        mini_reps: Vec::new(),
                    };
                    3
                ],
                note: None,
            })
            .unwrap()
        };
        squat("2026-09-29");
        squat("2026-10-02");
        let w = lb.weekly_sets("2026-10-04".into(), 4).unwrap();
        assert_eq!(w.len(), 4);
        assert_eq!(w[0].week_start, "2026-09-28");
        let get = |m: &str| w[0].muscles.iter().find(|x| x.muscle == m).map(|x| x.sets);
        assert_eq!(get("Quads"), Some(6.0));
        assert_eq!(get("Glutes"), Some(3.0));
        assert_eq!(get("Lower Back"), Some(3.0));

        // Custom share: count glutes fully on squats.
        let mut e = lb.exercise("back-squat".into()).unwrap().unwrap();
        e.shares = vec![MuscleShare {
            muscle: "Glutes".into(),
            share: 1.0,
        }];
        lb.save_exercise(e).unwrap();
        let w = lb.weekly_sets("2026-10-04".into(), 1).unwrap();
        assert_eq!(
            w[0].muscles
                .iter()
                .find(|x| x.muscle == "Glutes")
                .unwrap()
                .sets,
            6.0
        );
    }

    #[test]
    fn myo_reps_only_for_isolation_and_logged_with_mini_sets() {
        let lb = LiftBuddy::new(":memory:".into()).unwrap();
        let plans = lb.plans().unwrap();
        let (pi, ii) = plans
            .iter()
            .enumerate()
            .find_map(|(pi, p)| p.exercises.iter().position(|e| e.exercise_id == "back-squat").map(|ii| (pi, ii)))
            .unwrap();
        assert!(matches!(lb.set_plan_myo(plans[pi].id.clone(), ii as u32, true), Err(LbError::Invalid { .. })));
        let (pi, ii) = plans
            .iter()
            .enumerate()
            .find_map(|(pi, p)| p.exercises.iter().position(|e| e.exercise_id == "lateral-raise-cable").map(|ii| (pi, ii)))
            .unwrap();
        let p = lb.set_plan_myo(plans[pi].id.clone(), ii as u32, true).unwrap();
        let rx = p.exercises[ii].prescription;
        assert!(rx.myo.is_some());
        assert_eq!((rx.rep_min, rx.rep_max), (12, 20));
        assert!(lb.exercises().unwrap().iter().any(|e| e.id == "lateral-raise-cable" && e.myo_eligible));
        assert!(lb.exercises().unwrap().iter().any(|e| e.id == "back-squat" && !e.myo_eligible));

        // Log a cluster: activation 18 + 5, 5, 4, 4 → stored and counted ~3 sets.
        let a = lb.myo_advice(rx, Some(SetLog { weight_kg: rx.weight_kg, reps: 18, rir: Some(1), mini_reps: vec![5, 5, 4] }));
        assert_eq!(a.step, MyoStep::MiniSet);
        let r = lb
            .log_session(LogInput {
                exercise_id: "lateral-raise-cable".into(),
                date: "2026-11-17".into(),
                prescription: rx,
                sets: vec![SetLog { weight_kg: rx.weight_kg, reps: 18, rir: Some(1), mini_reps: vec![5, 5, 4, 4] }],
                note: None,
            })
            .unwrap();
        assert_eq!(r.recommendation.unwrap().kind, DecisionKind::Hold); // activation not at the top yet
        let week = lb.weekly_sets("2026-11-17".into(), 1).unwrap().into_iter().last().unwrap();
        let side = week.muscles.iter().find(|m| m.muscle == "Side Delts").unwrap();
        assert!((side.sets - 3.0).abs() < 0.01, "{}", side.sets);
    }

    /// A fake AI server: answers in Gemini, Claude or OpenAI format depending
    /// on the path, after checking that provider's auth header.
    #[allow(clippy::type_complexity)]
    fn fake_ai(answer: serde_json::Value) -> (String, std::sync::Arc<std::sync::Mutex<Vec<(String, serde_json::Value)>>>) {
        use axum::{http::HeaderMap, http::Uri, Json, Router};
        let seen = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
        let seen2 = seen.clone();
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let rt = tokio::runtime::Runtime::new().unwrap();
            rt.block_on(async move {
                let app = Router::new().fallback(move |uri: Uri, headers: HeaderMap, raw: axum::body::Bytes| {
                    let seen = seen2.clone();
                    let answer = answer.clone();
                    async move {
                        let body: serde_json::Value = serde_json::from_slice(&raw).unwrap_or(serde_json::Value::Null);
                        let path = uri.path().to_string();
                        let h = |k: &str| headers.get(k).map(|v| v.to_str().unwrap().to_string());
                        const KEY: &str = "test-key-0123456789abcdef";
                        let ok = if path.contains("/local/") {
                            true // a home server with no key
                        } else if path.ends_with(":generateContent") || (path.ends_with("/models") && h("x-goog-api-key").is_some()) {
                            h("x-goog-api-key").as_deref() == Some(KEY)
                        } else if path.ends_with("/v1/messages") || path.ends_with("/v1/models") {
                            h("x-api-key").as_deref() == Some(KEY) && h("anthropic-version").is_some()
                        } else {
                            h("authorization") == Some(format!("Bearer {KEY}"))
                        };
                        if !ok {
                            return (axum::http::StatusCode::UNAUTHORIZED, Json(serde_json::json!({"error": {"message": "bad key"}})));
                        }
                        // Model lists.
                        if path.ends_with("/models") {
                            let list = if h("x-goog-api-key").is_some() {
                                serde_json::json!({"models": [
                                    {"name": "models/gemini-2.5-pro", "supportedGenerationMethods": ["generateContent"]},
                                    {"name": "models/text-embedding-004", "supportedGenerationMethods": ["embedContent"]},
                                    {"name": "models/gemini-4-hydrogen", "supportedGenerationMethods": ["generateContent"]}
                                ]})
                            } else {
                                serde_json::json!({"data": [{"id": "model-b"}, {"id": "model-a"}]})
                            };
                            return (axum::http::StatusCode::OK, Json(list));
                        }
                        if body["model"] == "nope" || path.contains("/models/nope:") {
                            return (axum::http::StatusCode::NOT_FOUND, Json(serde_json::json!({"error": {"message": "model nope not found"}})));
                        }
                        seen.lock().unwrap().push((path.clone(), body));
                        let text = answer.to_string();
                        let reply = if path.ends_with(":generateContent") {
                            serde_json::json!({"candidates": [{"content": {"parts": [{"text": text}]}}]})
                        } else if path.ends_with("/v1/messages") {
                            serde_json::json!({"content": [{"type": "tool_use", "name": "coach_reply", "input": answer}], "stop_reason": "tool_use"})
                        } else {
                            serde_json::json!({"choices": [{"message": {"role": "assistant", "content": text}}]})
                        };
                        (axum::http::StatusCode::OK, Json(reply))
                    }
                });
                let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
                tx.send(l.local_addr().unwrap()).unwrap();
                axum::serve(l, app).await.unwrap();
            });
        });
        (format!("http://{}", rx.recv().unwrap()), seen)
    }

    #[test]
    fn ai_connection_test_explains_problems_and_lists_models() {
        let lb = lb();
        let (base, _) = fake_ai(serde_json::json!({"ok": true}));
        store::set_meta(&lb.conn(), "ai_base_override", &base).unwrap();
        const KEY: &str = "test-key-0123456789abcdef";
        // Nothing typed, nothing saved.
        let r = lb.test_ai(AiProvider::Gemini, None, "".into(), None);
        assert_eq!((r.ok, r.stage), (false, AiTestStage::Config));
        // Before saving: typed key works, Gemini models listed (useful first, no embeddings).
        let r = lb.test_ai(AiProvider::Gemini, Some(KEY.into()), "".into(), None);
        assert!(r.ok, "{}", r.message);
        assert_eq!(r.model, "gemini-4-hydrogen");
        assert_eq!(r.available_models, vec!["gemini-4-hydrogen", "gemini-2.5-pro"]);
        assert!(r.message.starts_with("Connected to Gemini"));
        assert!(!lb.ai_settings().unwrap().has_key, "testing saves nothing");
        // Wrong key and unknown model are told apart.
        assert_eq!(lb.test_ai(AiProvider::Claude, Some("wrong-key-0123456789".into()), "".into(), None).stage, AiTestStage::Auth);
        let r = lb.test_ai(AiProvider::Claude, Some(KEY.into()), "nope".into(), None);
        assert_eq!((r.stage, r.status), (AiTestStage::Model, Some(404)));
        assert_eq!(r.available_models, vec!["model-a", "model-b"]);
        // Saved key is used when none is typed.
        lb.set_ai(AiProvider::OpenAi, Some(KEY.into()), "".into(), None).unwrap();
        assert!(lb.test_ai(AiProvider::OpenAi, None, "model-a".into(), None).ok);
        // Compatible: needs an address; works without a key on a home server.
        assert_eq!(lb.test_ai(AiProvider::Compatible, None, "m".into(), None).stage, AiTestStage::Config);
        assert!(lb.test_ai(AiProvider::Compatible, None, "m".into(), Some(format!("{base}/local/v1"))).ok);
        // Nothing listening → network.
        let r = lb.test_ai(AiProvider::Compatible, None, "m".into(), Some("http://127.0.0.1:9/v1".into()));
        assert_eq!(r.stage, AiTestStage::Network);
    }

    #[test]
    fn ai_coach_suggests_and_applies_with_every_provider() {
        let lb = lb();
        let req = |mode| CoachRequest { mode, date: "2026-11-28".into(), question: Some("Quads feel fried".into()), workout: None };
        // No key yet.
        assert!(matches!(lb.ask_coach(req(CoachMode::NextSession)), Err(LbError::Invalid { .. })));
        assert!(lb.set_ai(AiProvider::Gemini, Some("short".into()), "".into(), None).is_err());
        let g = lb.set_ai(AiProvider::Gemini, Some("test-key-0123456789abcdef".into()), "gemini-test".into(), None).unwrap();
        assert!(g.has_key && g.ready && g.key_hint == "…cdef" && g.model == "gemini-test" && g.provider_name == "Gemini");

        let plans = lb.plans().unwrap();
        let a = plans.iter().find(|p| p.exercises.iter().any(|e| e.exercise_id == "lateral-raise-cable")).unwrap();
        let (base, seen) = fake_ai(serde_json::json!({
            "summary": "Ease off quads, more side delts.",
            "suggestions": [
                {"kind": "next_session", "exercise_id": "lateral-raise-cable", "sets": 3, "rep_min": 12, "rep_max": 20, "weight_kg": 6.1, "reason": "Recovered fine."},
                {"kind": "plan_update", "plan": a.letter, "exercise_id": "lateral-raise-cable", "sets": 4, "reason": "Side delts are low."},
                {"kind": "plan_add", "plan": "Q", "exercise_id": "cable-crunch", "reason": "No plan Q."}
            ]
        }));
        store::set_meta(&lb.conn(), "ai_base_override", &base).unwrap();

        // Every provider gets the same checked answer.
        for p in [AiProvider::Claude, AiProvider::OpenAi, AiProvider::Gemini] {
            lb.set_ai(p, Some("test-key-0123456789abcdef".into()), "".into(), None).unwrap();
            let r = lb.ask_coach(req(CoachMode::Plan)).unwrap();
            assert_eq!((r.suggestions.len(), r.dropped), (2, 1), "{p:?}");
        }
        // A home server with no key (OpenAI-compatible, e.g. Ollama).
        let c = lb.set_ai(AiProvider::Compatible, None, "llama3.1:8b".into(), Some(format!("{base}/local/v1/"))).unwrap();
        assert!(c.ready && !c.has_key && c.base_url.ends_with("/local/v1"));
        assert_eq!(lb.ask_coach(req(CoachMode::Plan)).unwrap().suggestions.len(), 2);
        assert!(lb.set_ai(AiProvider::Compatible, None, "x".into(), Some("ftp://nope".into())).is_err());
        let calls = seen.lock().unwrap().clone();
        let paths: Vec<&str> = calls.iter().map(|(p, _)| p.as_str()).collect();
        assert!(paths[0].ends_with("/v1/messages") && paths[1].ends_with("/chat/completions") && paths[2].ends_with(":generateContent"));
        assert_eq!(paths[3], "/local/v1/chat/completions");
        // Request shapes: Claude forces the tool, OpenAI sends the schema, the question goes along.
        assert_eq!(calls[0].1["tool_choice"]["name"], "coach_reply");
        assert_eq!(calls[0].1["model"], "claude-sonnet-5-5");
        assert_eq!(calls[1].1["response_format"]["type"], "json_schema");
        assert_eq!(calls[2].1["generationConfig"]["responseMimeType"], "application/json");
        assert_eq!(calls[3].1["response_format"]["type"], "json_object");
        assert!(calls[2].1["contents"][0]["parts"][0]["text"].as_str().unwrap().contains("Quads feel fried"));
        // Each provider kept its own key; switch back to Gemini for the rest.
        lb.set_ai(AiProvider::Gemini, None, "gemini-test".into(), None).unwrap();
        assert!(lb.ai_settings().unwrap().has_key);
        assert!(lb.ai_settings_for(AiProvider::Claude).unwrap().has_key);
        let r = lb.ask_coach(req(CoachMode::Plan)).unwrap();

        // Next session: stored, used once by today's queue, cleared by logging.
        let next = r.suggestions.iter().find(|s| s.kind == SuggestionKind::NextSession).unwrap().clone();
        let w = next.prescription.unwrap().weight_kg;
        lb.apply_suggestion(next).unwrap();
        let q = lb.today_queue(a.id.clone()).unwrap().into_iter().find(|q| q.exercise.id == "lateral-raise-cable").unwrap();
        assert_eq!((q.target.sets, q.target.weight_kg), (3, w));
        assert!(q.reason.unwrap().starts_with("Coach:"));
        lb.log_session(LogInput {
            exercise_id: "lateral-raise-cable".into(),
            date: "2026-11-28".into(),
            prescription: q.target,
            sets: vec![SetLog { weight_kg: w, reps: 14, rir: None, mini_reps: vec![] }],
            note: None,
        })
        .unwrap();
        assert!(store::get_meta(&lb.conn(), "next_rx:lateral-raise-cable").unwrap().is_none());

        // Plan update: saved.
        let up = r.suggestions.iter().find(|s| s.kind == SuggestionKind::PlanUpdate).unwrap().clone();
        let applied = lb.apply_suggestion(up).unwrap();
        let saved = lb.plans().unwrap().into_iter().find(|p| p.id == a.id).unwrap();
        assert_eq!(applied.plan.unwrap().id, a.id);
        assert_eq!(saved.exercises.iter().find(|e| e.exercise_id == "lateral-raise-cable").unwrap().prescription.sets, 4);

        // The coach log: suggestions remembered, the applied ones marked,
        // and both sent back next time along with the profile and app plan.
        let log = lb.coach_log().unwrap();
        assert!(log.iter().any(|l| l.applied && l.label.starts_with("Next time")));
        assert!(log.iter().any(|l| !l.applied));
        let prof = lb.coach_profile().unwrap();
        assert!(prof.review_after_workout && prof.goal == Goal::Muscle);
        let saved = lb
            .set_coach_profile(CoachProfile {
                goal: Goal::Strength,
                experience: Experience::Advanced,
                age: Some(38),
                days_per_week: Some(9),
                session_minutes: Some(45),
                limits: "  left shoulder impingement  ".into(),
                review_after_workout: true,
            })
            .unwrap();
        assert_eq!((saved.days_per_week, saved.limits.as_str()), (Some(7), "left shoulder impingement"));
        let before = seen.lock().unwrap().len();
        lb.ask_coach(CoachRequest { mode: CoachMode::AfterWorkout, date: "2026-11-29".into(), question: None, workout: None }).unwrap();
        let calls = seen.lock().unwrap().clone();
        let user = calls[before].1["contents"][0]["parts"][0]["text"].as_str().unwrap().to_string();
        assert!(user.contains("just finished the workout"));
        assert!(user.contains("left shoulder impingement") && user.contains("\"goal\":\"strength\""));
        assert!(user.contains("app_plan_next_time") && user.contains("\"id\":\"leg-press\""));
        assert!(user.contains("your_recent_advice") && user.contains("\"applied\":true"));
        assert!(lb.coach_log().unwrap().len() <= core::coach::LOG_KEEP);

        // Wrong key → a clear error.
        lb.set_ai(AiProvider::Gemini, Some("wrong-key-0123456789abcdef".into()), "".into(), None).unwrap();
        match lb.ask_coach(req(CoachMode::Plan)) {
            Err(LbError::Network { msg }) => assert!(msg.contains("API key"), "{msg}"),
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn calibration_test_end_to_end() {
        let lb = LiftBuddy::new(":memory:".into()).unwrap();
        let plan = lb.calibration_test_plan("bench-press".into(), OneRmSource::TopSet { weight_kg: 95.0, reps: 2, rir: 0 }, 0.0).unwrap();
        assert!((plan.one_rm_kg - 101.33).abs() < 0.01);
        assert_eq!(plan.test_load_kg, 80.0);
        assert!(plan.protocol.contains("80%"));
        // Preview changes nothing.
        let r = lb.calibrate_exercise("bench-press".into(), OneRmSource::Tested, 100.0, 11, "2026-11-17".into(), false, false).unwrap();
        assert_eq!(r.calibration.muscle_endurance_profile, EnduranceProfile::HighRep);
        assert!(lb.exercise_calibration("bench-press".into()).unwrap().is_none());
        // Save + update plans.
        let r = lb.calibrate_exercise("bench-press".into(), OneRmSource::Tested, 100.0, 11, "2026-11-17".into(), true, true).unwrap();
        assert!(r.plans_updated >= 1);
        let bench = lb
            .plans()
            .unwrap()
            .into_iter()
            .flat_map(|p| p.exercises)
            .find(|e| e.exercise_id == "bench-press")
            .unwrap()
            .prescription;
        assert_eq!((bench.rep_min, bench.rep_max), (10, 12));
        assert_eq!(bench.weight_kg, r.working_weight_kg);
        let info = lb.exercise_calibration("bench-press".into()).unwrap().unwrap();
        assert!(info.own && info.table.len() == 5);
        // Cable fly (same muscle, no test) borrows the range for new plan entries.
        let fly = lb.exercise_calibration("cable-fly".into()).unwrap().unwrap();
        assert!(!fly.own && fly.from_exercise == "Bench press");
        let d = lb.default_prescription("cable-fly".into(), 3).unwrap();
        assert_eq!((d.rep_min, d.rep_max), (10, 12));
        // Stored on the exercise.
        assert!(lb.exercise("bench-press".into()).unwrap().unwrap().calibration.is_some());
        lb.clear_calibration("bench-press".into()).unwrap();
        assert!(lb.exercise_calibration("cable-fly".into()).unwrap().is_none());
    }

    #[test]
    fn optimizer_preview_matches_what_apply_saves() {
        let lb = LiftBuddy::new(":memory:".into()).unwrap();
        let before = lb.planned_volume().unwrap();
        assert_eq!(before.len(), 14);
        assert!(before
            .iter()
            .any(|v| v.muscle == "Quads" && v.status == VolumeStatus::Low));
        let o = lb.optimize_volume(vec![]).unwrap();
        assert!(!o.changes.is_empty());
        assert!(o.suggestions.iter().any(|s| s.exercise_id.is_some()));
        lb.apply_volume_optimization(vec![]).unwrap();
        let now = lb.planned_volume().unwrap();
        for (a, b) in now.iter().zip(&o.after) {
            assert!(
                (a.sets - b.sets).abs() < 0.01,
                "{} {} vs {}",
                a.muscle,
                a.sets,
                b.sets
            );
        }
        // A second run has nothing left to change.
        let again = lb.optimize_volume(vec![]).unwrap();
        assert!(again.changes.is_empty());
    }

    #[test]
    fn older_installs_get_new_exercises_and_a_rotation() {
        let dir = std::env::temp_dir().join(format!("lb-upgrade-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("db.sqlite").to_string_lossy().into_owned();
        {
            let lb = LiftBuddy::new(path.clone()).unwrap();
            // Pretend this install is from before seed v2: no squat, coarse muscles,
            // no schedule, and one exercise the user edited.
            let c = lb.conn();
            c.execute("DELETE FROM exercises WHERE id = 'back-squat'", [])
                .unwrap();
            c.execute("UPDATE exercises SET body = json_set(body, '$.muscle', 'Legs') WHERE id IN ('leg-press', 'romanian-deadlift')", []).unwrap();
            c.execute(
                "UPDATE exercises SET dirty = 1 WHERE id = 'romanian-deadlift'",
                [],
            )
            .unwrap();
            c.execute(
                "DELETE FROM meta WHERE key IN ('schedule', 'seed_version')",
                [],
            )
            .unwrap();
        }
        let lb = LiftBuddy::new(path).unwrap();
        assert!(lb.exercise("back-squat".into()).unwrap().is_some());
        assert_eq!(
            lb.exercise("leg-press".into()).unwrap().unwrap().muscle,
            "Quads"
        );
        assert_eq!(
            lb.exercise("romanian-deadlift".into())
                .unwrap()
                .unwrap()
                .muscle,
            "Legs",
            "edited: left alone"
        );
        assert_eq!(lb.schedule().unwrap().rotation.len(), 3);
    }

    #[test]
    fn live_set_advice_and_growth_progression() {
        let lb = lb();
        // Starter plan B: lat pulldown 2–4 sets × 8–10, growth focus, 5 kg pins.
        let q = lb.today_queue("starter-b".into()).unwrap();
        let p = q[0].target;
        assert_eq!((p.sets, p.sets_max), (2, Some(4)));
        let set = |r: u8| SetLog {
            weight_kg: p.weight_kg,
            reps: r,
            rir: None,
            mini_reps: Vec::new(),
        };
        let adv = |reps: &[u8]| {
            lb.set_advice(
                "lat-pulldown".into(),
                p,
                reps.iter().map(|&r| set(r)).collect(),
            )
            .unwrap()
        };
        assert_eq!(adv(&[10]).kind, AdviceKind::Required);
        assert_eq!(adv(&[10, 9]).kind, AdviceKind::Optional);
        assert_eq!(adv(&[10, 9, 4]).kind, AdviceKind::Stop);
        assert_eq!(adv(&[10, 10, 10, 10]).kind, AdviceKind::Complete);

        // Strength focus (bench, fixed 3 sets): done after 3.
        let b = lb.today_queue("starter-a".into()).unwrap()[0].target;
        let done: Vec<SetLog> = (0..3)
            .map(|_| SetLog {
                weight_kg: b.weight_kg,
                reps: 7,
                rir: None,
                mini_reps: Vec::new(),
            })
            .collect();
        assert_eq!(
            lb.set_advice("bench-press".into(), b, done).unwrap().kind,
            AdviceKind::Complete
        );

        // 2 sets at the top isn't enough for growth: same weight next time.
        let log = |reps: &[u8], date: &str| {
            lb.log_session(LogInput {
                exercise_id: "lat-pulldown".into(),
                date: date.into(),
                prescription: p,
                sets: reps.iter().map(|&r| set(r)).collect(),
                note: None,
            })
            .unwrap()
        };
        log(&[10, 10], "2026-10-01");
        assert_eq!(
            lb.today_queue("starter-b".into()).unwrap()[0]
                .target
                .weight_kg,
            p.weight_kg
        );
        // All 4 at the top: one pin heavier.
        log(&[10, 10, 10, 10], "2026-10-03");
        assert_eq!(
            lb.today_queue("starter-b".into()).unwrap()[0]
                .target
                .weight_kg,
            p.weight_kg + 5.0
        );
        assert_eq!(lb.params().unwrap().growth_floor, 5.0);
    }

    #[test]
    fn rejects_bad_logs() {
        let lb = lb();
        let mut input = LogInput {
            exercise_id: "lat-pulldown".into(),
            date: "2026/10/03".into(),
            prescription: Prescription {
                sets: 3,
                rep_min: 8,
                rep_max: 10,
                weight_kg: 40.0,
                sets_max: None,
                myo: None,
            },
            sets: vec![SetLog {
                weight_kg: 40.0,
                reps: 8,
                rir: None,
                mini_reps: Vec::new(),
            }],
            note: None,
        };
        assert!(lb.log_session(input.clone()).is_err());
        input.date = "2026-10-03".into();
        input.sets.clear();
        assert!(lb.log_session(input).is_err());
    }
}
