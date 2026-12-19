import {
  BookOpen,
  CheckCircle2,
  Cloud,
  CloudAlert,
  Dumbbell,
  Home,
  Loader2,
  Scale,
  Settings,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BodyMetricsSheet } from './components/BodyMetricsSheet';
import { ConflictDialog } from './components/ConflictDialog';
import { HistoryView } from './components/HistoryView';
import { HomeView } from './components/HomeView';
import { ProgramGuideView } from './components/ProgramGuideView';
import { RestTimerBar } from './components/RestTimerBar';
import { SessionView } from './components/SessionView';
import { SettingsSheet } from './components/SettingsSheet';
import {
  findNextSession,
  getLocalIsoDate,
  makeDayKey,
  resetTestLogs,
} from './lib/metrics';
import { shareOrDownloadWorkoutDb } from './lib/share';
import { primeAudioContext } from './lib/sound';
import {
  applyThemeToDocument,
  computeDbContentFingerprint,
  loadSyncConfig,
  loadTimerState,
  loadUiPrefs,
  loadWorkoutDbFromIdb,
  loadWorkoutDbSync,
  saveSyncConfig,
  saveTimerState,
  saveUiPrefs,
  saveWorkoutDb,
  validateWorkoutDb,
} from './lib/storage';
import {
  isSyncConfigured,
  mergeRemoteAndLocal,
  pullFromDrive,
  pushToDrive,
  syncCalendarViaAppsScript,
} from './lib/sync';
import type {
  ActiveTimerState,
  AppTab,
  BodyMeasurementEntry,
  LcaTrafficLight,
  SessionPointer,
  SetLog,
  SyncConfig,
  UiPrefs,
  WorkoutDatabase,
} from './types/workout';

const TAB_TITLES: Record<AppTab, string> = {
  home: 'Prossima Seduta',
  session: 'Seduta Attiva',
  guide: 'Scheda & Guida',
  history: 'Storico & Progressi',
};

export function App() {
  const [db, setDb] = useState<WorkoutDatabase>(() => loadWorkoutDbSync());
  const [prefs, setPrefs] = useState<UiPrefs>(() => loadUiPrefs());
  const [syncConfig, setSyncConfig] = useState<SyncConfig>(() => loadSyncConfig());
  const [timer, setTimer] = useState<ActiveTimerState | null>(() => loadTimerState());

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [homePreviewSession, setHomePreviewSession] = useState<SessionPointer>(() =>
    findNextSession(loadWorkoutDbSync())
  );
  const [activeWorkoutSession, setActiveWorkoutSession] = useState<SessionPointer>(() =>
    findNextSession(loadWorkoutDbSync())
  );
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [bodyMetricsOpen, setBodyMetricsOpen] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isCalendarSyncing, setIsCalendarSyncing] = useState<boolean>(false);
  const [calendarSyncError, setCalendarSyncError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; tone: 'info' | 'ok' | 'warn' | 'err' } | null>(null);
  const [conflictState, setConflictState] = useState<{
    remoteUpdatedAt: string | null;
    remoteDb: WorkoutDatabase | null;
  } | null>(null);

  const dbRef = useRef(db);
  dbRef.current = db;
  const syncConfigRef = useRef(syncConfig);
  syncConfigRef.current = syncConfig;

  const showToast = useCallback((text: string, tone: 'info' | 'ok' | 'warn' | 'err' = 'info') => {
    setToastMsg({ text, tone });
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3600);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  // Apply theme and listen to system preference changes
  useEffect(() => {
    applyThemeToDocument(prefs.theme);
    if (prefs.theme !== 'system' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyThemeToDocument('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [prefs.theme]);

  // Reconcile with IndexedDB on mount and bootstrap baseline fingerprint if clean
  useEffect(() => {
    let active = true;
    loadWorkoutDbFromIdb().then((idbData) => {
      if (!active) return;
      let resolvedDb = dbRef.current;
      if (idbData) {
        const localTs = Date.parse(dbRef.current.updatedAt || '');
        const idbTs = Date.parse(idbData.updatedAt || '');
        if (Number.isFinite(idbTs) && (!Number.isFinite(localTs) || idbTs > localTs)) {
          resolvedDb = idbData;
          dbRef.current = idbData;
          setDb(idbData);
        }
      }
      const cfg = syncConfigRef.current;
      if (!cfg.dirty && !cfg.lastSyncedFingerprint) {
        const nextCfg: SyncConfig = {
          ...cfg,
          lastSyncedFingerprint: computeDbContentFingerprint(resolvedDb),
        };
        syncConfigRef.current = nextCfg;
        saveSyncConfig(nextCfg);
        setSyncConfig(nextCfg);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Auto-pull latest PT updates on launch if configured, online, and no unsynced local changes
  useEffect(() => {
    const cfg = syncConfigRef.current;
    if (!isSyncConfigured(cfg) || cfg.dirty || !navigator.onLine) return;

    let cancelled = false;
    setIsSyncing(true);
    pullFromDrive(cfg).then(async (res) => {
      if (cancelled) return;
      setIsSyncing(false);
      if (res.ok && res.db) {
        dbRef.current = res.db;
        await saveWorkoutDb(res.db);
        setDb(res.db);
        const nextCfg: SyncConfig = {
          ...syncConfigRef.current,
          lastSyncedAt: new Date().toISOString(),
          lastRemoteUpdatedAt: res.updatedAt ?? res.db.updatedAt,
          lastSyncedFingerprint: computeDbContentFingerprint(res.db),
          dirty: false,
          dirtyDayKeys: [],
          lastSyncError: null,
        };
        syncConfigRef.current = nextCfg;
        saveSyncConfig(nextCfg);
        setSyncConfig(nextCfg);
      } else if (res.error) {
        const errCfg: SyncConfig = {
          ...syncConfigRef.current,
          lastSyncError: res.error,
        };
        syncConfigRef.current = errCfg;
        saveSyncConfig(errCfg);
        setSyncConfig(errCfg);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const persistDbChange = useCallback(
    (updater: (prev: WorkoutDatabase) => WorkoutDatabase, dirtyDayKey?: string) => {
      const prevDb = dbRef.current;
      const prevCfg = syncConfigRef.current;
      const baselineFingerprint =
        prevCfg.lastSyncedFingerprint ??
        (!prevCfg.dirty ? computeDbContentFingerprint(prevDb) : null);

      const updated = updater(prevDb);
      const nextFingerprint = computeDbContentFingerprint(updated);
      const isDirty =
        baselineFingerprint === null ? true : nextFingerprint !== baselineFingerprint;

      if (isDirty) {
        updated.updatedAt = new Date().toISOString();
        updated.updatedBy = 'athlete';
      } else if (prevCfg.lastRemoteUpdatedAt) {
        updated.updatedAt = prevCfg.lastRemoteUpdatedAt;
      }

      dbRef.current = updated;
      setDb(updated);
      void saveWorkoutDb(updated);

      const keys = new Set(isDirty ? prevCfg.dirtyDayKeys : []);
      if (isDirty && dirtyDayKey) keys.add(dirtyDayKey);
      const nextCfg: SyncConfig = {
        ...prevCfg,
        lastSyncedFingerprint: baselineFingerprint,
        dirty: isDirty,
        dirtyDayKeys: Array.from(keys),
      };
      syncConfigRef.current = nextCfg;
      saveSyncConfig(nextCfg);
      setSyncConfig(nextCfg);
    },
    []
  );

  // Timer controls
  const startRestTimer = useCallback((durationSec: number, exerciseName: string, setNumber: number) => {
    if (durationSec <= 0) return;
    const now = Date.now();
    const nextTimer: ActiveTimerState = {
      startedAtMs: now,
      endAtMs: now + durationSec * 1000,
      durationSec,
      exerciseName,
      setNumber,
    };
    saveTimerState(nextTimer);
    setTimer(nextTimer);
  }, []);

  const handleAdjustTimer = useCallback((deltaSec: number) => {
    setTimer((prev) => {
      if (!prev) return null;
      const now = Date.now();
      const nextEnd = Math.max(now + 1000, prev.endAtMs + deltaSec * 1000);
      const nextDuration = Math.max(prev.durationSec, Math.ceil((nextEnd - prev.startedAtMs) / 1000));
      const next: ActiveTimerState = {
        ...prev,
        endAtMs: nextEnd,
        durationSec: nextDuration,
      };
      saveTimerState(next);
      return next;
    });
  }, []);

  const handleSkipTimer = useCallback(() => {
    saveTimerState(null);
    setTimer(null);
  }, []);

  // Handlers for Workout mutations
  const handleStartWorkout = useCallback(
    (ptr: SessionPointer) => {
      setHomePreviewSession(ptr);
      setActiveWorkoutSession(ptr);
      persistDbChange((prev) => {
        const next = structuredClone(prev);
        const w = next.activeCycle.weeks.find((wk) => wk.weekNumber === ptr.weekNumber);
        const d = w?.days.find((dy) => dy.dayNumber === ptr.dayNumber);
        if (d) {
          if (d.status === 'planned') d.status = 'in_progress';
          if (!d.date) d.date = getLocalIsoDate();
        }
        return next;
      }, makeDayKey(ptr.weekNumber, ptr.dayNumber));
      setActiveTab('session');
    },
    [persistDbChange]
  );

  const handleUpdateLca = useCallback(
    (weekNumber: number, dayNumber: number, status: LcaTrafficLight) => {
      persistDbChange((prev) => {
        const next = structuredClone(prev);
        const w = next.activeCycle.weeks.find((wk) => wk.weekNumber === weekNumber);
        const d = w?.days.find((dy) => dy.dayNumber === dayNumber);
        if (w && d) {
          d.lcaStatus = status;
          w.lcaStatus = status;
        }
        return next;
      }, makeDayKey(weekNumber, dayNumber));
    },
    [persistDbChange]
  );

  const isDayEmptyOfUserLogs = (
    d: WorkoutDatabase['activeCycle']['weeks'][number]['days'][number]
  ): boolean => {
    if (d.warmupCompleted) return false;
    if (d.sessionNote.trim() !== '') return false;
    return d.exercises.every(
      (ex) =>
        ex.note.trim() === '' &&
        ex.sets.every((s) => !s.completed && s.kg === null && s.reps === null && s.rir === null)
    );
  };

  const handleToggleWarmup = useCallback(
    (weekNumber: number, dayNumber: number, completed: boolean) => {
      persistDbChange((prev) => {
        const next = structuredClone(prev);
        const w = next.activeCycle.weeks.find((wk) => wk.weekNumber === weekNumber);
        const d = w?.days.find((dy) => dy.dayNumber === dayNumber);
        if (d) {
          d.warmupCompleted = completed;
          if (completed) {
            if (d.status === 'planned') d.status = 'in_progress';
            if (!d.date) d.date = getLocalIsoDate();
          } else if (d.status === 'in_progress' && isDayEmptyOfUserLogs(d)) {
            d.status = 'planned';
            d.date = null;
          }
        }
        return next;
      }, makeDayKey(weekNumber, dayNumber));
    },
    [persistDbChange]
  );

  const handleUpdateSet = useCallback(
    (
      weekNumber: number,
      dayNumber: number,
      exerciseId: string,
      setNumber: number,
      patch: Partial<SetLog>,
      triggeredRestSec?: number
    ) => {
      if (patch.completed && triggeredRestSec) {
        primeAudioContext();
      }

      const currentEx = dbRef.current.activeCycle.weeks
        .find((wk) => wk.weekNumber === weekNumber)
        ?.days.find((dy) => dy.dayNumber === dayNumber)
        ?.exercises.find((e) => e.id === exerciseId);
      const exName = currentEx?.name ?? 'Recupero';

      persistDbChange((prev) => {
        const next = structuredClone(prev);
        const w = next.activeCycle.weeks.find((wk) => wk.weekNumber === weekNumber);
        const d = w?.days.find((dy) => dy.dayNumber === dayNumber);
        const ex = d?.exercises.find((e) => e.id === exerciseId);
        const set = ex?.sets.find((s) => s.setNumber === setNumber);
        if (d && ex && set) {
          Object.assign(set, patch);
          const hasAnyValue =
            set.completed || set.kg !== null || set.reps !== null || set.rir !== null;
          if (hasAnyValue) {
            if (d.status === 'planned') d.status = 'in_progress';
            if (!d.date) d.date = getLocalIsoDate();
          } else if (d.status === 'in_progress' && isDayEmptyOfUserLogs(d)) {
            d.status = 'planned';
            d.date = null;
          }
        }
        return next;
      }, makeDayKey(weekNumber, dayNumber));

      if (patch.completed && triggeredRestSec) {
        startRestTimer(triggeredRestSec, exName, setNumber);
      } else if (patch.completed === false) {
        setTimer((prevTimer) => {
          if (
            prevTimer &&
            prevTimer.exerciseName === exName &&
            prevTimer.setNumber === setNumber
          ) {
            saveTimerState(null);
            return null;
          }
          return prevTimer;
        });
      }
    },
    [persistDbChange, startRestTimer]
  );

  const handleUpdateExerciseNote = useCallback(
    (weekNumber: number, dayNumber: number, exerciseId: string, note: string) => {
      persistDbChange((prev) => {
        const next = structuredClone(prev);
        const w = next.activeCycle.weeks.find((wk) => wk.weekNumber === weekNumber);
        const d = w?.days.find((dy) => dy.dayNumber === dayNumber);
        const ex = d?.exercises.find((e) => e.id === exerciseId);
        if (d && ex) {
          ex.note = note;
          if (d.status === 'in_progress' && isDayEmptyOfUserLogs(d)) {
            d.status = 'planned';
            d.date = null;
          }
        }
        return next;
      }, makeDayKey(weekNumber, dayNumber));
    },
    [persistDbChange]
  );

  const handleUpdateSessionMeta = useCallback(
    (
      weekNumber: number,
      dayNumber: number,
      patch: { date?: string | null; sessionNote?: string }
    ) => {
      persistDbChange((prev) => {
        const next = structuredClone(prev);
        const w = next.activeCycle.weeks.find((wk) => wk.weekNumber === weekNumber);
        const d = w?.days.find((dy) => dy.dayNumber === dayNumber);
        if (d) {
          if (patch.date !== undefined) d.date = patch.date;
          if (patch.sessionNote !== undefined) d.sessionNote = patch.sessionNote;
          if (d.status === 'in_progress' && isDayEmptyOfUserLogs(d)) {
            d.status = 'planned';
            d.date = null;
          }
        }
        return next;
      }, makeDayKey(weekNumber, dayNumber));
    },
    [persistDbChange]
  );

  const handleUpdateWeeklyNotes = useCallback(
    (weekNumber: number, patch: { recovery?: string; kneeAndAnkle?: string }) => {
      persistDbChange((prev) => {
        const next = structuredClone(prev);
        const w = next.activeCycle.weeks.find((wk) => wk.weekNumber === weekNumber);
        if (w) {
          if (patch.recovery !== undefined) w.weeklyNotes.recovery = patch.recovery;
          if (patch.kneeAndAnkle !== undefined) w.weeklyNotes.kneeAndAnkle = patch.kneeAndAnkle;
        }
        return next;
      }, makeDayKey(weekNumber, 1));
    },
    [persistDbChange]
  );

  // Sync operations
  const executePush = useCallback(
    async (
      targetDb: WorkoutDatabase,
      force = false,
      successMessage = 'Sincronizzato con Google Drive!',
      syncCalendar = false
    ) => {
      const cfg = syncConfigRef.current;
      if (!isSyncConfigured(cfg)) {
        showToast('Salvato in locale. Configura Drive nelle Impostazioni.', 'info');
        return;
      }

      setIsSyncing(true);
      const res = await pushToDrive(cfg, targetDb, force, syncCalendar);
      setIsSyncing(false);

      if (res.ok && res.db) {
        dbRef.current = res.db;
        await saveWorkoutDb(res.db);
        setDb(res.db);
        const nowIso = new Date().toISOString();
        const calSyncedOk = Boolean(res.calendarSync?.ok);
        const nextCfg: SyncConfig = {
          ...syncConfigRef.current,
          lastSyncedAt: nowIso,
          lastRemoteUpdatedAt: res.updatedAt ?? res.db.updatedAt,
          lastSyncedFingerprint: computeDbContentFingerprint(res.db),
          lastCalendarSyncedAt: calSyncedOk
            ? nowIso
            : syncConfigRef.current.lastCalendarSyncedAt,
          dirty: false,
          dirtyDayKeys: [],
          lastSyncError: null,
        };
        syncConfigRef.current = nextCfg;
        saveSyncConfig(nextCfg);
        setSyncConfig(nextCfg);
        setConflictState(null);
        showToast(
          calSyncedOk ? `${successMessage} (+ Google Calendar)` : successMessage,
          'ok'
        );
      } else if (res.error === 'CONFLICT') {
        setConflictState({
          remoteUpdatedAt: res.remoteUpdatedAt ?? null,
          remoteDb: res.remoteDb ?? null,
        });
      } else {
        const errCfg: SyncConfig = {
          ...syncConfigRef.current,
          lastSyncError: res.message || 'Errore sincronizzazione',
        };
        syncConfigRef.current = errCfg;
        saveSyncConfig(errCfg);
        setSyncConfig(errCfg);
        showToast(res.message || 'Salvato in locale (Drive non raggiungibile)', 'warn');
      }
    },
    [showToast]
  );

  const handleSyncGoogleCalendar = useCallback(async () => {
    const cfg = syncConfigRef.current;
    if (!isSyncConfigured(cfg)) {
      setSettingsOpen(true);
      showToast('Configura prima Apps Script nelle Impostazioni.', 'info');
      return;
    }

    setCalendarSyncError(null);
    setIsCalendarSyncing(true);
    const res = await syncCalendarViaAppsScript(cfg, dbRef.current);
    setIsCalendarSyncing(false);

    if (res.ok) {
      const nextCfg: SyncConfig = {
        ...syncConfigRef.current,
        lastCalendarSyncedAt: new Date().toISOString(),
        lastSyncError: null,
      };
      syncConfigRef.current = nextCfg;
      saveSyncConfig(nextCfg);
      setSyncConfig(nextCfg);

      const created = res.created ?? 0;
      const updated = res.updated ?? 0;
      const total = res.synced ?? 0;
      if (total === 0) {
        showToast('Nessuna seduta con data da sincronizzare su Google Calendar.', 'info');
      } else if (created > 0 || updated > 0) {
        showToast(
          `Google Calendar "${res.calendarName ?? 'Workout'}" aggiornato (${created} nuove, ${updated} modificate).`,
          'ok'
        );
      } else {
        showToast(
          `Google Calendar "${res.calendarName ?? 'Workout'}" già allineato (${total} sedute).`,
          'ok'
        );
      }
    } else {
      const msg = res.message || 'Errore sincronizzazione Google Calendar.';
      setCalendarSyncError(msg);
      showToast(msg, 'warn');
    }
  }, [showToast]);

  const handleAddMeasurement = useCallback(
    async (entry: Omit<BodyMeasurementEntry, 'id'>) => {
      const prevDb = dbRef.current;
      const prevCfg = syncConfigRef.current;
      const baselineFingerprint =
        prevCfg.lastSyncedFingerprint ??
        (!prevCfg.dirty ? computeDbContentFingerprint(prevDb) : null);

      const id = `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const next = structuredClone(prevDb);
      next.updatedAt = new Date().toISOString();
      next.updatedBy = 'athlete';
      next.bodyMeasurements = [...(next.bodyMeasurements ?? []), { id, ...entry }].sort((a, b) =>
        b.date.localeCompare(a.date)
      );

      // Mantieni allineato anche il peso della settimana corrente nel JSON per il PT
      if (entry.bodyweightKg !== null) {
        const cur = findNextSession(next);
        const wk = next.activeCycle.weeks.find((w) => w.weekNumber === cur.weekNumber);
        if (wk) {
          wk.bodyweightKg = entry.bodyweightKg;
        }
      }

      dbRef.current = next;
      setDb(next);
      await saveWorkoutDb(next);
      const nextCfg: SyncConfig = {
        ...prevCfg,
        lastSyncedFingerprint: baselineFingerprint,
        dirty: true,
      };
      syncConfigRef.current = nextCfg;
      saveSyncConfig(nextCfg);
      setSyncConfig(nextCfg);

      if (isSyncConfigured(nextCfg) && navigator.onLine) {
        await executePush(next, false, 'Misurazione salvata e sincronizzata su Drive!');
      } else {
        showToast('Misurazione salvata sul telefono!', 'ok');
      }
    },
    [executePush, showToast]
  );

  const handleDeleteMeasurement = useCallback(
    async (id: string) => {
      const prevDb = dbRef.current;
      const prevCfg = syncConfigRef.current;
      const baselineFingerprint =
        prevCfg.lastSyncedFingerprint ??
        (!prevCfg.dirty ? computeDbContentFingerprint(prevDb) : null);

      const next = structuredClone(prevDb);
      next.bodyMeasurements = (next.bodyMeasurements ?? []).filter((m) => m.id !== id);
      const isDirty =
        baselineFingerprint === null
          ? true
          : computeDbContentFingerprint(next) !== baselineFingerprint;
      if (isDirty) {
        next.updatedAt = new Date().toISOString();
        next.updatedBy = 'athlete';
      } else if (prevCfg.lastRemoteUpdatedAt) {
        next.updatedAt = prevCfg.lastRemoteUpdatedAt;
      }

      dbRef.current = next;
      setDb(next);
      await saveWorkoutDb(next);
      const nextCfg: SyncConfig = {
        ...prevCfg,
        lastSyncedFingerprint: baselineFingerprint,
        dirty: isDirty,
        dirtyDayKeys: isDirty ? prevCfg.dirtyDayKeys : [],
      };
      syncConfigRef.current = nextCfg;
      saveSyncConfig(nextCfg);
      setSyncConfig(nextCfg);

      if (isDirty && isSyncConfigured(nextCfg) && navigator.onLine) {
        await executePush(next, false, 'Misurazione rimossa e sincronizzata su Drive.');
      } else {
        showToast('Misurazione rimossa.', 'info');
      }
    },
    [executePush, showToast]
  );

  const handleCancelSession = useCallback(
    async (weekNumber: number, dayNumber: number, stayOnCurrentTab = false) => {
      const prevDb = dbRef.current;
      const prevCfg = syncConfigRef.current;
      const baselineFingerprint =
        prevCfg.lastSyncedFingerprint ??
        (!prevCfg.dirty ? computeDbContentFingerprint(prevDb) : null);

      const next = structuredClone(prevDb);
      const w = next.activeCycle.weeks.find((wk) => wk.weekNumber === weekNumber);
      const d = w?.days.find((dy) => dy.dayNumber === dayNumber);
      if (d) {
        d.date = null;
        d.status = 'planned';
        d.warmupCompleted = false;
        d.lcaStatus = 'Verde';
        d.sessionNote = '';
        d.exercises = d.exercises.map((ex) => ({
          ...ex,
          note: '',
          sets: ex.sets.map((s) => ({
            ...s,
            kg: null,
            reps: null,
            rir: null,
            completed: false,
          })),
        }));
      }

      const isDirty =
        baselineFingerprint === null
          ? isSyncConfigured(prevCfg)
          : computeDbContentFingerprint(next) !== baselineFingerprint;
      if (isDirty) {
        next.updatedAt = new Date().toISOString();
        next.updatedBy = 'athlete';
      } else if (prevCfg.lastRemoteUpdatedAt) {
        next.updatedAt = prevCfg.lastRemoteUpdatedAt;
      }

      handleSkipTimer();
      dbRef.current = next;
      setDb(next);
      await saveWorkoutDb(next);

      const nextPtr = findNextSession(next);
      setHomePreviewSession(nextPtr);
      setActiveWorkoutSession(nextPtr);
      if (!stayOnCurrentTab) {
        setActiveTab('home');
      }

      const keys = new Set(isDirty ? prevCfg.dirtyDayKeys : []);
      if (isDirty) keys.add(makeDayKey(weekNumber, dayNumber));
      const nextCfg: SyncConfig = {
        ...prevCfg,
        lastSyncedFingerprint: baselineFingerprint,
        dirty: isDirty,
        dirtyDayKeys: Array.from(keys),
      };
      syncConfigRef.current = nextCfg;
      saveSyncConfig(nextCfg);
      setSyncConfig(nextCfg);

      if (isDirty && isSyncConfigured(nextCfg) && navigator.onLine) {
        await executePush(
          next,
          false,
          'Seduta azzerata e riportata a In programma.',
          prefs.autoSyncCalendar
        );
      } else {
        showToast('Seduta azzerata e riportata a In programma.', 'info');
      }
    },
    [executePush, handleSkipTimer, prefs.autoSyncCalendar, showToast]
  );

  const handleManualPull = useCallback(
    async (overrideConfig?: SyncConfig) => {
      const cfg = overrideConfig ?? syncConfigRef.current;
      if (!isSyncConfigured(cfg)) {
        setSettingsOpen(true);
        return;
      }
      setIsSyncing(true);
      const res = await pullFromDrive(cfg);
      setIsSyncing(false);

      if (res.ok && res.db) {
        const remoteFingerprint = computeDbContentFingerprint(res.db);
        const finalDb = cfg.dirty
          ? mergeRemoteAndLocal(res.db, dbRef.current, cfg.dirtyDayKeys)
          : res.db;
        const isStillDirty = cfg.dirty && computeDbContentFingerprint(finalDb) !== remoteFingerprint;
        dbRef.current = finalDb;
        await saveWorkoutDb(finalDb);
        setDb(finalDb);
        const nextCfg: SyncConfig = {
          ...cfg,
          lastSyncedAt: new Date().toISOString(),
          lastRemoteUpdatedAt: res.updatedAt ?? res.db.updatedAt,
          lastSyncedFingerprint: remoteFingerprint,
          dirty: isStillDirty,
          dirtyDayKeys: isStillDirty ? cfg.dirtyDayKeys : [],
          lastSyncError: null,
        };
        syncConfigRef.current = nextCfg;
        saveSyncConfig(nextCfg);
        setSyncConfig(nextCfg);
        showToast(
          isStillDirty
            ? 'Scheda aggiornata da Drive (dati locali preservati)'
            : 'Dati scaricati da Google Drive!',
          'ok'
        );
      } else {
        const errCfg: SyncConfig = {
          ...cfg,
          lastSyncError: res.error || 'Errore download da Drive',
        };
        syncConfigRef.current = errCfg;
        saveSyncConfig(errCfg);
        setSyncConfig(errCfg);
        showToast(res.error || 'Errore connessione Drive', 'err');
      }
    },
    [showToast]
  );

  const handleSaveAndSyncSession = useCallback(
    async (weekNumber: number, dayNumber: number) => {
      const prevDb = dbRef.current;
      const prevCfg = syncConfigRef.current;
      const baselineFingerprint =
        prevCfg.lastSyncedFingerprint ??
        (!prevCfg.dirty ? computeDbContentFingerprint(prevDb) : null);

      const next = structuredClone(prevDb);
      next.updatedAt = new Date().toISOString();
      next.updatedBy = 'athlete';
      const w = next.activeCycle.weeks.find((wk) => wk.weekNumber === weekNumber);
      const d = w?.days.find((dy) => dy.dayNumber === dayNumber);
      if (d) {
        d.status = 'completed';
        if (!d.date) d.date = getLocalIsoDate();
      }
      dbRef.current = next;
      setDb(next);
      await saveWorkoutDb(next);

      const keys = new Set(prevCfg.dirtyDayKeys);
      keys.add(makeDayKey(weekNumber, dayNumber));
      const nextCfg: SyncConfig = {
        ...prevCfg,
        lastSyncedFingerprint: baselineFingerprint,
        dirty: true,
        dirtyDayKeys: Array.from(keys),
      };
      syncConfigRef.current = nextCfg;
      saveSyncConfig(nextCfg);
      setSyncConfig(nextCfg);

      const nextPtr = findNextSession(next);
      setHomePreviewSession(nextPtr);
      await executePush(
        next,
        false,
        'Seduta salvata e sincronizzata su Drive!',
        prefs.autoSyncCalendar
      );
    },
    [executePush, prefs.autoSyncCalendar]
  );

  const handleSyncChipClick = () => {
    if (!isSyncConfigured(syncConfig)) {
      setSettingsOpen(true);
      return;
    }
    if (syncConfig.dirty) {
      void executePush(db, false);
    } else {
      void handleManualPull();
    }
  };

  // Settings handlers
  const handleUpdatePrefs = (patch: Partial<UiPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveUiPrefs(next);
      return next;
    });
  };

  const handleSaveSyncConfig = (url: string, token: string, testAfterSave: boolean) => {
    const trimmedUrl = url.trim();
    const trimmedToken = token.trim();
    const endpointChanged =
      trimmedUrl !== syncConfigRef.current.scriptUrl ||
      trimmedToken !== syncConfigRef.current.secretToken;
    const nextCfg: SyncConfig = {
      ...syncConfigRef.current,
      scriptUrl: trimmedUrl,
      secretToken: trimmedToken,
      lastSyncedFingerprint: endpointChanged
        ? null
        : syncConfigRef.current.lastSyncedFingerprint,
      lastSyncError: null,
    };
    syncConfigRef.current = nextCfg;
    saveSyncConfig(nextCfg);
    setSyncConfig(nextCfg);
    if (testAfterSave) {
      if (!isSyncConfigured(nextCfg)) {
        showToast('Inserisci un URL https:// e un PIN valido.', 'warn');
        return;
      }
      void handleManualPull(nextCfg);
    } else {
      showToast('Configurazione salvata localmente.', 'ok');
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workout_db_${getLocalIsoDate()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup workout_db.json esportato.', 'ok');
  };

  const handleShareJson = async () => {
    const outcome = await shareOrDownloadWorkoutDb(db);
    if (outcome === 'shared') {
      showToast('File workout_db.json condiviso!', 'ok');
    } else if (outcome === 'downloaded') {
      showToast('Backup workout_db.json scaricato.', 'ok');
    }
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!validateWorkoutDb(parsed)) {
        showToast('File JSON non compatibile con schemaVersion 1.', 'err');
        return;
      }
      const prevCfg = syncConfigRef.current;
      const baselineFingerprint =
        prevCfg.lastSyncedFingerprint ??
        (!prevCfg.dirty ? computeDbContentFingerprint(dbRef.current) : null);
      const isDirty =
        baselineFingerprint === null
          ? true
          : computeDbContentFingerprint(parsed) !== baselineFingerprint;

      dbRef.current = parsed;
      await saveWorkoutDb(parsed);
      setDb(parsed);
      const nextPtr = findNextSession(parsed);
      setHomePreviewSession(nextPtr);
      setActiveWorkoutSession(nextPtr);
      const nextCfg: SyncConfig = {
        ...prevCfg,
        lastSyncedFingerprint: baselineFingerprint,
        dirty: isDirty,
        dirtyDayKeys: isDirty ? prevCfg.dirtyDayKeys : [],
      };
      syncConfigRef.current = nextCfg;
      saveSyncConfig(nextCfg);
      setSyncConfig(nextCfg);
      showToast('Database importato con successo!', 'ok');
    } catch {
      showToast('Impossibile leggere il file JSON selezionato.', 'err');
    }
  };

  const handleResetTestLogs = () => {
    const prevDb = dbRef.current;
    const prevCfg = syncConfigRef.current;
    const baselineFingerprint =
      prevCfg.lastSyncedFingerprint ??
      (!prevCfg.dirty ? computeDbContentFingerprint(prevDb) : null);

    const cleaned = resetTestLogs(prevDb);
    const isDirty =
      baselineFingerprint === null
        ? isSyncConfigured(prevCfg)
        : computeDbContentFingerprint(cleaned) !== baselineFingerprint;

    dbRef.current = cleaned;
    void saveWorkoutDb(cleaned);
    setDb(cleaned);
    const nextPtr = findNextSession(cleaned);
    setHomePreviewSession(nextPtr);
    setActiveWorkoutSession(nextPtr);
    handleSkipTimer();
    const nextCfg: SyncConfig = {
      ...prevCfg,
      lastSyncedFingerprint: baselineFingerprint,
      dirty: isDirty,
      dirtyDayKeys: isDirty
        ? cleaned.activeCycle.weeks.flatMap((w) =>
            w.days.map((d) => makeDayKey(w.weekNumber, d.dayNumber))
          )
        : [],
    };
    syncConfigRef.current = nextCfg;
    saveSyncConfig(nextCfg);
    setSyncConfig(nextCfg);
    setSettingsOpen(false);
    showToast('Dati di test azzerati · Scheda PT pronta!', 'ok');
  };

  const hasInProgressSession = useMemo(
    () =>
      db.activeCycle.weeks.some((w) =>
        w.days.some((d) => d.status === 'in_progress')
      ),
    [db.activeCycle.weeks]
  );

  // Sync chip appearance (compatto per lasciare spazio a Profilo & Misure + Impostazioni su mobile)
  const configured = isSyncConfigured(syncConfig);
  const syncChip = (() => {
    if (isSyncing) {
      return {
        label: 'Sync...',
        title: 'Sincronizzazione con Google Drive in corso',
        bg: 'var(--md-primary-container)',
        text: 'var(--md-on-primary-container)',
        Icon: Loader2,
        spin: true,
      };
    }
    if (!configured) {
      return {
        label: 'Locale',
        title: 'Modalità locale · Tocca per collegare Google Drive',
        bg: 'var(--md-surface-container)',
        text: 'var(--md-on-surface-variant)',
        Icon: Cloud,
        spin: false,
      };
    }
    if (syncConfig.lastSyncError) {
      return {
        label: 'Errore',
        title: `Errore sincronizzazione: ${syncConfig.lastSyncError}`,
        bg: 'var(--lca-rosso-bg)',
        text: 'var(--lca-rosso-text)',
        Icon: CloudAlert,
        spin: false,
      };
    }
    if (syncConfig.dirty) {
      return {
        label: 'Invia',
        title: 'Modifiche locali da inviare su Google Drive',
        bg: 'var(--lca-giallo-bg)',
        text: 'var(--lca-giallo-text)',
        Icon: CloudAlert,
        spin: false,
      };
    }
    return {
      label: 'Sync OK',
      title: 'Sincronizzato con Google Drive',
      bg: 'var(--lca-verde-bg)',
      text: 'var(--lca-verde-text)',
      Icon: CheckCircle2,
      spin: false,
    };
  })();

  const SyncIcon = syncChip.Icon;

  const navItems: Array<{
    tab: AppTab;
    label: string;
    icon: typeof Home;
    dot?: boolean;
  }> = [
    { tab: 'home', label: 'Home', icon: Home },
    {
      tab: 'session',
      label: 'Seduta',
      icon: Dumbbell,
      dot: hasInProgressSession || timer !== null,
    },
    { tab: 'guide', label: 'Scheda', icon: BookOpen },
    { tab: 'history', label: 'Storico', icon: TrendingUp },
  ];

  return (
    <div
      className="min-h-screen flex flex-col md:pl-20 lg:pl-60"
      style={{ backgroundColor: 'var(--md-bg)', color: 'var(--md-on-surface)' }}
    >
      {/* Material 3 Navigation Rail / Sidebar (Tablet & Desktop >= md) */}
      <aside
        aria-label="Navigazione desktop"
        className="hidden md:flex fixed inset-y-0 left-0 z-30 w-20 lg:w-60 flex-col border-r py-4 px-2.5 lg:px-4"
        style={{
          backgroundColor: 'var(--md-surface)',
          borderColor: 'var(--md-outline-variant)',
        }}
      >
        <div className="flex items-center justify-center lg:justify-start gap-3 px-1 pb-6">
          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: 'var(--md-primary)',
              color: 'var(--md-on-primary)',
            }}
          >
            <Dumbbell className="w-5 h-5" />
          </div>
          <div className="hidden lg:block min-w-0">
            <p className="text-sm font-bold leading-tight truncate">Workout</p>
            <p className="text-[11px] truncate" style={{ color: 'var(--md-on-surface-variant)' }}>
              {db.athlete.name} · {db.activeCycle.title.replace('Mesociclo ', 'M')}
            </p>
          </div>
        </div>

        <nav className="flex-1 flex flex-col gap-1.5" aria-label="Menu principale desktop">
          {navItems.map(({ tab, label, icon: Icon, dot }) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                id={`rail-nav-${tab}`}
                type="button"
                onClick={() => setActiveTab(tab)}
                aria-current={active ? 'page' : undefined}
                title={label}
                className="md-pill-btn w-full min-h-[48px] px-2 lg:px-4 py-2 flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-1 lg:gap-3 cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--md-secondary-container)' : 'transparent',
                  color: active
                    ? 'var(--md-on-secondary-container)'
                    : 'var(--md-on-surface-variant)',
                }}
              >
                <span className="relative flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                  {dot && (
                    <span
                      className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full"
                      style={{ backgroundColor: 'var(--lca-verde-active)' }}
                    />
                  )}
                </span>
                <span className="text-[11px] lg:text-sm font-semibold">{label}</span>
              </button>
            );
          })}
        </nav>

        <div
          className="hidden lg:block pt-4 border-t text-[11px] px-2 leading-relaxed"
          style={{
            borderColor: 'var(--md-outline-variant)',
            color: 'var(--md-on-surface-variant)',
          }}
        >
          <p className="font-semibold" style={{ color: 'var(--md-on-surface)' }}>
            {db.activeCycle.title}
          </p>
          <p>Scala {db.athlete.effortScale} · {db.activeCycle.frequencyPerWeek} sedute/sett.</p>
        </div>
      </aside>

      {/* Top App Bar (Material 3) */}
      <header
        className="sticky top-0 z-20 pt-safe border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--md-bg) 88%, transparent)',
          borderColor: 'var(--md-outline-variant)',
        }}
      >
        <div className="mx-auto max-w-6xl px-4 md:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--md-primary)',
                color: 'var(--md-on-primary)',
              }}
            >
              <Dumbbell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm md:text-base font-bold leading-tight truncate">
                {TAB_TITLES[activeTab]}
              </p>
              <p className="text-[11px] md:text-xs truncate" style={{ color: 'var(--md-on-surface-variant)' }}>
                {db.athlete.name} · {db.activeCycle.title.replace('Mesociclo ', 'M')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
            <button
              id="btn-sync-status"
              type="button"
              onClick={handleSyncChipClick}
              title={syncChip.title}
              aria-label={syncChip.title}
              className="md-pill-btn h-9 px-2.5 md:px-3.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: syncChip.bg,
                color: syncChip.text,
              }}
            >
              <SyncIcon className={`w-3.5 h-3.5 ${syncChip.spin ? 'animate-spin' : ''}`} />
              <span>{syncChip.label}</span>
            </button>

            <button
              id="btn-open-body-metrics"
              type="button"
              onClick={() => setBodyMetricsOpen(true)}
              title="Profilo, Peso & Misure Corporee"
              aria-label="Apri Profilo, Peso e Misure Corporee"
              className="w-9 h-9 md:w-auto md:px-3 rounded-full flex items-center justify-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                color: 'var(--md-on-surface)',
              }}
            >
              <Scale className="w-[18px] h-[18px]" />
              <span className="hidden md:inline text-xs font-semibold">Misure</span>
            </button>

            <button
              id="btn-open-settings"
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Impostazioni & Sync Drive"
              aria-label="Apri impostazioni e sync Google Drive"
              className="w-9 h-9 md:w-auto md:px-3 rounded-full flex items-center justify-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                color: 'var(--md-on-surface)',
              }}
            >
              <Settings className="w-[18px] h-[18px]" />
              <span className="hidden md:inline text-xs font-semibold">Impostazioni</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main
        className={`flex-1 mx-auto w-full max-w-6xl px-4 md:px-6 lg:px-8 pt-4 md:pt-6 ${
          timer ? 'pb-40 md:pb-28' : 'pb-24 md:pb-10'
        }`}
      >
        {activeTab === 'home' && (
          <HomeView
            db={db}
            selectedSession={homePreviewSession}
            sequentialLock={prefs.sequentialLock}
            onSelectSession={setHomePreviewSession}
            onStartWorkout={handleStartWorkout}
          />
        )}

        {activeTab === 'session' && (
          <SessionView
            db={db}
            selectedSession={activeWorkoutSession}
            isSyncing={isSyncing}
            isDriveConfigured={configured}
            onToggleWarmup={handleToggleWarmup}
            onUpdateSet={handleUpdateSet}
            onUpdateExerciseNote={handleUpdateExerciseNote}
            onUpdateLca={handleUpdateLca}
            onUpdateSessionMeta={handleUpdateSessionMeta}
            onUpdateWeeklyNotes={handleUpdateWeeklyNotes}
            onSaveAndSync={handleSaveAndSyncSession}
            onCancelSession={(w, d) => void handleCancelSession(w, d)}
            onShareJson={() => void handleShareJson()}
          />
        )}

        {activeTab === 'guide' && (
          <ProgramGuideView db={db} sequentialLock={prefs.sequentialLock} />
        )}

        {activeTab === 'history' && (
          <HistoryView
            db={db}
            isDriveConfigured={configured}
            isCalendarSyncing={isCalendarSyncing}
            lastCalendarSyncedAt={syncConfig.lastCalendarSyncedAt}
            calendarSyncError={calendarSyncError}
            onOpenSession={(ptr) => {
              setActiveWorkoutSession(ptr);
              setHomePreviewSession(ptr);
              setActiveTab('session');
            }}
            onDeleteSession={(w, d) => void handleCancelSession(w, d, true)}
            onSyncGoogleCalendar={() => void handleSyncGoogleCalendar()}
            onDismissCalendarError={() => setCalendarSyncError(null)}
            onOpenSettings={() => setSettingsOpen(true)}
            onShowToast={showToast}
          />
        )}
      </main>

      {/* Snackbar Toast */}
      {toastMsg && (
        <div
          className="fixed left-4 right-4 md:left-20 lg:left-60 z-40 pointer-events-none flex justify-center"
          style={{
            bottom: timer
              ? 'calc(9.5rem + env(safe-area-inset-bottom))'
              : 'calc(5.25rem + env(safe-area-inset-bottom))',
          }}
        >
          <div
            role="status"
            aria-live="polite"
            className="max-w-md rounded-2xl px-4 py-2.5 text-xs font-semibold border pointer-events-auto"
            style={{
              backgroundColor:
                toastMsg.tone === 'ok'
                  ? 'var(--lca-verde-bg)'
                  : toastMsg.tone === 'warn'
                    ? 'var(--lca-giallo-bg)'
                    : toastMsg.tone === 'err'
                      ? 'var(--lca-rosso-bg)'
                      : 'var(--md-surface)',
              color:
                toastMsg.tone === 'ok'
                  ? 'var(--lca-verde-text)'
                  : toastMsg.tone === 'warn'
                    ? 'var(--lca-giallo-text)'
                    : toastMsg.tone === 'err'
                      ? 'var(--lca-rosso-text)'
                      : 'var(--md-on-surface)',
              borderColor: 'var(--md-outline-variant)',
              boxShadow: 'var(--md-shadow-elevated)',
            }}
          >
            {toastMsg.text}
          </div>
        </div>
      )}

      {/* Automatic Rest Timer Bar */}
      <RestTimerBar
        timer={timer}
        soundEnabled={prefs.soundEnabled}
        vibrationEnabled={prefs.vibrationEnabled}
        onAdjust={handleAdjustTimer}
        onSkip={handleSkipTimer}
      />

      {/* Material 3 Bottom Navigation Bar (Mobile < md) */}
      <nav
        aria-label="Navigazione principale"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t pb-safe"
        style={{
          backgroundColor: 'var(--md-surface)',
          borderColor: 'var(--md-outline-variant)',
        }}
      >
        <div className="mx-auto max-w-xl grid grid-cols-4 h-[72px] px-2 items-center">
          {navItems.map(({ tab, label, icon: Icon, dot }) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                id={`nav-${tab}`}
                type="button"
                onClick={() => setActiveTab(tab)}
                aria-current={active ? 'page' : undefined}
                className="flex flex-col items-center justify-center gap-1 h-full cursor-pointer"
              >
                <span
                  className="relative w-14 h-8 rounded-full flex items-center justify-center transition-colors"
                  style={{
                    backgroundColor: active
                      ? 'var(--md-secondary-container)'
                      : 'transparent',
                    color: active
                      ? 'var(--md-on-secondary-container)'
                      : 'var(--md-on-surface-variant)',
                  }}
                >
                  <Icon className="w-5 h-5" />
                  {dot && (
                    <span
                      className="absolute top-1.5 right-3 w-2 h-2 rounded-full"
                      style={{ backgroundColor: 'var(--lca-verde-active)' }}
                    />
                  )}
                </span>
                <span
                  className="text-[11px] font-semibold"
                  style={{
                    color: active
                      ? 'var(--md-on-surface)'
                      : 'var(--md-on-surface-variant)',
                  }}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Body Metrics & Profile Sheet */}
      <BodyMetricsSheet
        open={bodyMetricsOpen}
        db={db}
        isSyncing={isSyncing}
        isDriveConfigured={configured}
        onClose={() => setBodyMetricsOpen(false)}
        onAddMeasurement={(entry) => void handleAddMeasurement(entry)}
        onDeleteMeasurement={(id) => void handleDeleteMeasurement(id)}
      />

      {/* Settings & Drive Config Sheet */}
      <SettingsSheet
        open={settingsOpen}
        prefs={prefs}
        syncConfig={syncConfig}
        isSyncing={isSyncing}
        isCalendarSyncing={isCalendarSyncing}
        onClose={() => setSettingsOpen(false)}
        onUpdatePrefs={handleUpdatePrefs}
        onSaveSyncConfig={handleSaveSyncConfig}
        onManualPull={() => void handleManualPull()}
        onManualPush={() => void executePush(db, false)}
        onSyncGoogleCalendar={() => void handleSyncGoogleCalendar()}
        onExportJson={handleExportJson}
        onShareJson={() => void handleShareJson()}
        onImportJson={(f) => void handleImportJson(f)}
        onResetTestLogs={handleResetTestLogs}
        onShowToast={showToast}
      />

      {/* Drive Conflict Resolution Dialog */}
      <ConflictDialog
        remoteUpdatedAt={conflictState?.remoteUpdatedAt ?? null}
        remoteDb={conflictState?.remoteDb ?? null}
        isBusy={isSyncing}
        onMergeAndPush={() => {
          if (!conflictState?.remoteDb) return;
          const merged = mergeRemoteAndLocal(
            conflictState.remoteDb,
            db,
            syncConfig.dirtyDayKeys
          );
          dbRef.current = merged;
          void saveWorkoutDb(merged);
          setDb(merged);
          void executePush(merged, true);
        }}
        onAcceptRemote={() => {
          if (!conflictState?.remoteDb) return;
          const remote = conflictState.remoteDb;
          dbRef.current = remote;
          void saveWorkoutDb(remote);
          setDb(remote);
          const nextCfg: SyncConfig = {
            ...syncConfig,
            lastSyncedAt: new Date().toISOString(),
            lastRemoteUpdatedAt: conflictState.remoteUpdatedAt ?? remote.updatedAt,
            lastSyncedFingerprint: computeDbContentFingerprint(remote),
            dirty: false,
            dirtyDayKeys: [],
            lastSyncError: null,
          };
          syncConfigRef.current = nextCfg;
          saveSyncConfig(nextCfg);
          setSyncConfig(nextCfg);
          setConflictState(null);
          showToast('Versione di Google Drive caricata sul telefono.', 'ok');
        }}
        onForcePushLocal={() => {
          void executePush(db, true);
        }}
        onCancel={() => setConflictState(null)}
      />
    </div>
  );
}

export default App;
