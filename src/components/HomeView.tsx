import {
  Activity,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  Lock,
  Play,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { useState } from 'react';
import {
  findNextSession,
  formatDecimalIt,
  formatDisplayDateIt,
  formatRestSec,
  getDayStats,
  getDayStatusLabel,
  getSessionLockInfo,
  isWeekLocked,
} from '../lib/metrics';
import type { SessionPointer, WorkoutDatabase } from '../types/workout';
import { LcaBadge } from './LcaTrafficLight';

interface HomeViewProps {
  db: WorkoutDatabase;
  selectedSession: SessionPointer;
  sequentialLock: boolean;
  onSelectSession: (ptr: SessionPointer) => void;
  onStartWorkout: (ptr: SessionPointer) => void;
}

export function HomeView({
  db,
  selectedSession,
  sequentialLock,
  onSelectSession,
  onStartWorkout,
}: HomeViewProps) {
  const [unlockModalOpen, setUnlockModalOpen] = useState<boolean>(false);

  const { activeCycle } = db;
  const activeWeek =
    activeCycle.weeks.find((w) => w.weekNumber === selectedSession.weekNumber) ??
    activeCycle.weeks[0];
  const activeDay =
    activeWeek?.days.find((d) => d.dayNumber === selectedSession.dayNumber) ??
    activeWeek?.days[0];

  if (!activeWeek || !activeDay) return null;

  const currentPtr = findNextSession(db);
  const lockInfo = getSessionLockInfo(
    db,
    { weekNumber: activeWeek.weekNumber, dayNumber: activeDay.dayNumber },
    sequentialLock
  );
  const isViewingDifferentFromCurrent =
    activeWeek.weekNumber !== currentPtr.weekNumber ||
    activeDay.dayNumber !== currentPtr.dayNumber;

  const stats = getDayStats(activeDay);
  const progressPct =
    stats.totalSets > 0 ? Math.round((stats.completedSets / stats.totalSets) * 100) : 0;

  const ctaLabel =
    activeDay.status === 'in_progress'
      ? 'Riprendi Allenamento'
      : activeDay.status === 'completed'
        ? 'Rivedi o Modifica Seduta'
        : 'Inizia Allenamento';

  return (
    <div className="space-y-4">
      <h1 className="sr-only">Home · Prossima Seduta</h1>

      {/* Hero Card · Prossima Seduta / Anteprima */}
      <section
        aria-label={lockInfo.locked ? 'Anteprima seduta bloccata' : 'Prossima seduta in programma'}
        className="rounded-3xl p-5 border transition-colors"
        style={{
          backgroundColor: lockInfo.locked
            ? 'var(--md-surface-container)'
            : 'var(--md-primary-container)',
          color: lockInfo.locked
            ? 'var(--md-on-surface)'
            : 'var(--md-on-primary-container)',
          borderColor: lockInfo.locked ? 'var(--md-outline-variant)' : 'transparent',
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
            {lockInfo.locked ? (
              <Lock className="w-3.5 h-3.5" style={{ color: 'var(--md-on-surface-variant)' }} />
            ) : (
              <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--md-primary)' }} />
            )}
            <span>
              Settimana {activeWeek.weekNumber} · {activeWeek.phase} ({activeWeek.pattern})
            </span>
          </span>
          {lockInfo.locked ? (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--md-surface)',
                color: 'var(--md-on-surface-variant)',
              }}
            >
              <Lock className="w-3 h-3" />
              <span>Solo lettura</span>
            </span>
          ) : (
            <LcaBadge status={activeDay.lcaStatus} />
          )}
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
            style={{
              backgroundColor: lockInfo.locked
                ? 'var(--md-surface)'
                : 'rgba(255,255,255,0.55)',
              color: lockInfo.locked ? 'var(--md-on-surface)' : '#041E49',
            }}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{activeCycle.sessionDurationMin} min</span>
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1"
            style={{
              backgroundColor: lockInfo.locked
                ? 'var(--md-surface)'
                : 'rgba(255,255,255,0.55)',
              color: lockInfo.locked ? 'var(--md-on-surface)' : '#041E49',
            }}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>
              {activeDay.date
                ? formatDisplayDateIt(activeDay.date)
                : getDayStatusLabel(activeDay.status)}
            </span>
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 tabular-nums"
            style={{
              backgroundColor: lockInfo.locked
                ? 'var(--md-surface)'
                : 'rgba(255,255,255,0.55)',
              color: lockInfo.locked ? 'var(--md-on-surface)' : '#041E49',
            }}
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

        {lockInfo.locked ? (
          <div className="space-y-2.5">
            {lockInfo.blockingSession && (
              <p className="text-xs font-medium" style={{ color: 'var(--md-on-surface-variant)' }}>
                Completa prima{' '}
                <strong>
                  Sett. {lockInfo.blockingSession.weekNumber} · Giorno{' '}
                  {lockInfo.blockingSession.dayNumber} ({lockInfo.blockingSession.sessionCode})
                </strong>
                . Qui sotto puoi comunque consultare tutti gli esercizi.
              </p>
            )}
            <button
              id="btn-unlock-workout"
              type="button"
              onClick={() => setUnlockModalOpen(true)}
              className="md-pill-btn w-full min-h-[50px] px-5 py-3 font-semibold text-sm border flex items-center justify-center gap-2 cursor-pointer"
              style={{
                backgroundColor: 'var(--md-surface)',
                borderColor: 'var(--md-outline-variant)',
                color: 'var(--md-on-surface)',
              }}
            >
              <Lock className="w-4 h-4" />
              <span>Sblocca per iniziare comunque</span>
            </button>
          </div>
        ) : (
          <button
            id="btn-start-workout"
            type="button"
            onClick={() =>
              onStartWorkout({
                weekNumber: activeWeek.weekNumber,
                dayNumber: activeDay.dayNumber,
              })
            }
            className="md-pill-btn w-full min-h-[52px] px-5 py-3.5 font-semibold text-base flex items-center justify-center gap-2.5 cursor-pointer shadow-sm"
            style={{
              backgroundColor: 'var(--md-primary)',
              color: 'var(--md-on-primary)',
            }}
          >
            <Play className="w-5 h-5 fill-current" />
            <span>{ctaLabel}</span>
          </button>
        )}

        {isViewingDifferentFromCurrent && (
          <button
            id="btn-jump-current-session"
            type="button"
            onClick={() => onSelectSession(currentPtr)}
            className="mt-3 w-full py-1.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            style={{
              color: lockInfo.locked ? 'var(--md-primary)' : 'var(--md-on-primary-container)',
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              Torna alla seduta attuale (Sett. {currentPtr.weekNumber} · G{currentPtr.dayNumber})
            </span>
          </button>
        )}
      </section>

      {/* Selettore Rapido Settimana & Giorno (lettura libera, lucchetto visivo su giorni futuri) */}
      <section className="md-card p-4 space-y-3" aria-label="Selettore rapido settimana e giorno">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold" style={{ color: 'var(--md-on-surface)' }}>
            Settimane & Giorni
          </h2>
          <span className="text-xs" style={{ color: 'var(--md-on-surface-variant)' }}>
            {sequentialLock ? 'Tocca per anteprima' : `${activeCycle.weeks.length} settimane`}
          </span>
        </div>

        {/* Week pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {activeCycle.weeks.map((week) => {
            const isSelected = week.weekNumber === activeWeek.weekNumber;
            const completedDays = week.days.filter((d) => d.status === 'completed').length;
            const weekLocked = isWeekLocked(db, week.weekNumber, sequentialLock);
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
                className="md-pill-btn shrink-0 min-h-[40px] px-4 py-1.5 text-sm font-medium border flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: isSelected
                    ? 'var(--md-secondary-container)'
                    : 'var(--md-surface-low)',
                  color: isSelected
                    ? 'var(--md-on-secondary-container)'
                    : 'var(--md-on-surface-variant)',
                  borderColor: isSelected ? 'var(--md-primary)' : 'var(--md-outline-variant)',
                  opacity: weekLocked && !isSelected ? 0.78 : 1,
                }}
              >
                {weekLocked && <Lock className="w-3.5 h-3.5 shrink-0" />}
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
            const dayLocked = getSessionLockInfo(
              db,
              { weekNumber: activeWeek.weekNumber, dayNumber: day.dayNumber },
              sequentialLock
            ).locked;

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
                  opacity: dayLocked && !isSelected ? 0.72 : 1,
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
                  ) : dayLocked ? (
                    <Lock
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: 'var(--md-on-surface-variant)' }}
                    />
                  ) : isProgress ? (
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: 'var(--md-primary)' }}
                    />
                  ) : null}
                </div>
                <span className="text-xs opacity-80 tabular-nums mt-1">
                  {dayLocked ? 'Bloccato' : `${dayStats.completedSets}/${dayStats.totalSets} serie`}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Anteprima Esercizi della Seduta Selezionata (sempre consultabile in lettura) */}
      <section className="md-card p-4 space-y-3" aria-label="Anteprima esercizi seduta">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            Esercizi · Sett. {activeWeek.weekNumber} G{activeDay.dayNumber} ({activeDay.sessionCode})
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
                    {formatRestSec(ex.target.restSec)} · RIR {formatDecimalIt(ex.target.rirTarget)} ·{' '}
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

      {/* Pop-up di conferma Sblocco Seduta */}
      {unlockModalOpen && (
        <div
          id="dialog-unlock-session"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unlock-dialog-title"
          onClick={() => setUnlockModalOpen(false)}
        >
          <div
            className="animate-sheet-up w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-7 pb-safe border space-y-4"
            style={{
              backgroundColor: 'var(--md-surface)',
              borderColor: 'var(--md-outline-variant)',
              color: 'var(--md-on-surface)',
              boxShadow: 'var(--md-shadow-elevated)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--lca-giallo-bg)',
                  color: 'var(--lca-giallo-text)',
                }}
              >
                <Unlock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 id="unlock-dialog-title" className="text-base font-bold">
                  Vuoi sbloccare questa seduta?
                </h2>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--md-on-surface-variant)' }}>
                  {lockInfo.blockingSession ? (
                    <>
                      Non hai ancora completato{' '}
                      <strong>
                        Sett. {lockInfo.blockingSession.weekNumber} · Giorno{' '}
                        {lockInfo.blockingSession.dayNumber} ({lockInfo.blockingSession.sessionCode})
                      </strong>
                      . Vuoi comunque iniziare{' '}
                      <strong>
                        Sett. {activeWeek.weekNumber} · Giorno {activeDay.dayNumber} (
                        {activeDay.sessionCode})
                      </strong>
                      ?
                    </>
                  ) : (
                    'Vuoi comunque sbloccare e avviare questa seduta?'
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                id="btn-unlock-cancel"
                type="button"
                onClick={() => setUnlockModalOpen(false)}
                className="md-pill-btn min-h-[46px] px-4 text-sm font-semibold border cursor-pointer"
                style={{
                  backgroundColor: 'var(--md-surface-low)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              >
                Annulla
              </button>
              <button
                id="btn-unlock-confirm"
                type="button"
                onClick={() => {
                  setUnlockModalOpen(false);
                  onStartWorkout({
                    weekNumber: activeWeek.weekNumber,
                    dayNumber: activeDay.dayNumber,
                  });
                }}
                className="md-pill-btn min-h-[46px] px-4 text-sm font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--md-primary)',
                  color: 'var(--md-on-primary)',
                }}
              >
                Sblocca e inizia
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
