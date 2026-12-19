export type LcaTrafficLight = 'Verde' | 'Giallo' | 'Rosso';

export type LoadType = 'dumbbell_pair' | 'dumbbell_single' | 'bodyweight';

export type DayStatus = 'planned' | 'in_progress' | 'completed';

export interface SetLog {
  setNumber: number;
  kg: number | null;
  reps: number | null;
  rir: number | null;
  completed: boolean;
}

export interface ExerciseTarget {
  sets: number;
  reps: number;
  perSide: boolean;
  tempo: string;
  restSec: number;
  rirTarget: number;
  suggestedKg: number | null;
}

export interface ExerciseEntry {
  id: string;
  order: number;
  name: string;
  isUnilateral: boolean;
  startSide: string | null;
  lcaPriority: boolean;
  loadType: LoadType;
  target: ExerciseTarget;
  cues: string;
  note: string;
  sets: SetLog[];
}

export interface WorkoutDay {
  dayNumber: number;
  sessionCode: string;
  title: string;
  date: string | null;
  status: DayStatus;
  warmupCompleted: boolean;
  lcaStatus: LcaTrafficLight;
  sessionNote: string;
  exercises: ExerciseEntry[];
}

export interface WeeklyNotes {
  recovery: string;
  kneeAndAnkle: string;
  ptNextWeek: string;
}

export interface WorkoutWeek {
  weekNumber: number;
  phase: string;
  pattern: string;
  period: string;
  bodyweightKg: number | null;
  lcaStatus: LcaTrafficLight;
  weeklyNotes: WeeklyNotes;
  days: WorkoutDay[];
}

export interface CyclePhase {
  weeks: string;
  name: string;
  summary: string;
}

export interface WarmupStep {
  phase: string;
  detail: string;
}

export interface CycleWarmup {
  durationMin: number;
  steps: WarmupStep[];
}

export interface CycleRules {
  tempoLegend: string;
  lcaRule: string;
  trafficLight: Record<LcaTrafficLight, string>;
}

export interface ActiveCycle {
  id: string;
  title: string;
  startDate: string | null;
  durationWeeks: number;
  frequencyPerWeek: number;
  sessionDurationMin: string;
  equipment: string[];
  phases: CyclePhase[];
  warmup: CycleWarmup;
  rules: CycleRules;
  weeks: WorkoutWeek[];
}

export interface ClinicalNotes {
  lcaSide: string;
  thighAsymmetryCm: number;
  ankleDorsiflexionRightCm: number;
}

export interface AthleteProfile {
  name: string;
  referenceBodyweightKg: number;
  effortScale: string;
  clinicalNotes: ClinicalNotes;
}

export interface BodyMeasurementEntry {
  id: string;
  date: string;
  bodyweightKg: number | null;
  thighRightCm: number | null;
  thighLeftCm: number | null;
  ankleRightCm: number | null;
  ankleLeftCm: number | null;
  waistCm: number | null;
  chestCm: number | null;
  armCm: number | null;
  calfCm: number | null;
  note: string;
}

export interface WorkoutDatabase {
  schemaVersion: number;
  updatedAt: string;
  updatedBy: string;
  athlete: AthleteProfile;
  activeCycle: ActiveCycle;
  archivedCycles: ActiveCycle[];
  bodyMeasurements?: BodyMeasurementEntry[];
}

export type ThemeMode = 'system' | 'light' | 'dark';

export interface UiPrefs {
  theme: ThemeMode;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  sequentialLock: boolean;
  autoSyncCalendar: boolean;
}

export interface SyncConfig {
  scriptUrl: string;
  secretToken: string;
  lastSyncedAt: string | null;
  lastRemoteUpdatedAt: string | null;
  lastSyncedFingerprint: string | null;
  lastCalendarSyncedAt: string | null;
  dirty: boolean;
  dirtyDayKeys: string[];
  lastSyncError: string | null;
}

export interface ActiveTimerState {
  startedAtMs: number;
  endAtMs: number;
  durationSec: number;
  exerciseName: string;
  setNumber: number;
}

export type AppTab = 'home' | 'session' | 'guide' | 'history';

export interface SessionPointer {
  weekNumber: number;
  dayNumber: number;
}
