export type LoadKind =
  | 'barbell'
  | 'dumbbell'
  | 'machine'
  | 'plate_loaded'
  | 'cable'
  | 'smith'
  | 'kettlebell'
  | 'bodyweight';

export const LOAD_KINDS: LoadKind[] = [
  'barbell',
  'dumbbell',
  'machine',
  'plate_loaded',
  'cable',
  'smith',
  'kettlebell',
  'bodyweight',
];

export type Focus = 'strength' | 'growth';
export type Movement = 'compound' | 'isolation';

export interface MuscleShare {
  muscle: string;
  share: number;
}

export type EnduranceProfile = 'low_rep' | 'balanced' | 'high_rep';

export interface RepRange {
  min_reps: number;
  max_reps: number;
}

export type OneRmSource =
  | { kind: 'tested' }
  | { kind: 'top_set'; weight_kg: number; reps: number; rir: number };

export interface Calibration {
  tested_80pct_reps: number;
  muscle_endurance_profile: EnduranceProfile;
  custom_rep_range: RepRange;
  one_rm_kg: number;
  one_rm_source: OneRmSource;
  test_load_kg: number;
  rep_modifier: number;
  date: string;
}

export interface Exercise {
  id: string;
  name: string;
  muscle: string;
  secondary: string[];
  shares: MuscleShare[];
  load: LoadKind;
  focus: Focus;
  tags: string[];
  increment_kg?: number;
  min_kg?: number;
  max_kg?: number;
  video_url?: string;
  instructions: string[];
  mistakes: string[];
  movement?: Movement;
  calibration?: Calibration;
}

export interface MyoScheme {
  mini_reps: number;
  mini_max: number;
}

export interface Prescription {
  sets: number;
  rep_min: number;
  rep_max: number;
  weight_kg: number;
  sets_max?: number;
  myo?: MyoScheme;
}

export interface PlannedExercise {
  exercise_id: string;
  prescription: Prescription;
  rest_seconds?: number;
}

export interface Plan {
  id: string;
  letter: string;
  name: string;
  exercises: PlannedExercise[];
  alternative_for?: string;
}

export interface Schedule {
  rotation: string[];
  per_week: number;
}

export interface Workout {
  id: string;
  date: string;
  plan_id: string;
  counts_as: string;
  skipped: boolean;
}

export interface BodyWeight {
  date: string;
  kg: number;
}

export interface SetLog {
  weight_kg: number;
  reps: number;
  rir?: number;
  mini_reps: number[];
}

export type DecisionKind = 'increase' | 'hold' | 'retry' | 'deload';

export type Decision =
  | { kind: 'increase'; from_kg: number; to_kg: number }
  | { kind: 'hold' }
  | { kind: 'retry'; shortfall: number }
  | { kind: 'deload'; from_kg: number; to_kg: number; shortfall: number; strikes: number };

export type NoteFlag = 'pain' | 'off_day' | 'equipment';

export interface SessionResult {
  id: string;
  exercise_id: string;
  date: string;
  prescription: Prescription;
  sets: SetLog[];
  accepted?: DecisionKind;
  note?: string;
  flags?: NoteFlag[];
}

export interface Recommendation {
  decision: Decision;
  next: Prescription;
  reason: string;
}

export interface Params {
  deload_shortfall: number;
  strikes_to_deload: number;
  deload_pct: number;
  growth_floor: number;
  rir_double_step: number;
}

export type AdviceKind = 'required' | 'optional' | 'stop' | 'complete';

export interface SetAdvice {
  kind: AdviceKind;
  done: number;
  message: string;
}

export type MyoStep = 'activation' | 'mini_set' | 'cluster_done';

export interface MyoAdvice {
  step: MyoStep;
  mini_done: number;
  rest_seconds: number;
  message: string;
}

export interface LastTime {
  date: string;
  sets: SetLog[];
}

export interface QueueItem {
  exercise: Exercise;
  target: Prescription;
  last?: LastTime;
  chip?: DecisionKind;
  reason?: string;
  rest_seconds?: number;
}

export interface LogInput {
  exercise_id: string;
  date: string;
  prescription: Prescription;
  sets: SetLog[];
  note?: string;
}

export interface LogOutcome {
  session_id: string;
  recommendation?: Recommendation;
  flags: NoteFlag[];
  needs_choice: boolean;
}

export interface Outlook {
  next_plan_id?: string;
  alternatives: string[];
  done_today: number;
  week_done: number;
  per_week: number;
  after: string[];
  skipped_today?: Workout;
}

export interface E1rmPoint {
  index: number;
  e1rm_kg: number;
}

export interface DecisionEntry {
  exercise_name: string;
  date: string;
  kind: DecisionKind;
  reason: string;
  from_kg: number;
  to_kg: number;
}

export interface Totals {
  sessions: number;
  increases: number;
  deloads: number;
}

export interface MuscleSets {
  muscle: string;
  sets: number;
}

export interface WeekVolume {
  week_start: string;
  muscles: MuscleSets[];
}

export type VolumeStatus = 'low' | 'ok' | 'high';

export interface PlannedVolume {
  muscle: string;
  group: string;
  sets: number;
  min: number;
  target: number;
  max: number;
  status: VolumeStatus;
  max_session: number;
}

export interface SetChange {
  plan_id: string;
  plan_letter: string;
  exercise_id: string;
  exercise_name: string;
  sets_from: number;
  sets_to: number;
  sets_max_from?: number;
  sets_max_to?: number;
  weight_from: number;
  weight_to: number;
  reason: string;
}

export interface VolumeSuggestion {
  id: string;
  muscle: string;
  exercise_id?: string;
  exercise_name?: string;
  plan_id?: string;
  plan_letter?: string;
  sets: number;
  reason: string;
}

export interface VolumeOptimization {
  before: PlannedVolume[];
  after: PlannedVolume[];
  changes: SetChange[];
  suggestions: VolumeSuggestion[];
  not_measured: string[];
}

export interface WarmupSet {
  weight_kg: number;
  reps: number;
}

export interface TestPlan {
  one_rm_kg: number;
  test_load_kg: number;
  test_pct: number;
  warmup: WarmupSet[];
  protocol: string;
}

export interface PctRow {
  pct: number;
  weight_kg: number;
  reps: number;
  textbook_reps: number;
}

export interface CalibrationResult {
  calibration: Calibration;
  working_weight_kg: number;
  table: PctRow[];
  notes: string[];
  plans_updated: number;
}

export interface CalibrationInfo {
  calibration: Calibration;
  from_exercise: string;
  own: boolean;
  table: PctRow[];
}

export type CoachMode = 'mid_session' | 'next_session' | 'plan' | 'after_workout';
export type Goal = 'muscle' | 'strength' | 'general' | 'fat_loss';
export type Experience = 'beginner' | 'intermediate' | 'advanced';
export type AiProvider = 'gemini' | 'claude' | 'openai' | 'compatible';
export type SuggestionKind =
  | 'today'
  | 'next_session'
  | 'plan_update'
  | 'plan_add'
  | 'plan_remove'
  | 'plan_swap';

export interface CoachProfile {
  goal: Goal;
  experience: Experience;
  age?: number;
  days_per_week?: number;
  session_minutes?: number;
  limits: string;
  review_after_workout: boolean;
}

export interface CoachLogEntry {
  id: string;
  date: string;
  mode: CoachMode;
  label: string;
  reason: string;
  applied: boolean;
}

export interface AiSettings {
  provider: AiProvider;
  provider_name: string;
  has_key: boolean;
  key_hint: string;
  model: string;
  default_model: string;
  base_url: string;
  ready: boolean;
}

export type AiTestStage = 'config' | 'auth' | 'model' | 'quota' | 'format' | 'network' | 'ok';

export interface AiTestResult {
  ok: boolean;
  provider: AiProvider;
  model: string;
  stage: AiTestStage;
  status?: number;
  message: string;
  detail?: string;
  latencyMs?: number;
  availableModels?: string[];
}

export interface CoachWorkoutItem {
  exercise_id: string;
  target: Prescription;
  sets: SetLog[];
  saved: boolean;
}

export interface CoachWorkout {
  plan_id: string;
  open_exercise_id?: string;
  items: CoachWorkoutItem[];
}

export interface CoachRequest {
  mode: CoachMode;
  date: string;
  question?: string;
  workout?: CoachWorkout;
}

export interface CoachSuggestion {
  id: string;
  kind: SuggestionKind;
  plan_id?: string;
  plan_letter?: string;
  exercise_id: string;
  exercise_name: string;
  new_exercise_id?: string;
  new_exercise_name?: string;
  prescription?: Prescription;
  reason: string;
  label: string;
}

export interface CoachReply {
  summary: string;
  suggestions: CoachSuggestion[];
  dropped: number;
}

export interface AppliedChange {
  message: string;
  prescription?: Prescription;
  plan?: Plan;
}
