import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { todayISO } from '../core/dates';
import { clampExerciseKg, exerciseIncrement, fmtKg } from '../core/engine';
import { store } from '../core/store';
import type {
  AiProvider,
  AiSettings,
  AiTestResult,
  BodyWeight,
  CalibrationInfo,
  CalibrationResult,
  CoachLogEntry,
  CoachMode,
  CoachProfile,
  CoachReply,
  CoachSuggestion,
  CoachWorkout,
  CoachWorkoutItem,
  DecisionEntry,
  DecisionKind,
  E1rmPoint,
  Exercise,
  LogOutcome,
  MyoAdvice,
  OneRmSource,
  Outlook,
  Plan,
  Prescription,
  QueueItem,
  Schedule,
  SetAdvice,
  SetLog,
  TestPlan,
  Totals,
  VolumeOptimization,
  WeekVolume,
  PlannedVolume,
} from '../core/types';
import {
  applySkinCssVars,
  loadStoredMotion,
  loadStoredSkin,
  PALETTES,
  persistMotion,
  persistSkin,
  type Palette,
  type SkinId,
  voiceFor,
} from '../theme/skins';

export interface SetRow {
  weight: string;
  reps: string;
  done: boolean;
  minis: string[];
}

export interface Draft {
  item: QueueItem;
  targetKg: number;
  rows: SetRow[];
  note: string;
  advice?: SetAdvice;
  myoAdvice?: MyoAdvice;
}

export interface DoneExercise {
  item: QueueItem;
  sets: SetLog[];
  kind?: DecisionKind;
}

export interface ActiveWorkout {
  planId: string;
  planName: string;
  letter: string;
  total: number;
  finished: number;
  current: QueueItem;
  upNext: QueueItem[];
  targetKg: number;
  rows: SetRow[];
  note: string;
  restEndsAt?: number;
  loggedAny: boolean;
  advice?: SetAdvice;
  myoAdvice?: MyoAdvice;
  order: string[];
  done: DoneExercise[];
  drafts: Record<string, Draft>;
  expanded: boolean;
}

export interface PendingChoice {
  exerciseName: string;
  outcome: LogOutcome;
  sets: SetLog[];
}

export interface CoachUi {
  mode: CoachMode;
  loading: boolean;
  reply?: CoachReply;
  error?: string;
  applied: Set<string>;
}

export function moved<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return list;
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

function friendlyError(err: unknown): string {
  if (err instanceof Error) return err.message || 'Something went wrong';
  return String(err);
}

function rowsFor(item: QueueItem, kg: number): SetRow[] {
  return Array.from({ length: item.target.sets }, () => ({
    weight: fmtKg(kg),
    reps: '',
    done: false,
    minis: [],
  }));
}

function rowToLog(row: SetRow): SetLog | null {
  const reps = parseInt(row.reps.trim(), 10);
  const kg = parseFloat(row.weight.replace(',', '.').trim());
  if (!Number.isFinite(reps) || !Number.isFinite(kg)) return null;
  return {
    weight_kg: kg,
    reps,
    mini_reps: row.minis
      .map((m) => parseInt(m.trim(), 10))
      .filter((n) => Number.isFinite(n))
      .map((n) => Math.min(50, Math.max(0, n))),
  };
}

function reshapeRows(rows: SetRow[], kg: number, sets: number): SetRow[] {
  const ticked = rows.filter((r) => r.done);
  const open = rows.filter((r) => !r.done).map((r) => ({ ...r, weight: fmtKg(kg) }));
  const want = Math.max(sets, ticked.length);
  const needed = Math.max(0, want - ticked.length - open.length);
  const extra: SetRow[] = Array.from({ length: needed }, () => ({
    weight: fmtKg(kg),
    reps: '',
    done: false,
    minis: [],
  }));
  return [...ticked, ...[...open, ...extra].slice(0, want - ticked.length)];
}

interface LiftBuddyContextValue {
  skin: SkinId;
  palette: Palette;
  voice: ReturnType<typeof voiceFor>;
  isDrama: boolean;
  isTasca: boolean;
  isDark: boolean;
  paintsBackground: boolean;
  motionSetting: boolean;
  systemAllowsMotion: boolean;
  motion: boolean;
  setSkin: (skin: SkinId) => void;
  setMotionSetting: (on: boolean) => void;

  plans: Plan[];
  selectedPlanId: string | null;
  queue: QueueItem[];
  exercises: Exercise[];
  workout: ActiveWorkout | null;
  pendingChoice: PendingChoice | null;
  justFinished: number | null;
  totals: Totals;
  decisions: DecisionEntry[];
  statsExerciseId: string | null;
  e1rm: E1rmPoint[];
  outlook: Outlook | null;
  schedule: Schedule;
  bodyweights: BodyWeight[];
  weeklySets: WeekVolume[];
  plannedVolume: PlannedVolume[];
  optimization: VolumeOptimization | null;
  declined: Set<string>;
  optimizing: boolean;
  ai: AiSettings | null;
  coach: CoachUi | null;
  profile: CoachProfile | null;
  coachLog: CoachLogEntry[];
  reviewWorkout: CoachWorkout | null;
  message: string | null;
  clearMessage: () => void;
  notify: (msg: string) => void;

  refreshAll: () => void;
  selectPlan: (id: string) => void;
  skipNext: () => void;
  undoSkip: (workoutId: string) => void;
  saveSchedule: (rotation: string[], perWeek: number) => void;
  logBodyweight: (text: string) => void;
  deleteBodyweight: (date: string) => void;
  moveQueue: (from: number, to: number) => void;

  startWorkout: () => boolean;
  openExercise: (exerciseId: string) => void;
  updateRow: (index: number, row: SetRow) => void;
  toggleMyo: () => void;
  addMini: (index: number, reps: string) => void;
  updateMini: (index: number, mini: number, reps: string) => void;
  removeMini: (index: number) => void;
  toggleDone: (index: number) => void;
  addSet: () => void;
  adjustRest: (seconds: number) => void;
  stopRest: () => void;
  bumpTarget: (steps: number) => void;
  setNote: (note: string) => void;
  finishExercise: () => void;
  choose: (kind: DecisionKind) => void;
  endWorkout: () => void;
  dismissFinished: () => void;

  saveExercise: (e: Exercise) => Exercise | null;
  setMyoEverywhere: (exerciseId: string, on: boolean) => void;
  planCalibrationTest: (exerciseId: string, src: OneRmSource, oneRmKg: number) => TestPlan | null;
  calibrate: (
    exerciseId: string,
    src: OneRmSource,
    oneRmKg: number,
    repsAt80: number,
    save: boolean,
    updatePlans: boolean
  ) => CalibrationResult | null;
  loadCalibration: (exerciseId: string) => CalibrationInfo | null;
  forgetCalibration: (exerciseId: string) => void;
  convertTechnique: (exerciseId: string, p: Prescription, myo: boolean) => Prescription | null;
  startingPrescription: (exerciseId: string, sets: number) => Prescription | null;
  savePlan: (plan: Plan) => boolean;
  deletePlan: (id: string) => void;

  refreshPlannedVolume: () => void;
  startOptimize: () => void;
  toggleSuggestion: (id: string) => void;
  cancelOptimize: () => void;
  applyOptimize: () => void;
  selectStatsExercise: (id: string) => void;

  loadAiFor: (provider: AiProvider) => AiSettings;
  saveAi: (provider: AiProvider, key: string | null, model: string, baseUrl: string | null) => void;
  testAi: (opts: {
    provider: AiProvider;
    key?: string | null;
    model?: string;
    baseUrl?: string | null;
  }) => Promise<AiTestResult>;
  openCoach: (mode: CoachMode) => void;
  closeCoach: () => void;
  saveProfile: (p: CoachProfile) => void;
  askCoach: (question: string) => void;
  applySuggestion: (s: CoachSuggestion) => void;
}

const LiftBuddyContext = createContext<LiftBuddyContextValue | null>(null);

export const LiftBuddyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [skin, setSkinState] = useState<SkinId>(() => {
    const s = loadStoredSkin();
    applySkinCssVars(s);
    return s;
  });
  const [motionSetting, setMotionState] = useState<boolean>(() => loadStoredMotion());
  const [systemAllowsMotion, setSystemAllowsMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    applySkinCssVars(skin);
  }, [skin]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = () => setSystemAllowsMotion(!mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const setSkin = useCallback((next: SkinId) => {
    setSkinState(next);
    persistSkin(next);
    applySkinCssVars(next);
  }, []);

  const setMotionSetting = useCallback((on: boolean) => {
    setMotionState(on);
    persistMotion(on);
  }, []);

  const [plans, setPlans] = useState<Plan[]>(() => store.plans());
  const [exercises, setExercises] = useState<Exercise[]>(() => store.exercises());
  const [schedule, setSchedule] = useState<Schedule>(() => store.schedule());
  const [outlook, setOutlook] = useState<Outlook | null>(() => {
    try {
      return store.outlook(todayISO());
    } catch {
      return null;
    }
  });
  const [pickedByHand, setPickedByHand] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(() => {
    const allPlans = store.plans();
    let out: Outlook | null = null;
    try {
      out = store.outlook(todayISO());
    } catch {
      out = null;
    }
    return (
      out?.next_plan_id ??
      allPlans.find((p) => !p.alternative_for)?.id ??
      allPlans[0]?.id ??
      null
    );
  });
  const [queue, setQueue] = useState<QueueItem[]>(() => {
    const allPlans = store.plans();
    let out: Outlook | null = null;
    try {
      out = store.outlook(todayISO());
    } catch {
      out = null;
    }
    const initId =
      out?.next_plan_id ??
      allPlans.find((p) => !p.alternative_for)?.id ??
      allPlans[0]?.id ??
      null;
    if (!initId) return [];
    try {
      return store.todayQueue(initId);
    } catch {
      return [];
    }
  });

  const [workout, setWorkout] = useState<ActiveWorkout | null>(null);
  const [pendingChoice, setPendingChoice] = useState<PendingChoice | null>(null);
  const [justFinished, setJustFinished] = useState<number | null>(null);

  const [totals, setTotals] = useState<Totals>(() => store.totals());
  const [decisions, setDecisions] = useState<DecisionEntry[]>(() => store.recentDecisions(20));
  const [statsExerciseId, setStatsExerciseId] = useState<string | null>(() => {
    const decs = store.recentDecisions(20);
    const exs = store.exercises();
    const first = decs[0]?.exercise_name;
    return exs.find((e) => e.name === first)?.id ?? null;
  });
  const [e1rm, setE1rm] = useState<E1rmPoint[]>(() => {
    const decs = store.recentDecisions(20);
    const exs = store.exercises();
    const id = exs.find((e) => e.name === decs[0]?.exercise_name)?.id;
    return id ? store.e1rmSeries(id, 8) : [];
  });
  const [bodyweights, setBodyweights] = useState<BodyWeight[]>(() => store.bodyweights(90));
  const [weeklySets, setWeeklySets] = useState<WeekVolume[]>(() => store.weeklySets(todayISO(), 8));
  const [plannedVolume, setPlannedVolume] = useState<PlannedVolume[]>(() => store.plannedVolume());
  const [optimization, setOptimization] = useState<VolumeOptimization | null>(null);
  const [declined, setDeclined] = useState<Set<string>>(() => new Set());
  const [optimizing, setOptimizing] = useState(false);

  const [ai, setAi] = useState<AiSettings | null>(() => store.aiSettings());
  const [coach, setCoach] = useState<CoachUi | null>(null);
  const [profile, setProfile] = useState<CoachProfile | null>(() => store.coachProfile());
  const [coachLog, setCoachLog] = useState<CoachLogEntry[]>(() => store.coachLog());
  const [reviewWorkout, setReviewWorkout] = useState<CoachWorkout | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const notify = useCallback((msg: string) => setMessage(msg), []);
  const clearMessage = useCallback(() => setMessage(null), []);

  const loadQueueFor = useCallback((planId: string | null) => {
    if (!planId) {
      setQueue([]);
      return;
    }
    try {
      setQueue(store.todayQueue(planId));
    } catch (e) {
      setMessage(friendlyError(e));
      setQueue([]);
    }
  }, []);

  const loadOutlookAndMaybeSelect = useCallback(
    (forceFollow: boolean, curPlans?: Plan[], curSelected?: string | null) => {
      const pList = curPlans ?? store.plans();
      const sc = store.schedule();
      setSchedule(sc);
      let out: Outlook | null = null;
      try {
        out = store.outlook(todayISO());
        setOutlook(out);
      } catch (e) {
        setMessage(friendlyError(e));
      }
      const nextId = out?.next_plan_id;
      const shouldFollow =
        forceFollow || !pickedByHand || !pList.some((p) => p.id === (curSelected ?? selectedPlanId));
      if (shouldFollow) {
        const chosen =
          nextId ?? pList.find((p) => !p.alternative_for)?.id ?? pList[0]?.id ?? null;
        setSelectedPlanId(chosen);
        setPickedByHand(false);
        loadQueueFor(chosen);
        return chosen;
      }
      loadQueueFor(curSelected ?? selectedPlanId);
      return curSelected ?? selectedPlanId;
    },
    [loadQueueFor, pickedByHand, selectedPlanId]
  );

  const loadStats = useCallback(
    (overrideStatsId?: string | null) => {
      try {
        setTotals(store.totals());
        setBodyweights(store.bodyweights(90));
        setWeeklySets(store.weeklySets(todayISO(), 8));
        const decs = store.recentDecisions(20);
        setDecisions(decs);
        setPlannedVolume(store.plannedVolume());
        const exList = store.exercises();
        let targetId = overrideStatsId !== undefined ? overrideStatsId : statsExerciseId;
        if (!targetId) {
          const first = decs[0]?.exercise_name;
          targetId = exList.find((e) => e.name === first)?.id ?? null;
          setStatsExerciseId(targetId);
        }
        setE1rm(targetId ? store.e1rmSeries(targetId, 8) : []);
      } catch (e) {
        setMessage(friendlyError(e));
      }
    },
    [statsExerciseId]
  );

  const refreshAll = useCallback(() => {
    const pList = store.plans();
    setPlans(pList);
    setExercises(store.exercises());
    loadOutlookAndMaybeSelect(false, pList);
    loadStats();
  }, [loadOutlookAndMaybeSelect, loadStats]);

  const selectPlan = useCallback(
    (id: string) => {
      setSelectedPlanId(id);
      setPickedByHand(id !== outlook?.next_plan_id);
      loadQueueFor(id);
    },
    [loadQueueFor, outlook]
  );

  const skipNext = useCallback(() => {
    const next = outlook?.next_plan_id;
    if (!next) return;
    try {
      store.skipPlan(next, todayISO());
      setPickedByHand(false);
      const pList = store.plans();
      loadOutlookAndMaybeSelect(true, pList);
      const p = pList.find((x) => x.id === next);
      const name = p ? `${p.letter} · ${p.name}` : 'it';
      setMessage(`Skipped ${name}`);
    } catch (e) {
      setMessage(friendlyError(e));
    }
  }, [loadOutlookAndMaybeSelect, outlook]);

  const undoSkip = useCallback(
    (workoutId: string) => {
      try {
        store.deleteWorkout(workoutId);
        setPickedByHand(false);
        loadOutlookAndMaybeSelect(true);
      } catch (e) {
        setMessage(friendlyError(e));
      }
    },
    [loadOutlookAndMaybeSelect]
  );

  const saveSchedule = useCallback(
    (rotation: string[], perWeek: number) => {
      try {
        store.setSchedule({
          rotation,
          per_week: Math.min(14, Math.max(1, perWeek)),
        });
        loadOutlookAndMaybeSelect(false);
        setPlannedVolume(store.plannedVolume());
      } catch (e) {
        setMessage(friendlyError(e));
      }
    },
    [loadOutlookAndMaybeSelect]
  );

  const logBodyweight = useCallback((text: string) => {
    const kg = parseFloat(text.trim().replace(',', '.'));
    if (!Number.isFinite(kg) || kg < 20 || kg > 400) {
      setMessage('Enter your weight in kg, e.g. 81.4');
      return;
    }
    try {
      store.logBodyweight(todayISO(), kg);
      setBodyweights(store.bodyweights(90));
    } catch (e) {
      setMessage(friendlyError(e));
    }
  }, []);

  const deleteBodyweight = useCallback((date: string) => {
    try {
      store.deleteBodyweight(date);
      setBodyweights(store.bodyweights(90));
    } catch (e) {
      setMessage(friendlyError(e));
    }
  }, []);

  const moveQueue = useCallback((from: number, to: number) => {
    setQueue((prev) => moved(prev, from, to));
  }, []);

  const computeMyoFor = useCallback((w: ActiveWorkout): MyoAdvice | undefined => {
    const p: Prescription = { ...w.current.target, weight_kg: w.targetKg };
    if (!p.myo) return undefined;
    const row = w.rows.find((r) => !r.done);
    const log = row && row.reps.trim() ? rowToLog(row) ?? undefined : undefined;
    try {
      return store.myoAdvice(p, log);
    } catch {
      return undefined;
    }
  }, []);

  const computeAdviceFor = useCallback((w: ActiveWorkout): SetAdvice | undefined => {
    const done = w.rows.filter((r) => r.done).map(rowToLog).filter((x): x is SetLog => x !== null);
    if (done.length === 0) return undefined;
    const p: Prescription = { ...w.current.target, weight_kg: w.targetKg };
    try {
      return store.setAdvice(w.current.exercise.id, p, done);
    } catch {
      return undefined;
    }
  }, []);

  const startWorkout = useCallback((): boolean => {
    const plan = plans.find((p) => p.id === selectedPlanId);
    if (!plan) return false;
    const first = queue[0];
    if (!first) {
      setMessage('This plan has no exercises yet');
      return false;
    }
    setJustFinished(null);
    const initial: ActiveWorkout = {
      planId: plan.id,
      planName: plan.name,
      letter: plan.letter,
      total: queue.length,
      finished: 0,
      current: first,
      upNext: queue.slice(1),
      targetKg: first.target.weight_kg,
      rows: rowsFor(first, first.target.weight_kg),
      note: '',
      loggedAny: false,
      order: queue.map((q) => q.exercise.id),
      done: [],
      drafts: {},
      expanded: true,
    };
    initial.myoAdvice = computeMyoFor(initial);
    setWorkout(initial);
    return true;
  }, [computeMyoFor, plans, queue, selectedPlanId]);

  const switchWorkoutTo = useCallback(
    (w: ActiveWorkout, item: QueueItem, keepCurrent: boolean): ActiveWorkout => {
      const d = w.drafts[item.exercise.id];
      const inOrder = (items: QueueItem[]) =>
        [...items].sort((a, b) => {
          const ia = w.order.indexOf(a.exercise.id);
          const ib = w.order.indexOf(b.exercise.id);
          return (ia < 0 ? 9999 : ia) - (ib < 0 ? 9999 : ib);
        });
      const rest = [
        ...w.upNext.filter((x) => x.exercise.id !== item.exercise.id),
        ...(keepCurrent ? [w.current] : []),
      ];
      const now = d?.item ?? item;
      const nextDrafts = { ...w.drafts };
      if (keepCurrent) {
        nextDrafts[w.current.exercise.id] = {
          item: w.current,
          targetKg: w.targetKg,
          rows: w.rows,
          note: w.note,
          advice: w.advice,
          myoAdvice: w.myoAdvice,
        };
      }
      delete nextDrafts[item.exercise.id];
      const next: ActiveWorkout = {
        ...w,
        current: now,
        upNext: inOrder(rest),
        targetKg: d?.targetKg ?? now.target.weight_kg,
        rows: d?.rows ?? rowsFor(now, now.target.weight_kg),
        note: d?.note ?? '',
        advice: d?.advice,
        myoAdvice: d?.myoAdvice,
        drafts: nextDrafts,
        expanded: true,
      };
      next.myoAdvice = computeMyoFor(next);
      return next;
    },
    [computeMyoFor]
  );

  const openExercise = useCallback(
    (exerciseId: string) => {
      setWorkout((w) => {
        if (!w) return w;
        if (w.current.exercise.id === exerciseId) {
          return { ...w, expanded: !w.expanded };
        }
        const item = w.upNext.find((x) => x.exercise.id === exerciseId);
        if (!item) return w;
        return switchWorkoutTo(w, item, true);
      });
    },
    [switchWorkoutTo]
  );

  const updateRow = useCallback(
    (index: number, row: SetRow) => {
      setWorkout((w) => {
        if (!w) return w;
        const rows = w.rows.map((r, i) => (i === index ? row : r));
        const next = { ...w, rows };
        if (next.current.target.myo) next.myoAdvice = computeMyoFor(next);
        return next;
      });
    },
    [computeMyoFor]
  );

  const toggleMyo = useCallback(() => {
    setWorkout((w) => {
      if (!w) return w;
      if (w.rows.some((r) => r.done)) {
        setMessage('Finish or untick your sets first');
        return w;
      }
      const on = !w.current.target.myo;
      const rx: Prescription = { ...w.current.target, weight_kg: w.targetKg };
      try {
        const p = store.myoPrescription(w.current.exercise.id, rx, on);
        const item = { ...w.current, target: p };
        const next: ActiveWorkout = {
          ...w,
          current: item,
          targetKg: p.weight_kg,
          rows: rowsFor(item, p.weight_kg),
          advice: undefined,
          myoAdvice: undefined,
        };
        if (on) next.myoAdvice = computeMyoFor(next);
        setMessage(on ? 'Myo-reps on: 1 activation set + quick mini-sets' : 'Back to straight sets');
        return next;
      } catch (e) {
        setMessage(friendlyError(e));
        return w;
      }
    });
  }, [computeMyoFor]);

  const addMini = useCallback(
    (index: number, reps: string) => {
      setWorkout((w) => {
        if (!w) return w;
        const row = w.rows[index];
        const maxMinis = w.current.target.myo?.mini_max;
        if (!row || maxMinis === undefined) return w;
        if (row.done || row.minis.length >= maxMinis + 2) return w;
        const rows = w.rows.map((r, i) => (i === index ? { ...r, minis: [...r.minis, reps] } : r));
        const next: ActiveWorkout = { ...w, rows, restEndsAt: Date.now() + 15_000 };
        next.myoAdvice = computeMyoFor(next);
        return next;
      });
    },
    [computeMyoFor]
  );

  const updateMini = useCallback(
    (index: number, mini: number, reps: string) => {
      setWorkout((w) => {
        if (!w) return w;
        const rows = w.rows.map((r, i) =>
          i === index ? { ...r, minis: r.minis.map((m, j) => (j === mini ? reps : m)) } : r
        );
        const next = { ...w, rows };
        next.myoAdvice = computeMyoFor(next);
        return next;
      });
    },
    [computeMyoFor]
  );

  const removeMini = useCallback(
    (index: number) => {
      setWorkout((w) => {
        if (!w) return w;
        const rows = w.rows.map((r, i) =>
          i === index && !r.done ? { ...r, minis: r.minis.slice(0, -1) } : r
        );
        const next = { ...w, rows };
        next.myoAdvice = computeMyoFor(next);
        return next;
      });
    },
    [computeMyoFor]
  );

  const toggleDone = useCallback(
    (index: number) => {
      setWorkout((w) => {
        if (!w) return w;
        const row = w.rows[index];
        if (!row) return w;
        if (!row.done) {
          const reps = parseInt(row.reps.trim(), 10);
          const kg = parseFloat(row.weight.replace(',', '.').trim());
          if (!Number.isFinite(reps) || reps < 0 || reps > 100 || !Number.isFinite(kg) || kg < 0 || kg > 1000) {
            setMessage('Fill in weight and reps first');
            return w;
          }
        }
        const restMs = (w.current.rest_seconds ?? 120) * 1000;
        const rows = w.rows.map((r, i) => (i === index ? { ...r, done: !r.done } : r));
        const next: ActiveWorkout = {
          ...w,
          rows,
          restEndsAt: !row.done ? Date.now() + restMs : w.restEndsAt,
        };
        next.advice = computeAdviceFor(next);
        if (next.current.target.myo) next.myoAdvice = computeMyoFor(next);
        return next;
      });
    },
    [computeAdviceFor, computeMyoFor]
  );

  const addSet = useCallback(() => {
    setWorkout((w) => {
      if (!w) return w;
      const weight = w.rows[w.rows.length - 1]?.weight ?? fmtKg(w.targetKg);
      return {
        ...w,
        rows: [...w.rows, { weight, reps: '', done: false, minis: [] }],
        advice: undefined,
      };
    });
  }, []);

  const adjustRest = useCallback((seconds: number) => {
    setWorkout((w) => {
      if (!w || !w.restEndsAt) return w;
      return { ...w, restEndsAt: Math.max(Date.now(), w.restEndsAt + seconds * 1000) };
    });
  }, []);

  const stopRest = useCallback(() => {
    setWorkout((w) => (w ? { ...w, restEndsAt: undefined } : w));
  }, []);

  const bumpTarget = useCallback((steps: number) => {
    setWorkout((w) => {
      if (!w) return w;
      const ex = w.current.exercise;
      const kg = clampExerciseKg(ex, w.targetKg + steps * exerciseIncrement(ex));
      return {
        ...w,
        targetKg: kg,
        rows: w.rows.map((r) => (r.done ? r : { ...r, weight: fmtKg(kg) })),
      };
    });
  }, []);

  const setNote = useCallback((note: string) => {
    setWorkout((w) => (w ? { ...w, note: note.slice(0, 500) } : w));
  }, []);

  const snapshotWorkout = useCallback((w: ActiveWorkout): CoachWorkout => {
    const mkItem = (q: QueueItem, target: Prescription, rows: SetRow[], saved: boolean): CoachWorkoutItem => ({
      exercise_id: q.exercise.id,
      target,
      sets: rows.filter((r) => r.done).map(rowToLog).filter((x): x is SetLog => x !== null),
      saved,
    });
    const items = w.order
      .map((id) => {
        const saved = w.done.find((d) => d.item.exercise.id === id);
        if (saved) {
          return {
            exercise_id: id,
            target: saved.item.target,
            sets: saved.sets,
            saved: true,
          };
        }
        if (id === w.current.exercise.id) {
          return mkItem(w.current, { ...w.current.target, weight_kg: w.targetKg }, w.rows, false);
        }
        const pending = w.upNext.find((u) => u.exercise.id === id);
        if (pending) {
          const d = w.drafts[id];
          const q = d?.item ?? pending;
          return mkItem(
            q,
            { ...q.target, weight_kg: d?.targetKg ?? q.target.weight_kg },
            d?.rows ?? [],
            false
          );
        }
        return null;
      })
      .filter((x): x is CoachWorkoutItem => x !== null);
    return {
      plan_id: w.planId,
      open_exercise_id: w.expanded ? w.current.exercise.id : undefined,
      items,
    };
  }, []);

  const runAskCoach = useCallback(
    async (mode: CoachMode, question: string, overrideReview?: CoachWorkout | null) => {
      setCoach({ mode, loading: true, applied: new Set() });
      try {
        const workoutSnap =
          mode === 'mid_session' && workout
            ? snapshotWorkout(workout)
            : mode === 'after_workout'
              ? overrideReview ?? reviewWorkout ?? undefined
              : undefined;
        const reply = await store.askCoach({
          mode,
          date: todayISO(),
          question: question.trim() ? question.trim() : undefined,
          workout: workoutSnap,
        });
        setCoach({ mode, loading: false, reply, applied: new Set() });
      } catch (e) {
        setCoach({ mode, loading: false, error: friendlyError(e), applied: new Set() });
      }
      setCoachLog(store.coachLog());
    },
    [reviewWorkout, snapshotWorkout, workout]
  );

  const reviewAfter = useCallback(
    (finalW: ActiveWorkout) => {
      const snap = snapshotWorkout({ ...finalW, drafts: {} });
      const filtered: CoachWorkout = {
        ...snap,
        open_exercise_id: undefined,
        items: snap.items.filter((i) => i.saved),
      };
      const rw = filtered.items.length > 0 ? filtered : null;
      setReviewWorkout(rw);
      if (rw && ai?.ready && profile?.review_after_workout !== false) {
        setCoachLog(store.coachLog());
        void runAskCoach('after_workout', '', rw);
      }
    },
    [ai, profile, runAskCoach, snapshotWorkout]
  );

  const recordFinished = useCallback(
    (planId: string) => {
      try {
        store.finishWorkout(planId, todayISO());
      } catch (e) {
        setMessage(friendlyError(e));
      }
      setPickedByHand(false);
      const pList = store.plans();
      loadOutlookAndMaybeSelect(true, pList);
      loadStats();
    },
    [loadOutlookAndMaybeSelect, loadStats]
  );

  const advanceWorkout = useCallback(
    (sets: SetLog[], kind?: DecisionKind) => {
      if (!workout) return;
      const pos = workout.order.indexOf(workout.current.exercise.id);
      const next =
        workout.upNext.find((u) => workout.order.indexOf(u.exercise.id) > pos) ?? workout.upNext[0];
      const nextDone: DoneExercise[] = [...workout.done, { item: workout.current, sets, kind }];
      if (!next) {
        const finalW: ActiveWorkout = { ...workout, loggedAny: true, done: nextDone };
        setWorkout(null);
        setJustFinished(workout.total);
        recordFinished(workout.planId);
        reviewAfter(finalW);
        return;
      }
      const progressed: ActiveWorkout = {
        ...workout,
        loggedAny: true,
        finished: workout.finished + 1,
        done: nextDone,
      };
      setWorkout(switchWorkoutTo(progressed, next, false));
    },
    [recordFinished, reviewAfter, switchWorkoutTo, workout]
  );

  const finishExercise = useCallback(() => {
    if (!workout) return;
    const sets = workout.rows.filter((r) => r.done).map(rowToLog).filter((x): x is SetLog => x !== null);
    if (sets.length === 0) {
      setMessage('Tick at least one set, or tap skip');
      return;
    }
    try {
      const out = store.logSession({
        exercise_id: workout.current.exercise.id,
        date: todayISO(),
        prescription: { ...workout.current.target, weight_kg: workout.targetKg },
        sets,
        note: workout.note.trim() ? workout.note.trim() : undefined,
      });
      if (out.needs_choice) {
        setPendingChoice({
          exerciseName: workout.current.exercise.name,
          outcome: out,
          sets,
        });
      } else {
        advanceWorkout(sets, out.recommendation?.decision.kind);
      }
    } catch (e) {
      setMessage(friendlyError(e));
    }
  }, [advanceWorkout, workout]);

  const choose = useCallback(
    (kind: DecisionKind) => {
      if (!pendingChoice) return;
      try {
        store.recordChoice(pendingChoice.outcome.session_id, kind);
      } catch (e) {
        setMessage(friendlyError(e));
      }
      const sets = pendingChoice.sets;
      setPendingChoice(null);
      advanceWorkout(sets, kind);
    },
    [advanceWorkout, pendingChoice]
  );

  const endWorkout = useCallback(() => {
    const w = workout;
    setWorkout(null);
    setPendingChoice(null);
    if (w && w.loggedAny) {
      recordFinished(w.planId);
      reviewAfter(w);
    } else {
      loadQueueFor(selectedPlanId);
      loadStats();
    }
  }, [loadQueueFor, loadStats, recordFinished, reviewAfter, selectedPlanId, workout]);

  const dismissFinished = useCallback(() => setJustFinished(null), []);

  const saveExercise = useCallback((e: Exercise): Exercise | null => {
    try {
      const saved = store.saveExercise(e);
      setExercises(store.exercises());
      return saved;
    } catch (err) {
      setMessage(friendlyError(err));
      return null;
    }
  }, []);

  const setMyoEverywhere = useCallback(
    (exerciseId: string, on: boolean) => {
      let changed = 0;
      try {
        for (const plan of plans) {
          plan.exercises.forEach((pe, i) => {
            if (pe.exercise_id === exerciseId && (pe.prescription.myo !== undefined) !== on) {
              store.setPlanMyo(plan.id, i, on);
              changed++;
            }
          });
        }
        const pList = store.plans();
        setPlans(pList);
        loadQueueFor(selectedPlanId);
        setPlannedVolume(store.plannedVolume());
        if (changed === 0) setMessage('Nothing to change');
        else if (on) setMessage(`Myo-reps on in ${changed} plan entr${changed === 1 ? 'y' : 'ies'}`);
        else setMessage(`Back to straight sets in ${changed} plan entr${changed === 1 ? 'y' : 'ies'}`);
      } catch (e) {
        setMessage(friendlyError(e));
      }
    },
    [loadQueueFor, plans, selectedPlanId]
  );

  const planCalibrationTest = useCallback(
    (exerciseId: string, src: OneRmSource, oneRmKg: number): TestPlan | null => {
      try {
        return store.calibrationTestPlan(exerciseId, src, oneRmKg);
      } catch (e) {
        setMessage(friendlyError(e));
        return null;
      }
    },
    []
  );

  const calibrate = useCallback(
    (
      exerciseId: string,
      src: OneRmSource,
      oneRmKg: number,
      repsAt80: number,
      save: boolean,
      updatePlans: boolean
    ): CalibrationResult | null => {
      try {
        const r = store.calibrateExercise(
          exerciseId,
          src,
          oneRmKg,
          Math.min(100, Math.max(0, repsAt80)),
          todayISO(),
          save,
          updatePlans
        );
        if (save) {
          setExercises(store.exercises());
          setPlans(store.plans());
          loadQueueFor(selectedPlanId);
          setPlannedVolume(store.plannedVolume());
          setMessage(
            r.plans_updated > 0
              ? `Saved · ${r.plans_updated} plan entr${r.plans_updated === 1 ? 'y' : 'ies'} updated`
              : 'Saved'
          );
        }
        return r;
      } catch (e) {
        setMessage(friendlyError(e));
        return null;
      }
    },
    [loadQueueFor, selectedPlanId]
  );

  const loadCalibration = useCallback((exerciseId: string): CalibrationInfo | null => {
    try {
      return store.exerciseCalibration(exerciseId);
    } catch {
      return null;
    }
  }, []);

  const forgetCalibration = useCallback((exerciseId: string) => {
    try {
      store.clearCalibration(exerciseId);
      setExercises(store.exercises());
    } catch (e) {
      setMessage(friendlyError(e));
    }
  }, []);

  const convertTechnique = useCallback(
    (exerciseId: string, p: Prescription, myo: boolean): Prescription | null => {
      try {
        return store.myoPrescription(exerciseId, p, myo);
      } catch (e) {
        setMessage(friendlyError(e));
        return null;
      }
    },
    []
  );

  const startingPrescription = useCallback(
    (exerciseId: string, sets: number): Prescription | null => {
      try {
        return store.defaultPrescription(exerciseId, sets);
      } catch (e) {
        setMessage(friendlyError(e));
        return null;
      }
    },
    []
  );

  const savePlan = useCallback(
    (plan: Plan): boolean => {
      try {
        const saved = store.savePlan(plan);
        const pList = store.plans();
        setPlans(pList);
        setSelectedPlanId(saved.id);
        setPickedByHand(saved.id !== outlook?.next_plan_id);
        setSchedule(store.schedule());
        loadQueueFor(saved.id);
        setPlannedVolume(store.plannedVolume());
        return true;
      } catch (e) {
        setMessage(friendlyError(e));
        return false;
      }
    },
    [loadQueueFor, outlook]
  );

  const deletePlan = useCallback(
    (id: string) => {
      try {
        store.deletePlan(id);
        refreshAll();
      } catch (e) {
        setMessage(friendlyError(e));
      }
    },
    [refreshAll]
  );

  const refreshPlannedVolume = useCallback(() => {
    try {
      setPlannedVolume(store.plannedVolume());
    } catch (e) {
      setMessage(friendlyError(e));
    }
  }, []);

  const startOptimize = useCallback(() => {
    setOptimizing(true);
    setDeclined(new Set());
    try {
      setOptimization(store.optimizeVolume([]));
    } catch (e) {
      setMessage(friendlyError(e));
    }
    setOptimizing(false);
  }, []);

  const toggleSuggestion = useCallback((id: string) => {
    setDeclined((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        setOptimization(store.optimizeVolume(Array.from(next)));
      } catch (e) {
        setMessage(friendlyError(e));
      }
      return next;
    });
  }, []);

  const cancelOptimize = useCallback(() => {
    setOptimization(null);
    setDeclined(new Set());
  }, []);

  const applyOptimize = useCallback(() => {
    if (!optimization) return;
    try {
      const decList = Array.from(declined);
      store.applyVolumeOptimization(decList);
      const n =
        optimization.changes.length +
        optimization.suggestions.filter((s) => s.exercise_id && !declined.has(s.id)).length;
      setOptimization(null);
      setDeclined(new Set());
      setPlans(store.plans());
      loadQueueFor(selectedPlanId);
      setPlannedVolume(store.plannedVolume());
      setMessage(`Plans updated: ${n} change${n === 1 ? '' : 's'}`);
    } catch (e) {
      setMessage(friendlyError(e));
    }
  }, [declined, loadQueueFor, optimization, selectedPlanId]);

  const selectStatsExercise = useCallback((id: string) => {
    setStatsExerciseId(id);
    try {
      setE1rm(store.e1rmSeries(id, 8));
    } catch (e) {
      setMessage(friendlyError(e));
    }
  }, []);

  const loadAiFor = useCallback((provider: AiProvider): AiSettings => {
    return store.aiSettingsFor(provider);
  }, []);

  const saveAi = useCallback(
    (provider: AiProvider, key: string | null, model: string, baseUrl: string | null) => {
      try {
        const s = store.setAi(provider, key, model, baseUrl);
        setAi(s);
        if (key === '') setMessage(`${s.provider_name} key removed`);
        else if (s.ready) setMessage(`Coach uses ${s.provider_name}`);
        else setMessage(`Saved. Add a key to use ${s.provider_name}`);
      } catch (e) {
        setMessage(friendlyError(e));
      }
    },
    []
  );

  const testAi = useCallback(
    (opts: {
      provider: AiProvider;
      key?: string | null;
      model?: string;
      baseUrl?: string | null;
    }) => store.testAiConnection(opts),
    []
  );

  const openCoach = useCallback((mode: CoachMode) => {
    setCoach({ mode, loading: false, applied: new Set() });
    setCoachLog(store.coachLog());
  }, []);

  const closeCoach = useCallback(() => setCoach(null), []);

  const saveProfile = useCallback((p: CoachProfile) => {
    try {
      setProfile(store.setCoachProfile(p));
      setMessage('Saved. The coach will use this.');
    } catch (e) {
      setMessage(friendlyError(e));
    }
  }, []);

  const askCoach = useCallback(
    (question: string) => {
      if (!coach) return;
      void runAskCoach(coach.mode, question);
    },
    [coach, runAskCoach]
  );

  const applyTodayWorkout = useCallback((exerciseId: string, p: Prescription) => {
    setWorkout((w) => {
      if (!w) return w;
      if (w.current.exercise.id === exerciseId) {
        const next: ActiveWorkout = {
          ...w,
          current: { ...w.current, target: p },
          targetKg: p.weight_kg,
          rows: reshapeRows(w.rows, p.weight_kg, p.sets),
          advice: undefined,
        };
        next.myoAdvice = computeMyoFor(next);
        return next;
      }
      if (!w.upNext.some((u) => u.exercise.id === exerciseId)) return w;
      const d = w.drafts[exerciseId];
      const nextDrafts = { ...w.drafts };
      if (d) {
        nextDrafts[exerciseId] = {
          ...d,
          item: { ...d.item, target: p },
          targetKg: p.weight_kg,
          rows: reshapeRows(d.rows, p.weight_kg, p.sets),
        };
      }
      return {
        ...w,
        upNext: w.upNext.map((u) => (u.exercise.id === exerciseId ? { ...u, target: p } : u)),
        drafts: nextDrafts,
      };
    });
  }, [computeMyoFor]);

  const applySuggestion = useCallback(
    (s: CoachSuggestion) => {
      try {
        const change = store.applySuggestion(s);
        if (s.kind === 'today' && change.prescription) {
          applyTodayWorkout(s.exercise_id, change.prescription);
        }
        if (change.plan) {
          setPlans(store.plans());
          setPlannedVolume(store.plannedVolume());
        }
        if (!workout) {
          loadQueueFor(selectedPlanId);
        }
        setCoach((c) => {
          if (!c) return c;
          const next = new Set(c.applied);
          next.add(s.label);
          return { ...c, applied: next };
        });
        setCoachLog(store.coachLog());
        setMessage(`Applied · ${change.message}`);
      } catch (e) {
        setMessage(friendlyError(e));
      }
    },
    [applyTodayWorkout, loadQueueFor, selectedPlanId, workout]
  );

  const palette = PALETTES[skin];
  const voice = voiceFor(skin);
  const isDrama = skin === 'drama';
  const isTasca = skin === 'tasca';
  const isDark = skin === 'tasca';
  const paintsBackground = skin !== 'classic';
  const motion = motionSetting && systemAllowsMotion;

  return (
    <LiftBuddyContext.Provider
      value={{
        skin,
        palette,
        voice,
        isDrama,
        isTasca,
        isDark,
        paintsBackground,
        motionSetting,
        systemAllowsMotion,
        motion,
        setSkin,
        setMotionSetting,

        plans,
        selectedPlanId,
        queue,
        exercises,
        workout,
        pendingChoice,
        justFinished,
        totals,
        decisions,
        statsExerciseId,
        e1rm,
        outlook,
        schedule,
        bodyweights,
        weeklySets,
        plannedVolume,
        optimization,
        declined,
        optimizing,
        ai,
        coach,
        profile,
        coachLog,
        reviewWorkout,
        message,
        clearMessage,
        notify,

        refreshAll,
        selectPlan,
        skipNext,
        undoSkip,
        saveSchedule,
        logBodyweight,
        deleteBodyweight,
        moveQueue,

        startWorkout,
        openExercise,
        updateRow,
        toggleMyo,
        addMini,
        updateMini,
        removeMini,
        toggleDone,
        addSet,
        adjustRest,
        stopRest,
        bumpTarget,
        setNote,
        finishExercise,
        choose,
        endWorkout,
        dismissFinished,

        saveExercise,
        setMyoEverywhere,
        planCalibrationTest,
        calibrate,
        loadCalibration,
        forgetCalibration,
        convertTechnique,
        startingPrescription,
        savePlan,
        deletePlan,

        refreshPlannedVolume,
        startOptimize,
        toggleSuggestion,
        cancelOptimize,
        applyOptimize,
        selectStatsExercise,

        loadAiFor,
        saveAi,
        testAi,
        openCoach,
        closeCoach,
        saveProfile,
        askCoach,
        applySuggestion,
      }}
    >
      {children}
    </LiftBuddyContext.Provider>
  );
};

export function useLiftBuddy(): LiftBuddyContextValue {
  const ctx = useContext(LiftBuddyContext);
  if (!ctx) throw new Error('useLiftBuddy must be used within LiftBuddyProvider');
  return ctx;
}
