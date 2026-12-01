import { dayNumber, weekStart } from './dates';
import type { Outlook, Plan, Schedule, Workout } from './types';

export function countsAs(plan: Plan): string {
  return plan.alternative_for ?? plan.id;
}

export function computeOutlook(
  schedule: Schedule,
  plans: Plan[],
  workouts: Workout[],
  today: string
): Outlook {
  const rotation = schedule.rotation.filter((id) => plans.some((p) => p.id === id));

  const ordered = workouts
    .map((w, i) => ({ w, i, d: dayNumber(w.date) }))
    .filter((x): x is { w: Workout; i: number; d: number } => x.d !== null)
    .sort((a, b) => (a.d !== b.d ? a.d - b.d : a.i - b.i));

  let nextIndex: number | undefined;
  if (rotation.length > 0) {
    let lastSlot = -1;
    for (let i = ordered.length - 1; i >= 0; i--) {
      const pos = rotation.indexOf(ordered[i].w.counts_as);
      if (pos !== -1) {
        lastSlot = pos;
        break;
      }
    }
    nextIndex = lastSlot !== -1 ? (lastSlot + 1) % rotation.length : 0;
  }

  const next_plan_id = nextIndex !== undefined ? rotation[nextIndex] : undefined;
  const after: string[] = [];
  if (nextIndex !== undefined && rotation.length > 1) {
    for (let k = 1; k < rotation.length && after.length < 3; k++) {
      after.push(rotation[(nextIndex + k) % rotation.length]);
    }
  }

  const alternatives = next_plan_id
    ? plans.filter((p) => p.alternative_for === next_plan_id).map((p) => p.id)
    : [];

  const todayN = dayNumber(today);
  const done_today = ordered.filter((x) => x.d === todayN && !x.w.skipped).length;
  let week_done = 0;
  if (todayN !== null) {
    const ws = weekStart(todayN);
    week_done = ordered.filter((x) => x.d >= ws && x.d <= todayN && !x.w.skipped).length;
  }

  let skipped_today: Workout | undefined;
  for (let i = workouts.length - 1; i >= 0; i--) {
    if (workouts[i].skipped && workouts[i].date === today) {
      skipped_today = workouts[i];
      break;
    }
  }

  return {
    next_plan_id,
    alternatives,
    done_today,
    week_done,
    per_week: schedule.per_week,
    after,
    skipped_today,
  };
}
