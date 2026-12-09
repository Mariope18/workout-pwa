import {
  Activity,
  CalendarDays,
  CheckCircle2,
  Clock,
  Minus,
  Play,
  Plus,
  Scale,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  formatDecimalIt,
  formatDisplayDateIt,
  formatRestSec,
  getDayStats,
  getDayStatusLabel,
  parseDecimalInput,
} from '../lib/metrics';
import type { LcaTrafficLight, SessionPointer, WorkoutDatabase } from '../types/workout';
import { LcaBadge, LcaSelector } from './LcaTrafficLight';

interface HomeViewProps {
  db: WorkoutDatabase;
  selectedSession: SessionPointer;
  onSelectSession: (ptr: SessionPointer) => void;
  onStartWorkout: (ptr: SessionPointer) => void;
  onUpdateLca: (weekNumber: number, dayNumber: number, status: LcaTrafficLight) => void;
  onUpdateBodyweight: (weekNumber: number, kg: number | null) => void;
}

export function HomeView({
  db,
  selectedSession,
  onSelectSession,
  onStartWorkout,
  onUpdateLca,
  onUpdateBodyweight,
}: HomeViewProps) {
  const { activeCycle, athlete } = db;
  const activeWeek =
    activeCycle.weeks.find((w) => w.weekNumber === selectedSession.weekNumber) ??
    activeCycle.weeks[0];
  const activeDay =
    activeWeek?.days.find((d) => d.dayNumber === selectedSession.dayNumber) ??
    activeWeek?.days[0];

  const [bwInput, setBwInput] = useState<string>(
    activeWeek?.bodyweightKg !== null && activeWeek?.bodyweightKg !== undefined
      ? formatDecimalIt(activeWeek.bodyweightKg)
      : ''
  );

  useEffect(() => {
    setBwInput(
      activeWeek?.bodyweightKg !== null && activeWeek?.bodyweightKg !== undefined
        ? formatDecimalIt(activeWeek.bodyweightKg)
        : ''
    );
  }, [activeWeek?.weekNumber, activeWeek?.bodyweightKg]);

  if (!activeWeek || !activeDay) return null;

  const stats = getDayStats(activeDay);
  const progressPct =
    stats.totalSets > 0 ? Math.round((stats.completedSets / stats.totalSets) * 100) : 0;

  const ctaLabel =
    activeDay.status === 'in_progress'
      ? 'Riprendi Allenamento'
      : activeDay.status === 'completed'
        ? 'Rivedi o Modifica Seduta'
        : 'Inizia Allenamento';

  const handleBwChange = (raw: string) => {
    setBwInput(raw);
    const parsed = parseDecimalInput(raw);
    if (raw.trim() === '') {
      onUpdateBodyweight(activeWeek.weekNumber, null);
    } else if (parsed !== null) {
      onUpdateBodyweight(activeWeek.weekNumber, parsed);
    }
  };

  const nudgeBodyweight = (delta: number) => {
    const base = activeWeek.bodyweightKg ?? athlete.referenceBodyweightKg ?? 80;
    const next = Math.max(30, Math.round((base + delta) * 10) / 10);
    setBwInput(formatDecimalIt(next));
    onUpdateBodyweight(activeWeek.weekNumber, next);
  };

  return (
    <div className="space-y-4">
      <h1 className="sr-only">Home · Prossima Seduta</h1>

      {/* Hero Card · Prossima Seduta */}
      <section
        aria-label="Prossima seduta in programma"
        className="rounded-3xl p-5 border"
        style={{
          backgroundColor: 'var(--md-primary-container)',
          color: 'var(--md-on-primary-container)',
          borderColor: 'transparent',
          boxShadow: 'var(--md-shadow)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--md-surface)',
              color: 'var(--md-on-surface)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--md-primary)' }} />
            <span>
              Settimana {activeWeek.weekNumber} · {activeWeek.phase} ({activeWeek.pattern})
            </span>
          </span>
          <LcaBadge status={activeDay.lcaStatus} />
        </div>

        <div className="space-y-1 mb-4">
          <p className="text-xs font-semibold uppercase tracking-wider opacity-80">
            Giorno {activeDay.dayNumber} · Seduta {activeDay.sessionCode}
          </p>
          <h2 className="text-xl font-bold leading-snug">{activeDay.title}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-medium mb-4">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1"
            style={{ backgroundColor: 'rgba(255,255,255,0.55)', color: '#041E49' }}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{activeCycle.sessionDurationMin} min</span>
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1"
            style={{ backgroundColor: 'rgba(255,255,255,0.55)', color: '#041E49' }}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>
              {activeDay.date ? formatDisplayDateIt(activeDay.date) : getDayStatusLabel(activeDay.status)}
            </span>
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 tabular-nums"
            style={{ backgroundColor: 'rgba(255,255,255,0.55)', color: '#041E49' }}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>
              {stats.completedSets}/{stats.totalSets} serie
            </span>
          </span>
        </div>

        {stats.completedSets > 0 && (
          <div className="mb-4">
            <div className="h-2 w-full rounded-full overflow-hidden bg-white/45">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPct}%`,
                  backgroundColor: 'var(--md-primary)',
                }}
              />
            </div>
          </div>
        )}

        <button
          id="btn-start-workout"
          type="button"
          onClick={() => onStartWorkout({ weekNumber: activeWeek.weekNumber, dayNumber: activeDay.dayNumber })}
          className="md-pill-btn w-full min-h-[52px] px-5 py-3.5 font-semibold text-base flex items-center justify-center gap-2.5 cursor-pointer shadow-sm"
          style={{
            backgroundColor: 'var(--md-primary)',
            color: 'var(--md-on-primary)',
          }}
        >
          <Play className="w-5 h-5 fill-current" />
          <span>{ctaLabel}</span>
        </button>
      </section>

      {/* Selettore Rapido Settimana & Giorno */}
      <section className="md-card p-4 space-y-3" aria-label="Selettore rapido settimana e giorno">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold" style={{ color: 'var(--md-on-surface)' }}>
            Selezione rapida settimana / giorno
          </h2>
          <span className="text-xs" style={{ color: 'var(--md-on-surface-variant)' }}>
            {activeCycle.weeks.length} settimane caricate
          </span>
        </div>

        {/* Week pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {activeCycle.weeks.map((week) => {
            const isSelected = week.weekNumber === activeWeek.weekNumber;
            const completedDays = week.days.filter((d) => d.status === 'completed').length;
            return (
              <button
                key={week.weekNumber}
                id={`btn-select-week-${week.weekNumber}`}
                type="button"
                onClick={() => {
                  const firstOpen =
                    week.days.find((d) => d.status !== 'completed') ?? week.days[0];
                  onSelectSession({
                    weekNumber: week.weekNumber,
                    dayNumber: firstOpen?.dayNumber ?? 1,
                  });
                }}
                className="md-pill-btn shrink-0 min-h-[40px] px-4 py-1.5 text-sm font-medium border flex items-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--md-secondary-container)'
                    : 'var(--md-surface-low)',
                  color: isSelected
                    ? 'var(--md-on-secondary-container)'
                    : 'var(--md-on-surface-variant)',
                  borderColor: isSelected ? 'var(--md-primary)' : 'var(--md-outline-variant)',
                }}
              >
                <span>Settimana {week.weekNumber}</span>
                <span className="text-xs opacity-80 tabular-nums">
                  ({completedDays}/{week.days.length})
                </span>
              </button>
            );
          })}
        </div>

        {/* Day cards for selected week */}
        <div className="grid grid-cols-3 gap-2">
          {activeWeek.days.map((day) => {
            const isSelected = day.dayNumber === activeDay.dayNumber;
            const dayStats = getDayStats(day);
            const isDone = day.status === 'completed';
            const isProgress = day.status === 'in_progress';
            return (
              <button
                key={day.dayNumber}
                id={`btn-select-day-w${activeWeek.weekNumber}-d${day.dayNumber}`}
                type="button"
                onClick={() =>
                  onSelectSession({
                    weekNumber: activeWeek.weekNumber,
                    dayNumber: day.dayNumber,
                  })
                }
                className="rounded-2xl p-3 text-left border transition-all cursor-pointer flex flex-col justify-between min-h-[76px]"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--md-secondary-container)'
                    : 'var(--md-surface-low)',
                  color: isSelected
                    ? 'var(--md-on-secondary-container)'
                    : 'var(--md-on-surface)',
                  borderColor: isSelected ? 'var(--md-primary)' : 'var(--md-outline-variant)',
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold">
                    G{day.dayNumber} · {day.sessionCode}
                  </span>
                  {isDone ? (
                    <CheckCircle2
                      className="w-4 h-4 shrink-0"
                      style={{ color: 'var(--lca-verde-active)' }}
                    />
                  ) : isProgress ? (
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: 'var(--md-primary)' }}
                    />
                  ) : null}
                </div>
                <span className="text-xs opacity-80 tabular-nums mt-1">
                  {dayStats.completedSets}/{dayStats.totalSets} serie
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Semaforo LCA & Peso Corporeo */}
      <section className="md-card p-4 space-y-4" aria-label="Monitoraggio Semaforo LCA e Peso">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Semaforo LCA · Ginocchio Dx</h2>
            <span className="text-xs" style={{ color: 'var(--md-on-surface-variant)' }}>
              Giorno {activeDay.dayNumber}
            </span>
          </div>
          <LcaSelector
            idPrefix="chip-lca"
            value={activeDay.lcaStatus}
            onChange={(status) =>
              onUpdateLca(activeWeek.weekNumber, activeDay.dayNumber, status)
            }
            guidanceText={activeCycle.rules.trafficLight[activeDay.lcaStatus]}
          />
        </div>

        <div
          className="pt-3 border-t flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--md-outline-variant)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--md-surface-container)',
                color: 'var(--md-primary)',
              }}
            >
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <label
                htmlFor="input-home-bodyweight"
                className="block text-sm font-semibold leading-tight"
              >
                Peso corporeo (Sett. {activeWeek.weekNumber})
              </label>
              <span className="text-xs" style={{ color: 'var(--md-on-surface-variant)' }}>
                Rif. PT: {formatDecimalIt(athlete.referenceBodyweightKg)} kg
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              id="btn-bw-minus"
              type="button"
              aria-label="Riduci peso di 0,5 kg"
              onClick={() => nudgeBodyweight(-0.5)}
              className="w-10 h-10 rounded-full flex items-center justify-center border cursor-pointer"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                borderColor: 'var(--md-outline-variant)',
                color: 'var(--md-on-surface)',
              }}
            >
              <Minus className="w-4 h-4" />
            </button>
            <div className="relative w-20">
              <input
                id="input-home-bodyweight"
                type="text"
                inputMode="decimal"
                value={bwInput}
                onChange={(e) => handleBwChange(e.target.value)}
                placeholder="82,0"
                className="w-full h-10 rounded-xl px-2.5 text-center font-semibold tabular-nums border outline-none"
                style={{
                  backgroundColor: 'var(--md-surface-low)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              />
            </div>
            <button
              id="btn-bw-plus"
              type="button"
              aria-label="Aumenta peso di 0,5 kg"
              onClick={() => nudgeBodyweight(0.5)}
              className="w-10 h-10 rounded-full flex items-center justify-center border cursor-pointer"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                borderColor: 'var(--md-outline-variant)',
                color: 'var(--md-on-surface)',
              }}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Anteprima Esercizi della Seduta Selezionata */}
      <section className="md-card p-4 space-y-3" aria-label="Anteprima esercizi seduta">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            Esercizi · Seduta {activeDay.sessionCode}
          </h2>
          <span className="text-xs" style={{ color: 'var(--md-on-surface-variant)' }}>
            {activeDay.exercises.length} esercizi
          </span>
        </div>

        <ul className="divide-y" style={{ borderColor: 'var(--md-outline-variant)' }}>
          {activeDay.exercises.map((ex) => {
            const doneCount = ex.sets.filter((s) => s.completed).length;
            return (
              <li
                key={ex.id}
                className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--md-outline-variant)' }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="text-xs font-bold tabular-nums w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--md-surface-container)',
                        color: 'var(--md-on-surface-variant)',
                      }}
                    >
                      {ex.order}
                    </span>
                    <span className="text-sm font-medium truncate">{ex.name}</span>
                    {ex.isUnilateral && ex.startSide && (
                      <span
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: 'var(--md-primary-container)',
                          color: 'var(--md-on-primary-container)',
                        }}
                      >
                        ★ {ex.startSide}
                      </span>
                    )}
                  </div>
                  <p className="text-xs mt-0.5 pl-6.5" style={{ color: 'var(--md-on-surface-variant)' }}>
                    {ex.target.sets}×{ex.target.reps}
                    {ex.target.perSide ? '/lato' : ''} · {ex.target.tempo} · Rec{' '}
                    {formatRestSec(ex.target.restSec)} ·{' '}
                    {ex.loadType === 'bodyweight'
                      ? 'Corpo libero'
                      : `Obj ${formatDecimalIt(ex.target.suggestedKg)} kg`}
                  </p>
                </div>
                <span
                  className="text-xs font-semibold tabular-nums shrink-0 rounded-full px-2.5 py-1"
                  style={{
                    backgroundColor:
                      doneCount === ex.sets.length
                        ? 'var(--lca-verde-bg)'
                        : 'var(--md-surface-low)',
                    color:
                      doneCount === ex.sets.length
                        ? 'var(--lca-verde-text)'
                        : 'var(--md-on-surface-variant)',
                  }}
                >
                  {doneCount}/{ex.sets.length}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
