import {
  applyCalibrationToPlans,
  buildPctTable,
  calibrate,
  defaultPrescription,
  effectiveCalibration,
  oneRmFromTopSet,
  testPlan,
} from './calibration';
import {
  applyCoachToPlan,
  buildCoachPrompt,
  cleanCoachProfile,
  COACH_SCHEMA,
  COACH_SYSTEM,
  describeRx,
  LOG_KEEP,
  parseCoachReply,
  validateCoachReply,
} from './coach';
import { isValidDate } from './dates';
import {
  clampSteps,
  defaultParams,
  e1rm,
  exerciseSteps,
  nextPrescription,
  setAdvice as computeSetAdvice,
  validateExercise,
} from './engine';
import { myoAdvice as computeMyoAdvice, toMyo, toStraight } from './myo';
import { classifyNote, decideNoted } from './notes';
import { applyVolumeOptimization, optimizeVolumeWith, plannedVolume } from './optimize';
import { computeOutlook, countsAs } from './schedule';
import { DEFAULT_SCHEDULE, SEED_EXERCISES, SEED_VERSION, STARTER_PLANS } from './seed';
import type {
  AiProvider,
  AiSettings,
  AiTestResult,
  AppliedChange,
  BodyWeight,
  CalibrationInfo,
  CalibrationResult,
  CoachLogEntry,
  CoachProfile,
  CoachReply,
  CoachRequest,
  CoachSuggestion,
  DecisionEntry,
  DecisionKind,
  E1rmPoint,
  Exercise,
  LogInput,
  LogOutcome,
  MyoAdvice,
  OneRmSource,
  Outlook,
  Plan,
  PlannedVolume,
  Prescription,
  QueueItem,
  Schedule,
  SessionResult,
  SetAdvice,
  SetLog,
  TestPlan,
  Totals,
  VolumeOptimization,
  WeekVolume,
  Workout,
} from './types';
import { weeklySets } from './volume';

const STORAGE_KEY = 'liftbuddy_db_v1';

interface DbState {
  seedVersion: string;
  exercises: Exercise[];
  plans: Plan[];
  schedule: Schedule;
  sessions: SessionResult[];
  workouts: Workout[];
  bodyweights: BodyWeight[];
  meta: Record<string, string>;
}

const AI_META: Record<
  AiProvider,
  { name: string; defaultModel: string; defaultBase: string; needsKey: boolean }
> = {
  gemini: {
    name: 'Gemini',
    defaultModel: 'gemini-4-hydrogen',
    defaultBase: 'https://generativelanguage.googleapis.com/v1beta',
    needsKey: true,
  },
  claude: {
    name: 'Claude',
    defaultModel: 'claude-sonnet-5-5',
    defaultBase: 'https://api.anthropic.com',
    needsKey: true,
  },
  openai: {
    name: 'ChatGPT',
    defaultModel: 'gpt-6.2-sol',
    defaultBase: 'https://api.openai.com/v1',
    needsKey: true,
  },
  compatible: {
    name: 'your AI server',
    defaultModel: '',
    defaultBase: '',
    needsKey: false,
  },
};

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 8)}`;
}

function checkPrescription(p: Prescription) {
  if (p.sets === 0 || p.sets > 20 || p.rep_min === 0 || p.rep_min > p.rep_max || p.rep_max > 100) {
    throw new Error('sets 1–20 and reps min ≤ max');
  }
  if (p.sets_max !== undefined && (p.sets_max < p.sets || p.sets_max > 20)) {
    throw new Error('max sets must be between the minimum and 20');
  }
  if (!(p.weight_kg >= 0 && p.weight_kg <= 1000)) {
    throw new Error('weight must be 0–1000 kg');
  }
  if (p.myo) {
    if (p.myo.mini_reps < 1 || p.myo.mini_reps > 10 || p.myo.mini_max < 1 || p.myo.mini_max > 8 || p.sets > 5) {
      throw new Error('myo-reps: 1–10 reps per mini-set, 1–8 mini-sets, at most 5 clusters');
    }
  }
}

export class LiftBuddyStore {
  private state: DbState;

  constructor() {
    this.state = this.load();
  }

  private load(): DbState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DbState;
        if (parsed && Array.isArray(parsed.exercises) && Array.isArray(parsed.plans)) {
          const meta = parsed.meta ?? {};
          if (meta['ai_model:gemini'] === 'gemini-3.8-flash') {
            meta['ai_model:gemini'] = AI_META.gemini.defaultModel;
          }
          return {
            seedVersion: parsed.seedVersion ?? SEED_VERSION,
            exercises: parsed.exercises,
            plans: parsed.plans,
            schedule: parsed.schedule ?? clone(DEFAULT_SCHEDULE),
            sessions: parsed.sessions ?? [],
            workouts: parsed.workouts ?? [],
            bodyweights: parsed.bodyweights ?? [],
            meta,
          };
        }
      }
    } catch {
      // fall through to fresh seed
    }
    const fresh: DbState = {
      seedVersion: SEED_VERSION,
      exercises: clone(SEED_EXERCISES),
      plans: clone(STARTER_PLANS),
      schedule: clone(DEFAULT_SCHEDULE),
      sessions: [],
      workouts: [],
      bodyweights: [],
      meta: {},
    };
    this.save(fresh);
    return fresh;
  }

  private save(next: DbState = this.state) {
    this.state = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore quota errors
    }
  }

  // ----- library -----

  exercises(): Exercise[] {
    return [...this.state.exercises].sort((a, b) => a.name.localeCompare(b.name));
  }

  exercise(id: string): Exercise | undefined {
    return this.state.exercises.find((e) => e.id === id);
  }

  saveExercise(exercise: Exercise): Exercise {
    const e: Exercise = {
      ...clone(exercise),
      name: exercise.name.trim(),
      video_url: exercise.video_url?.trim() || undefined,
      tags: exercise.tags.map((t) => t.trim()).filter(Boolean),
      instructions: exercise.instructions.map((t) => t.trim()).filter(Boolean),
      mistakes: exercise.mistakes.map((t) => t.trim()).filter(Boolean),
    };
    const err = validateExercise(e);
    if (err) throw new Error(err);
    if (!e.id) e.id = newId('ex');
    const idx = this.state.exercises.findIndex((x) => x.id === e.id);
    if (idx >= 0) this.state.exercises[idx] = e;
    else this.state.exercises.push(e);
    this.save();
    return clone(e);
  }

  // ----- myo-reps -----

  myoPrescription(exerciseId: string, prescription: Prescription, on: boolean): Prescription {
    const e = this.exercise(exerciseId);
    if (!e) throw new Error('exercise not found');
    if (on) {
      const out = toMyo(prescription, e);
      if (!out) {
        throw new Error(`Myo-reps are for isolation exercises; ${e.name} is a compound lift.`);
      }
      return out;
    }
    return toStraight(prescription, e);
  }

  setPlanMyo(planId: string, index: number, on: boolean): Plan {
    const plan = this.state.plans.find((p) => p.id === planId);
    if (!plan) throw new Error('plan not found');
    const pe = plan.exercises[index];
    if (!pe) throw new Error('exercise in plan not found');
    const e = this.exercise(pe.exercise_id);
    if (!e) throw new Error('exercise not found');
    pe.prescription = this.myoPrescription(e.id, pe.prescription, on);
    if (on) {
      pe.rest_seconds = Math.max(90, pe.rest_seconds ?? 90);
    }
    this.save();
    return clone(plan);
  }

  myoAdvice(prescription: Prescription, set?: SetLog): MyoAdvice {
    return computeMyoAdvice(prescription, set);
  }

  // ----- calibration -----

  private resolveOneRm(src: OneRmSource, oneRmKg: number): number {
    if (src.kind === 'tested') {
      if (!(oneRmKg > 0 && oneRmKg <= 1000)) throw new Error('1RM must be 0–1000 kg');
      return oneRmKg;
    }
    return oneRmFromTopSet(src.weight_kg, src.reps, src.rir);
  }

  calibrationTestPlan(exerciseId: string, src: OneRmSource, oneRmKg: number): TestPlan {
    const e = this.exercise(exerciseId);
    if (!e) throw new Error('exercise not found');
    const one = this.resolveOneRm(src, oneRmKg);
    return testPlan(e, one);
  }

  calibrateExercise(
    exerciseId: string,
    src: OneRmSource,
    oneRmKg: number,
    repsAt80: number,
    date: string,
    save: boolean,
    updatePlans: boolean
  ): CalibrationResult {
    if (!isValidDate(date)) throw new Error('date must be YYYY-MM-DD');
    const e = this.exercise(exerciseId);
    if (!e) throw new Error('exercise not found');
    const one = this.resolveOneRm(src, oneRmKg);
    const r = calibrate(e, one, src, repsAt80, date);
    let updated = 0;
    if (save) {
      e.calibration = r.calibration;
      if (updatePlans) {
        const before = clone(this.state.plans);
        const after = applyCalibrationToPlans(before, e);
        for (let i = 0; i < before.length; i++) {
          const b = before[i];
          const a = after[i];
          for (let j = 0; j < b.exercises.length; j++) {
            if (JSON.stringify(b.exercises[j]) !== JSON.stringify(a.exercises[j])) {
              updated++;
            }
          }
        }
        this.state.plans = after;
      }
      this.save();
    }
    return {
      ...r,
      plans_updated: updated,
    };
  }

  exerciseCalibration(exerciseId: string): CalibrationInfo | null {
    const lib = this.exercises();
    const e = lib.find((x) => x.id === exerciseId);
    if (!e) throw new Error('exercise not found');
    const eff = effectiveCalibration(e, lib);
    if (!eff) return null;
    return {
      calibration: eff.calibration,
      from_exercise: eff.fromExercise,
      own: e.calibration !== undefined,
      table: buildPctTable(eff.calibration, e),
    };
  }

  clearCalibration(exerciseId: string) {
    const e = this.exercise(exerciseId);
    if (!e) throw new Error('exercise not found');
    e.calibration = undefined;
    this.save();
  }

  defaultPrescription(exerciseId: string, sets: number): Prescription {
    const lib = this.exercises();
    const e = lib.find((x) => x.id === exerciseId);
    if (!e) throw new Error('exercise not found');
    return defaultPrescription(e, lib, Math.min(10, Math.max(1, sets)));
  }

  // ----- plans & schedule -----

  plans(): Plan[] {
    return [...this.state.plans].sort((a, b) => a.letter.localeCompare(b.letter));
  }

  savePlan(plan: Plan): Plan {
    const p: Plan = clone(plan);
    if (!p.letter.trim() || [...p.letter.trim()].length > 2) {
      throw new Error('letter must be 1–2 characters');
    }
    p.letter = p.letter.trim();
    p.name = p.name.trim();
    for (const pe of p.exercises) {
      checkPrescription(pe.prescription);
      if (!this.exercise(pe.exercise_id)) {
        throw new Error(`exercise ${pe.exercise_id} not found`);
      }
    }
    if (!p.id) p.id = newId('plan');
    p.alternative_for = p.alternative_for || undefined;
    if (p.alternative_for) {
      if (p.alternative_for === p.id) throw new Error("a plan can't be an alternative for itself");
      const target = this.state.plans.find((x) => x.id === p.alternative_for);
      if (!target) throw new Error('main plan not found');
      if (target.alternative_for) throw new Error('pick a regular plan, not another alternative');
      if (this.state.plans.some((x) => x.alternative_for === p.id)) {
        throw new Error('other plans are alternatives for this one');
      }
    }
    const idx = this.state.plans.findIndex((x) => x.id === p.id);
    if (idx >= 0) this.state.plans[idx] = p;
    else this.state.plans.push(p);

    const sc = this.state.schedule;
    if (p.alternative_for) {
      sc.rotation = sc.rotation.filter((id) => id !== p.id);
    } else if (!sc.rotation.includes(p.id)) {
      sc.rotation.push(p.id);
    }
    this.save();
    return clone(p);
  }

  deletePlan(id: string) {
    this.state.plans = this.state.plans.filter((p) => p.id !== id);
    this.state.schedule.rotation = this.state.schedule.rotation.filter((x) => x !== id);
    this.save();
  }

  schedule(): Schedule {
    return clone(this.state.schedule);
  }

  setSchedule(schedule: Schedule) {
    if (schedule.per_week <= 0 || schedule.per_week > 14) {
      throw new Error('workouts per week must be 1–14');
    }
    if (schedule.rotation.length > 30) {
      throw new Error('rotation is too long (30 max)');
    }
    for (const id of schedule.rotation) {
      const p = this.state.plans.find((x) => x.id === id);
      if (!p) throw new Error(`plan ${id} not found`);
      if (p.alternative_for) {
        throw new Error("alternatives fill their main plan's spot; add the main plan instead");
      }
    }
    this.state.schedule = clone(schedule);
    this.save();
  }

  outlook(today: string): Outlook {
    if (!isValidDate(today)) throw new Error('date must be YYYY-MM-DD');
    return computeOutlook(this.state.schedule, this.plans(), this.state.workouts, today);
  }

  private recordWorkout(planId: string, date: string, skipped: boolean): Workout {
    if (!isValidDate(date)) throw new Error('date must be YYYY-MM-DD');
    const plan = this.state.plans.find((p) => p.id === planId);
    if (!plan) throw new Error('plan not found');
    const w: Workout = {
      id: newId('w'),
      date,
      plan_id: planId,
      counts_as: countsAs(plan),
      skipped,
    };
    this.state.workouts.push(w);
    this.save();
    return clone(w);
  }

  finishWorkout(planId: string, date: string): Workout {
    return this.recordWorkout(planId, date, false);
  }

  skipPlan(planId: string, date: string): Workout {
    return this.recordWorkout(planId, date, true);
  }

  deleteWorkout(id: string) {
    this.state.workouts = this.state.workouts.filter((w) => w.id !== id);
    this.save();
  }

  // ----- bodyweight -----

  logBodyweight(date: string, kg: number) {
    if (!isValidDate(date)) throw new Error('date must be YYYY-MM-DD');
    if (!(kg >= 20 && kg <= 400)) throw new Error('bodyweight must be 20–400 kg');
    const idx = this.state.bodyweights.findIndex((b) => b.date === date);
    if (idx >= 0) this.state.bodyweights[idx].kg = kg;
    else this.state.bodyweights.push({ date, kg });
    this.state.bodyweights.sort((a, b) => a.date.localeCompare(b.date));
    this.save();
  }

  deleteBodyweight(date: string) {
    this.state.bodyweights = this.state.bodyweights.filter((b) => b.date !== date);
    this.save();
  }

  bodyweights(limit: number): BodyWeight[] {
    const all = [...this.state.bodyweights].sort((a, b) => a.date.localeCompare(b.date));
    return all.slice(Math.max(0, all.length - limit));
  }

  // ----- training -----

  private historyFor(exerciseId: string): SessionResult[] {
    return this.state.sessions.filter((s) => s.exercise_id === exerciseId);
  }

  todayQueue(planId: string): QueueItem[] {
    const plan = this.state.plans.find((p) => p.id === planId);
    if (!plan) throw new Error('plan not found');
    const params = defaultParams();
    const out: QueueItem[] = [];
    for (const pe of plan.exercises) {
      const ex = this.exercise(pe.exercise_id);
      if (!ex) continue;
      const hist = this.historyFor(ex.id);
      const last = hist[hist.length - 1];
      const overrideRaw = this.state.meta[`next_rx:${ex.id}`];
      if (overrideRaw) {
        try {
          const parsed = JSON.parse(overrideRaw);
          if (parsed?.rx) {
            out.push({
              target: parsed.rx,
              last: last ? { date: last.date, sets: clone(last.sets) } : undefined,
              reason: `Coach: ${parsed.reason || 'your applied tune-up'}`,
              rest_seconds: pe.rest_seconds,
              exercise: clone(ex),
            });
            continue;
          }
        } catch {
          // ignore malformed override
        }
      }
      const { rec } = decideNoted(hist, { steps: exerciseSteps(ex), focus: ex.focus }, params);
      if (rec && last) {
        const next = nextPrescription(
          rec,
          last.prescription,
          last.accepted,
          { steps: exerciseSteps(ex), focus: ex.focus },
          params
        );
        const chip = last.accepted ?? rec.decision.kind;
        const reason =
          last.accepted && last.accepted !== rec.decision.kind ? 'Your call last time.' : rec.reason;
        out.push({
          target: { ...pe.prescription, weight_kg: next.weight_kg },
          last: { date: last.date, sets: clone(last.sets) },
          chip,
          reason,
          rest_seconds: pe.rest_seconds,
          exercise: clone(ex),
        });
      } else {
        out.push({
          target: {
            ...pe.prescription,
            weight_kg: clampSteps(exerciseSteps(ex), pe.prescription.weight_kg),
          },
          rest_seconds: pe.rest_seconds,
          exercise: clone(ex),
        });
      }
    }
    return out;
  }

  logSession(input: LogInput): LogOutcome {
    if (!isValidDate(input.date)) throw new Error('date must be YYYY-MM-DD');
    checkPrescription(input.prescription);
    if (input.sets.length === 0 || input.sets.length > 20) {
      throw new Error('log between 1 and 20 sets');
    }
    const ex = this.exercise(input.exercise_id);
    if (!ex) throw new Error('exercise not found');
    const note = input.note?.trim() ? input.note.trim() : undefined;
    const session: SessionResult = {
      id: newId('s'),
      exercise_id: ex.id,
      date: input.date,
      prescription: clone(input.prescription),
      sets: clone(input.sets),
      note,
      flags: note ? classifyNote(note) : undefined,
    };
    this.state.sessions.push(session);
    delete this.state.meta[`next_rx:${ex.id}`];
    this.save();

    const hist = this.historyFor(ex.id);
    const { rec, flags } = decideNoted(
      hist,
      { steps: exerciseSteps(ex), focus: ex.focus },
      defaultParams()
    );
    const needs_choice = Boolean(
      rec && (rec.decision.kind === 'retry' || rec.decision.kind === 'deload')
    );
    return {
      session_id: session.id,
      recommendation: rec ?? undefined,
      flags,
      needs_choice,
    };
  }

  setAdvice(exerciseId: string, prescription: Prescription, sets: SetLog[]): SetAdvice {
    const ex = this.exercise(exerciseId);
    if (!ex) throw new Error('exercise not found');
    return computeSetAdvice(prescription, ex.focus, defaultParams(), sets);
  }

  recordChoice(sessionId: string, choice: DecisionKind) {
    const s = this.state.sessions.find((x) => x.id === sessionId);
    if (!s) throw new Error('session not found');
    s.accepted = choice;
    this.save();
  }

  // ----- stats & volume -----

  e1rmSeries(exerciseId: string, limit: number): E1rmPoint[] {
    const hist = this.historyFor(exerciseId);
    const slice = hist.slice(Math.max(0, hist.length - limit));
    return slice.map((s, i) => ({
      index: i,
      e1rm_kg: s.sets.reduce((m, x) => Math.max(m, e1rm(x.weight_kg, x.reps)), 0),
    }));
  }

  private replayAll(): Array<{
    exercise_name: string;
    date: string;
    kind: DecisionKind;
    reason: string;
    from_kg: number;
    to_kg: number;
  }> {
    const params = defaultParams();
    const out: Array<{
      exercise_name: string;
      date: string;
      kind: DecisionKind;
      reason: string;
      from_kg: number;
      to_kg: number;
    }> = [];
    for (const ex of this.exercises()) {
      const hist = this.historyFor(ex.id);
      const prof = { steps: exerciseSteps(ex), focus: ex.focus };
      for (let i = 0; i < hist.length; i++) {
        const { rec } = decideNoted(hist.slice(0, i + 1), prof, params);
        if (!rec) continue;
        const s = hist[i];
        const next = nextPrescription(rec, s.prescription, s.accepted, prof, params);
        const kind = s.accepted ?? rec.decision.kind;
        out.push({
          exercise_name: ex.name,
          date: s.date,
          kind,
          reason:
            s.accepted && s.accepted !== rec.decision.kind
              ? 'Your call on the suggestion sheet.'
              : rec.reason,
          from_kg: s.prescription.weight_kg,
          to_kg: next.weight_kg,
        });
      }
    }
    return out;
  }

  recentDecisions(limit: number): DecisionEntry[] {
    return this.replayAll()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
  }

  totals(): Totals {
    const all = this.replayAll();
    return {
      sessions: this.state.sessions.length,
      increases: all.filter((r) => r.kind === 'increase').length,
      deloads: all.filter((r) => r.kind === 'deload').length,
    };
  }

  weeklySets(today: string, weeks: number): WeekVolume[] {
    if (!isValidDate(today)) throw new Error('date must be YYYY-MM-DD');
    return weeklySets(
      this.state.sessions,
      this.exercises(),
      today,
      Math.min(52, Math.max(1, weeks))
    );
  }

  plannedVolume(): PlannedVolume[] {
    return plannedVolume(this.plans(), this.exercises(), this.state.schedule);
  }

  optimizeVolume(declined: string[]): VolumeOptimization {
    return optimizeVolumeWith(this.plans(), this.exercises(), this.state.schedule, declined);
  }

  applyVolumeOptimization(declined: string[]): Plan[] {
    const before = this.plans();
    const after = applyVolumeOptimization(before, this.exercises(), this.state.schedule, declined);
    for (let i = 0; i < before.length; i++) {
      if (JSON.stringify(before[i]) !== JSON.stringify(after[i])) {
        for (const pe of after[i].exercises) {
          checkPrescription(pe.prescription);
        }
        const idx = this.state.plans.findIndex((p) => p.id === after[i].id);
        if (idx >= 0) this.state.plans[idx] = after[i];
      }
    }
    this.save();
    return after;
  }

  // ----- AI coach -----

  private activeProvider(): AiProvider {
    const id = this.state.meta['ai_provider'] as AiProvider | undefined;
    return id && id in AI_META ? id : 'gemini';
  }

  private aiConfig(p: AiProvider): { key: string; model: string; base: string } {
    const meta = AI_META[p];
    const key = this.state.meta[`ai_key:${p}`] ?? '';
    const model = this.state.meta[`ai_model:${p}`] ?? meta.defaultModel;
    const base =
      p === 'compatible'
        ? this.state.meta['ai_base:compatible'] ?? ''
        : meta.defaultBase;
    return { key, model, base };
  }

  aiSettings(): AiSettings {
    return this.aiSettingsFor(this.activeProvider());
  }

  aiSettingsFor(p: AiProvider): AiSettings {
    const meta = AI_META[p];
    const { key, model, base } = this.aiConfig(p);
    const tail = key.slice(-4);
    const ready = meta.needsKey ? key.length > 0 : base.length > 0 && model.length > 0;
    return {
      provider: p,
      provider_name: meta.name,
      has_key: key.length > 0,
      key_hint: key ? `…${tail}` : '',
      model,
      default_model: meta.defaultModel,
      base_url: p === 'compatible' ? base : '',
      ready,
    };
  }

  setAi(provider: AiProvider, apiKey: string | null, model: string, baseUrl: string | null): AiSettings {
    if (apiKey !== null) {
      const k = apiKey.trim();
      if (!k) {
        delete this.state.meta[`ai_key:${provider}`];
      } else if (k.length < 8 || k.length > 300 || /\s/.test(k)) {
        throw new Error("That doesn't look like an API key.");
      } else {
        this.state.meta[`ai_key:${provider}`] = k;
      }
    }
    const m = model.trim();
    if (!m) {
      delete this.state.meta[`ai_model:${provider}`];
    } else if (m.length > 120 || !/^[a-zA-Z0-9._:/@-]+$/.test(m)) {
      throw new Error(
        "That doesn't look like a model name (e.g. gemini-4-hydrogen, llama3.1:8b)."
      );
    } else {
      this.state.meta[`ai_model:${provider}`] = m;
    }
    if (provider === 'compatible' && baseUrl !== null) {
      const b = baseUrl.trim().replace(/\/+$/, '');
      if (!b) {
        delete this.state.meta['ai_base:compatible'];
      } else if (!(b.startsWith('https://') || b.startsWith('http://')) || b.length > 300 || /\s/.test(b)) {
        throw new Error(
          'The server address should start with https:// (or http:// on your home network).'
        );
      } else {
        this.state.meta['ai_base:compatible'] = b;
      }
    }
    this.state.meta['ai_provider'] = provider;
    this.save();
    return this.aiSettingsFor(provider);
  }

  async testAiConnection(opts: {
    provider: AiProvider;
    key?: string | null;
    model?: string;
    baseUrl?: string | null;
  }): Promise<AiTestResult> {
    const provider = opts.provider;
    const meta = AI_META[provider];
    const stored = this.aiConfig(provider);
    const key = opts.key && opts.key.trim().length > 0 ? opts.key.trim() : stored.key;
    const model = (opts.model ?? '').trim() || stored.model || meta.defaultModel;
    const base =
      provider === 'compatible'
        ? (opts.baseUrl !== undefined && opts.baseUrl !== null ? opts.baseUrl.trim() : stored.base).replace(/\/+$/, '')
        : meta.defaultBase;

    if (meta.needsKey && !key) {
      return {
        ok: false,
        provider,
        model,
        stage: 'config',
        message: `Paste a ${meta.name} API key first (or use a saved key).`,
      };
    }
    if (key && (key.length < 8 || key.length > 300 || /\s/.test(key))) {
      return {
        ok: false,
        provider,
        model,
        stage: 'config',
        message: "That doesn't look like a valid API key (check for spaces or a partial copy).",
      };
    }
    if (!model || model.length > 120 || !/^[a-zA-Z0-9._:/@-]+$/.test(model)) {
      return {
        ok: false,
        provider,
        model,
        stage: 'config',
        message: `Enter a valid model name (for ${meta.name}, e.g. ${meta.defaultModel || 'llama3.1:8b'}).`,
      };
    }
    if (!base || (!(base.startsWith('https://') || base.startsWith('http://')))) {
      return {
        ok: false,
        provider,
        model,
        stage: 'config',
        message: 'Server address must start with https:// or http://.',
      };
    }

    try {
      const resp = await fetch('/api/coach/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ provider, base, key, model }),
      });
      const data = (await resp.json()) as AiTestResult;
      if (!data || typeof data.ok !== 'boolean') {
        return {
          ok: false,
          provider,
          model,
          stage: 'network',
          status: resp.status,
          message: `Unexpected test response (${resp.status}).`,
        };
      }
      return data;
    } catch (err) {
      return {
        ok: false,
        provider,
        model,
        stage: 'network',
        message: 'Could not reach the app server to run the test.',
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  }

  coachProfile(): CoachProfile {
    const raw = this.state.meta['coach_profile'];
    if (raw) {
      try {
        return JSON.parse(raw) as CoachProfile;
      } catch {
        // ignore
      }
    }
    return {
      goal: 'muscle',
      experience: 'intermediate',
      limits: '',
      review_after_workout: true,
    };
  }

  setCoachProfile(profile: CoachProfile): CoachProfile {
    const cleaned = cleanCoachProfile(profile);
    this.state.meta['coach_profile'] = JSON.stringify(cleaned);
    this.save();
    return cleaned;
  }

  coachLog(): CoachLogEntry[] {
    const raw = this.state.meta['coach_log'];
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as CoachLogEntry[];
      return [...parsed].reverse();
    } catch {
      return [];
    }
  }

  private rawCoachLog(): CoachLogEntry[] {
    const raw = this.state.meta['coach_log'];
    if (!raw) return [];
    try {
      return JSON.parse(raw) as CoachLogEntry[];
    } catch {
      return [];
    }
  }

  async askCoach(request: CoachRequest): Promise<CoachReply> {
    if (!isValidDate(request.date)) throw new Error('date must be YYYY-MM-DD');
    const provider = this.activeProvider();
    const meta = AI_META[provider];
    const { key, model, base } = this.aiConfig(provider);
    if (meta.needsKey && !key) {
      throw new Error(`Add your ${meta.name} API key in Settings first.`);
    }
    if (!base || !model) {
      throw new Error("Add your AI server's address and model in Settings first.");
    }

    const library = this.exercises();
    const plans = this.plans();
    const idSet = new Set<string>();
    for (const p of plans) for (const pe of p.exercises) idSet.add(pe.exercise_id);
    if (request.workout) for (const i of request.workout.items) idSet.add(i.exercise_id);
    const history = Array.from(idSet)
      .sort()
      .map((id) => ({ id, sessions: this.historyFor(id) }));

    const weekVol = this.weeklySets(request.date, 1);
    const weeklySetsList = weekVol[weekVol.length - 1]?.muscles ?? [];
    const plannedSetsList = this.plannedVolume().map((v) => ({ muscle: v.muscle, sets: v.sets }));

    const appNext: Array<{ id: string; rx: string; call: string; why: string }> = [];
    for (const p of plans) {
      for (const q of this.todayQueue(p.id)) {
        if (appNext.some((a) => a.id === q.exercise.id)) continue;
        appNext.push({
          id: q.exercise.id,
          rx: describeRx(q.target),
          call: q.chip ?? 'new',
          why: q.reason ?? '',
        });
      }
    }

    const prompt = buildCoachPrompt({
      mode: request.mode,
      today: request.date,
      question: request.question,
      library,
      plans,
      history,
      weeklySets: weeklySetsList,
      plannedSets: plannedSetsList,
      workout: request.workout,
      profile: this.coachProfile(),
      appNext,
      log: this.rawCoachLog(),
    });

    const resp = await fetch('/api/coach/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        provider,
        base,
        key,
        model,
        system: COACH_SYSTEM,
        user: prompt,
        schema: COACH_SCHEMA,
      }),
    });
    const data = await resp.json();
    if (!resp.ok || data.error) {
      throw new Error(data.error || `Request failed (${resp.status})`);
    }
    const raw = parseCoachReply(data.text);
    const validated = validateCoachReply(raw, library, plans, request.workout);

    const log = this.rawCoachLog();
    const stamp = Date.now();
    validated.suggestions.forEach((sug, idx) => {
      sug.id = `${stamp}-${idx}`;
      log.push({
        id: sug.id,
        date: request.date,
        mode: request.mode,
        label: sug.label,
        reason: sug.reason,
        applied: false,
      });
    });
    const keep = Math.max(0, log.length - LOG_KEEP);
    this.state.meta['coach_log'] = JSON.stringify(log.slice(keep));
    this.save();
    return validated;
  }

  applySuggestion(s: CoachSuggestion): AppliedChange {
    if (!this.exercise(s.exercise_id)) throw new Error('exercise not found');
    const log = this.rawCoachLog();
    const entry = log.find((e) => s.id && e.id === s.id);
    if (entry) {
      entry.applied = true;
      this.state.meta['coach_log'] = JSON.stringify(log);
    }

    if (s.kind === 'today') {
      if (!s.prescription) throw new Error('missing numbers');
      checkPrescription(s.prescription);
      this.save();
      return {
        message: `${s.exercise_name}: ${describeRx(s.prescription)}`,
        prescription: s.prescription,
      };
    }
    if (s.kind === 'next_session') {
      if (!s.prescription) throw new Error('missing numbers');
      checkPrescription(s.prescription);
      this.state.meta[`next_rx:${s.exercise_id}`] = JSON.stringify({
        rx: s.prescription,
        reason: s.reason,
      });
      this.save();
      return {
        message: `Next ${s.exercise_name}: ${describeRx(s.prescription)}`,
        prescription: s.prescription,
      };
    }

    if (s.new_exercise_id && !this.exercise(s.new_exercise_id)) {
      throw new Error('new exercise not found');
    }
    if (s.prescription) checkPrescription(s.prescription);
    const updatedPlan = applyCoachToPlan(s, this.plans());
    const saved = this.savePlan(updatedPlan);
    return {
      message: s.label,
      plan: saved,
    };
  }
}

export const store = new LiftBuddyStore();
