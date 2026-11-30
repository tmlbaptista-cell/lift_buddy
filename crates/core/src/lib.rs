//! liftbuddy-core — the brain of Lift Buddy.
//!
//! Pure Rust, no I/O, no async: compiled into the Android app through
//! UniFFI bindings. Everything runs on the phone.
//!
//! * [`model`]  — exercises, plans (A–E), prescriptions and logged sets
//! * [`engine`] — double progression + deload detection ("Plato")
//! * [`coach`]  — prompt, schema and validation for Gemini suggestions

pub mod calibration;
pub mod coach;
pub mod dates;
pub mod engine;
pub mod model;
pub mod myo;
pub mod notes;
pub mod optimize;
pub mod schedule;
pub mod volume;

pub use engine::{
    decide, e1rm, next_prescription, round_down, set_advice, stop_floor, AdviceKind, Decision,
    DecisionKind, Params, Profile, Recommendation, SetAdvice, Steps,
};
pub use model::*;
