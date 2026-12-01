import { decide, defaultParams, type EngineProfile } from './engine';
import type { NoteFlag, Params, Recommendation, SessionResult } from './types';

const PAIN = ['pain', 'hurt', 'injur', 'tweak', 'strain', 'pijn', 'sharp'];
const OFF_DAY = ['slept', 'sleep', 'tired', 'sick', 'hangover', 'stress', 'moe', 'ziek'];
const EQUIPMENT = ['grip', 'slip', 'machine', 'broken', 'different', 'busy', 'taken'];

export function classifyNote(note: string): NoteFlag[] {
  const n = note.toLowerCase();
  const has = (words: string[]) => words.some((w) => n.includes(w));
  const out: NoteFlag[] = [];
  if (has(PAIN)) out.push('pain');
  if (has(OFF_DAY)) out.push('off_day');
  if (has(EQUIPMENT)) out.push('equipment');
  return out;
}

export function adjustRecommendation(rec: Recommendation, flags: NoteFlag[]): Recommendation {
  if (flags.includes('pain')) {
    if (rec.decision.kind === 'increase') {
      return {
        decision: { kind: 'hold' },
        next: { ...rec.next, weight_kg: rec.decision.from_kg },
        reason: 'You noted pain, so no weight increase this time. Check in with it.',
      };
    }
  } else if (flags.includes('off_day')) {
    if (rec.decision.kind === 'deload') {
      return {
        decision: { kind: 'retry', shortfall: rec.decision.shortfall },
        next: { ...rec.next, weight_kg: rec.decision.from_kg },
        reason: 'Rough day noted — doesn’t count. Same weight next time.',
      };
    }
  }
  return rec;
}

export function decideNoted(
  history: SessionResult[],
  profile: EngineProfile,
  params: Params = defaultParams()
): { rec: Recommendation | null; flags: NoteFlag[] } {
  const last = history[history.length - 1];
  let flags: NoteFlag[] = [];
  if (last) {
    if (last.flags !== undefined) flags = [...last.flags];
    else if (last.note) flags = classifyNote(last.note);
  }
  const raw = decide(history, profile, params);
  return {
    rec: raw ? adjustRecommendation(raw, flags) : null,
    flags,
  };
}
