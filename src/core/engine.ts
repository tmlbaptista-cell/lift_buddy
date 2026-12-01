import type {
  AdviceKind,
  DecisionKind,
  Exercise,
  Focus,
  LoadKind,
  MuscleShare,
  Params,
  Prescription,
  Recommendation,
  SessionResult,
  SetAdvice,
  SetLog,
} from './types';

export const INDIRECT_SHARE = 0.5;
export const MINI_SET_SHARE = 0.5;

export function defaultIncrement(load: LoadKind): number {
  switch (load) {
    case 'dumbbell':
      return 2.0;
    case 'kettlebell':
      return 4.0;
    case 'barbell':
    case 'smith':
    case 'plate_loaded':
    case 'machine':
    case 'cable':
    case 'bodyweight':
    default:
      return 2.5;
  }
}

export function loadLabel(load: LoadKind): string {
  switch (load) {
    case 'barbell':
      return 'Barbell';
    case 'dumbbell':
      return 'Dumbbells';
    case 'machine':
      return 'Machine';
    case 'plate_loaded':
      return 'Plate-loaded';
    case 'cable':
      return 'Cable';
    case 'smith':
      return 'Smith machine';
    case 'kettlebell':
      return 'Kettlebell';
    case 'bodyweight':
      return 'Bodyweight';
  }
}

export function exerciseIncrement(e: Exercise): number {
  return e.increment_kg && e.increment_kg > 0 ? e.increment_kg : defaultIncrement(e.load);
}

export interface Steps {
  increment_kg: number;
  min_kg: number;
  max_kg?: number;
}

export function exerciseSteps(e: Exercise): Steps {
  return {
    increment_kg: exerciseIncrement(e),
    min_kg: Math.max(0, e.min_kg ?? 0),
    max_kg: e.max_kg,
  };
}

export function clampSteps(steps: Steps, kg: number): number {
  const lo = steps.min_kg;
  if (steps.max_kg !== undefined && steps.max_kg >= lo) {
    return Math.min(Math.max(kg, lo), steps.max_kg);
  }
  return Math.max(kg, lo);
}

export function roundDown(kg: number, step: number): number {
  if (step <= 0) return kg;
  return Math.floor(kg / step + 1e-4) * step;
}

export function snapDown(steps: Steps, kg: number): number {
  const lo = steps.min_kg;
  const snapped =
    steps.increment_kg > 0 && kg > lo ? lo + roundDown(kg - lo, steps.increment_kg) : kg;
  return clampSteps(steps, snapped);
}

export function snapNearest(steps: Steps, kg: number): number {
  const lo = snapDown(steps, kg);
  const hi = clampSteps(steps, lo + steps.increment_kg);
  return Math.abs(hi - kg) < Math.abs(kg - lo) ? hi : lo;
}

export function maxedAt(steps: Steps, kg: number): boolean {
  return steps.max_kg !== undefined && kg + steps.increment_kg > steps.max_kg + 0.001;
}

export function clampExerciseKg(e: Exercise, kg: number): number {
  return clampSteps(exerciseSteps(e), kg);
}

export function muscleShares(e: Exercise): MuscleShare[] {
  const pick = (m: string, def: number): number => {
    const found = e.shares.find((s) => s.muscle.toLowerCase() === m.toLowerCase());
    if (!found) return def;
    return Math.min(1, Math.max(0, found.share));
  };
  const out: MuscleShare[] = [{ muscle: e.muscle, share: pick(e.muscle, 1.0) }];
  for (const m of e.secondary) {
    if (out.some((o) => o.muscle.toLowerCase() === m.toLowerCase())) continue;
    out.push({ muscle: m, share: pick(m, INDIRECT_SHARE) });
  }
  return out.filter((s) => s.share > 0);
}

export function isIsolation(e: Exercise): boolean {
  if (e.movement) return e.movement === 'isolation';
  const heavy =
    e.load === 'barbell' ||
    e.load === 'smith' ||
    e.load === 'plate_loaded' ||
    e.load === 'bodyweight';
  const helpers = muscleShares(e)
    .slice(1)
    .reduce((acc, s) => acc + s.share, 0);
  return !heavy && helpers <= 0.5;
}

export function myoEligible(e: Exercise): boolean {
  return isIsolation(e);
}

export function validateExercise(e: Exercise): string | null {
  if (!e.name.trim()) return 'name is empty';
  if ([...e.name].length > 60) return 'name is too long (60 max)';
  if (e.increment_kg !== undefined && !(e.increment_kg > 0 && e.increment_kg <= 50)) {
    return 'weight step must be between 0 and 50 kg';
  }
  for (const [what, v] of [
    ['lightest', e.min_kg],
    ['heaviest', e.max_kg],
  ] as const) {
    if (v !== undefined && !(v >= 0 && v <= 1000)) {
      return `${what} weight must be 0–1000 kg`;
    }
  }
  if (e.min_kg !== undefined && e.max_kg !== undefined && e.min_kg > e.max_kg) {
    return 'lightest weight is above the heaviest';
  }
  if (e.video_url && !(e.video_url.startsWith('https://') || e.video_url.startsWith('http://'))) {
    return 'video link must start with https://';
  }
  return null;
}

export function maxSets(p: Prescription): number {
  return Math.max(p.sets_max ?? p.sets, p.sets);
}

export function minTotalReps(p: Prescription): number {
  return p.sets * p.rep_min;
}

export function volumePerSet(p: Prescription): number {
  return p.myo ? 1.0 + MINI_SET_SHARE * p.myo.mini_max : 1.0;
}

export function setLogVolume(s: SetLog): number {
  if (s.reps === 0) return 0;
  const minis = s.mini_reps.filter((r) => r > 0).length;
  return 1.0 + MINI_SET_SHARE * minis;
}

export function defaultParams(): Params {
  return {
    deload_shortfall: 0.25,
    strikes_to_deload: 2,
    deload_pct: 0.125,
    growth_floor: 5.0,
    rir_double_step: 3.0,
  };
}

export function sanitizeParams(p: Params): Params {
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
  return {
    deload_shortfall: clamp(p.deload_shortfall, 0.05, 0.6),
    strikes_to_deload: Math.round(clamp(p.strikes_to_deload, 1, 4)),
    deload_pct: clamp(p.deload_pct, 0.05, 0.3),
    growth_floor: clamp(p.growth_floor, 1.0, 12.0),
    rir_double_step: clamp(p.rir_double_step, 2.0, 6.0),
  };
}

export function e1rm(weightKg: number, reps: number): number {
  if (reps === 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

function workingSets(s: SessionResult): SetLog[] {
  const w = s.prescription.weight_kg - 0.01;
  return s.sets.filter((x) => x.weight_kg >= w && x.reps > 0);
}

function countedReps(s: SessionResult): number {
  return workingSets(s)
    .slice(0, s.prescription.sets)
    .reduce((acc, x) => acc + x.reps, 0);
}

function topSetsCount(s: SessionResult): number {
  const p = s.prescription;
  return workingSets(s).filter((x) => {
    if (x.reps < p.rep_max) return false;
    if (!p.myo) return true;
    const goodMinis = x.mini_reps.filter((r) => r >= p.myo!.mini_reps).length;
    return goodMinis >= p.myo.mini_max;
  }).length;
}

function hitTop(s: SessionResult): boolean {
  return topSetsCount(s) >= s.prescription.sets;
}

function hitTopAllSets(s: SessionResult): boolean {
  return topSetsCount(s) >= maxSets(s.prescription);
}

function avgRir(s: SessionResult): number | null {
  const ws = workingSets(s);
  if (ws.length === 0) return null;
  if (ws.some((x) => x.rir === undefined || x.rir === null)) return null;
  return ws.reduce((acc, x) => acc + (x.rir ?? 0), 0) / ws.length;
}

export function sessionShortfall(s: SessionResult): number {
  const need = minTotalReps(s.prescription);
  if (need === 0) return 0;
  const got = countedReps(s);
  if (got >= need) return 0;
  return 1 - got / need;
}

export function fmtKg(x: number): string {
  if (Math.abs(x - Math.round(x)) < 0.01) return String(Math.round(x));
  return x.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function setsRepsLabel(p: Prescription): string {
  if (p.myo) {
    return `${p.sets}× myo ${p.rep_min}–${p.rep_max} + ${p.myo.mini_max}×${p.myo.mini_reps}`;
  }
  const s = p.sets_max && p.sets_max > p.sets ? `${p.sets}–${p.sets_max}` : `${p.sets}`;
  return `${s}×${p.rep_min}–${p.rep_max}`;
}

export function limitsLabel(e: Exercise): string {
  const inc = `${fmtKg(exerciseIncrement(e))} kg steps`;
  if (e.min_kg !== undefined && e.max_kg !== undefined) {
    return `${inc} · ${fmtKg(e.min_kg)}–${fmtKg(e.max_kg)} kg`;
  }
  if (e.min_kg !== undefined) return `${inc} · ${fmtKg(e.min_kg)}+ kg`;
  if (e.max_kg !== undefined) return `${inc} · up to ${fmtKg(e.max_kg)} kg`;
  return inc;
}

export interface EngineProfile {
  steps: Steps;
  focus: Focus;
}

export function decide(
  history: SessionResult[],
  profile: EngineProfile,
  rawParams: Params = defaultParams()
): Recommendation | null {
  if (history.length === 0) return null;
  const { steps, focus } = profile;
  const params = sanitizeParams(rawParams);
  const last = history[history.length - 1];
  const p = last.prescription;
  const done = workingSets(last).length;

  const ready = focus === 'strength' ? hitTop(last) : hitTopAllSets(last);
  if (ready) {
    if (maxedAt(steps, p.weight_kg)) {
      return {
        decision: { kind: 'hold' },
        next: { ...p },
        reason: `Top of the range — and that's the heaviest setting (${fmtKg(p.weight_kg)} kg). Add a rep or a set, or switch to a heavier variation.`,
      };
    }
    const rir = avgRir(last);
    const easy = rir !== null && rir >= params.rir_double_step;
    const to = easy
      ? clampSteps(steps, p.weight_kg + 2 * steps.increment_kg)
      : clampSteps(steps, p.weight_kg + steps.increment_kg);
    const jump = to - p.weight_kg;
    let reason: string;
    if (p.myo) {
      reason = `Activation set at the top and all ${p.myo.mini_max} mini-sets done. +${fmtKg(jump)} kg`;
    } else if (focus === 'strength') {
      reason = `Top of the range on every set. +${fmtKg(jump)} kg`;
    } else if (maxSets(p) > p.sets) {
      reason = `All ${maxSets(p)} sets at the top. +${fmtKg(jump)} kg: start at ${p.sets} sets again and build back up`;
    } else {
      reason = `Top of the range on every set. +${fmtKg(jump)} kg`;
    }
    reason += easy
      ? ' (double step: you had plenty left in the tank).'
      : ' — blame Plato.';
    return {
      decision: { kind: 'increase', from_kg: p.weight_kg, to_kg: to },
      next: { ...p, weight_kg: to },
      reason,
    };
  }

  const shortfall = sessionShortfall(last);
  if (shortfall < params.deload_shortfall) {
    let reason: string;
    if (shortfall > 0) {
      reason = 'A little short. Same weight, you’ve got this.';
    } else if (focus === 'growth' && maxSets(p) > p.sets) {
      reason = `In range. Same weight: ${p.sets} sets, then keep adding sets (up to ${maxSets(p)}) while reps hold up.`;
    } else {
      reason = 'In range. Same weight, squeeze out another rep.';
    }
    return {
      decision: { kind: 'hold' },
      next: { ...p },
      reason,
    };
  }

  const rir = avgRir(last);
  if (done >= p.sets && rir !== null && rir >= 2.0) {
    return {
      decision: { kind: 'hold' },
      next: { ...p },
      reason:
        'Short on reps, but you logged reps left in the tank. Same weight — push closer to failure.',
    };
  }

  let strikes = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const s = history[i];
    if (
      Math.abs(s.prescription.weight_kg - p.weight_kg) < 0.01 &&
      sessionShortfall(s) >= params.deload_shortfall
    ) {
      strikes++;
    } else {
      break;
    }
  }
  strikes = Math.min(255, strikes);

  if (strikes >= params.strikes_to_deload) {
    const to = snapDown(steps, p.weight_kg * (1 - params.deload_pct));
    if (to >= p.weight_kg - 0.001) {
      return {
        decision: { kind: 'retry', shortfall },
        next: { ...p },
        reason: `${strikes}× well short, but ${fmtKg(p.weight_kg)} kg is already the lightest setting. Same weight; aim for the bottom of the rep range.`,
      };
    }
    const pct = Math.round((1 - to / p.weight_kg) * 100);
    return {
      decision: {
        kind: 'deload',
        from_kg: p.weight_kg,
        to_kg: to,
        shortfall,
        strikes,
      },
      next: { ...p, weight_kg: to },
      reason: `${strikes}× well short (${Math.round(shortfall * 100)}% under). Back off to ${fmtKg(to)} kg (−${pct}%) and build up again.`,
    };
  }

  return {
    decision: { kind: 'retry', shortfall },
    next: { ...p },
    reason: `${Math.round(shortfall * 100)}% under target. Bad day? One more shot at ${fmtKg(p.weight_kg)} kg.`,
  };
}

export function nextPrescription(
  rec: Recommendation,
  last: Prescription,
  accepted: DecisionKind | undefined,
  profile: EngineProfile,
  rawParams: Params = defaultParams()
): Prescription {
  const { steps } = profile;
  const params = sanitizeParams(rawParams);
  if (!accepted) return rec.next;
  if (accepted === 'increase') {
    if (rec.decision.kind === 'increase') return rec.next;
    return { ...last, weight_kg: clampSteps(steps, last.weight_kg + steps.increment_kg) };
  }
  if (accepted === 'hold' || accepted === 'retry') {
    return { ...last };
  }
  return {
    ...last,
    weight_kg: snapDown(steps, last.weight_kg * (1 - params.deload_pct)),
  };
}

export function stopFloor(p: Prescription, focus: Focus, rawParams: Params = defaultParams()): number {
  const params = sanitizeParams(rawParams);
  if (focus === 'strength') return p.rep_min;
  return Math.min(params.growth_floor, p.rep_min);
}

export function setAdvice(
  p: Prescription,
  focus: Focus,
  rawParams: Params,
  done: SetLog[]
): SetAdvice {
  const sets = done.filter((s) => s.reps > 0);
  const n = sets.length;
  const min = p.sets;
  const max = maxSets(p);
  const mk = (kind: AdviceKind, message: string): SetAdvice => ({
    kind,
    done: Math.min(255, n),
    message,
  });
  if (n < min) {
    return mk('required', `Set ${n + 1} of ${min}.`);
  }
  if (n >= max) {
    return mk(
      'complete',
      max > min ? `All ${max} sets done. Nice.` : "That's the sets for today."
    );
  }
  const last = sets[sets.length - 1]?.reps ?? 0;
  const floor = stopFloor(p, focus, rawParams);
  if (last < floor) {
    return mk(
      'stop',
      `Reps dropped to ${last}. Fine to stop here — more sets now cost recovery for little extra.`
    );
  }
  return mk('optional', `Still ${last} reps. One more set? (up to ${max})`);
}
