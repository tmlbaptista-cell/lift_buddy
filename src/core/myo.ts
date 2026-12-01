import { calibratedE1rm, pctForReps } from './calibration';
import { exerciseSteps, MINI_SET_SHARE, myoEligible, snapDown, volumePerSet } from './engine';
import type { Exercise, MyoAdvice, Prescription, SetLog } from './types';

export const MYO_ACTIVATION: [number, number] = [12, 20];
export const MYO_MINI_MAX = 4;
export const MYO_MINI_REST_SECONDS = 15;

export function miniTarget(repMin: number): number {
  return Math.min(5, Math.max(3, Math.round(repMin / 4)));
}

function reloadWeight(p: Prescription, targetReps: number, e: Exercise): number {
  if (p.weight_kg <= 0) return p.weight_kg;
  const k = e.calibration?.rep_modifier ?? 1.0;
  const oldReps = Math.floor((p.rep_min + p.rep_max) / 2) + 1;
  const oneRm = calibratedE1rm(p.weight_kg, oldReps, k);
  const w = oneRm * pctForReps(targetReps + 1, k);
  return snapDown(exerciseSteps(e), w);
}

export function toMyo(p: Prescription, e: Exercise): Prescription | null {
  if (!myoEligible(e)) return null;
  if (p.myo) return { ...p };
  const per = 1.0 + MINI_SET_SHARE * MYO_MINI_MAX;
  const clusters = Math.min(3, Math.max(1, Math.round(p.sets / per)));
  const [lo, hi] = MYO_ACTIVATION;
  return {
    sets: clusters,
    rep_min: lo,
    rep_max: hi,
    weight_kg: reloadWeight(p, Math.floor((lo + hi) / 2), e),
    myo: { mini_reps: miniTarget(lo), mini_max: MYO_MINI_MAX },
  };
}

export function toStraight(p: Prescription, e: Exercise): Prescription {
  if (!p.myo) return { ...p };
  const lo = e.calibration?.custom_rep_range.min_reps ?? 8;
  const hi = e.calibration?.custom_rep_range.max_reps ?? 12;
  const sets = Math.min(5, Math.max(2, Math.round(p.sets * volumePerSet(p))));
  return {
    sets,
    rep_min: lo,
    rep_max: hi,
    weight_kg: reloadWeight(p, Math.floor((lo + hi) / 2), e),
    sets_max: Math.min(6, sets + 1),
  };
}

export function myoAdvice(p: Prescription, set?: SetLog): MyoAdvice {
  const m = p.myo ?? { mini_reps: miniTarget(p.rep_min), mini_max: MYO_MINI_MAX };
  if (!set || set.reps <= 0) {
    return {
      step: 'activation',
      mini_done: 0,
      rest_seconds: 0,
      message: `Activation set: ${p.rep_min}–${p.rep_max} reps, stop 1–2 reps before failure.`,
    };
  }
  const minis = set.mini_reps.filter((r) => r > 0);
  const n = minis.length;
  const last = minis[minis.length - 1];
  if (last !== undefined && last < m.mini_reps) {
    return {
      step: 'cluster_done',
      mini_done: n,
      rest_seconds: 0,
      message: `Mini-set fell to ${last}: that's the cluster. Done.`,
    };
  }
  if (n >= m.mini_max) {
    const top = set.reps >= p.rep_max;
    return {
      step: 'cluster_done',
      mini_done: n,
      rest_seconds: 0,
      message: top
        ? `All ${m.mini_max} mini-sets and a top activation set: heavier next time.`
        : `All ${m.mini_max} mini-sets done.`,
    };
  }
  const short = set.reps < p.rep_min;
  return {
    step: 'mini_set',
    mini_done: n,
    rest_seconds: MYO_MINI_REST_SECONDS,
    message:
      n === 0 && short
        ? `Activation came in under ${p.rep_min} (lighter next time?). Still: 3–5 deep breaths, then ${m.mini_reps} reps.`
        : `3–5 deep breaths, then mini-set ${n + 1} of up to ${m.mini_max}: ${m.mini_reps} reps.`,
  };
}
