import {
  Archive,
  Calendar,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  RefreshCw,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildGoogleCalendarUrl,
  buildMonthGrid,
  downloadIcsFile,
  formatFullDateIt,
  formatMonthYearIt,
  isValidIsoDate,
  parseIsoDateParts,
  WEEKDAY_LABELS_IT,
  type CalendarWorkoutEntry,
} from '../lib/calendar';
import {
  calculateEstimated1Rm,
  formatDecimalIt,
  formatDisplayDateIt,
  formatTimestampIt,
  getBestExercise1RmInDay,
  getDayStats,
  getDayStatusLabel,
  getLocalIsoDate,
  hasDayLoggedData,
} from '../lib/metrics';
import type {
  ActiveCycle,
  LcaTrafficLight,
  SessionPointer,
  WorkoutDatabase,
  WorkoutDay,
} from '../types/workout';
import { LcaBadge } from './LcaTrafficLight';

interface HistoryViewProps {
  db: WorkoutDatabase;
  isDriveConfigured: boolean;
  isCalendarSyncing: boolean;
  lastCalendarSyncedAt: string | null;
  calendarSyncError: string | null;
  onOpenSession: (ptr: SessionPointer) => void;
  onDeleteSession: (weekNumber: number, dayNumber: number) => void;
  onSyncGoogleCalendar: () => void;
  onDismissCalendarError: () => void;
  onOpenSettings: () => void;
  onShowToast: (text: string, tone?: 'info' | 'ok' | 'warn' | 'err') => void;
}

interface CycleEntry {
  cycle: ActiveCycle;
  isArchived: boolean;
  shortTag: string;
}

interface ExerciseOption {
  id: string;
  name: string;
  isBodyweight: boolean;
}

interface TrendPoint {
  key: string;
  label: string;
  cycleTitle: string;
  dateLabel: string;
  value: number;
  detail: string;
}

interface ArchivedDayPreview {
  cycleTitle: string;
  weekNumber: number;
  bodyweightKg: number | null;
  day: WorkoutDay;
}

function makeShortCycleTag(cycle: ActiveCycle, index: number): string {
  const mMatch = cycle.id.match(/_(M\d+)_/i) || cycle.title.match(/Mesociclo\s*(\d+)/i);
  if (mMatch) {
    return mMatch[1].toUpperCase().startsWith('M')
      ? mMatch[1].toUpperCase()
      : `M${mMatch[1]}`;
  }
  return `C${index + 1}`;
}

function pickWorstLca(entries: CalendarWorkoutEntry[]): LcaTrafficLight {
  if (entries.some((e) => e.day.lcaStatus === 'Rosso')) return 'Rosso';
  if (entries.some((e) => e.day.lcaStatus === 'Giallo')) return 'Giallo';
  return 'Verde';
}

function getLcaPillColors(status: LcaTrafficLight): { bg: string; text: string; border: string } {
  switch (status) {
    case 'Rosso':
      return {
        bg: 'var(--lca-rosso-bg)',
        text: 'var(--lca-rosso-text)',
        border: 'var(--lca-rosso-border)',
      };
    case 'Giallo':
      return {
        bg: 'var(--lca-giallo-bg)',
        text: 'var(--lca-giallo-text)',
        border: 'var(--lca-giallo-border)',
      };
    case 'Verde':
    default:
      return {
        bg: 'var(--lca-verde-bg)',
        text: 'var(--lca-verde-text)',
        border: 'var(--lca-verde-border)',
      };
  }
}

export function HistoryView({
  db,
  isDriveConfigured,
  isCalendarSyncing,
  lastCalendarSyncedAt,
  calendarSyncError,
  onOpenSession,
  onDeleteSession,
  onSyncGoogleCalendar,
  onDismissCalendarError,
  onOpenSettings,
  onShowToast,
}: HistoryViewProps) {
  const { activeCycle } = db;
  const todayIso = useMemo(() => getLocalIsoDate(), []);

  const allCycles = useMemo<CycleEntry[]>(() => {
    const validArchived = (Array.isArray(db.archivedCycles) ? db.archivedCycles : []).filter(
      (c): c is ActiveCycle => Boolean(c && typeof c === 'object' && Array.isArray(c.weeks))
    );
    const list: CycleEntry[] = validArchived.map((c, idx) => ({
      cycle: c,
      isArchived: true,
      shortTag: makeShortCycleTag(c, idx),
    }));
    list.push({
      cycle: activeCycle,
      isArchived: false,
      shortTag: makeShortCycleTag(activeCycle, validArchived.length),
    });
    return list;
  }, [activeCycle, db.archivedCycles]);

  const hasArchived = allCycles.length > 1;
  const [cycleFilter, setCycleFilter] = useState<string>('all');
  const [archivedPreview, setArchivedPreview] = useState<ArchivedDayPreview | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const visibleCycles = useMemo(() => {
    if (cycleFilter === 'all') return allCycles;
    const match = allCycles.find((entry) => entry.cycle.id === cycleFilter);
    return match ? [match] : allCycles;
  }, [allCycles, cycleFilter]);

  const exerciseOptions = useMemo<ExerciseOption[]>(() => {
    const map = new Map<string, ExerciseOption>();
    for (const { cycle } of visibleCycles) {
      for (const w of cycle.weeks) {
        for (const d of w.days) {
          for (const ex of d.exercises) {
            if (!map.has(ex.id)) {
              map.set(ex.id, {
                id: ex.id,
                name: ex.name,
                isBodyweight: ex.loadType === 'bodyweight',
              });
            }
          }
        }
      }
    }
    return Array.from(map.values());
  }, [visibleCycles]);

  const [selectedExId, setSelectedExId] = useState<string>(
    exerciseOptions[0]?.id ?? 'squat_bulgaro'
  );

  useEffect(() => {
    if (exerciseOptions.length > 0 && !exerciseOptions.some((e) => e.id === selectedExId)) {
      setSelectedExId(exerciseOptions[0].id);
    }
  }, [exerciseOptions, selectedExId]);

  const selectedExercise =
    exerciseOptions.find((e) => e.id === selectedExId) ?? exerciseOptions[0];

  const trendPoints = useMemo<TrendPoint[]>(() => {
    if (!selectedExercise) return [];
    const pts: TrendPoint[] = [];
    const showCyclePrefix = hasArchived && cycleFilter === 'all';

    for (const { cycle, shortTag } of visibleCycles) {
      for (const w of cycle.weeks) {
        for (const d of w.days) {
          const ex = d.exercises.find((e) => e.id === selectedExercise.id);
          if (!ex) continue;
          const hasCompleted = ex.sets.some((s) => s.completed);
          if (!hasCompleted && d.status !== 'completed') continue;

          const best = getBestExercise1RmInDay(ex);
          const pointLabel = showCyclePrefix
            ? `${shortTag}·S${w.weekNumber}·G${d.dayNumber}`
            : `S${w.weekNumber}·G${d.dayNumber}`;

          if (selectedExercise.isBodyweight) {
            if (best.totalReps > 0) {
              pts.push({
                key: `${cycle.id}-w${w.weekNumber}-d${d.dayNumber}`,
                label: pointLabel,
                cycleTitle: cycle.title,
                dateLabel: formatDisplayDateIt(d.date),
                value: best.totalReps,
                detail: `${best.totalReps} reps totali (top ${best.topReps ?? '-'})`,
              });
            }
          } else if (best.best1Rm !== null) {
            pts.push({
              key: `${cycle.id}-w${w.weekNumber}-d${d.dayNumber}`,
              label: pointLabel,
              cycleTitle: cycle.title,
              dateLabel: formatDisplayDateIt(d.date),
              value: best.best1Rm,
              detail: `${formatDecimalIt(best.topKg)} kg × ${best.topReps} (RIR ${formatDecimalIt(best.topRir ?? 0)})`,
            });
          }
        }
      }
    }
    return pts;
  }, [visibleCycles, selectedExercise, hasArchived, cycleFilter]);

  // All dated workout entries across visible cycles
  const datedEntries = useMemo<CalendarWorkoutEntry[]>(() => {
    const list: CalendarWorkoutEntry[] = [];
    for (const { cycle, isArchived, shortTag } of visibleCycles) {
      for (const w of cycle.weeks) {
        for (const d of w.days) {
          if (!isValidIsoDate(d.date)) continue;
          const logged = hasDayLoggedData(d);
          if (d.status === 'planned' && !logged) continue;
          list.push({
            cycleId: cycle.id,
            cycleTitle: cycle.title,
            shortTag,
            isArchived,
            weekNumber: w.weekNumber,
            phase: w.phase,
            bodyweightKg: w.bodyweightKg,
            day: d,
            logged,
          });
        }
      }
    }
    return list.sort((a, b) => (a.day.date ?? '').localeCompare(b.day.date ?? ''));
  }, [visibleCycles]);

  const entriesByDate = useMemo(() => {
    const map = new Map<string, CalendarWorkoutEntry[]>();
    for (const entry of datedEntries) {
      const iso = entry.day.date;
      if (!iso) continue;
      const existing = map.get(iso);
      if (existing) {
        existing.push(entry);
      } else {
        map.set(iso, [entry]);
      }
    }
    return map;
  }, [datedEntries]);

  const latestDatedEntry = datedEntries.length > 0 ? datedEntries[datedEntries.length - 1] : null;
  const initialIsoDate = latestDatedEntry?.day.date ?? todayIso;
  const initialParts = parseIsoDateParts(initialIsoDate) ?? {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    day: new Date().getDate(),
  };

  const [viewYear, setViewYear] = useState<number>(initialParts.year);
  const [viewMonth, setViewMonth] = useState<number>(initialParts.month);
  const [selectedIsoDate, setSelectedIsoDate] = useState<string>(initialIsoDate);
  const prevCycleFilterRef = useRef<string>(cycleFilter);

  // Only jump to a cycle's latest session when the user switches the mesocycle filter
  useEffect(() => {
    if (prevCycleFilterRef.current === cycleFilter) return;
    prevCycleFilterRef.current = cycleFilter;
    if (latestDatedEntry?.day.date) {
      const parts = parseIsoDateParts(latestDatedEntry.day.date);
      if (parts) {
        setViewYear(parts.year);
        setViewMonth(parts.month);
        setSelectedIsoDate(latestDatedEntry.day.date);
      }
    }
  }, [cycleFilter, latestDatedEntry]);

  const monthGrid = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, todayIso),
    [viewYear, viewMonth, todayIso]
  );

  const monthSessionCount = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
    return datedEntries.filter((e) => e.day.date?.startsWith(prefix)).length;
  }, [datedEntries, viewYear, viewMonth]);

  const selectedDayEntries = entriesByDate.get(selectedIsoDate) ?? [];

  const completedCount = useMemo(
    () =>
      visibleCycles.reduce(
        (sum, { cycle }) =>
          sum +
          cycle.weeks.reduce(
            (acc, w) => acc + w.days.filter((d) => d.status === 'completed').length,
            0
          ),
        0
      ),
    [visibleCycles]
  );

  const todayParts = parseIsoDateParts(todayIso);
  const isViewingTodayMonth =
    todayParts !== null && viewYear === todayParts.year && viewMonth === todayParts.month;

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToIso = (isoDate: string) => {
    const parts = parseIsoDateParts(isoDate);
    if (!parts) return;
    setViewYear(parts.year);
    setViewMonth(parts.month);
    setSelectedIsoDate(isoDate);
  };

  const handleExportAllIcs = () => {
    const ok = downloadIcsFile(datedEntries, `workout_calendario_${todayIso}.ics`);
    if (ok) {
      onShowToast(
        `File .ics esportato (${datedEntries.length} ${datedEntries.length === 1 ? 'seduta' : 'sedute'}).`,
        'ok'
      );
    } else {
      onShowToast('Nessuna seduta con data da esportare nel calendario.', 'warn');
    }
  };

  const handleExportSingleIcs = (entry: CalendarWorkoutEntry) => {
    const ok = downloadIcsFile(
      [entry],
      `workout_S${entry.weekNumber}_G${entry.day.dayNumber}_${entry.day.date ?? todayIso}.ics`
    );
    if (ok) {
      onShowToast('Evento .ics scaricato.', 'ok');
    }
  };

  // Compute SVG chart geometry if trendPoints has items
  const chartGeom = useMemo(() => {
    if (trendPoints.length === 0) return null;
    const width = 320;
    const height = 132;
    const padX = 28;
    const padY = 20;
    const values = trendPoints.map((p) => p.value);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = maxVal - minVal || 1;

    const coords = trendPoints.map((pt, i) => {
      const x =
        trendPoints.length === 1
          ? width / 2
          : padX + (i / (trendPoints.length - 1)) * (width - padX * 2);
      const y = height - padY - ((pt.value - minVal) / span) * (height - padY * 2);
      return { ...pt, x, y };
    });

    const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
    return { width, height, coords, polyline };
  }, [trendPoints]);

  return (
    <div className="space-y-4 pb-6">
      <h1 className="sr-only">Storico & Progressi</h1>

      {/* Selettore Mesociclo (compare automaticamente appena ci sono schede archiviate) */}
      {hasArchived && (
        <section className="md-card p-3.5 space-y-2" aria-label="Filtro per mesociclo">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" style={{ color: 'var(--md-primary)' }} />
              <span>Schede / Mesocicli</span>
            </span>
            <span className="text-[11px]" style={{ color: 'var(--md-on-surface-variant)' }}>
              {allCycles.length} mesocicli
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              id="btn-history-cycle-all"
              type="button"
              onClick={() => setCycleFilter('all')}
              className="md-pill-btn shrink-0 px-3 py-1.5 text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor:
                  cycleFilter === 'all' ? 'var(--md-primary)' : 'var(--md-surface-low)',
                color:
                  cycleFilter === 'all' ? 'var(--md-on-primary)' : 'var(--md-on-surface-variant)',
                borderColor:
                  cycleFilter === 'all' ? 'var(--md-primary)' : 'var(--md-outline-variant)',
              }}
            >
              Tutti i cicli
            </button>

            {[...allCycles].reverse().map(({ cycle, isArchived, shortTag }) => {
              const active = cycleFilter === cycle.id;
              return (
                <button
                  key={cycle.id}
                  id={`btn-history-cycle-${cycle.id}`}
                  type="button"
                  onClick={() => setCycleFilter(cycle.id)}
                  className="md-pill-btn shrink-0 px-3 py-1.5 text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--md-primary)' : 'var(--md-surface-low)',
                    color: active ? 'var(--md-on-primary)' : 'var(--md-on-surface-variant)',
                    borderColor: active ? 'var(--md-primary)' : 'var(--md-outline-variant)',
                  }}
                >
                  {isArchived && <Archive className="w-3 h-3" />}
                  <span>
                    {shortTag} · {isArchived ? 'Archivio' : 'Attuale'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Calendario Sedute & Google Calendar */}
        <section
          className="md-card p-4 space-y-3.5 lg:col-span-6 lg:order-2"
          aria-label="Calendario sedute e sincronizzazione Google Calendar"
        >
          {/* Header + Google Calendar actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 shrink-0" style={{ color: 'var(--md-primary)' }} />
                <h2 className="text-sm font-bold">Calendario Sedute</h2>
              </div>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--md-on-surface-variant)' }}>
                {monthSessionCount}{' '}
                {monthSessionCount === 1 ? 'seduta nel mese' : 'sedute nel mese'}
                {lastCalendarSyncedAt
                  ? ` · Google Calendar: ${formatTimestampIt(lastCalendarSyncedAt)}`
                  : ''}
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                id="btn-sync-google-calendar"
                type="button"
                disabled={isCalendarSyncing}
                onClick={isDriveConfigured ? onSyncGoogleCalendar : onOpenSettings}
                title={
                  isDriveConfigured
                    ? 'Sincronizza tutte le sedute svolte sul calendario "Workout" di Google Calendar'
                    : 'Configura Apps Script nelle Impostazioni per sincronizzare Google Calendar'
                }
                className="md-pill-btn px-3 py-1.5 text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
                style={{
                  backgroundColor: 'var(--md-primary-container)',
                  color: 'var(--md-on-primary-container)',
                  borderColor: 'var(--md-primary)',
                }}
              >
                {isCalendarSyncing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{isDriveConfigured ? 'Google Calendar' : 'Collega Google'}</span>
              </button>

              <button
                id="btn-export-all-ics"
                type="button"
                onClick={handleExportAllIcs}
                disabled={datedEntries.length === 0}
                title="Scarica file .ics con tutte le sedute svolte"
                aria-label="Esporta calendario in formato .ics"
                className="md-pill-btn px-2.5 py-1.5 text-xs font-semibold border inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--md-surface-low)',
                  color: 'var(--md-on-surface-variant)',
                  borderColor: 'var(--md-outline-variant)',
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span>.ics</span>
              </button>
            </div>
          </div>

          {calendarSyncError && (
            <div
              role="alert"
              className="rounded-2xl p-3 border text-xs flex items-start justify-between gap-2.5"
              style={{
                backgroundColor: 'var(--lca-giallo-bg)',
                color: 'var(--lca-giallo-text)',
                borderColor: 'var(--lca-giallo-border)',
              }}
            >
              <p className="leading-relaxed">{calendarSyncError}</p>
              <button
                type="button"
                onClick={onDismissCalendarError}
                aria-label="Chiudi avviso Google Calendar"
                className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                style={{ color: 'var(--lca-giallo-text)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Month Navigation */}
          <div
            className="rounded-2xl px-2.5 py-2 flex items-center justify-between gap-2 border"
            style={{
              backgroundColor: 'var(--md-surface-low)',
              borderColor: 'var(--md-outline-variant)',
            }}
          >
            <button
              id="btn-calendar-prev-month"
              type="button"
              onClick={handlePrevMonth}
              aria-label="Mese precedente"
              className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--md-surface)',
                color: 'var(--md-on-surface)',
              }}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-bold tracking-tight">
                {formatMonthYearIt(viewYear, viewMonth)}
              </span>
              {(!isViewingTodayMonth || selectedIsoDate !== todayIso) && (
                <button
                  id="btn-calendar-today"
                  type="button"
                  onClick={() => handleJumpToIso(todayIso)}
                  className="md-pill-btn px-2.5 py-0.5 text-[11px] font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--md-surface)',
                    color: 'var(--md-primary)',
                    borderColor: 'var(--md-outline-variant)',
                  }}
                >
                  Oggi
                </button>
              )}
            </div>

            <button
              id="btn-calendar-next-month"
              type="button"
              onClick={handleNextMonth}
              aria-label="Mese successivo"
              className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: 'var(--md-surface)',
                color: 'var(--md-on-surface)',
              }}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers & Monthly Grid */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_LABELS_IT.map((label) => (
                <span
                  key={label}
                  className="text-[11px] font-semibold py-1"
                  style={{ color: 'var(--md-on-surface-variant)' }}
                >
                  {label}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1" role="grid" aria-label="Giorni del mese">
              {monthGrid.map((cell) => {
                const dayEntries = entriesByDate.get(cell.isoDate) ?? [];
                const hasWorkouts = dayEntries.length > 0;
                const isSelected = cell.isoDate === selectedIsoDate;
                const worstLca = hasWorkouts ? pickWorstLca(dayEntries) : null;
                const lcaColors = worstLca ? getLcaPillColors(worstLca) : null;
                const allInProgress =
                  hasWorkouts && dayEntries.every((e) => e.day.status !== 'completed');
                const codeLabel =
                  dayEntries.length === 1
                    ? dayEntries[0].day.sessionCode
                    : dayEntries
                        .slice(0, 2)
                        .map((e) => e.day.sessionCode)
                        .join('·');

                return (
                  <button
                    key={cell.isoDate}
                    id={`btn-cal-day-${cell.isoDate}`}
                    type="button"
                    onClick={() => {
                      if (!cell.inCurrentMonth) {
                        handleJumpToIso(cell.isoDate);
                      } else {
                        setSelectedIsoDate(cell.isoDate);
                      }
                    }}
                    aria-pressed={isSelected}
                    aria-current={cell.isToday ? 'date' : undefined}
                    aria-label={`${formatFullDateIt(cell.isoDate)}${
                      hasWorkouts
                        ? `, ${dayEntries.length} ${dayEntries.length === 1 ? 'seduta' : 'sedute'}`
                        : ''
                    }`}
                    className={`relative min-h-[52px] rounded-xl p-1 flex flex-col items-center justify-between transition-all cursor-pointer ${
                      cell.inCurrentMonth ? '' : 'opacity-35'
                    }`}
                    style={{
                      backgroundColor: isSelected
                        ? 'var(--md-primary-container)'
                        : hasWorkouts
                          ? 'var(--md-surface-low)'
                          : 'transparent',
                      borderWidth: isSelected ? '2px' : '1px',
                      borderStyle: 'solid',
                      borderColor: isSelected
                        ? 'var(--md-primary)'
                        : cell.isToday
                          ? 'var(--md-primary)'
                          : hasWorkouts
                            ? 'var(--md-outline-variant)'
                            : 'transparent',
                    }}
                  >
                    <span
                      className="text-xs tabular-nums leading-none mt-0.5"
                      style={{
                        fontWeight: cell.isToday || isSelected || hasWorkouts ? 700 : 500,
                        color: isSelected
                          ? 'var(--md-on-primary-container)'
                          : cell.isToday
                            ? 'var(--md-primary)'
                            : 'var(--md-on-surface)',
                      }}
                    >
                      {cell.dayOfMonth}
                    </span>

                    {hasWorkouts && lcaColors ? (
                      <span
                        className="text-[10px] font-bold leading-none px-1.5 py-0.5 rounded-full max-w-full truncate"
                        style={{
                          backgroundColor: lcaColors.bg,
                          color: lcaColors.text,
                          border: `1px ${allInProgress ? 'dashed' : 'solid'} ${lcaColors.border}`,
                        }}
                      >
                        {codeLabel}
                      </span>
                    ) : (
                      <span className="h-3.5" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Compact Legend */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: 'var(--lca-verde-active)' }}
                  />
                  LCA Verde
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: 'var(--lca-giallo-active)' }}
                  />
                  Giallo
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: 'var(--lca-rosso-active)' }}
                  />
                  Rosso
                </span>
              </div>
              <span>{datedEntries.length} totali con data</span>
            </div>
          </div>

          {/* Selected Day Detail Panel */}
          <div
            className="pt-3 border-t space-y-2.5"
            style={{ borderColor: 'var(--md-outline-variant)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold capitalize">{formatFullDateIt(selectedIsoDate)}</h3>
              {selectedDayEntries.length > 0 && (
                <span
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: 'var(--md-surface-container)',
                    color: 'var(--md-on-surface-variant)',
                  }}
                >
                  {selectedDayEntries.length}{' '}
                  {selectedDayEntries.length === 1 ? 'seduta' : 'sedute'}
                </span>
              )}
            </div>

            {selectedDayEntries.length > 0 ? (
              <div className="space-y-2.5">
                {selectedDayEntries.map((entry) => {
                  const {
                    cycleId,
                    cycleTitle,
                    shortTag,
                    isArchived,
                    weekNumber,
                    bodyweightKg,
                    day,
                  } = entry;
                  const stats = getDayStats(day);
                  const gcalUrl = buildGoogleCalendarUrl(entry);

                  return (
                    <div
                      key={`${cycleId}-${weekNumber}-${day.dayNumber}`}
                      className="rounded-2xl p-3.5 border space-y-2.5"
                      style={{
                        backgroundColor: 'var(--md-surface-low)',
                        borderColor: 'var(--md-outline-variant)',
                      }}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {hasArchived && (
                            <span
                              className="text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                              style={{
                                backgroundColor: isArchived
                                  ? 'var(--md-surface-container)'
                                  : 'var(--md-primary-container)',
                                color: isArchived
                                  ? 'var(--md-on-surface-variant)'
                                  : 'var(--md-on-primary-container)',
                              }}
                            >
                              {isArchived && <Archive className="w-2.5 h-2.5" />}
                              <span>{shortTag}</span>
                            </span>
                          )}
                          <span className="text-xs font-bold">
                            Sett. {weekNumber} · G{day.dayNumber} ({day.sessionCode})
                          </span>
                          <LcaBadge status={day.lcaStatus} compact />
                          <span
                            className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                            style={{
                              backgroundColor:
                                day.status === 'completed'
                                  ? 'var(--lca-verde-bg)'
                                  : 'var(--md-surface-container)',
                              color:
                                day.status === 'completed'
                                  ? 'var(--lca-verde-text)'
                                  : 'var(--md-on-surface-variant)',
                            }}
                          >
                            {getDayStatusLabel(day.status)}
                          </span>
                        </div>

                        <p
                          className="text-xs"
                          style={{ color: 'var(--md-on-surface-variant)' }}
                        >
                          {day.title}
                        </p>

                        <p
                          className="text-xs tabular-nums"
                          style={{ color: 'var(--md-on-surface-variant)' }}
                        >
                          {stats.completedSets}/{stats.totalSets} serie
                          {stats.totalVolumeKg > 0 ? ` · ${stats.totalVolumeKg} kg` : ''}
                          {bodyweightKg !== null
                            ? ` · Peso ${formatDecimalIt(bodyweightKg)} kg`
                            : ''}
                        </p>

                        {day.sessionNote && (
                          <p
                            className="text-xs italic pt-0.5"
                            style={{ color: 'var(--md-on-surface)' }}
                          >
                            “{day.sessionNote}”
                          </p>
                        )}
                      </div>

                      {/* Actions Row */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          id={`btn-cal-open-${isArchived ? `${cycleId}-` : ''}w${weekNumber}-d${day.dayNumber}`}
                          type="button"
                          onClick={() => {
                            if (isArchived) {
                              setArchivedPreview({
                                cycleTitle,
                                weekNumber,
                                bodyweightKg,
                                day,
                              });
                            } else {
                              onOpenSession({ weekNumber, dayNumber: day.dayNumber });
                            }
                          }}
                          className="md-pill-btn flex-1 min-h-[38px] px-3.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: 'var(--md-primary)',
                            color: 'var(--md-on-primary)',
                          }}
                        >
                          <span>{isArchived ? 'Vedi dettaglio' : 'Apri seduta'}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>

                        {gcalUrl && (
                          <a
                            href={gcalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Apri questa seduta su Google Calendar"
                            className="md-pill-btn min-h-[38px] px-3 text-xs font-semibold border inline-flex items-center justify-center gap-1.5"
                            style={{
                              backgroundColor: 'var(--md-surface)',
                              color: 'var(--md-on-surface)',
                              borderColor: 'var(--md-outline-variant)',
                            }}
                          >
                            <CalendarPlus
                              className="w-3.5 h-3.5"
                              style={{ color: 'var(--md-primary)' }}
                            />
                            <span>Aggiungi</span>
                            <ExternalLink className="w-3 h-3 opacity-60" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => handleExportSingleIcs(entry)}
                          title="Scarica file .ics di questa seduta"
                          aria-label="Scarica file .ics di questa seduta"
                          className="md-pill-btn min-h-[38px] px-2.5 text-xs font-semibold border inline-flex items-center justify-center cursor-pointer"
                          style={{
                            backgroundColor: 'var(--md-surface)',
                            color: 'var(--md-on-surface-variant)',
                            borderColor: 'var(--md-outline-variant)',
                          }}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>

                        {!isArchived && (
                          <button
                            id={`btn-cal-delete-w${weekNumber}-d${day.dayNumber}`}
                            type="button"
                            onClick={() =>
                              setConfirmDeleteKey(
                                confirmDeleteKey === `${cycleId}-${weekNumber}-${day.dayNumber}`
                                  ? null
                                  : `${cycleId}-${weekNumber}-${day.dayNumber}`
                              )
                            }
                            title="Elimina / Azzera questa seduta"
                            aria-label="Elimina o azzera questa seduta"
                            className="md-pill-btn min-h-[38px] px-2.5 text-xs font-semibold border inline-flex items-center justify-center cursor-pointer"
                            style={{
                              backgroundColor: 'var(--md-surface)',
                              color: 'var(--lca-rosso-text)',
                              borderColor: 'var(--lca-rosso-border)',
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {!isArchived &&
                        confirmDeleteKey === `${cycleId}-${weekNumber}-${day.dayNumber}` && (
                          <div
                            className="rounded-xl p-3 border space-y-2"
                            style={{
                              backgroundColor: 'var(--lca-rosso-bg)',
                              borderColor: 'var(--lca-rosso-border)',
                              color: 'var(--lca-rosso-text)',
                            }}
                          >
                            <p className="text-xs font-semibold leading-relaxed">
                              Eliminare questa seduta e riportarla a «In programma»? Serie, data e
                              note verranno svuotate.
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="md-pill-btn h-9 px-3 text-xs font-semibold border cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--md-surface)',
                                  borderColor: 'var(--md-outline-variant)',
                                  color: 'var(--md-on-surface)',
                                }}
                              >
                                Annulla
                              </button>
                              <button
                                id={`btn-cal-delete-confirm-w${weekNumber}-d${day.dayNumber}`}
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteKey(null);
                                  onDeleteSession(weekNumber, day.dayNumber);
                                }}
                                className="md-pill-btn h-9 px-3 text-xs font-semibold cursor-pointer"
                                style={{
                                  backgroundColor: 'var(--lca-rosso-active)',
                                  color: '#FFFFFF',
                                }}
                              >
                                Conferma elimina
                              </button>
                            </div>
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                className="rounded-2xl p-4 text-center space-y-2"
                style={{
                  backgroundColor: 'var(--md-surface-low)',
                  color: 'var(--md-on-surface-variant)',
                }}
              >
                <p className="text-xs">Nessuna seduta registrata in questa data.</p>
                {latestDatedEntry?.day.date && (
                  <button
                    id="btn-jump-latest-session"
                    type="button"
                    onClick={() => handleJumpToIso(latestDatedEntry.day.date!)}
                    className="md-pill-btn px-3 py-1.5 text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--md-surface)',
                      color: 'var(--md-primary)',
                      borderColor: 'var(--md-outline-variant)',
                    }}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      Vai all&apos;ultima seduta ({formatDisplayDateIt(latestDatedEntry.day.date)})
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Trend 1RM Stimato */}
        <section
          className="md-card p-4 space-y-3 lg:col-span-6 lg:order-1"
          aria-label="Trend 1RM stimato per esercizio"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
              <h2 className="text-sm font-bold">
                {selectedExercise?.isBodyweight
                  ? 'Trend Volume Ripetizioni'
                  : 'Trend 1RM Stimato (kg)'}
              </h2>
            </div>
            <span
              className="text-xs font-semibold tabular-nums"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              {completedCount} {completedCount === 1 ? 'seduta chiusa' : 'sedute chiuse'}
            </span>
          </div>

          {/* Exercise Selector Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {exerciseOptions.map((ex) => {
              const active = ex.id === selectedExercise?.id;
              return (
                <button
                  key={ex.id}
                  id={`btn-history-ex-${ex.id}`}
                  type="button"
                  onClick={() => setSelectedExId(ex.id)}
                  className="md-pill-btn shrink-0 px-3 py-1.5 text-xs font-semibold border cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? 'var(--md-primary-container)'
                      : 'var(--md-surface-low)',
                    color: active
                      ? 'var(--md-on-primary-container)'
                      : 'var(--md-on-surface-variant)',
                    borderColor: active ? 'var(--md-primary)' : 'var(--md-outline-variant)',
                  }}
                >
                  {ex.name}
                </button>
              );
            })}
          </div>

          {chartGeom && trendPoints.length > 0 ? (
            <div className="space-y-2.5">
              <div
                className="rounded-2xl p-2.5 border"
                style={{
                  backgroundColor: 'var(--md-surface-low)',
                  borderColor: 'var(--md-outline-variant)',
                }}
              >
                <svg
                  viewBox={`0 0 ${chartGeom.width} ${chartGeom.height}`}
                  className="w-full h-32 overflow-visible"
                  role="img"
                  aria-label={`Grafico andamento ${selectedExercise?.name ?? ''}`}
                >
                  {chartGeom.coords.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="var(--md-primary)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={chartGeom.polyline}
                    />
                  )}
                  {chartGeom.coords.map((pt) => (
                    <g key={pt.key}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="5"
                        fill="var(--md-primary)"
                        stroke="var(--md-surface)"
                        strokeWidth="2"
                      />
                      <text
                        x={pt.x}
                        y={pt.y - 10}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="var(--md-on-surface)"
                      >
                        {formatDecimalIt(pt.value)}
                        {selectedExercise?.isBodyweight ? 'r' : ' kg'}
                      </text>
                      <text
                        x={pt.x}
                        y={chartGeom.height - 2}
                        textAnchor="middle"
                        fontSize="9.5"
                        fill="var(--md-on-surface-variant)"
                      >
                        {pt.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>

              <div className="space-y-1.5">
                {trendPoints.map((pt) => (
                  <div
                    key={pt.key}
                    className="rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    style={{ backgroundColor: 'var(--md-surface-low)' }}
                  >
                    <div className="min-w-0">
                      <span className="font-bold">{pt.label}</span>
                      <span className="mx-1.5 opacity-50">·</span>
                      <span style={{ color: 'var(--md-on-surface-variant)' }}>{pt.dateLabel}</span>
                      <p
                        className="text-[11px] truncate"
                        style={{ color: 'var(--md-on-surface-variant)' }}
                      >
                        {pt.detail}
                      </p>
                    </div>
                    <span
                      className="font-bold tabular-nums px-2.5 py-1 rounded-full shrink-0"
                      style={{
                        backgroundColor: 'var(--md-primary-container)',
                        color: 'var(--md-on-primary-container)',
                      }}
                    >
                      {formatDecimalIt(pt.value)}
                      {selectedExercise?.isBodyweight ? ' reps' : ' kg'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div
              className="rounded-2xl p-4 text-center text-xs"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                color: 'var(--md-on-surface-variant)',
              }}
            >
              Completa almeno una serie di <strong>{selectedExercise?.name}</strong> per visualizzare
              il trend {selectedExercise?.isBodyweight ? 'ripetizioni' : '1RM stimato'}.
            </div>
          )}
        </section>
      </div>

      {/* Foglio di sola lettura per sedute di mesocicli archiviati */}
      {archivedPreview && (
        <div
          id="sheet-archived-session"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="archived-session-title"
          onClick={() => setArchivedPreview(null)}
        >
          <div
            className="animate-sheet-up w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 pb-8 pb-safe border max-h-[88vh] overflow-y-auto space-y-4"
            style={{
              backgroundColor: 'var(--md-surface)',
              borderColor: 'var(--md-outline-variant)',
              color: 'var(--md-on-surface)',
              boxShadow: 'var(--md-shadow-elevated)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: 'var(--md-surface-container)',
                      color: 'var(--md-on-surface-variant)',
                    }}
                  >
                    <Archive className="w-3 h-3" />
                    <span>Archivio · Sola lettura</span>
                  </span>
                  <LcaBadge status={archivedPreview.day.lcaStatus} compact />
                </div>
                <h2 id="archived-session-title" className="text-base font-bold leading-snug">
                  {archivedPreview.cycleTitle} · Sett. {archivedPreview.weekNumber} G
                  {archivedPreview.day.dayNumber} ({archivedPreview.day.sessionCode})
                </h2>
                <p className="text-xs" style={{ color: 'var(--md-on-surface-variant)' }}>
                  {formatDisplayDateIt(archivedPreview.day.date)} · {archivedPreview.day.title}
                </p>
              </div>
              <button
                id="btn-close-archived-session"
                type="button"
                onClick={() => setArchivedPreview(null)}
                aria-label="Chiudi dettaglio seduta archiviata"
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                style={{
                  backgroundColor: 'var(--md-surface-low)',
                  color: 'var(--md-on-surface-variant)',
                }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {archivedPreview.day.sessionNote && (
              <div
                className="rounded-2xl p-3 text-xs italic"
                style={{ backgroundColor: 'var(--md-surface-low)' }}
              >
                “{archivedPreview.day.sessionNote}”
              </div>
            )}

            <div className="space-y-2.5">
              {archivedPreview.day.exercises.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-2xl p-3.5 border space-y-2"
                  style={{
                    backgroundColor: 'var(--md-surface-low)',
                    borderColor: 'var(--md-outline-variant)',
                  }}
                >
                  <p className="text-sm font-bold">
                    {ex.order}. {ex.name}
                  </p>
                  <div className="space-y-1">
                    {ex.sets.map((s) => {
                      const est = calculateEstimated1Rm(s.kg, s.reps, s.rir, ex.loadType);
                      return (
                        <div
                          key={s.setNumber}
                          className="flex items-center justify-between text-xs tabular-nums rounded-xl px-2.5 py-1.5"
                          style={{ backgroundColor: 'var(--md-surface)' }}
                        >
                          <span className="font-bold opacity-75">S{s.setNumber}</span>
                          <span>
                            {ex.loadType === 'bodyweight'
                              ? 'Corpo libero'
                              : s.kg !== null
                                ? `${formatDecimalIt(s.kg)} kg`
                                : '–'}{' '}
                            × {s.reps ?? '–'} reps
                            {s.rir !== null ? ` · RIR ${formatDecimalIt(s.rir)}` : ''}
                          </span>
                          <span
                            className="font-semibold px-2 py-0.5 rounded-full"
                            style={{
                              backgroundColor:
                                est !== null ? 'var(--md-primary-container)' : 'transparent',
                              color:
                                est !== null
                                  ? 'var(--md-on-primary-container)'
                                  : 'var(--md-on-surface-variant)',
                            }}
                          >
                            {ex.loadType === 'bodyweight'
                              ? 'BW'
                              : est !== null
                                ? `1RM ${formatDecimalIt(est)}`
                                : '–'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {ex.note && (
                    <p className="text-xs italic" style={{ color: 'var(--md-on-surface-variant)' }}>
                      Nota: {ex.note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
