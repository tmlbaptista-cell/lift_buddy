import { defaultPrescription, effectiveCalibration } from './calibration';
import {
  clampSteps,
  exerciseSteps,
  muscleShares,
  snapDown,
  volumePerSet,
} from './engine';
import type {
  Exercise,
  Plan,
  PlannedExercise,
  PlannedVolume,
  Prescription,
  Schedule,
  SetChange,
  VolumeOptimization,
  VolumeStatus,
  VolumeSuggestion,
} from './types';

export interface MuscleTarget {
  muscle: string;
  group: string;
  min: number;
  target: number;
  max: number;
}

export const LOWER = 'Lower body';
export const UPPER = 'Upper body';

export const TARGETS: MuscleTarget[] = [
  { muscle: 'Quads', group: LOWER, min: 10, target: 12, max: 20 },
  { muscle: 'Hamstrings', group: LOWER, min: 10, target: 12, max: 20 },
  { muscle: 'Glutes', group: LOWER, min: 10, target: 12, max: 20 },
  { muscle: 'Calves (Gastrocnemius)', group: LOWER, min: 10, target: 12, max: 20 },
  { muscle: 'Calves (Soleus)', group: LOWER, min: 10, target: 12, max: 20 },
  { muscle: 'Lats', group: UPPER, min: 10, target: 12, max: 20 },
  { muscle: 'Chest', group: UPPER, min: 10, target: 12, max: 20 },
  { muscle: 'Biceps', group: UPPER, min: 10, target: 12, max: 20 },
  { muscle: 'Triceps', group: UPPER, min: 10, target: 12, max: 20 },
  { muscle: 'Rear Delts', group: UPPER, min: 10, target: 12, max: 20 },
  { muscle: 'Side Delts', group: UPPER, min: 10, target: 12, max: 20 },
  { muscle: 'Upper Traps', group: UPPER, min: 6, target: 8, max: 16 },
  { muscle: 'Lower Back', group: UPPER, min: 4, target: 6, max: 10 },
  { muscle: 'Abs', group: UPPER, min: 6, target: 8, max: 16 },
];

export const SESSION_CAP = 11.0;
export const SETS_RANGE: [number, number] = [1, 5];
export const SESSION_SETS = 20.0;

export function canonical(name: string): string | null {
  const n = name.trim().toLowerCase();
  const exact = TARGETS.find((t) => t.muscle.toLowerCase() === n);
  if (exact) return exact.muscle;
  switch (n) {
    case 'quadriceps':
    case 'quad':
      return 'Quads';
    case 'hamstring':
    case 'hams':
      return 'Hamstrings';
    case 'glute':
    case 'glutes max':
    case 'gluteus':
      return 'Glutes';
    case 'calves':
    case 'calf':
    case 'gastrocnemius':
    case 'gastrocs':
      return 'Calves (Gastrocnemius)';
    case 'soleus':
      return 'Calves (Soleus)';
    case 'back':
    case 'lat':
    case 'latissimus':
    case 'upper back':
      return 'Lats';
    case 'pecs':
    case 'pectorals':
      return 'Chest';
    case 'bicep':
      return 'Biceps';
    case 'tricep':
      return 'Triceps';
    case 'rear delt':
    case 'rear delts':
    case 'rear shoulders':
      return 'Rear Delts';
    case 'shoulders':
    case 'delts':
    case 'side delt':
    case 'lateral delts':
      return 'Side Delts';
    case 'traps':
    case 'trapezius':
    case 'upper trap':
      return 'Upper Traps';
    case 'lower back':
    case 'erectors':
    case 'spinal erectors':
      return 'Lower Back';
    case 'core':
    case 'abdominals':
    case 'ab':
      return 'Abs';
    default:
      return null;
  }
}

function trackedShares(e: Exercise): Array<{ muscle: string; share: number }> {
  const out: Array<{ muscle: string; share: number }> = [];
  for (const s of muscleShares(e)) {
    const m = canonical(s.muscle);
    if (!m) continue;
    const slot = out.find((x) => x.muscle === m);
    if (slot) slot.share = Math.max(slot.share, s.share);
    else out.push({ muscle: m, share: s.share });
  }
  return out;
}

export function planFrequency(plans: Plan[], schedule: Schedule): Map<string, number> {
  const mains = plans.filter((p) => !p.alternative_for);
  const rotation =
    schedule.rotation.length === 0
      ? mains.map((p) => p.id)
      : schedule.rotation.filter((id) => mains.some((p) => p.id === id));
  const f = new Map<string, number>();
  if (rotation.length === 0) return f;
  const perSlot = Math.max(1, schedule.per_week) / rotation.length;
  for (const id of rotation) {
    f.set(id, (f.get(id) ?? 0) + perSlot);
  }
  return f;
}

export function plannedVolume(
  plans: Plan[],
  exercises: Exercise[],
  schedule: Schedule
): PlannedVolume[] {
  const freq = planFrequency(plans, schedule);
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const week = new Map<string, number>();
  const session = new Map<string, number>();

  for (const p of plans) {
    const f = freq.get(p.id) ?? 0;
    if (f === 0) continue;
    const thisSess = new Map<string, number>();
    for (const pe of p.exercises) {
      const e = exMap.get(pe.exercise_id);
      if (!e) continue;
      for (const { muscle, share } of trackedShares(e)) {
        const prev = thisSess.get(muscle) ?? 0;
        thisSess.set(muscle, prev + pe.prescription.sets * volumePerSet(pe.prescription) * share);
      }
    }
    for (const [m, v] of thisSess) {
      week.set(m, (week.get(m) ?? 0) + v * f);
      session.set(m, Math.max(session.get(m) ?? 0, v));
    }
  }

  return TARGETS.map((t) => {
    const sets = Math.round((week.get(t.muscle) ?? 0) * 100) / 100;
    let status: VolumeStatus = 'ok';
    if (sets < t.min - 0.01) status = 'low';
    else if (sets > t.max + 0.01) status = 'high';
    return {
      muscle: t.muscle,
      group: t.group,
      sets,
      min: t.min,
      target: t.target,
      max: t.max,
      status,
      max_session: session.get(t.muscle) ?? 0,
    };
  });
}

interface Slot {
  plan: number;
  item: number;
  freq: number;
  shares: Array<{ idx: number; share: number }>;
  sets0: number;
  per_set: number;
  max: number;
}

function muscleCost(v: number, t: MuscleTarget): number {
  let band = 0;
  if (v < t.min) band = 6.0 * (t.min - v) ** 2;
  else if (v > t.max) band = 6.0 * (v - t.max) ** 2;
  return band + 0.35 * (v - t.target) ** 2;
}

const CHANGE_COST = 0.8;

function cost(slots: Slot[], sets: number[], nPlans: number): number {
  const week = new Array<number>(TARGETS.length).fill(0);
  const sess = Array.from({ length: nPlans }, () => new Array<number>(TARGETS.length).fill(0));
  for (let idx = 0; idx < slots.length; idx++) {
    const s = slots[idx];
    const n = sets[idx];
    for (const { idx: m, share } of s.shares) {
      week[m] += n * s.per_set * share * s.freq;
      sess[s.plan][m] += n * s.per_set * share;
    }
  }
  let c = 0;
  for (let i = 0; i < TARGETS.length; i++) {
    if (slots.some((s) => s.shares.some((x) => x.idx === i))) {
      c += muscleCost(week[i], TARGETS[i]);
    }
  }
  for (const p of sess) {
    for (const v of p) {
      if (v > SESSION_CAP + 0.01) {
        c += 40.0 * (v - SESSION_CAP) ** 2 + 20.0;
      }
    }
  }
  const perPlan = new Array<number>(nPlans).fill(0);
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    const n = sets[i];
    c += CHANGE_COST * Math.abs(n - s.sets0);
    if (n > 4 && n > s.sets0) {
      c += 1.2 * (n - Math.max(4, s.sets0));
    }
    perPlan[s.plan] += n;
  }
  for (const t of perPlan) {
    if (t > SESSION_SETS) {
      c += 1.5 * (t - SESSION_SETS) ** 2;
    }
  }
  return c;
}

export function adjustedWeight(p: Prescription, setsTo: number, e: Exercise): number {
  const d = setsTo - p.sets;
  if (d === 0 || p.weight_kg <= 0) return p.weight_kg;
  const factor =
    d > 0 ? 1.0 - Math.min(0.075, 0.025 * d) : 1.0 + Math.min(0.05, 0.02 * -d);
  const steps = exerciseSteps(e);
  const target = p.weight_kg * factor;
  const lo = snapDown(steps, target);
  const hi = clampSteps(steps, lo + steps.increment_kg);
  let w = Math.abs(hi - target) < Math.abs(target - lo) ? hi : lo;
  w = d > 0 ? Math.min(w, p.weight_kg) : Math.max(w, p.weight_kg);
  if (Math.abs(w - p.weight_kg) > 0.15 * p.weight_kg + 0.01) {
    w = p.weight_kg;
  }
  return w;
}

function applySets(pe: PlannedExercise, setsTo: number, e: Exercise): PlannedExercise {
  const p = pe.prescription;
  const gap = p.sets_max !== undefined ? Math.max(0, p.sets_max - p.sets) : undefined;
  const w = adjustedWeight(p, setsTo, e);
  const nextMax =
    gap !== undefined && gap > 0 ? Math.min(SETS_RANGE[1] + 1, setsTo + gap) : undefined;
  return {
    ...pe,
    prescription: {
      ...p,
      sets: setsTo,
      sets_max: nextMax !== undefined && nextMax > setsTo ? nextMax : undefined,
      weight_kg: w,
    },
  };
}

function clonePlans(plans: Plan[]): Plan[] {
  return plans.map((p) => ({
    ...p,
    exercises: p.exercises.map((pe) => ({
      ...pe,
      prescription: {
        ...pe.prescription,
        myo: pe.prescription.myo ? { ...pe.prescription.myo } : undefined,
      },
    })),
  }));
}

function slotsFor(
  cur: Plan[],
  base: Plan[],
  exMap: Map<string, Exercise>,
  freq: Map<string, number>
): Slot[] {
  const idxMap = new Map(TARGETS.map((t, i) => [t.muscle, i]));
  const slots: Slot[] = [];
  for (let pi = 0; pi < cur.length; pi++) {
    const p = cur[pi];
    const f = freq.get(p.id) ?? 0;
    if (f <= 0) continue;
    for (let ii = 0; ii < p.exercises.length; ii++) {
      const pe = p.exercises[ii];
      const e = exMap.get(pe.exercise_id);
      if (!e) continue;
      const shares = trackedShares(e)
        .map(({ muscle, share }) => {
          const idx = idxMap.get(muscle);
          return idx !== undefined ? { idx, share } : null;
        })
        .filter((x): x is { idx: number; share: number } => x !== null);
      if (shares.length === 0) continue;
      const sets0 = base[pi]?.exercises[ii]?.prescription.sets ?? pe.prescription.sets;
      const myo = pe.prescription.myo !== undefined;
      slots.push({
        plan: pi,
        item: ii,
        freq: f,
        shares,
        sets0,
        per_set: volumePerSet(pe.prescription),
        max: myo ? Math.max(3, sets0) : Math.max(SETS_RANGE[1], sets0),
      });
    }
  }
  return slots;
}

function climb(slots: Slot[], init: number[], nPlans: number): number[] {
  const sets = [...init];
  let best = cost(slots, sets, nPlans);
  for (let iter = 0; iter < 600; iter++) {
    let step: { i: number; n: number; c: number } | null = null;
    for (let i = 0; i < slots.length; i++) {
      const hi = slots[i].max;
      for (const d of [-1, 1]) {
        const n = sets[i] + d;
        if (n < SETS_RANGE[0] || n > hi) continue;
        const old = sets[i];
        sets[i] = n;
        const c = cost(slots, sets, nPlans);
        sets[i] = old;
        if (c < best - 1e-4 && (!step || c < step.c)) {
          step = { i, n, c };
        }
      }
    }
    if (!step) break;
    sets[step.i] = step.n;
    best = step.c;
  }
  return sets;
}

function withSets(
  base: Plan[],
  slots: Slot[],
  sets: number[],
  exMap: Map<string, Exercise>
): Plan[] {
  const out = clonePlans(base);
  for (let k = 0; k < slots.length; k++) {
    const s = slots[k];
    const n = sets[k];
    const pe = out[s.plan].exercises[s.item];
    if (n !== pe.prescription.sets) {
      const e = exMap.get(pe.exercise_id);
      if (e) {
        out[s.plan].exercises[s.item] = applySets(pe, n, e);
      }
    }
  }
  return out;
}

export function starterPrescription(e: Exercise, library: Exercise[], sets: number): Prescription {
  if (effectiveCalibration(e, library)) {
    return defaultPrescription(e, library, sets);
  }
  const m = canonical(e.muscle);
  let lo = 10;
  let hi = 12;
  if (
    m === 'Calves (Gastrocnemius)' ||
    m === 'Calves (Soleus)' ||
    m === 'Abs' ||
    m === 'Side Delts' ||
    m === 'Rear Delts' ||
    m === 'Upper Traps'
  ) {
    lo = 12;
    hi = 15;
  } else if (m === 'Quads' || m === 'Hamstrings' || m === 'Glutes' || m === 'Lats' || m === 'Chest') {
    lo = 8;
    hi = 12;
  }
  return {
    sets,
    rep_min: lo,
    rep_max: hi,
    weight_kg: clampSteps(exerciseSteps(e), e.min_kg ?? 0),
    sets_max: Math.min(6, sets + 2),
  };
}

function andList(xs: string[]): string {
  if (xs.length === 0) return '';
  if (xs.length === 1) return xs[0];
  if (xs.length === 2) return `${xs[0]} and ${xs[1]}`;
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

function fmtV(v: number): string {
  const r = Math.round(v * 10) / 10;
  return r % 1 === 0 ? String(Math.round(r)) : String(r);
}

function runOptimizer(
  plans: Plan[],
  exercises: Exercise[],
  schedule: Schedule,
  declined: string[]
): { opt: VolumeOptimization; fin: Plan[] } {
  const before = plannedVolume(plans, exercises, schedule);
  const freq = planFrequency(plans, schedule);
  const exMap = new Map(exercises.map((e) => [e.id, e]));

  const not_measured: string[] = [];
  for (const p of plans) {
    for (const pe of p.exercises) {
      const e = exMap.get(pe.exercise_id);
      if (e && trackedShares(e).length === 0 && !not_measured.includes(e.name)) {
        not_measured.push(e.name);
      }
    }
  }

  const slots = slotsFor(plans, plans, exMap, freq);
  const init = slots.map((s) => s.sets0);
  const sets = climb(slots, init, plans.length);
  const afterPlans = withSets(plans, slots, sets, exMap);

  let work = afterPlans;
  const suggestions: VolumeSuggestion[] = [];
  let noRoomFinal: string[] = [];
  let fin = clonePlans(work);

  for (let round = 0; round < 3; round++) {
    const mid = plannedVolume(work, exercises, schedule);
    const inPlans = new Set(work.flatMap((p) => p.exercises.map((e) => e.exercise_id)));
    const cur = clonePlans(work);
    const short = mid
      .filter((v) => v.status === 'low')
      .sort((a, b) => (b.target - b.sets) / b.target - (a.target - a.sets) / a.target);

    const addsBefore = suggestions.filter((s) => s.exercise_id).length;
    const noRoom: string[] = [];

    for (const v of short) {
      const now = plannedVolume(cur, exercises, schedule);
      const nv = now.find((x) => x.muscle === v.muscle);
      if (!nv || nv.sets >= nv.min - 0.01) continue;
      const deficit = nv.target - nv.sets;
      const direct = (e: Exercise) =>
        trackedShares(e).find((x) => x.muscle === v.muscle)?.share ?? 0;

      const roomFor = (p: Plan, e: Exercise): number => {
        let room = 4;
        const sess = new Map<string, number>();
        for (const pe of p.exercises) {
          const x = exMap.get(pe.exercise_id);
          if (!x) continue;
          for (const { muscle: m, share: sh } of trackedShares(x)) {
            sess.set(m, (sess.get(m) ?? 0) + pe.prescription.sets * volumePerSet(pe.prescription) * sh);
          }
        }
        for (const { muscle: m, share: sh } of trackedShares(e)) {
          const left = SESSION_CAP - (sess.get(m) ?? 0);
          room = Math.min(room, Math.max(0, Math.floor(left / sh)));
        }
        const total = p.exercises.reduce((acc, pe) => acc + pe.prescription.sets, 0);
        return Math.min(room, Math.max(0, Math.floor(SESSION_SETS + 4 - total)));
      };

      const fitsGroup = (p: Plan): number =>
        p.exercises
          .map((pe) => exMap.get(pe.exercise_id))
          .filter((e): e is Exercise => {
            if (!e) return false;
            const cm = canonical(e.muscle);
            const tgt = TARGETS.find((t) => t.muscle === cm);
            return tgt?.group === v.group;
          }).length;

      let best: { score: number; e: Exercise; pi: number; sets: number } | null = null;
      for (const e of exercises.filter((x) => canonical(x.muscle) === v.muscle)) {
        const used =
          inPlans.has(e.id) || cur.some((p) => p.exercises.some((pe) => pe.exercise_id === e.id));
        for (let pi = 0; pi < cur.length; pi++) {
          const p = cur[pi];
          const f = freq.get(p.id) ?? 0;
          if (f <= 0 || p.exercises.some((pe) => pe.exercise_id === e.id)) continue;
          if (declined.includes(`add:${e.id}:${p.id}`)) continue;
          const room = roomFor(p, e);
          if (room < 2) continue;
          const need = Math.min(4, Math.max(2, Math.ceil(deficit / (f * direct(e)))));
          const pickSets = Math.min(need, room);
          const score =
            direct(e) * 2.0 +
            fitsGroup(p) -
            0.4 * p.exercises.length -
            (used ? 1.5 : 0) -
            0.1 * pi;
          if (!best || score > best.score) {
            best = { score, e, pi, sets: pickSets };
          }
        }
      }

      if (best) {
        const { e, pi, sets: pickSets } = best;
        const f = freq.get(cur[pi].id) ?? 1.0;
        const plan = cur[pi];
        const also = plans.some((p) => p.exercises.some((pe) => pe.exercise_id === e.id));
        suggestions.push({
          id: `add:${e.id}:${plan.id}`,
          muscle: v.muscle,
          exercise_id: e.id,
          exercise_name: e.name,
          plan_id: plan.id,
          plan_letter: plan.letter,
          sets: pickSets,
          reason: `${v.muscle} gets ${fmtV(nv.sets)} of ${fmtV(nv.target)} sets a week. ${
            also ? 'Also add' : 'Add'
          } ${e.name} to plan ${plan.letter}: ${pickSets} sets${
            f > 1.01 ? `, ${fmtV(f)}× a week` : ''
          }.`,
        });
        cur[pi].exercises.push({
          exercise_id: e.id,
          prescription: starterPrescription(e, exercises, pickSets),
          rest_seconds: 90,
        });
      } else {
        const hasAny = exercises.some((e) => canonical(e.muscle) === v.muscle);
        if (hasAny) {
          noRoom.push(v.muscle);
        } else if (!suggestions.some((s) => s.id === `need:${v.muscle}`)) {
          suggestions.push({
            id: `need:${v.muscle}`,
            muscle: v.muscle,
            sets: 0,
            reason: `${v.muscle} gets ${fmtV(nv.sets)} of ${fmtV(nv.target)} sets a week, and your library has no exercise for it yet. Add one in the Library.`,
          });
        }
      }
    }

    noRoomFinal = noRoom;
    const base3 = clonePlans(plans);
    for (let pi = 0; pi < cur.length; pi++) {
      for (const pe of cur[pi].exercises.slice(plans[pi].exercises.length)) {
        base3[pi].exercises.push(pe);
      }
    }
    const slots3 = slotsFor(cur, base3, exMap, freq);
    const init3 = slots3.map((s) => cur[s.plan].exercises[s.item].prescription.sets);
    const sets3 = climb(slots3, init3, cur.length);
    fin = withSets(base3, slots3, sets3, exMap);
    work = clonePlans(fin);
    if (suggestions.filter((s) => s.exercise_id).length === addsBefore) break;
  }

  if (noRoomFinal.length > 0) {
    const pw = Math.max(1, schedule.per_week);
    suggestions.push({
      id: 'need:room',
      muscle: noRoomFinal.join(', '),
      sets: 0,
      reason: `${andList(noRoomFinal)} ${
        noRoomFinal.length > 1 ? 'are' : 'is'
      } still short, and your ${pw} workouts a week are full (about ${SESSION_SETS} sets each). Train ${
        pw + 1
      }× a week, or give these muscles sets from ones that are above target.`,
    });
  }

  for (const sg of suggestions) {
    if (!sg.exercise_id || !sg.plan_id) continue;
    const pe = fin
      .find((p) => p.id === sg.plan_id)
      ?.exercises.find((x) => x.exercise_id === sg.exercise_id);
    if (pe && pe.prescription.sets !== sg.sets) {
      sg.reason = sg.reason.replace(`: ${sg.sets} sets`, `: ${pe.prescription.sets} sets`);
      sg.sets = pe.prescription.sets;
    }
  }

  const changes: SetChange[] = [];
  const wk = plannedVolume(plans, exercises, schedule);
  for (let pi = 0; pi < plans.length; pi++) {
    const plan = plans[pi];
    for (let ii = 0; ii < plan.exercises.length; ii++) {
      const pe = plan.exercises[ii];
      const newPe = fin[pi].exercises[ii];
      if (newPe.prescription.sets === pe.prescription.sets) continue;
      const s = slots.find((sl) => sl.plan === pi && sl.item === ii);
      if (!s) continue;
      const e = exMap.get(pe.exercise_id)!;
      const n = newPe.prescription.sets;
      const up = n > s.sets0;
      let muscles = s.shares
        .filter((x) => x.share >= 0.5)
        .map((x) => TARGETS[x.idx].muscle)
        .filter((m) => wk.some((v) => v.muscle === m && (up ? v.sets < v.target : v.sets > v.target)));
      if (muscles.length === 0) muscles = [TARGETS[s.shares[0].idx].muscle];
      const diff = Math.abs(n - s.sets0);
      const weightText =
        newPe.prescription.weight_kg < pe.prescription.weight_kg
          ? 'a little lighter so the extra sets stay in your rep range'
          : newPe.prescription.weight_kg > pe.prescription.weight_kg
          ? "a little heavier now you're fresher for each set"
          : 'unchanged (the next step is too big for this change)';
      const verb = up
        ? muscles.length > 1
          ? 'are under target:'
          : 'is under target:'
        : muscles.length > 1
        ? 'are over target:'
        : 'is over target:';
      const deltaText = `${up ? '+' : '−'}${diff} set${diff > 1 ? 's' : ''}`;
      changes.push({
        plan_id: plan.id,
        plan_letter: plan.letter,
        exercise_id: e.id,
        exercise_name: e.name,
        sets_from: s.sets0,
        sets_to: n,
        sets_max_from: pe.prescription.sets_max,
        sets_max_to: newPe.prescription.sets_max,
        weight_from: pe.prescription.weight_kg,
        weight_to: newPe.prescription.weight_kg,
        reason: `${andList(muscles)} ${verb} ${deltaText}; weight ${weightText}.`,
      });
    }
  }

  return {
    opt: {
      before,
      after: plannedVolume(fin, exercises, schedule),
      changes,
      suggestions,
      not_measured,
    },
    fin,
  };
}

export function optimizeVolumeWith(
  plans: Plan[],
  exercises: Exercise[],
  schedule: Schedule,
  declined: string[] = []
): VolumeOptimization {
  return runOptimizer(plans, exercises, schedule, declined).opt;
}

export function applyVolumeOptimization(
  plans: Plan[],
  exercises: Exercise[],
  schedule: Schedule,
  declined: string[] = []
): Plan[] {
  return runOptimizer(plans, exercises, schedule, declined).fin;
}
