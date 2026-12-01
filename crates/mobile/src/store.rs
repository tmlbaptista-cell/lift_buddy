//! On-device SQLite. Everything works offline; `dirty` / `synced` columns
//! drive the sync with the NAS.

use crate::types::LbError;
use liftbuddy_core::{
    BodyWeight, Exercise, Params, Plan, PlannedExercise, Prescription, Schedule, SessionResult,
    Workout,
};
use rusqlite::{params, Connection, OptionalExtension};

pub type Result<T> = std::result::Result<T, LbError>;

/// Session sync states.
pub const UNSYNCED: i64 = 0;

const SCHEMA: &str = "
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
CREATE TABLE IF NOT EXISTS exercises (id TEXT PRIMARY KEY, body TEXT NOT NULL, dirty INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS plans     (id TEXT PRIMARY KEY, body TEXT NOT NULL, dirty INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS deleted_plans (id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS sessions (
    id          TEXT PRIMARY KEY,
    exercise_id TEXT NOT NULL,
    date        TEXT NOT NULL,
    body        TEXT NOT NULL,
    synced      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS sessions_by_exercise ON sessions(exercise_id, date);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS workouts (
    id     TEXT PRIMARY KEY,
    date   TEXT NOT NULL,
    body   TEXT NOT NULL,
    synced INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS bodyweight (
    date   TEXT PRIMARY KEY,
    kg     REAL NOT NULL,
    synced INTEGER NOT NULL DEFAULT 0
);
-- Deletions waiting to reach the NAS: kind = 'workout' | 'bodyweight'.
CREATE TABLE IF NOT EXISTS tombstones (kind TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (kind, id));
";

/// Bump when the built-in library changes; older installs get the new
/// exercises (and muscle details for exercises you haven't edited).
const SEED_VERSION: &str = "5";

const SEED_EXERCISES: &str = include_str!("../../core/seed/exercises.json");

pub fn open(path: &str) -> Result<Connection> {
    let conn = Connection::open(path)?;
    conn.execute_batch(SCHEMA)?;
    if get_meta(&conn, "seeded")?.is_none() {
        seed(&conn)?;
        set_meta(&conn, "seeded", "1")?;
        set_meta(&conn, "seed_version", SEED_VERSION)?;
    } else if get_meta(&conn, "seed_version")?.as_deref() != Some(SEED_VERSION) {
        upgrade_seed(&conn)?;
        set_meta(&conn, "seed_version", SEED_VERSION)?;
    }
    Ok(conn)
}

fn seed(conn: &Connection) -> Result<()> {
    let list: Vec<Exercise> = serde_json::from_str(SEED_EXERCISES)?;
    for e in &list {
        put_exercise(conn, e, false)?;
    }
    // Starter plans so the app isn't empty on first launch. Not dirty: they
    // only reach the NAS once you edit them, and a NAS that already has your
    // plans replaces them on the first sync.
    let pe = |id: &str, (sets, max): (u8, u8), lo, hi, kg| PlannedExercise {
        exercise_id: id.into(),
        prescription: Prescription {
            sets,
            rep_min: lo,
            rep_max: hi,
            weight_kg: kg,
            sets_max: (max > sets).then_some(max),
            myo: None,
        },
        rest_seconds: Some(120),
    };
    let starters = [
        Plan {
            id: "starter-a".into(),
            letter: "A".into(),
            name: "Push".into(),
            exercises: vec![
                pe("bench-press", (3, 3), 6, 8, 40.0),
                pe("shoulder-press-machine", (2, 4), 8, 10, 20.0),
                pe("lateral-raise-cable", (2, 4), 12, 15, 5.0),
                pe("triceps-pushdown", (2, 3), 10, 12, 15.0),
            ],
            alternative_for: None,
        },
        Plan {
            id: "starter-b".into(),
            letter: "B".into(),
            name: "Pull".into(),
            exercises: vec![
                pe("lat-pulldown", (2, 4), 8, 10, 40.0),
                pe("seated-row", (2, 4), 8, 10, 35.0),
                pe("hammer-curl", (2, 3), 10, 12, 10.0),
            ],
            alternative_for: None,
        },
        Plan {
            id: "starter-c".into(),
            letter: "C".into(),
            name: "Legs".into(),
            exercises: vec![
                pe("back-squat", (3, 3), 6, 8, 40.0),
                pe("romanian-deadlift", (3, 3), 8, 10, 40.0),
                pe("leg-curl", (2, 4), 10, 12, 25.0),
                pe("calf-raise", (2, 4), 12, 15, 40.0),
            ],
            alternative_for: None,
        },
    ];
    for p in &starters {
        put_plan(conn, p, false)?;
    }
    set_schedule(
        conn,
        &Schedule {
            rotation: starters.iter().map(|p| p.id.clone()).collect(),
            per_week: 3,
        },
        false,
    )?;
    Ok(())
}

/// For installs from before the current seed: add new built-in exercises,
/// refresh muscle details of built-ins you never edited, and set up a
/// rotation from your plans if there isn't one.
fn upgrade_seed(conn: &Connection) -> Result<()> {
    let list: Vec<Exercise> = serde_json::from_str(SEED_EXERCISES)?;
    for e in &list {
        match exercise(conn, &e.id)? {
            None => put_exercise(conn, e, false)?,
            Some(mut mine) => {
                let edited: bool =
                    conn.query_row("SELECT dirty FROM exercises WHERE id = ?1", [&e.id], |r| {
                        r.get::<_, i64>(0)
                    })? != 0;
                if !edited {
                    mine.muscle = e.muscle.clone();
                    mine.secondary = e.secondary.clone();
                    mine.shares = e.shares.clone();
                    if mine.movement.is_none() {
                        mine.movement = e.movement;
                    }
                    mine.focus = e.focus;
                    put_exercise(conn, &mine, false)?;
                }
            }
        }
    }
    if get_meta(conn, "schedule")?.is_none() {
        let rotation = plans(conn)?
            .into_iter()
            .filter(|p| p.alternative_for.is_none())
            .map(|p| p.id)
            .collect();
        set_schedule(
            conn,
            &Schedule {
                rotation,
                per_week: 3,
            },
            false,
        )?;
    }
    Ok(())
}

// ---------- schedule ----------

pub fn get_schedule(conn: &Connection) -> Result<Schedule> {
    Ok(match get_meta(conn, "schedule")? {
        Some(s) => serde_json::from_str(&s)?,
        None => Schedule::default(),
    })
}

pub fn set_schedule(conn: &Connection, s: &Schedule, dirty: bool) -> Result<()> {
    set_meta(conn, "schedule", &serde_json::to_string(s)?)?;
    set_meta(conn, "schedule_dirty", if dirty { "1" } else { "0" })
}

// ---------- workouts ----------

pub fn workouts(conn: &Connection) -> Result<Vec<Workout>> {
    bodies(conn, "SELECT body FROM workouts ORDER BY date, rowid")
}

pub fn put_workout(conn: &Connection, w: &Workout, synced: bool) -> Result<()> {
    conn.execute(
        "INSERT INTO workouts(id, date, body, synced) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(id) DO UPDATE SET date = excluded.date, body = excluded.body, synced = excluded.synced",
        params![w.id, w.date, serde_json::to_string(w)?, synced as i64],
    )?;
    Ok(())
}

pub fn delete_workout(conn: &Connection, id: &str) -> Result<()> {
    let tx = conn.unchecked_transaction()?;
    tx.execute("DELETE FROM workouts WHERE id = ?1", [id])?;
    tx.execute(
        "INSERT OR IGNORE INTO tombstones(kind, id) VALUES ('workout', ?1)",
        [id],
    )?;
    tx.commit()?;
    Ok(())
}

// ---------- bodyweight ----------

pub fn bodyweights(conn: &Connection) -> Result<Vec<BodyWeight>> {
    let mut st = conn.prepare("SELECT date, kg FROM bodyweight ORDER BY date")?;
    let rows = st.query_map([], |r| {
        Ok(BodyWeight {
            date: r.get(0)?,
            kg: r.get::<_, f64>(1)? as f32,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn put_bodyweight(conn: &Connection, b: &BodyWeight, synced: bool) -> Result<()> {
    conn.execute(
        "INSERT INTO bodyweight(date, kg, synced) VALUES (?1, ?2, ?3)
         ON CONFLICT(date) DO UPDATE SET kg = excluded.kg, synced = excluded.synced",
        params![b.date, b.kg as f64, synced as i64],
    )?;
    conn.execute(
        "DELETE FROM tombstones WHERE kind = 'bodyweight' AND id = ?1",
        [&b.date],
    )?;
    Ok(())
}

pub fn delete_bodyweight(conn: &Connection, date: &str) -> Result<()> {
    let tx = conn.unchecked_transaction()?;
    tx.execute("DELETE FROM bodyweight WHERE date = ?1", [date])?;
    tx.execute(
        "INSERT OR IGNORE INTO tombstones(kind, id) VALUES ('bodyweight', ?1)",
        [date],
    )?;
    tx.commit()?;
    Ok(())
}

pub fn all_sessions(conn: &Connection) -> Result<Vec<SessionResult>> {
    bodies(conn, "SELECT body FROM sessions ORDER BY date, rowid")
}

// ---------- meta ----------

pub fn get_meta(conn: &Connection, key: &str) -> Result<Option<String>> {
    Ok(conn
        .query_row("SELECT value FROM meta WHERE key = ?1", [key], |r| r.get(0))
        .optional()?)
}

pub fn set_meta(conn: &Connection, key: &str, value: &str) -> Result<()> {
    conn.execute(
        "INSERT INTO meta(key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [key, value],
    )?;
    Ok(())
}

/// The progression rules. Fixed defaults now that nightly tuning is gone
/// (any old tuned values stored by the NAS are ignored).
pub fn get_params(_conn: &Connection) -> Result<Params> {
    Ok(Params::default())
}

pub fn del_meta(conn: &Connection, key: &str) -> Result<()> {
    conn.execute("DELETE FROM meta WHERE key = ?1", [key])?;
    Ok(())
}

// ---------- exercises & plans ----------

fn bodies<T: serde::de::DeserializeOwned>(conn: &Connection, sql: &str) -> Result<Vec<T>> {
    let mut st = conn.prepare(sql)?;
    let rows = st.query_map([], |r| r.get::<_, String>(0))?;
    let mut out = Vec::new();
    for b in rows {
        out.push(serde_json::from_str(&b?)?);
    }
    Ok(out)
}

pub fn exercises(conn: &Connection) -> Result<Vec<Exercise>> {
    bodies(
        conn,
        "SELECT body FROM exercises ORDER BY json_extract(body, '$.name')",
    )
}

pub fn exercise(conn: &Connection, id: &str) -> Result<Option<Exercise>> {
    let b: Option<String> = conn
        .query_row("SELECT body FROM exercises WHERE id = ?1", [id], |r| {
            r.get(0)
        })
        .optional()?;
    Ok(match b {
        Some(b) => Some(serde_json::from_str(&b)?),
        None => None,
    })
}

pub fn put_exercise(conn: &Connection, e: &Exercise, dirty: bool) -> Result<()> {
    conn.execute(
        "INSERT INTO exercises(id, body, dirty) VALUES (?1, ?2, ?3)
         ON CONFLICT(id) DO UPDATE SET body = excluded.body, dirty = excluded.dirty",
        params![e.id, serde_json::to_string(e)?, dirty as i64],
    )?;
    Ok(())
}

pub fn plans(conn: &Connection) -> Result<Vec<Plan>> {
    bodies(
        conn,
        "SELECT body FROM plans ORDER BY json_extract(body, '$.letter')",
    )
}

pub fn plan(conn: &Connection, id: &str) -> Result<Option<Plan>> {
    let b: Option<String> = conn
        .query_row("SELECT body FROM plans WHERE id = ?1", [id], |r| r.get(0))
        .optional()?;
    Ok(match b {
        Some(b) => Some(serde_json::from_str(&b)?),
        None => None,
    })
}

pub fn put_plan(conn: &Connection, p: &Plan, dirty: bool) -> Result<()> {
    conn.execute(
        "INSERT INTO plans(id, body, dirty) VALUES (?1, ?2, ?3)
         ON CONFLICT(id) DO UPDATE SET body = excluded.body, dirty = excluded.dirty",
        params![p.id, serde_json::to_string(p)?, dirty as i64],
    )?;
    conn.execute("DELETE FROM deleted_plans WHERE id = ?1", [&p.id])?;
    Ok(())
}

pub fn delete_plan(conn: &Connection, id: &str) -> Result<()> {
    let tx = conn.unchecked_transaction()?;
    tx.execute("DELETE FROM plans WHERE id = ?1", [id])?;
    tx.execute("INSERT OR IGNORE INTO deleted_plans(id) VALUES (?1)", [id])?;
    tx.commit()?;
    Ok(())
}

// ---------- sessions ----------

pub fn put_session(conn: &Connection, s: &SessionResult, synced: i64) -> Result<()> {
    conn.execute(
        "INSERT INTO sessions(id, exercise_id, date, body, synced) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(id) DO UPDATE SET exercise_id = excluded.exercise_id, date = excluded.date,
                                       body = excluded.body, synced = excluded.synced",
        params![
            s.id,
            s.exercise_id,
            s.date,
            serde_json::to_string(s)?,
            synced
        ],
    )?;
    Ok(())
}

pub fn session(conn: &Connection, id: &str) -> Result<Option<SessionResult>> {
    let b: Option<String> = conn
        .query_row("SELECT body FROM sessions WHERE id = ?1", [id], |r| {
            r.get(0)
        })
        .optional()?;
    Ok(match b {
        Some(b) => Some(serde_json::from_str(&b)?),
        None => None,
    })
}

/// Oldest first — what the engine expects.
pub fn history(conn: &Connection, exercise_id: &str) -> Result<Vec<SessionResult>> {
    let mut st =
        conn.prepare("SELECT body FROM sessions WHERE exercise_id = ?1 ORDER BY date, rowid")?;
    let rows = st.query_map([exercise_id], |r| r.get::<_, String>(0))?;
    let mut out = Vec::new();
    for b in rows {
        out.push(serde_json::from_str(&b?)?);
    }
    Ok(out)
}

pub fn count_sessions(conn: &Connection) -> Result<u32> {
    let n: i64 = conn.query_row("SELECT COUNT(*) FROM sessions", [], |r| r.get(0))?;
    Ok(n as u32)
}
