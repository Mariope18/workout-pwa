import defaultWorkoutDbRaw from '../data/defaultWorkoutDb.json';
import type {
  ActiveTimerState,
  SyncConfig,
  ThemeMode,
  UiPrefs,
  WorkoutDatabase,
} from '../types/workout';

const DB_MIRROR_KEY = 'workout_pwa_db_mirror';
const PREFS_KEY = 'workout_pwa_prefs';
const SYNC_KEY = 'workout_pwa_sync_config';
const TIMER_KEY = 'workout_pwa_active_timer';

const IDB_NAME = 'workout_pwa_db';
const IDB_STORE = 'kv';
const IDB_KEY = 'workout_db';

export const DEFAULT_UI_PREFS: UiPrefs = {
  theme: 'system',
  soundEnabled: true,
  vibrationEnabled: true,
  sequentialLock: true,
  autoSyncCalendar: true,
};

export const DEFAULT_SYNC_CONFIG: SyncConfig = {
  scriptUrl: '',
  secretToken: '',
  lastSyncedAt: null,
  lastRemoteUpdatedAt: null,
  lastSyncedFingerprint: null,
  lastCalendarSyncedAt: null,
  dirty: false,
  dirtyDayKeys: [],
  lastSyncError: null,
};

function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableSerialize).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableSerialize(obj[k])}`).join(',')}}`;
}

/**
 * Fingerprint deterministico del contenuto reale del DB (esclusi updatedAt/updatedBy).
 * Permette di sapere se lo stato locale coincide esattamente con l'ultima versione sincronizzata.
 */
export function computeDbContentFingerprint(db: WorkoutDatabase): string {
  const canonical = stableSerialize({
    schemaVersion: db.schemaVersion,
    athlete: db.athlete,
    activeCycle: db.activeCycle,
    archivedCycles: db.archivedCycles ?? [],
    bodyMeasurements: db.bodyMeasurements ?? [],
  });

  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    const c = canonical.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + ((i & 0xff) + 1);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${canonical.length}:${(h1 >>> 0).toString(16).padStart(8, '0')}:${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function getDefaultWorkoutDb(): WorkoutDatabase {
  return structuredClone(defaultWorkoutDbRaw as unknown as WorkoutDatabase);
}

export function validateWorkoutDb(input: unknown): input is WorkoutDatabase {
  if (!input || typeof input !== 'object') return false;
  const obj = input as Partial<WorkoutDatabase>;
  if (obj.schemaVersion !== 1) return false;
  if (!obj.athlete || typeof obj.athlete !== 'object') return false;
  if (!obj.activeCycle || !Array.isArray(obj.activeCycle.weeks)) return false;
  if (obj.activeCycle.weeks.length === 0) return false;
  return true;
}

export function loadWorkoutDbSync(): WorkoutDatabase {
  try {
    const raw = localStorage.getItem(DB_MIRROR_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (validateWorkoutDb(parsed)) {
        return parsed;
      }
    }
  } catch {
    // fallback to default bundled JSON
  }
  return getDefaultWorkoutDb();
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

export async function loadWorkoutDbFromIdb(): Promise<WorkoutDatabase | null> {
  try {
    const idb = await openIdb();
    return await new Promise<WorkoutDatabase | null>((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        if (validateWorkoutDb(req.result)) {
          resolve(req.result);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveWorkoutDb(db: WorkoutDatabase): Promise<void> {
  try {
    localStorage.setItem(DB_MIRROR_KEY, JSON.stringify(db));
  } catch {
    // ignore quota error on mirror if IDB succeeds
  }
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(db, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // localStorage mirror already holds state
  }
}

export function loadUiPrefs(): UiPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_UI_PREFS;
    const parsed = JSON.parse(raw) as Partial<UiPrefs>;
    return {
      theme: parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'system' ? parsed.theme : 'system',
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      vibrationEnabled: typeof parsed.vibrationEnabled === 'boolean' ? parsed.vibrationEnabled : true,
      sequentialLock: typeof parsed.sequentialLock === 'boolean' ? parsed.sequentialLock : true,
      autoSyncCalendar: typeof parsed.autoSyncCalendar === 'boolean' ? parsed.autoSyncCalendar : true,
    };
  } catch {
    return DEFAULT_UI_PREFS;
  }
}

export function saveUiPrefs(prefs: UiPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function resolveIsDarkTheme(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

export function applyThemeToDocument(mode: ThemeMode): void {
  const isDark = resolveIsDarkTheme(mode);
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  const meta = document.getElementById('meta-theme-color');
  if (meta) {
    meta.setAttribute('content', isDark ? '#13171F' : '#0B57D0');
  }
}

export function loadSyncConfig(): SyncConfig {
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    if (!raw) return DEFAULT_SYNC_CONFIG;
    const parsed = JSON.parse(raw) as Partial<SyncConfig>;
    return {
      scriptUrl: typeof parsed.scriptUrl === 'string' ? parsed.scriptUrl : '',
      secretToken: typeof parsed.secretToken === 'string' ? parsed.secretToken : '',
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      lastRemoteUpdatedAt: typeof parsed.lastRemoteUpdatedAt === 'string' ? parsed.lastRemoteUpdatedAt : null,
      lastSyncedFingerprint:
        typeof parsed.lastSyncedFingerprint === 'string' ? parsed.lastSyncedFingerprint : null,
      lastCalendarSyncedAt:
        typeof parsed.lastCalendarSyncedAt === 'string' ? parsed.lastCalendarSyncedAt : null,
      dirty: Boolean(parsed.dirty),
      dirtyDayKeys: Array.isArray(parsed.dirtyDayKeys) ? parsed.dirtyDayKeys : [],
      lastSyncError: typeof parsed.lastSyncError === 'string' ? parsed.lastSyncError : null,
    };
  } catch {
    return DEFAULT_SYNC_CONFIG;
  }
}

export function saveSyncConfig(config: SyncConfig): void {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function loadTimerState(): ActiveTimerState | null {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveTimerState>;
    if (
      typeof parsed.startedAtMs === 'number' &&
      typeof parsed.endAtMs === 'number' &&
      typeof parsed.durationSec === 'number' &&
      typeof parsed.exerciseName === 'string' &&
      typeof parsed.setNumber === 'number'
    ) {
      return parsed as ActiveTimerState;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveTimerState(timer: ActiveTimerState | null): void {
  try {
    if (!timer) {
      localStorage.removeItem(TIMER_KEY);
    } else {
      localStorage.setItem(TIMER_KEY, JSON.stringify(timer));
    }
  } catch {
    // ignore
  }
}
