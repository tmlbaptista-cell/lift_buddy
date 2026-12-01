import {
  clampSteps,
  exerciseSteps,
  fmtKg,
  isIsolation,
  myoEligible,
  snapNearest,
} from './engine';
import type {
  CoachLogEntry,
  CoachMode,
  CoachProfile,
  CoachReply,
  CoachSuggestion,
  CoachWorkout,
  Exercise,
  Plan,
  Prescription,
  SessionResult,
  SuggestionKind,
} from './types';

export const LOG_KEEP = 20;
export const LOG_SHOW = 10;

export const COACH_SYSTEM =
  'You are the coach inside Lift Buddy, a gym logbook. Coach like an ' +
  'evidence-based hypertrophy coach (Menno Henselmans style): full-body friendly, about 10-20 hard ' +
  'sets per muscle per week (aim ~12), at most ~6 sets per muscle per session, sets taken close to ' +
  'failure, double progression (reps up to the top of the range, then weight). ' +
  'Rules: use only exercise ids from `exercises` and plan letters from `plans`. Weights in kg; ' +
  'respect each exercise\'s step_kg, min_kg and max_kg. Prefer small, specific changes; never more ' +
  'than 3 suggestions, and none if nothing needs changing. Read the notes (pain, poor sleep, busy ' +
  'gym) and be conservative when something hurts: suggest lighter loads or a swap, never pushing ' +
  'through pain. `reason` is one short sentence (max 140 characters) the lifter reads in the gym. ' +
  '`summary` is at most two short sentences. ' +
  'Use the `lifter` profile: their goal, experience, age, how many days and minutes they train, and ' +
  'their limits (never suggest exercises that clash with a listed injury or missing equipment). ' +
  '`app_plan_next_time` is what the app\'s own progression rules will do next session anyway: only ' +
  'suggest a `next_session` change when you have a reason to differ from it, and say why. ' +
  '`your_recent_advice` lists your earlier suggestions and whether the lifter applied them: don\'t ' +
  'repeat advice they skipped unless something changed, and follow up on applied advice (did it work?).';

function modeInstructions(mode: CoachMode): string {
  switch (mode) {
    case 'mid_session':
      return "The lifter is mid-workout. Suggest changes to today's remaining work (kind `today`: new sets, reps or weight for an exercise in `workout` that is not saved yet), based on how the sets so far went. Use `next_session` only if something clearly matters for next time.";
    case 'next_session':
      return "Suggest targets for the next session of specific exercises (kind `next_session`), based on the recent history and notes. Don't repeat what normal double progression would do anyway unless you want to change it.";
    case 'plan':
      return "Review the plans as a whole: weekly volume per muscle (planned_weekly_sets vs. the 10-20 target), exercise choice, balance and session length against the lifter's days per week and minutes. Use `plan_update`, `plan_add`, `plan_remove` or `plan_swap`.";
    case 'after_workout':
      return "The lifter just finished the workout in `workout` (all saved). Give honest, specific feedback in `summary`: what went well, what didn't (reps vs. targets, notes). Then suggest `next_session` targets only where you'd change what `app_plan_next_time` already plans, and a plan change only if the workout showed a clear problem (too long, pain, stalled).";
  }
}

function rxJson(p: Prescription) {
  return {
    sets: p.sets,
    sets_max: p.sets_max ?? null,
    rep_min: p.rep_min,
    rep_max: p.rep_max,
    weight_kg: p.weight_kg,
    myo_reps: p.myo ? { mini_reps: p.myo.mini_reps, mini_sets: p.myo.mini_max } : null,
  };
}

export interface CoachContext {
  mode: CoachMode;
  today: string;
  question?: string;
  library: Exercise[];
  plans: Plan[];
  history: Array<{ id: string; sessions: SessionResult[] }>;
  weeklySets: Array<{ muscle: string; sets: number }>;
  plannedSets: Array<{ muscle: string; sets: number }>;
  workout?: CoachWorkout;
  profile?: CoachProfile;
  appNext: Array<{ id: string; rx: string; call: string; why: string }>;
  log: CoachLogEntry[];
}

export function buildCoachPrompt(ctx: CoachContext): string {
  const inPlans = new Set(ctx.plans.flatMap((p) => p.exercises.map((e) => e.exercise_id)));
  const exercises = ctx.library.map((e) => {
    const s = exerciseSteps(e);
    return {
      id: e.id,
      name: e.name,
      muscle: e.muscle,
      helpers: e.secondary,
      movement: isIsolation(e) ? 'isolation' : 'compound',
      step_kg: s.increment_kg,
      min_kg: s.min_kg,
      max_kg: s.max_kg ?? null,
      in_a_plan: inPlans.has(e.id),
      calibrated_rep_range: e.calibration
        ? [e.calibration.custom_rep_range.min_reps, e.calibration.custom_rep_range.max_reps]
        : null,
    };
  });
  const plans = ctx.plans.map((p) => ({
    letter: p.letter,
    name: p.name,
    exercises: p.exercises.map((pe) => ({
      ...rxJson(pe.prescription),
      id: pe.exercise_id,
    })),
  }));
  const history: Record<string, unknown[]> = {};
  for (const { id, sessions } of ctx.history) {
    if (sessions.length === 0) continue;
    history[id] = sessions.slice(-3).map((s) => ({
      date: s.date,
      target: `${s.prescription.sets}x${s.prescription.rep_min}-${s.prescription.rep_max} @ ${s.prescription.weight_kg} kg`,
      sets: s.sets.map((x) => {
        let t = `${x.weight_kg}x${x.reps}`;
        if (x.mini_reps.length > 0) t += `+${x.mini_reps.join('/')}`;
        return t;
      }),
      note: s.note ?? null,
    }));
  }
  const volumeObj = (v: Array<{ muscle: string; sets: number }>) => {
    const out: Record<string, number> = {};
    for (const { muscle, sets } of v) {
      out[muscle] = Math.round(sets * 10) / 10;
    }
    return out;
  };
  const workout = ctx.workout
    ? {
        plan: ctx.plans.find((p) => p.id === ctx.workout!.plan_id)?.letter ?? null,
        open_exercise: ctx.workout.open_exercise_id ?? null,
        exercises: ctx.workout.items.map((i) => ({
          id: i.exercise_id,
          target: rxJson(i.target),
          sets_done: i.sets.map((x) => {
            let t = `${x.weight_kg}x${x.reps}`;
            if (x.mini_reps.length > 0) t += `+${x.mini_reps.join('/')}`;
            return t;
          }),
          saved: i.saved,
        })),
      }
    : null;

  const facts = {
    today: ctx.today,
    exercises,
    plans,
    recent_history: history,
    sets_this_week_so_far: volumeObj(ctx.weeklySets),
    planned_weekly_sets: volumeObj(ctx.plannedSets),
    workout,
    lifter: ctx.profile
      ? {
          goal: ctx.profile.goal,
          experience: ctx.profile.experience,
          age: ctx.profile.age ?? null,
          days_per_week: ctx.profile.days_per_week ?? null,
          minutes_per_session: ctx.profile.session_minutes ?? null,
          limits: ctx.profile.limits ? ctx.profile.limits : null,
        }
      : null,
    app_plan_next_time: ctx.appNext.map((x) => ({
      id: x.id,
      target: x.rx,
      call: x.call,
      why: x.why,
    })),
    your_recent_advice: ctx.log.slice(-LOG_SHOW).map((l) => ({
      date: l.date,
      advice: l.label,
      reason: l.reason,
      applied: l.applied,
    })),
  };

  const q = ctx.question?.trim();
  const qLine = q
    ? `The lifter asks: "${q.slice(0, 500)}"`
    : 'No specific question: give your best tune-up.';
  return `${modeInstructions(ctx.mode)}\n\n${qLine}\n\nFacts (JSON):\n${JSON.stringify(facts)}`;
}

export const COACH_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: 'One or two short sentences for the lifter.' },
    suggestions: {
      type: 'array',
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: ['today', 'next_session', 'plan_update', 'plan_add', 'plan_remove', 'plan_swap'],
          },
          plan: { type: ['string', 'null'], description: 'Plan letter, for plan_* kinds.' },
          exercise_id: { type: 'string' },
          new_exercise_id: { type: ['string', 'null'], description: 'For plan_swap.' },
          sets: { type: ['integer', 'null'], minimum: 1, maximum: 10 },
          rep_min: { type: ['integer', 'null'], minimum: 1, maximum: 50 },
          rep_max: { type: ['integer', 'null'], minimum: 1, maximum: 50 },
          weight_kg: { type: ['number', 'null'], minimum: 0, maximum: 1000 },
          reason: { type: 'string' },
        },
        required: ['kind', 'exercise_id', 'reason'],
      },
    },
  },
  required: ['summary', 'suggestions'],
};

export interface RawSuggestion {
  kind: SuggestionKind;
  plan?: string | null;
  exercise_id: string;
  new_exercise_id?: string | null;
  sets?: number | null;
  rep_min?: number | null;
  rep_max?: number | null;
  weight_kg?: number | null;
  reason?: string;
}

export interface RawReply {
  summary: string;
  suggestions: RawSuggestion[];
}

export function parseCoachReply(text: string): RawReply {
  let t = text.trim();
  if (t.startsWith('```json')) t = t.slice(7);
  else if (t.startsWith('```')) t = t.slice(3);
  if (t.endsWith('```')) t = t.slice(0, -3);
  t = t.trim();
  const parsed = JSON.parse(t);
  if (!parsed || typeof parsed.summary !== 'string') {
    throw new Error("AI's answer wasn't in the expected format");
  }
  return {
    summary: parsed.summary,
    suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
  };
}

export function describeRx(p: Prescription): string {
  let sets = '';
  if (p.myo) sets = `${p.sets}× myo `;
  else if (p.sets_max && p.sets_max > p.sets) sets = `${p.sets}–${p.sets_max}×`;
  else sets = `${p.sets}×`;
  return `${sets}${p.rep_min}–${p.rep_max} @ ${fmtKg(p.weight_kg)} kg`;
}

function rxEqual(a: Prescription, b: Prescription): boolean {
  return (
    a.sets === b.sets &&
    a.rep_min === b.rep_min &&
    a.rep_max === b.rep_max &&
    Math.abs(a.weight_kg - b.weight_kg) < 0.001 &&
    a.sets_max === b.sets_max &&
    a.myo?.mini_reps === b.myo?.mini_reps &&
    a.myo?.mini_max === b.myo?.mini_max
  );
}

function mergedRx(base: Prescription, s: RawSuggestion, e: Exercise): Prescription {
  const clampInt = (v: number | null | undefined, lo: number, hi: number, def: number) =>
    v !== null && v !== undefined && Number.isFinite(v)
      ? Math.min(hi, Math.max(lo, Math.round(v)))
      : def;
  let sets = clampInt(s.sets, 1, 10, base.sets);
  let sets_max =
    s.sets !== null && s.sets !== undefined
      ? base.sets_max && base.sets_max > sets
        ? base.sets_max
        : undefined
      : base.sets_max;
  let rep_min = clampInt(s.rep_min, 1, 50, base.rep_min);
  let rep_max = clampInt(s.rep_max, 1, 50, base.rep_max);
  if (rep_min > rep_max) {
    [rep_min, rep_max] = [rep_max, rep_min];
  }
  const steps = exerciseSteps(e);
  const weight_kg =
    s.weight_kg !== null && s.weight_kg !== undefined && Number.isFinite(s.weight_kg) && s.weight_kg >= 0
      ? snapNearest(steps, Math.min(1000, s.weight_kg))
      : clampSteps(steps, base.weight_kg);
  let myo = base.myo ? { ...base.myo } : undefined;
  if (myo) {
    if (!myoEligible(e)) {
      myo = undefined;
    } else {
      sets = Math.min(5, sets);
      sets_max = undefined;
    }
  }
  return { sets, rep_min, rep_max, weight_kg, sets_max, myo };
}

export function validateCoachReply(
  raw: RawReply,
  library: Exercise[],
  plans: Plan[],
  workout?: CoachWorkout
): CoachReply {
  const findEx = (id: string) => library.find((e) => e.id === id);
  const planByLetter = (l?: string | null) =>
    l ? plans.find((p) => p.letter.toLowerCase() === l.trim().toLowerCase()) : undefined;

  const out: CoachSuggestion[] = [];
  let dropped = 0;

  for (const s of raw.suggestions.slice(0, 3)) {
    const e = findEx(s.exercise_id);
    if (!e) {
      dropped++;
      continue;
    }
    const reason = (s.reason ?? '').trim().slice(0, 200);
    const basePlanRx = () => {
      for (const p of plans) {
        const pe = p.exercises.find((x) => x.exercise_id === e.id);
        if (pe) return pe.prescription;
      }
      return undefined;
    };

    let made: CoachSuggestion | null = null;
    if (s.kind === 'today') {
      const item = workout?.items.find((i) => i.exercise_id === e.id && !i.saved);
      if (item) {
        const p = mergedRx(item.target, s, e);
        made = {
          id: '',
          kind: s.kind,
          plan_id: workout?.plan_id,
          exercise_id: e.id,
          exercise_name: e.name,
          prescription: p,
          reason,
          label: `Today: ${describeRx(p)}`,
        };
      }
    } else if (s.kind === 'next_session') {
      const base =
        basePlanRx() ?? workout?.items.find((i) => i.exercise_id === e.id)?.target;
      if (base) {
        const p = mergedRx(base, s, e);
        made = {
          id: '',
          kind: s.kind,
          exercise_id: e.id,
          exercise_name: e.name,
          prescription: p,
          reason,
          label: `Next time: ${describeRx(p)}`,
        };
      }
    } else {
      const plan = planByLetter(s.plan);
      if (!plan) {
        dropped++;
        continue;
      }
      const entry = plan.exercises.find((pe) => pe.exercise_id === e.id);
      const mk = (
        prescription: Prescription | undefined,
        label: string,
        newEx?: Exercise
      ): CoachSuggestion => ({
        id: '',
        kind: s.kind,
        plan_id: plan.id,
        plan_letter: plan.letter,
        exercise_id: e.id,
        exercise_name: e.name,
        new_exercise_id: newEx?.id,
        new_exercise_name: newEx?.name,
        prescription,
        reason,
        label,
      });

      if (s.kind === 'plan_update' && entry) {
        const p = mergedRx(entry.prescription, s, e);
        if (!rxEqual(p, entry.prescription)) {
          made = mk(p, `Plan ${plan.letter}: ${e.name} → ${describeRx(p)}`);
        }
      } else if (s.kind === 'plan_remove' && entry && plan.exercises.length > 1) {
        made = mk(undefined, `Plan ${plan.letter}: remove ${e.name}`);
      } else if (s.kind === 'plan_swap' && entry && s.new_exercise_id) {
        const newEx = findEx(s.new_exercise_id);
        if (
          newEx &&
          newEx.id !== e.id &&
          !plan.exercises.some((x) => x.exercise_id === newEx.id)
        ) {
          const base: Prescription = {
            ...entry.prescription,
            weight_kg: clampSteps(exerciseSteps(newEx), 0),
          };
          const p = mergedRx(base, s, newEx);
          made = mk(
            p,
            `Plan ${plan.letter}: ${e.name} → ${newEx.name} (${describeRx(p)})`,
            newEx
          );
        }
      } else if (s.kind === 'plan_add' && !entry) {
        const base: Prescription = {
          sets: 2,
          rep_min: 8,
          rep_max: 12,
          weight_kg: clampSteps(exerciseSteps(e), 0),
        };
        const p = mergedRx(base, s, e);
        made = mk(p, `Plan ${plan.letter}: add ${e.name} ${describeRx(p)}`);
      }
    }

    if (made) out.push(made);
    else dropped++;
  }

  return {
    summary: raw.summary.trim().slice(0, 400),
    suggestions: out,
    dropped,
  };
}

export function applyCoachToPlan(s: CoachSuggestion, plans: Plan[]): Plan {
  if (!s.plan_id) throw new Error('no plan on this suggestion');
  const orig = plans.find((p) => p.id === s.plan_id);
  if (!orig) throw new Error('that plan no longer exists');
  const plan: Plan = {
    ...orig,
    exercises: orig.exercises.map((pe) => ({
      ...pe,
      prescription: { ...pe.prescription },
    })),
  };
  const pos = plan.exercises.findIndex((pe) => pe.exercise_id === s.exercise_id);

  if (s.kind === 'plan_update') {
    if (pos === -1) throw new Error('that exercise is no longer in the plan');
    if (!s.prescription) throw new Error('missing numbers');
    plan.exercises[pos].prescription = s.prescription;
  } else if (s.kind === 'plan_remove') {
    if (pos === -1) throw new Error('that exercise is no longer in the plan');
    if (plan.exercises.length <= 1) throw new Error('a plan needs at least one exercise');
    plan.exercises.splice(pos, 1);
  } else if (s.kind === 'plan_swap') {
    if (pos === -1) throw new Error('that exercise is no longer in the plan');
    if (!s.new_exercise_id) throw new Error('missing the new exercise');
    if (plan.exercises.some((pe) => pe.exercise_id === s.new_exercise_id)) {
      throw new Error('the new exercise is already in that plan');
    }
    if (!s.prescription) throw new Error('missing numbers');
    plan.exercises[pos].exercise_id = s.new_exercise_id;
    plan.exercises[pos].prescription = s.prescription;
  } else if (s.kind === 'plan_add') {
    if (pos !== -1) throw new Error('that exercise is already in the plan');
    if (!s.prescription) throw new Error('missing numbers');
    plan.exercises.push({
      exercise_id: s.exercise_id,
      prescription: s.prescription,
      rest_seconds: 90,
    });
  } else {
    throw new Error('not a plan change');
  }
  return plan;
}

export function cleanCoachProfile(p: CoachProfile): CoachProfile {
  return {
    ...p,
    age: p.age !== undefined && p.age >= 12 && p.age <= 100 ? p.age : undefined,
    days_per_week:
      p.days_per_week !== undefined
        ? Math.min(7, Math.max(1, Math.round(p.days_per_week)))
        : undefined,
    session_minutes:
      p.session_minutes !== undefined
        ? Math.min(240, Math.max(10, Math.round(p.session_minutes)))
        : undefined,
    limits: p.limits.trim().slice(0, 300),
  };
}
