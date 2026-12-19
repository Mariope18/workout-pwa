import type { SyncConfig, WorkoutDatabase } from '../types/workout';
import { hasDayLoggedData, makeDayKey } from './metrics';
import { validateWorkoutDb } from './storage';

export interface PullResult {
  ok: boolean;
  updatedAt?: string;
  db?: WorkoutDatabase;
  error?: string;
}

export interface CalendarSyncResult {
  ok: boolean;
  synced?: number;
  created?: number;
  updated?: number;
  calendarName?: string;
  error?: string;
  message?: string;
}

export interface PushResult {
  ok: boolean;
  updatedAt?: string;
  db?: WorkoutDatabase;
  calendarSync?: CalendarSyncResult | null;
  error?: 'CONFLICT' | 'AUTH' | 'INVALID' | 'NETWORK' | string;
  remoteUpdatedAt?: string;
  remoteDb?: WorkoutDatabase;
  message?: string;
}

export function isSyncConfigured(config: SyncConfig): boolean {
  return config.scriptUrl.trim().startsWith('https://') && config.secretToken.trim().length > 0;
}

async function postAppsScript<T>(scriptUrl: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(scriptUrl.trim(), {
    method: 'POST',
    // CRITICAL CORS RULE: text/plain avoids OPTIONS preflight rejection on Google Apps Script Web Apps
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    redirect: 'follow',
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Risposta non valida da Apps Script (verifica permessi "Chiunque" e URL /exec)');
  }
}

export async function pullFromDrive(config: SyncConfig): Promise<PullResult> {
  if (!isSyncConfigured(config)) {
    return { ok: false, error: 'Configura prima URL Apps Script e Token nelle Impostazioni.' };
  }

  try {
    const res = await postAppsScript<{
      ok?: boolean;
      error?: string;
      updatedAt?: string;
      db?: unknown;
    }>(config.scriptUrl, {
      action: 'get',
      token: config.secretToken.trim(),
    });

    if (!res.ok) {
      return { ok: false, error: res.error || 'Errore lettura da Drive' };
    }

    if (!validateWorkoutDb(res.db)) {
      return { ok: false, error: 'Schema workout_db.json non valido su Drive' };
    }

    return {
      ok: true,
      updatedAt: res.updatedAt ?? res.db.updatedAt,
      db: res.db,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Errore di rete durante il download da Drive',
    };
  }
}

export async function pushToDrive(
  config: SyncConfig,
  db: WorkoutDatabase,
  force = false,
  syncCalendar = false
): Promise<PushResult> {
  if (!isSyncConfigured(config)) {
    return { ok: false, error: 'NOT_CONFIGURED', message: 'Sync Drive non configurato.' };
  }

  try {
    const res = await postAppsScript<{
      ok?: boolean;
      error?: string;
      updatedAt?: string;
      remoteUpdatedAt?: string;
      remoteDb?: unknown;
      db?: unknown;
      calendarSync?: CalendarSyncResult | null;
      message?: string;
    }>(config.scriptUrl, {
      action: 'save',
      token: config.secretToken.trim(),
      baseUpdatedAt: config.lastRemoteUpdatedAt,
      force,
      syncCalendar,
      db,
    });

    if (!res.ok) {
      if (res.error === 'CONFLICT') {
        return {
          ok: false,
          error: 'CONFLICT',
          remoteUpdatedAt: res.remoteUpdatedAt,
          remoteDb: validateWorkoutDb(res.remoteDb) ? res.remoteDb : undefined,
          message: 'Il file su Drive è stato aggiornato dal PT o da un altro dispositivo.',
        };
      }
      return {
        ok: false,
        error: res.error || 'SAVE_ERROR',
        message: res.message || res.error || 'Errore salvataggio su Drive',
      };
    }

    const updatedDb = validateWorkoutDb(res.db) ? res.db : db;
    return {
      ok: true,
      updatedAt: res.updatedAt ?? updatedDb.updatedAt,
      db: updatedDb,
      calendarSync: res.calendarSync ?? null,
    };
  } catch (err) {
    return {
      ok: false,
      error: 'NETWORK',
      message: err instanceof Error ? err.message : 'Connessione assente o errore Apps Script',
    };
  }
}

export async function syncCalendarViaAppsScript(
  config: SyncConfig,
  db: WorkoutDatabase
): Promise<CalendarSyncResult> {
  if (!isSyncConfigured(config)) {
    return {
      ok: false,
      error: 'NOT_CONFIGURED',
      message: 'Configura prima Apps Script nelle Impostazioni per sincronizzare Google Calendar.',
    };
  }

  try {
    const res = await postAppsScript<CalendarSyncResult>(config.scriptUrl, {
      action: 'sync_calendar',
      token: config.secretToken.trim(),
      db,
    });

    if (!res.ok) {
      if (res.error === 'UNKNOWN_ACTION') {
        return {
          ok: false,
          error: 'OUTDATED_SCRIPT',
          message:
            'Lo script su Google non è ancora aggiornato: copia il codice dalle Impostazioni, incollalo su script.google.com, salva (Ctrl+S) e pubblica una Nuova versione.',
        };
      }
      const rawMsg = String(res.message || res.error || '');
      if (/CalendarApp|permission|autorizz/i.test(rawMsg)) {
        return {
          ok: false,
          error: 'CALENDAR_PERMISSION',
          message:
            'Permesso Google Calendar non ancora autorizzato su Apps Script: apri script.google.com, scegli la funzione "getOrCreateWorkoutCalendar" in alto e premi "Esegui" una volta per accettare i permessi.',
        };
      }
      return {
        ok: false,
        error: res.error || 'CALENDAR_ERROR',
        message: rawMsg || 'Errore sincronizzazione Google Calendar',
      };
    }

    return {
      ok: true,
      synced: res.synced ?? 0,
      created: res.created ?? 0,
      updated: res.updated ?? 0,
      calendarName: res.calendarName ?? 'Workout',
    };
  } catch (err) {
    return {
      ok: false,
      error: 'NETWORK',
      message: err instanceof Error ? err.message : 'Connessione assente o errore Apps Script',
    };
  }
}

function mergeCycleData(
  remoteCycle: WorkoutDatabase['activeCycle'],
  localCycle: WorkoutDatabase['activeCycle'],
  dirtySet: Set<string>
): WorkoutDatabase['activeCycle'] {
  const localWeeksMap = new Map(localCycle.weeks.map((w) => [w.weekNumber, w]));

  return {
    ...remoteCycle,
    weeks: remoteCycle.weeks.map((remoteWeek) => {
      const localWeek = localWeeksMap.get(remoteWeek.weekNumber);
      if (!localWeek) return remoteWeek;

      const localDaysMap = new Map(localWeek.days.map((d) => [d.dayNumber, d]));
      let weekTouchedLocally = false;

      const mergedDays = remoteWeek.days.map((remoteDay) => {
        const localDay = localDaysMap.get(remoteDay.dayNumber);
        if (!localDay) return remoteDay;

        const dayKey = makeDayKey(remoteWeek.weekNumber, remoteDay.dayNumber);
        const shouldOverlay =
          dirtySet.has(dayKey) || (hasDayLoggedData(localDay) && !hasDayLoggedData(remoteDay));

        if (!shouldOverlay) return remoteDay;

        weekTouchedLocally = true;
        const localExById = new Map(localDay.exercises.map((e) => [e.id, e]));

        const mergedExercises = remoteDay.exercises.map((remoteEx, idx) => {
          const localEx = localExById.get(remoteEx.id) ?? localDay.exercises[idx];
          if (!localEx) return remoteEx;

          const localSetByNumber = new Map(localEx.sets.map((s) => [s.setNumber, s]));
          return {
            ...remoteEx,
            note: localEx.note,
            sets: remoteEx.sets.map((remoteSet) => {
              const localSet = localSetByNumber.get(remoteSet.setNumber);
              if (!localSet) return remoteSet;
              return {
                ...remoteSet,
                kg: localSet.kg,
                reps: localSet.reps,
                rir: localSet.rir,
                completed: localSet.completed,
              };
            }),
          };
        });

        return {
          ...remoteDay,
          date: localDay.date,
          status: localDay.status,
          warmupCompleted: localDay.warmupCompleted,
          lcaStatus: localDay.lcaStatus,
          sessionNote: localDay.sessionNote,
          exercises: mergedExercises,
        };
      });

      const anyDirtyInWeek =
        weekTouchedLocally ||
        localWeek.days.some((d) => dirtySet.has(makeDayKey(localWeek.weekNumber, d.dayNumber)));

      return {
        ...remoteWeek,
        bodyweightKg:
          anyDirtyInWeek && localWeek.bodyweightKg !== null
            ? localWeek.bodyweightKg
            : remoteWeek.bodyweightKg,
        lcaStatus: anyDirtyInWeek ? localWeek.lcaStatus : remoteWeek.lcaStatus,
        weeklyNotes: {
          ...remoteWeek.weeklyNotes,
          recovery:
            anyDirtyInWeek && localWeek.weeklyNotes.recovery
              ? localWeek.weeklyNotes.recovery
              : remoteWeek.weeklyNotes.recovery,
          kneeAndAnkle:
            anyDirtyInWeek && localWeek.weeklyNotes.kneeAndAnkle
              ? localWeek.weeklyNotes.kneeAndAnkle
              : remoteWeek.weeklyNotes.kneeAndAnkle,
        },
        days: mergedDays,
      };
    }),
  };
}

/**
 * Unisce in modo intelligente:
 * - Struttura PT da remoteDb (nuove settimane es. Settimana 3, nuovo mesociclo, target, cues, ptNextWeek)
 * - Dati reali registrati dall'atleta (abbinati per cycle.id così un vecchio ciclo non sovrascrive mai un nuovo mesociclo)
 */
export function mergeRemoteAndLocal(
  remoteDb: WorkoutDatabase,
  localDb: WorkoutDatabase,
  dirtyDayKeys: string[]
): WorkoutDatabase {
  const merged: WorkoutDatabase = structuredClone(remoteDb);
  merged.updatedAt = new Date().toISOString();
  merged.updatedBy = 'athlete';

  const dirtySet = new Set(dirtyDayKeys);

  if (merged.activeCycle.id === localDb.activeCycle.id) {
    merged.activeCycle = mergeCycleData(merged.activeCycle, localDb.activeCycle, dirtySet);
  } else if (Array.isArray(merged.archivedCycles)) {
    // Se il PT ha archiviato il ciclo che l'atleta stava usando in locale, applica le modifiche locali all'archivio corrispondente
    merged.archivedCycles = merged.archivedCycles.map((archived) =>
      archived && archived.id === localDb.activeCycle.id
        ? mergeCycleData(archived, localDb.activeCycle, dirtySet)
        : archived
    );
  }

  if (remoteDb.bodyMeasurements || localDb.bodyMeasurements) {
    const byId = new Map<string, NonNullable<WorkoutDatabase['bodyMeasurements']>[number]>();
    for (const m of remoteDb.bodyMeasurements ?? []) {
      byId.set(m.id, m);
    }
    for (const m of localDb.bodyMeasurements ?? []) {
      byId.set(m.id, m);
    }
    merged.bodyMeasurements = Array.from(byId.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
  }

  return merged;
}
