import { clampSteps, exerciseSteps, maxedAt, snapDown, snapNearest } from './engine';
import { canonical } from './optimize';
import type {
  Calibration,
  CalibrationResult,
  EnduranceProfile,
  Exercise,
  OneRmSource,
  PctRow,
  Plan,
  Prescription,
  RepRange,
  TestPlan,
} from './types';

export const TEST_PCT = 0.8;
export const CALIBRATION_PROTOCOL =
  'Warm up thoroughly, perform 1 max-effort set at 80% of your 1RM to technical failure, and log your reps to tailor your optimal rep range.';

export function repsAt(pct: number, k: number): number {
  if (pct >= 1.0) return 1.0;
  return Math.max(1.0, 30.0 * (1.0 / Math.max(pct, 0.3) - 1.0) * k);
}

export function pctForReps(reps: number, k: number): number {
  if (reps <= 1) return 1.0;
  return 1.0 / (1.0 + reps / (30.0 * Math.max(k, 0.05)));
}

export function calibratedE1rm(weightKg: number, reps: number, k: number): number {
  if (reps <= 1) return weightKg;
  return weightKg * (1.0 + reps / (30.0 * Math.max(k, 0.05)));
}

export function oneRmFromTopSet(weightKg: number, reps: number, rir: number): number {
  if (reps < 1 || reps > 3) throw new Error('use a heavy top set of 1–3 reps');
  if (rir > 2) throw new Error('the top set should be close to max (0–2 reps in reserve)');
  if (!(weightKg > 0 && weightKg <= 1000)) throw new Error('weight must be 0–1000 kg');
  return calibratedE1rm(weightKg, reps + rir, 1.0);
}

export function classifyR80(r80: number): [EnduranceProfile, RepRange] {
  if (r80 <= 6) {
    return [
      'low_rep',
      r80 >= 5
        ? { min_reps: 4, max_reps: 6 }
        : { min_reps: Math.max(1, r80 - 1), max_reps: Math.max(2, r80) },
    ];
  }
  if (r80 <= 9) {
    return ['balanced', { min_reps: 7, max_reps: 9 }];
  }
  return ['high_rep', { min_reps: Math.max(10, r80 - 1), max_reps: Math.max(12, r80) }];
}

export function testPlan(e: Exercise, oneRmKg: number): TestPlan {
  if (!(oneRmKg > 0 && oneRmKg <= 1000)) throw new Error('1RM must be 0–1000 kg');
  const steps = exerciseSteps(e);
  const test = snapNearest(steps, oneRmKg * TEST_PCT);
  const warmup: { weight_kg: number; reps: number }[] = [];
  for (const [pct, reps] of [
    [0.4, 10],
    [0.6, 5],
    [0.7, 2],
  ] as const) {
    const w = snapDown(steps, oneRmKg * pct);
    if (w > 0 && w < test && (warmup.length === 0 || w > warmup[warmup.length - 1].weight_kg)) {
      warmup.push({ weight_kg: w, reps });
    }
  }
  return {
    one_rm_kg: oneRmKg,
    test_load_kg: test,
    test_pct: test / oneRmKg,
    warmup,
    protocol: CALIBRATION_PROTOCOL,
  };
}

export function workingWeight(c: Calibration, e: Exercise): number {
  return snapDown(
    exerciseSteps(e),
    c.one_rm_kg * pctForReps(c.custom_rep_range.max_reps + 1, c.rep_modifier)
  );
}

export function buildPctTable(c: Calibration, e: Exercise): PctRow[] {
  const steps = exerciseSteps(e);
  return [0.7, 0.75, 0.8, 0.85, 0.9].map((pct) => ({
    pct,
    weight_kg: snapNearest(steps, c.one_rm_kg * pct),
    reps: Math.round(repsAt(pct, c.rep_modifier) * 10) / 10,
    textbook_reps: Math.round(repsAt(pct, 1.0) * 10) / 10,
  }));
}

export function calibrate(
  e: Exercise,
  oneRmKg: number,
  source: OneRmSource,
  r80: number,
  date: string
): Omit<CalibrationResult, 'plans_updated'> {
  if (r80 < 1 || r80 > 40) throw new Error('reps at 80% must be 1–40');
  const plan = testPlan(e, oneRmKg);
  const textbook = repsAt(plan.test_pct, 1.0);
  const k = Math.min(5.0, Math.max(0.2, r80 / textbook));
  const [profile, range] = classifyR80(r80);
  const cal: Calibration = {
    tested_80pct_reps: r80,
    muscle_endurance_profile: profile,
    custom_rep_range: range,
    one_rm_kg: oneRmKg,
    one_rm_source: source,
    test_load_kg: plan.test_load_kg,
    rep_modifier: Math.round(k * 100) / 100,
    date,
  };
  const table = buildPctTable(cal, e);
  const notes: string[] = [];
  if (profile === 'low_rep') {
    notes.push(
      `Low-rep profile: ${r80} reps at 80% (textbook ~${Math.round(textbook)}). Heavier, lower-rep work suits this muscle.`
    );
    notes.push('High-rep sets (>12) may cost disproportionate recovery fatigue here.');
  } else if (profile === 'balanced') {
    notes.push(`Balanced profile: ${r80} reps at 80%, close to the textbook ~${Math.round(textbook)}.`);
  } else {
    notes.push(
      `High-rep profile: ${r80} reps at 80% (textbook ~${Math.round(textbook)}). This muscle tolerates and needs more reps per set.`
    );
  }
  if (
    (e.movement ? e.movement === 'isolation' : !['barbell', 'smith', 'plate_loaded', 'bodyweight'].includes(e.load)) &&
    profile !== 'low_rep'
  ) {
    notes.push('A good fit for myo-reps.');
  }
  // ensure maxedAt import isn't unused
  void maxedAt;
  return {
    calibration: cal,
    working_weight_kg: workingWeight(cal, e),
    table,
    notes,
  };
}

export function effectiveCalibration(
  e: Exercise,
  library: Exercise[]
): { calibration: Calibration; fromExercise: string } | null {
  if (e.calibration) return { calibration: e.calibration, fromExercise: e.name };
  const m = canonical(e.muscle);
  if (!m) return null;
  let best: { calibration: Calibration; fromExercise: string } | null = null;
  for (const x of library) {
    if (x.id === e.id || !x.calibration) continue;
    if (canonical(x.muscle) !== m) continue;
    if (!best || x.calibration.date.localeCompare(best.calibration.date) > 0) {
      best = { calibration: x.calibration, fromExercise: x.name };
    }
  }
  return best;
}

export function defaultPrescription(e: Exercise, library: Exercise[], sets: number): Prescription {
  const eff = effectiveCalibration(e, library);
  const baseWeight = clampSteps(exerciseSteps(e), e.min_kg ?? 0);
  let lo: number;
  let hi: number;
  let w: number;
  if (eff && e.calibration) {
    lo = eff.calibration.custom_rep_range.min_reps;
    hi = eff.calibration.custom_rep_range.max_reps;
    w = workingWeight(eff.calibration, e);
  } else if (eff) {
    lo = eff.calibration.custom_rep_range.min_reps;
    hi = eff.calibration.custom_rep_range.max_reps;
    w = baseWeight;
  } else if (e.focus === 'strength') {
    lo = 5;
    hi = 8;
    w = baseWeight;
  } else {
    lo = 8;
    hi = 12;
    w = baseWeight;
  }
  const heavy = e.focus === 'strength' && hi <= 8;
  return {
    sets,
    rep_min: lo,
    rep_max: hi,
    weight_kg: w,
    sets_max: heavy ? undefined : Math.min(6, sets + 2),
  };
}

export function applyCalibrationToPlans(plans: Plan[], e: Exercise): Plan[] {
  const c = e.calibration;
  if (!c) return plans;
  const w = workingWeight(c, e);
  return plans.map((p) => ({
    ...p,
    exercises: p.exercises.map((pe) => {
      if (pe.exercise_id !== e.id || pe.prescription.myo) return pe;
      return {
        ...pe,
        prescription: {
          ...pe.prescription,
          rep_min: c.custom_rep_range.min_reps,
          rep_max: c.custom_rep_range.max_reps,
          weight_kg: w,
        },
      };
    }),
  }));
}
