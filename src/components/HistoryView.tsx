import { Archive, Calendar, ChevronRight, Layers, TrendingUp, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  calculateEstimated1Rm,
  formatDecimalIt,
  formatDisplayDateIt,
  getBestExercise1RmInDay,
  getDayStats,
  getDayStatusLabel,
  hasDayLoggedData,
} from '../lib/metrics';
import type {
  ActiveCycle,
  SessionPointer,
  WorkoutDatabase,
  WorkoutDay,
} from '../types/workout';
import { LcaBadge } from './LcaTrafficLight';

interface HistoryViewProps {
  db: WorkoutDatabase;
  onOpenSession: (ptr: SessionPointer) => void;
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

export function HistoryView({ db, onOpenSession }: HistoryViewProps) {
  const { activeCycle } = db;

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
  const [weekFilter, setWeekFilter] = useState<number | 'all'>('all');
  const [codeFilter, setCodeFilter] = useState<string>('all');
  const [archivedPreview, setArchivedPreview] = useState<ArchivedDayPreview | null>(null);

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

  const availableWeekNumbers = useMemo(() => {
    const nums = new Set<number>();
    for (const { cycle } of visibleCycles) {
      for (const w of cycle.weeks) nums.add(w.weekNumber);
    }
    return Array.from(nums).sort((a, b) => a - b);
  }, [visibleCycles]);

  const availableSessionCodes = useMemo(() => {
    const codes = new Set<string>();
    for (const { cycle } of visibleCycles) {
      for (const w of cycle.weeks) {
        for (const d of w.days) codes.add(d.sessionCode);
      }
    }
    return Array.from(codes).sort((a, b) => a.localeCompare(b));
  }, [visibleCycles]);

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

  const sessionRows = useMemo(() => {
    const rows: Array<{
      cycleId: string;
      cycleTitle: string;
      shortTag: string;
      isArchived: boolean;
      weekNumber: number;
      phase: string;
      bodyweightKg: number | null;
      day: WorkoutDay;
      logged: boolean;
    }> = [];

    // Mostra il ciclo più recente (attivo) prima dei cicli archiviati nell'elenco
    const orderedForList = [...visibleCycles].reverse();
    for (const { cycle, isArchived, shortTag } of orderedForList) {
      for (const w of cycle.weeks) {
        if (weekFilter !== 'all' && w.weekNumber !== weekFilter) continue;
        for (const d of w.days) {
          if (codeFilter !== 'all' && d.sessionCode !== codeFilter) continue;
          rows.push({
            cycleId: cycle.id,
            cycleTitle: cycle.title,
            shortTag,
            isArchived,
            weekNumber: w.weekNumber,
            phase: w.phase,
            bodyweightKg: w.bodyweightKg,
            day: d,
            logged: hasDayLoggedData(d),
          });
        }
      }
    }
    return rows;
  }, [visibleCycles, weekFilter, codeFilter]);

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
              onClick={() => {
                setCycleFilter('all');
                setWeekFilter('all');
                setCodeFilter('all');
              }}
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
                  onClick={() => {
                    setCycleFilter(cycle.id);
                    setWeekFilter('all');
                    setCodeFilter('all');
                  }}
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
      {/* Trend 1RM Stimato */}
      <section className="md-card p-4 space-y-3 lg:col-span-6" aria-label="Trend 1RM stimato per esercizio">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
            <h2 className="text-sm font-bold">
              {selectedExercise?.isBodyweight
                ? 'Trend Volume Ripetizioni'
                : 'Trend 1RM Stimato (kg)'}
            </h2>
          </div>
          <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--md-on-surface-variant)' }}>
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
                    <p className="text-[11px] truncate" style={{ color: 'var(--md-on-surface-variant)' }}>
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

      {/* Cronologia Sedute & Semaforo LCA */}
      <section className="md-card p-4 space-y-3 lg:col-span-6" aria-label="Elenco sedute e cronologia LCA">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
            <h2 className="text-sm font-bold">Sedute & Cronologia Semaforo LCA</h2>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            id="btn-filter-week-all"
            type="button"
            onClick={() => setWeekFilter('all')}
            className="md-pill-btn px-3 py-1 text-xs font-semibold border cursor-pointer"
            style={{
              backgroundColor:
                weekFilter === 'all' ? 'var(--md-secondary-container)' : 'var(--md-surface-low)',
              color:
                weekFilter === 'all'
                  ? 'var(--md-on-secondary-container)'
                  : 'var(--md-on-surface-variant)',
              borderColor: weekFilter === 'all' ? 'var(--md-primary)' : 'var(--md-outline-variant)',
            }}
          >
            Tutte
          </button>
          {availableWeekNumbers.map((wNum) => (
            <button
              key={wNum}
              id={`btn-filter-week-${wNum}`}
              type="button"
              onClick={() => setWeekFilter(wNum)}
              className="md-pill-btn px-3 py-1 text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor:
                  weekFilter === wNum
                    ? 'var(--md-secondary-container)'
                    : 'var(--md-surface-low)',
                color:
                  weekFilter === wNum
                    ? 'var(--md-on-secondary-container)'
                    : 'var(--md-on-surface-variant)',
                borderColor:
                  weekFilter === wNum ? 'var(--md-primary)' : 'var(--md-outline-variant)',
              }}
            >
              Sett. {wNum}
            </button>
          ))}

          {availableSessionCodes.length > 1 && (
            <>
              <span className="mx-1 opacity-30">|</span>
              <button
                id="btn-filter-code-all"
                type="button"
                onClick={() => setCodeFilter('all')}
                className="md-pill-btn px-3 py-1 text-xs font-semibold border cursor-pointer"
                style={{
                  backgroundColor:
                    codeFilter === 'all'
                      ? 'var(--md-secondary-container)'
                      : 'var(--md-surface-low)',
                  color:
                    codeFilter === 'all'
                      ? 'var(--md-on-secondary-container)'
                      : 'var(--md-on-surface-variant)',
                  borderColor:
                    codeFilter === 'all' ? 'var(--md-primary)' : 'var(--md-outline-variant)',
                }}
              >
                {availableSessionCodes.join('+')}
              </button>
              {availableSessionCodes.map((code) => (
                <button
                  key={code}
                  id={`btn-filter-code-${code.toLowerCase()}`}
                  type="button"
                  onClick={() => setCodeFilter(code)}
                  className="md-pill-btn px-3 py-1 text-xs font-semibold border cursor-pointer"
                  style={{
                    backgroundColor:
                      codeFilter === code
                        ? 'var(--md-secondary-container)'
                        : 'var(--md-surface-low)',
                    color:
                      codeFilter === code
                        ? 'var(--md-on-secondary-container)'
                        : 'var(--md-on-surface-variant)',
                    borderColor:
                      codeFilter === code ? 'var(--md-primary)' : 'var(--md-outline-variant)',
                  }}
                >
                  Seduta {code}
                </button>
              ))}
            </>
          )}
        </div>

        {/* Session List */}
        <div className="space-y-2">
          {sessionRows.map(
            ({ cycleId, cycleTitle, shortTag, isArchived, weekNumber, bodyweightKg, day, logged }) => {
              const stats = getDayStats(day);
              return (
                <button
                  key={`${cycleId}-${weekNumber}-${day.dayNumber}`}
                  id={`btn-history-session-${isArchived ? `${cycleId}-` : ''}w${weekNumber}-d${day.dayNumber}`}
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
                  className="w-full rounded-2xl p-3.5 text-left border flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: logged ? 'var(--md-surface-low)' : 'var(--md-surface)',
                    borderColor: 'var(--md-outline-variant)',
                  }}
                >
                  <div className="min-w-0 space-y-1">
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

                    <p className="text-xs truncate" style={{ color: 'var(--md-on-surface-variant)' }}>
                      {formatDisplayDateIt(day.date)} · {stats.completedSets}/{stats.totalSets} serie
                      {stats.totalVolumeKg > 0 ? ` · ${stats.totalVolumeKg} kg` : ''}
                      {bodyweightKg !== null ? ` · Peso ${formatDecimalIt(bodyweightKg)} kg` : ''}
                    </p>

                    {day.sessionNote && (
                      <p className="text-xs italic truncate" style={{ color: 'var(--md-on-surface)' }}>
                        “{day.sessionNote}”
                      </p>
                    )}
                  </div>

                  <ChevronRight
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--md-on-surface-variant)' }}
                  />
                </button>
              );
            }
          )}
        </div>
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
