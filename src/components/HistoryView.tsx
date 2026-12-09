import { Calendar, ChevronRight, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  formatDecimalIt,
  formatDisplayDateIt,
  getBestExercise1RmInDay,
  getDayStats,
  getDayStatusLabel,
  hasDayLoggedData,
} from '../lib/metrics';
import type { SessionPointer, WorkoutDatabase } from '../types/workout';
import { LcaBadge } from './LcaTrafficLight';

interface HistoryViewProps {
  db: WorkoutDatabase;
  onOpenSession: (ptr: SessionPointer) => void;
}

interface ExerciseOption {
  id: string;
  name: string;
  isBodyweight: boolean;
}

interface TrendPoint {
  key: string;
  label: string;
  dateLabel: string;
  value: number;
  detail: string;
}

export function HistoryView({ db, onOpenSession }: HistoryViewProps) {
  const { activeCycle } = db;

  const exerciseOptions = useMemo<ExerciseOption[]>(() => {
    const map = new Map<string, ExerciseOption>();
    for (const w of activeCycle.weeks) {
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
    return Array.from(map.values());
  }, [activeCycle.weeks]);

  const [selectedExId, setSelectedExId] = useState<string>(
    exerciseOptions[0]?.id ?? 'squat_bulgaro'
  );
  const [weekFilter, setWeekFilter] = useState<number | 'all'>('all');
  const [codeFilter, setCodeFilter] = useState<string>('all');

  const selectedExercise =
    exerciseOptions.find((e) => e.id === selectedExId) ?? exerciseOptions[0];

  const trendPoints = useMemo<TrendPoint[]>(() => {
    if (!selectedExercise) return [];
    const pts: TrendPoint[] = [];

    for (const w of activeCycle.weeks) {
      for (const d of w.days) {
        const ex = d.exercises.find((e) => e.id === selectedExercise.id);
        if (!ex) continue;
        const hasCompleted = ex.sets.some((s) => s.completed);
        if (!hasCompleted && d.status !== 'completed') continue;

        const best = getBestExercise1RmInDay(ex);
        if (selectedExercise.isBodyweight) {
          if (best.totalReps > 0) {
            pts.push({
              key: `w${w.weekNumber}-d${d.dayNumber}`,
              label: `S${w.weekNumber}·G${d.dayNumber}`,
              dateLabel: formatDisplayDateIt(d.date),
              value: best.totalReps,
              detail: `${best.totalReps} reps totali (top ${best.topReps ?? '-'})`,
            });
          }
        } else if (best.best1Rm !== null) {
          pts.push({
            key: `w${w.weekNumber}-d${d.dayNumber}`,
            label: `S${w.weekNumber}·G${d.dayNumber}`,
            dateLabel: formatDisplayDateIt(d.date),
            value: best.best1Rm,
            detail: `${formatDecimalIt(best.topKg)} kg × ${best.topReps} (RIR ${formatDecimalIt(best.topRir ?? 0)})`,
          });
        }
      }
    }
    return pts;
  }, [activeCycle.weeks, selectedExercise]);

  const sessionRows = useMemo(() => {
    const rows: Array<{
      weekNumber: number;
      phase: string;
      bodyweightKg: number | null;
      day: WorkoutDatabase['activeCycle']['weeks'][number]['days'][number];
      logged: boolean;
    }> = [];

    for (const w of activeCycle.weeks) {
      if (weekFilter !== 'all' && w.weekNumber !== weekFilter) continue;
      for (const d of w.days) {
        if (codeFilter !== 'all' && d.sessionCode !== codeFilter) continue;
        rows.push({
          weekNumber: w.weekNumber,
          phase: w.phase,
          bodyweightKg: w.bodyweightKg,
          day: d,
          logged: hasDayLoggedData(d),
        });
      }
    }
    return rows;
  }, [activeCycle.weeks, weekFilter, codeFilter]);

  const completedCount = useMemo(
    () =>
      activeCycle.weeks.reduce(
        (acc, w) => acc + w.days.filter((d) => d.status === 'completed').length,
        0
      ),
    [activeCycle.weeks]
  );

  // Compute SVG chart geometry if trendPoints has items
  const chartGeom = useMemo(() => {
    if (trendPoints.length === 0) return null;
    const width = 320;
    const height = 132;
    const padX = 24;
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

      {/* Trend 1RM Stimato */}
      <section className="md-card p-4 space-y-3" aria-label="Trend 1RM stimato per esercizio">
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
            {completedCount} sedute chiuse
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
                      fontSize="10"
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
                  <div>
                    <span className="font-bold">{pt.label}</span>
                    <span className="mx-1.5 opacity-50">·</span>
                    <span style={{ color: 'var(--md-on-surface-variant)' }}>{pt.dateLabel}</span>
                    <p className="text-[11px]" style={{ color: 'var(--md-on-surface-variant)' }}>
                      {pt.detail}
                    </p>
                  </div>
                  <span
                    className="font-bold tabular-nums px-2.5 py-1 rounded-full"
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
      <section className="md-card p-4 space-y-3" aria-label="Elenco sedute e cronologia LCA">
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
          {activeCycle.weeks.map((w) => (
            <button
              key={w.weekNumber}
              id={`btn-filter-week-${w.weekNumber}`}
              type="button"
              onClick={() => setWeekFilter(w.weekNumber)}
              className="md-pill-btn px-3 py-1 text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor:
                  weekFilter === w.weekNumber
                    ? 'var(--md-secondary-container)'
                    : 'var(--md-surface-low)',
                color:
                  weekFilter === w.weekNumber
                    ? 'var(--md-on-secondary-container)'
                    : 'var(--md-on-surface-variant)',
                borderColor:
                  weekFilter === w.weekNumber
                    ? 'var(--md-primary)'
                    : 'var(--md-outline-variant)',
              }}
            >
              Sett. {w.weekNumber}
            </button>
          ))}

          <span className="mx-1 opacity-30">|</span>

          {(['all', 'A', 'B'] as const).map((code) => (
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
              {code === 'all' ? 'A+B' : `Seduta ${code}`}
            </button>
          ))}
        </div>

        {/* Session List */}
        <div className="space-y-2">
          {sessionRows.map(({ weekNumber, bodyweightKg, day, logged }) => {
            const stats = getDayStats(day);
            return (
              <button
                key={`${weekNumber}-${day.dayNumber}`}
                id={`btn-history-session-w${weekNumber}-d${day.dayNumber}`}
                type="button"
                onClick={() =>
                  onOpenSession({ weekNumber, dayNumber: day.dayNumber })
                }
                className="w-full rounded-2xl p-3.5 text-left border flex items-center justify-between gap-3 cursor-pointer transition-colors"
                style={{
                  backgroundColor: logged ? 'var(--md-surface-low)' : 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                }}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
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
          })}
        </div>
      </section>
    </div>
  );
}
