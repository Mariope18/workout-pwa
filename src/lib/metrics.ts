import type {
  DayStatus,
  ExerciseEntry,
  LoadType,
  SessionPointer,
  WorkoutDatabase,
  WorkoutDay,
} from '../types/workout';

/**
 * Formula esatta 1RM stimato da specifica:
 * ROUND(kg * (1 + (reps + rir)/30) * 2) / 2
 */
export function calculateEstimated1Rm(
  kg: number | null,
  reps: number | null,
  rir: number | null,
  loadType: LoadType
): number | null {
  if (loadType === 'bodyweight') return null;
  if (kg === null || kg <= 0 || reps === null || reps <= 0) return null;
  const effectiveRir = rir !== null && rir >= 0 ? rir : 0;
  const raw = kg * (1 + (reps + effectiveRir) / 30);
  return Math.round(raw * 2) / 2;
}

export function formatDecimalIt(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '';
  const rounded = Math.round(value * 100) / 100;
  return String(rounded).replace('.', ',');
}

export function parseDecimalInput(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

export function parseIntInput(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const num = Number.parseInt(cleaned, 10);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

export function formatRestSec(sec: number): string {
  if (sec <= 0) return "0'";
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins === 0) return `${rem}s`;
  if (rem === 0) return `${mins}'`;
  return `${mins}'${rem < 10 ? `0${rem}` : rem}"`;
}

export function formatTimerClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getLocalIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDisplayDateIt(isoDate: string | null): string {
  if (!isoDate) return 'Da svolgere';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatTimestampIt(isoTimestamp: string | null): string {
  if (!isoTimestamp) return 'Mai';
  try {
    const dt = new Date(isoTimestamp);
    if (Number.isNaN(dt.getTime())) return isoTimestamp;
    return dt.toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoTimestamp;
  }
}

export function makeDayKey(weekNumber: number, dayNumber: number): string {
  return `w${weekNumber}-d${dayNumber}`;
}

export function findNextSession(db: WorkoutDatabase): SessionPointer {
  const weeks = db.activeCycle.weeks;
  for (const w of weeks) {
    const inProgress = w.days.find((d) => d.status === 'in_progress');
    if (inProgress) {
      return { weekNumber: w.weekNumber, dayNumber: inProgress.dayNumber };
    }
  }
  for (const w of weeks) {
    const planned = w.days.find((d) => d.status === 'planned');
    if (planned) {
      return { weekNumber: w.weekNumber, dayNumber: planned.dayNumber };
    }
  }
  const lastWeek = weeks[weeks.length - 1];
  const lastDay = lastWeek?.days[lastWeek.days.length - 1];
  return {
    weekNumber: lastWeek?.weekNumber ?? 1,
    dayNumber: lastDay?.dayNumber ?? 1,
  };
}

export interface SessionLockInfo {
  locked: boolean;
  blockingSession: {
    weekNumber: number;
    dayNumber: number;
    sessionCode: string;
  } | null;
}

export function getSessionLockInfo(
  db: WorkoutDatabase,
  ptr: SessionPointer,
  sequentialLock: boolean
): SessionLockInfo {
  if (!sequentialLock) {
    return { locked: false, blockingSession: null };
  }

  const flat: Array<{ weekNumber: number; dayNumber: number; sessionCode: string; status: DayStatus }> = [];
  for (const w of db.activeCycle.weeks) {
    for (const d of w.days) {
      flat.push({
        weekNumber: w.weekNumber,
        dayNumber: d.dayNumber,
        sessionCode: d.sessionCode,
        status: d.status,
      });
    }
  }

  const targetIdx = flat.findIndex(
    (item) => item.weekNumber === ptr.weekNumber && item.dayNumber === ptr.dayNumber
  );
  if (targetIdx === -1) return { locked: false, blockingSession: null };

  const targetItem = flat[targetIdx];
  if (targetItem.status === 'completed' || targetItem.status === 'in_progress') {
    return { locked: false, blockingSession: null };
  }

  const nextPtr = findNextSession(db);
  const nextIdx = flat.findIndex(
    (item) => item.weekNumber === nextPtr.weekNumber && item.dayNumber === nextPtr.dayNumber
  );
  if (nextIdx === -1 || targetIdx <= nextIdx) {
    return { locked: false, blockingSession: null };
  }

  const blocking = flat[nextIdx];
  return {
    locked: true,
    blockingSession: {
      weekNumber: blocking.weekNumber,
      dayNumber: blocking.dayNumber,
      sessionCode: blocking.sessionCode,
    },
  };
}

export function isWeekLocked(
  db: WorkoutDatabase,
  weekNumber: number,
  sequentialLock: boolean
): boolean {
  if (!sequentialLock) return false;
  const week = db.activeCycle.weeks.find((w) => w.weekNumber === weekNumber);
  if (!week || week.days.length === 0) return false;
  return week.days.every(
    (d) => getSessionLockInfo(db, { weekNumber, dayNumber: d.dayNumber }, true).locked
  );
}

export function getDayStats(day: WorkoutDay): {
  completedSets: number;
  totalSets: number;
  totalVolumeKg: number;
} {
  let completedSets = 0;
  let totalSets = 0;
  let totalVolumeKg = 0;

  for (const ex of day.exercises) {
    totalSets += ex.sets.length;
    for (const s of ex.sets) {
      if (s.completed) completedSets += 1;
      if (s.completed && ex.loadType !== 'bodyweight' && s.kg && s.reps) {
        const handFactor = ex.loadType === 'dumbbell_pair' ? 2 : 1;
        const sideFactor = ex.target.perSide ? 2 : 1;
        totalVolumeKg += s.kg * s.reps * handFactor * sideFactor;
      }
    }
  }

  return {
    completedSets,
    totalSets,
    totalVolumeKg: Math.round(totalVolumeKg),
  };
}

export function getDayStatusLabel(status: DayStatus): string {
  switch (status) {
    case 'completed':
      return 'Completata';
    case 'in_progress':
      return 'In corso';
    case 'planned':
    default:
      return 'In programma';
  }
}

export function getLoadTypeUnitLabel(loadType: LoadType): string {
  switch (loadType) {
    case 'dumbbell_pair':
      return 'kg/man.';
    case 'dumbbell_single':
      return 'kg';
    case 'bodyweight':
    default:
      return 'Corpo libero';
  }
}

export function getBestExercise1RmInDay(ex: ExerciseEntry): {
  best1Rm: number | null;
  topKg: number | null;
  topReps: number | null;
  topRir: number | null;
  totalReps: number;
} {
  let best1Rm: number | null = null;
  let topKg: number | null = null;
  let topReps: number | null = null;
  let topRir: number | null = null;
  let totalReps = 0;

  for (const s of ex.sets) {
    if (!s.completed && s.reps === null) continue;
    if (s.reps && s.reps > 0) {
      totalReps += s.reps;
    }
    const est = calculateEstimated1Rm(s.kg, s.reps, s.rir, ex.loadType);
    if (est !== null && (best1Rm === null || est > best1Rm)) {
      best1Rm = est;
      topKg = s.kg;
      topReps = s.reps;
      topRir = s.rir;
    } else if (ex.loadType === 'bodyweight' && s.reps !== null && (topReps === null || s.reps > topReps)) {
      topReps = s.reps;
      topRir = s.rir;
    }
  }

  return { best1Rm, topKg, topReps, topRir, totalReps };
}

export function hasDayLoggedData(day: WorkoutDay): boolean {
  if (day.status !== 'planned') return true;
  if (day.warmupCompleted) return true;
  if (day.sessionNote.trim() !== '') return true;
  if (day.date !== null) return true;
  return day.exercises.some(
    (ex) =>
      ex.note.trim() !== '' ||
      ex.sets.some((s) => s.completed || s.kg !== null || s.reps !== null || s.rir !== null)
  );
}

export function resetTestLogs(db: WorkoutDatabase): WorkoutDatabase {
  const clone: WorkoutDatabase = structuredClone(db);
  clone.updatedAt = new Date().toISOString();
  clone.updatedBy = 'athlete';
  clone.activeCycle.weeks = clone.activeCycle.weeks.map((week) => ({
    ...week,
    lcaStatus: 'Verde',
    weeklyNotes: {
      ...week.weeklyNotes,
      recovery: '',
      kneeAndAnkle: '',
    },
    days: week.days.map((day) => ({
      ...day,
      date: null,
      status: 'planned',
      warmupCompleted: false,
      lcaStatus: 'Verde',
      sessionNote: '',
      exercises: day.exercises.map((ex) => ({
        ...ex,
        note: '',
        sets: ex.sets.map((s) => ({
          ...s,
          kg: null,
          reps: null,
          rir: null,
          completed: false,
        })),
      })),
    })),
  }));
  return clone;
}
