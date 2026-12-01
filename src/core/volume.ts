import { dayNumber, fromDayNumber, weekStart } from './dates';
import { muscleShares, setLogVolume } from './engine';
import { canonical } from './optimize';
import type { Exercise, MuscleSets, SessionResult, WeekVolume } from './types';

export function weeklySets(
  sessions: SessionResult[],
  exercises: Exercise[],
  today: string,
  weeks: number
): WeekVolume[] {
  const t = dayNumber(today);
  if (t === null) return [];
  const thisWeek = weekStart(t);
  const sharesMap = new Map<string, ReturnType<typeof muscleShares>>();
  for (const e of exercises) {
    sharesMap.set(e.id, muscleShares(e));
  }

  const buckets: Map<string, number>[] = Array.from({ length: weeks }, () => new Map());
  for (const s of sessions) {
    const d = dayNumber(s.date);
    if (d === null || d > t) continue;
    const back = Math.floor((thisWeek - weekStart(d)) / 7);
    if (back < 0 || back >= buckets.length) continue;
    const ms = sharesMap.get(s.exercise_id);
    if (!ms) continue;
    const n = s.sets.reduce((acc, x) => acc + setLogVolume(x), 0);
    for (const m of ms) {
      const name = canonical(m.muscle) ?? m.muscle;
      buckets[back].set(name, (buckets[back].get(name) ?? 0) + n * m.share);
    }
  }

  return buckets.map((b, i) => {
    const muscles: MuscleSets[] = Array.from(b.entries())
      .map(([muscle, sets]) => ({ muscle, sets }))
      .sort((a, b2) => (b2.sets !== a.sets ? b2.sets - a.sets : a.muscle.localeCompare(b2.muscle)));
    return {
      week_start: fromDayNumber(thisWeek - 7 * i),
      muscles,
    };
  });
}
