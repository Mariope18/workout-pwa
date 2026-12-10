import {
  Check,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Flame,
  NotebookPen,
  Share2,
} from 'lucide-react';
import { useState } from 'react';
import {
  getDayStats,
  getDayStatusLabel,
  getLocalIsoDate,
} from '../lib/metrics';
import type {
  ExerciseEntry,
  LcaTrafficLight,
  SessionPointer,
  SetLog,
  WorkoutDatabase,
} from '../types/workout';
import { ExerciseCard } from './ExerciseCard';
import { LcaBadge, LcaSelector } from './LcaTrafficLight';
import { TechniqueSheet } from './TechniqueSheet';

interface SessionViewProps {
  db: WorkoutDatabase;
  selectedSession: SessionPointer;
  isSyncing: boolean;
  isDriveConfigured: boolean;
  onSelectSession: (ptr: SessionPointer) => void;
  onToggleWarmup: (weekNumber: number, dayNumber: number, completed: boolean) => void;
  onUpdateSet: (
    weekNumber: number,
    dayNumber: number,
    exerciseId: string,
    setNumber: number,
    patch: Partial<SetLog>,
    triggeredRestSec?: number
  ) => void;
  onUpdateExerciseNote: (
    weekNumber: number,
    dayNumber: number,
    exerciseId: string,
    note: string
  ) => void;
  onUpdateLca: (weekNumber: number, dayNumber: number, status: LcaTrafficLight) => void;
  onUpdateSessionMeta: (
    weekNumber: number,
    dayNumber: number,
    patch: { date?: string | null; sessionNote?: string }
  ) => void;
  onUpdateWeeklyNotes: (
    weekNumber: number,
    patch: { recovery?: string; kneeAndAnkle?: string }
  ) => void;
  onSaveAndSync: (weekNumber: number, dayNumber: number) => void;
  onShareJson: () => void;
}

export function SessionView({
  db,
  selectedSession,
  isSyncing,
  isDriveConfigured,
  onSelectSession,
  onToggleWarmup,
  onUpdateSet,
  onUpdateExerciseNote,
  onUpdateLca,
  onUpdateSessionMeta,
  onUpdateWeeklyNotes,
  onSaveAndSync,
  onShareJson,
}: SessionViewProps) {
  const { activeCycle } = db;
  const activeWeek =
    activeCycle.weeks.find((w) => w.weekNumber === selectedSession.weekNumber) ??
    activeCycle.weeks[0];
  const activeDay =
    activeWeek?.days.find((d) => d.dayNumber === selectedSession.dayNumber) ??
    activeWeek?.days[0];

  const [warmupOpen, setWarmupOpen] = useState<boolean>(() => !(activeDay?.warmupCompleted ?? false));
  const [weeklyNotesOpen, setWeeklyNotesOpen] = useState<boolean>(false);
  const [techniqueExercise, setTechniqueExercise] = useState<ExerciseEntry | null>(null);

  if (!activeWeek || !activeDay) return null;

  const stats = getDayStats(activeDay);
  const selectValue = `${activeWeek.weekNumber}-${activeDay.dayNumber}`;

  const handleSessionPickerChange = (raw: string) => {
    const [wStr, dStr] = raw.split('-');
    const weekNumber = Number(wStr);
    const dayNumber = Number(dStr);
    if (Number.isFinite(weekNumber) && Number.isFinite(dayNumber)) {
      onSelectSession({ weekNumber, dayNumber });
      const targetWeek = activeCycle.weeks.find((w) => w.weekNumber === weekNumber);
      const targetDay = targetWeek?.days.find((d) => d.dayNumber === dayNumber);
      setWarmupOpen(!(targetDay?.warmupCompleted ?? false));
    }
  };

  const handleToggleWarmupClick = () => {
    const next = !activeDay.warmupCompleted;
    onToggleWarmup(activeWeek.weekNumber, activeDay.dayNumber, next);
    if (next) {
      setWarmupOpen(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <h1 className="sr-only">Seduta Attiva</h1>

      {/* Compact Session Bar */}
      <section className="md-card p-3.5 space-y-2.5" aria-label="Intestazione seduta attiva">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor="select-session-picker" className="sr-only">
              Seleziona settimana e giorno di allenamento
            </label>
            <select
              id="select-session-picker"
              value={selectValue}
              onChange={(e) => handleSessionPickerChange(e.target.value)}
              className="w-full h-10 rounded-xl px-3 text-base font-semibold border outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                borderColor: 'var(--md-outline-variant)',
                color: 'var(--md-on-surface)',
              }}
            >
              {activeCycle.weeks.map((w) =>
                w.days.map((d) => (
                  <option key={`${w.weekNumber}-${d.dayNumber}`} value={`${w.weekNumber}-${d.dayNumber}`}>
                    Sett. {w.weekNumber} · G{d.dayNumber} ({d.sessionCode}) — {getDayStatusLabel(d.status)}
                  </option>
                ))
              )}
            </select>
          </div>
          <LcaBadge status={activeDay.lcaStatus} compact />
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium truncate" style={{ color: 'var(--md-on-surface-variant)' }}>
            {activeDay.title}
          </span>
          <span
            className="font-bold tabular-nums shrink-0 rounded-full px-2.5 py-0.5"
            style={{
              backgroundColor: 'var(--md-primary-container)',
              color: 'var(--md-on-primary-container)',
            }}
          >
            {stats.completedSets}/{stats.totalSets} serie
          </span>
        </div>
      </section>

      {/* Collapsible Warmup 7' */}
      <section
        id="card-warmup"
        className="md-card overflow-hidden"
        aria-label="Riscaldamento 7 minuti"
      >
        <div className="p-3.5 flex items-center justify-between gap-3">
          <button
            id="btn-toggle-warmup"
            type="button"
            onClick={() => setWarmupOpen((prev) => !prev)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
          >
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: activeDay.warmupCompleted
                  ? 'var(--lca-verde-bg)'
                  : 'var(--md-surface-container)',
                color: activeDay.warmupCompleted
                  ? 'var(--lca-verde-text)'
                  : 'var(--md-primary)',
              }}
            >
              <Flame className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight">
                Riscaldamento {activeCycle.warmup.durationMin}&apos;
              </p>
              <p className="text-xs truncate" style={{ color: 'var(--md-on-surface-variant)' }}>
                {activeDay.warmupCompleted
                  ? 'Completato · tocca per rivedere'
                  : 'Mobilità caviglia, attivazione e avvicinamento'}
              </p>
            </div>
            {warmupOpen ? (
              <ChevronUp className="w-4 h-4 shrink-0 opacity-70" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0 opacity-70" />
            )}
          </button>

          <button
            id="chk-warmup"
            type="button"
            role="checkbox"
            aria-checked={activeDay.warmupCompleted}
            aria-label="Segna riscaldamento completato"
            onClick={handleToggleWarmupClick}
            className="w-10 h-10 rounded-full flex items-center justify-center border shrink-0 cursor-pointer"
            style={{
              backgroundColor: activeDay.warmupCompleted
                ? 'var(--lca-verde-active)'
                : 'var(--md-surface-low)',
              borderColor: activeDay.warmupCompleted
                ? 'var(--lca-verde-active)'
                : 'var(--md-outline-variant)',
              color: activeDay.warmupCompleted ? '#FFFFFF' : 'var(--md-on-surface-variant)',
            }}
          >
            <Check className="w-5 h-5" />
          </button>
        </div>

        {warmupOpen && (
          <div
            className="px-4 pb-4 pt-2 border-t space-y-2.5"
            style={{ borderColor: 'var(--md-outline-variant)' }}
          >
            {activeCycle.warmup.steps.map((step) => (
              <div
                key={step.phase}
                className="rounded-2xl p-3 text-xs leading-relaxed"
                style={{ backgroundColor: 'var(--md-surface-low)' }}
              >
                <p className="font-bold mb-0.5" style={{ color: 'var(--md-primary)' }}>
                  {step.phase}
                </p>
                <p style={{ color: 'var(--md-on-surface)' }}>{step.detail}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Exercise Cards */}
      <div className="space-y-3.5">
        {activeDay.exercises.map((exercise) => (
          <ExerciseCard
            key={exercise.id}
            exercise={exercise}
            onUpdateSet={(setNumber, patch, triggeredRestSec) =>
              onUpdateSet(
                activeWeek.weekNumber,
                activeDay.dayNumber,
                exercise.id,
                setNumber,
                patch,
                triggeredRestSec
              )
            }
            onUpdateNote={(note) =>
              onUpdateExerciseNote(
                activeWeek.weekNumber,
                activeDay.dayNumber,
                exercise.id,
                note
              )
            }
            onOpenTechnique={(ex) => setTechniqueExercise(ex)}
          />
        ))}
      </div>

      {/* Chiusura Seduta */}
      <section className="md-card p-4 space-y-4" aria-label="Chiusura e salvataggio seduta">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold">Chiusura Seduta</h2>
            <p className="text-xs" style={{ color: 'var(--md-on-surface-variant)' }}>
              Riepilogo, Semaforo LCA e sincronizzazione con il PT
            </p>
          </div>
          <div className="text-right tabular-nums">
            <p className="text-sm font-bold">
              {stats.completedSets}/{stats.totalSets} serie
            </p>
            <p className="text-xs" style={{ color: 'var(--md-on-surface-variant)' }}>
              {stats.totalVolumeKg > 0 ? `${stats.totalVolumeKg} kg volume` : 'Volume n/d'}
            </p>
          </div>
        </div>

        {/* Date & LCA */}
        <div className="space-y-3">
          <div>
            <label
              htmlFor="input-session-date"
              className="block text-xs font-semibold mb-1"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              Data seduta
            </label>
            <input
              id="input-session-date"
              type="date"
              value={activeDay.date ?? getLocalIsoDate()}
              onChange={(e) =>
                onUpdateSessionMeta(activeWeek.weekNumber, activeDay.dayNumber, {
                  date: e.target.value || null,
                })
              }
              className="w-full h-11 rounded-xl px-3 text-base border outline-none"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                borderColor: 'var(--md-outline-variant)',
                color: 'var(--md-on-surface)',
              }}
            />
          </div>

          <div className="space-y-1.5">
            <span
              className="block text-xs font-semibold"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              Semaforo LCA post-seduta
            </span>
            <LcaSelector
              idPrefix="chip-session-lca"
              value={activeDay.lcaStatus}
              onChange={(status) =>
                onUpdateLca(activeWeek.weekNumber, activeDay.dayNumber, status)
              }
            />
          </div>

          <div>
            <label
              htmlFor="textarea-session-note"
              className="block text-xs font-semibold mb-1"
              style={{ color: 'var(--md-on-surface-variant)' }}
            >
              Nota ginocchio / caviglia / seduta
            </label>
            <textarea
              id="textarea-session-note"
              rows={3}
              value={activeDay.sessionNote}
              onChange={(e) =>
                onUpdateSessionMeta(activeWeek.weekNumber, activeDay.dayNumber, {
                  sessionNote: e.target.value,
                })
              }
              placeholder="Es. Ginocchio stabile, buona mobilità caviglia Dx, fatica controllata..."
              className="w-full rounded-xl p-3 text-base border outline-none resize-y"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                borderColor: 'var(--md-outline-variant)',
                color: 'var(--md-on-surface)',
              }}
            />
          </div>
        </div>

        {/* Collapsible Weekly Notes */}
        <div
          className="rounded-2xl border overflow-hidden"
          style={{ borderColor: 'var(--md-outline-variant)' }}
        >
          <button
            id="btn-toggle-weekly-notes"
            type="button"
            onClick={() => setWeeklyNotesOpen((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--md-surface-low)',
              color: 'var(--md-on-surface)',
            }}
          >
            <span className="flex items-center gap-2">
              <NotebookPen className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
              <span>Note settimanali (Settimana {activeWeek.weekNumber})</span>
            </span>
            {weeklyNotesOpen ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </button>

          {weeklyNotesOpen && (
            <div className="p-3.5 space-y-3">
              <div>
                <label
                  htmlFor="input-week-recovery"
                  className="block text-xs font-semibold mb-1"
                  style={{ color: 'var(--md-on-surface-variant)' }}
                >
                  Recupero generale & sonno
                </label>
                <input
                  id="input-week-recovery"
                  type="text"
                  value={activeWeek.weeklyNotes.recovery}
                  onChange={(e) =>
                    onUpdateWeeklyNotes(activeWeek.weekNumber, { recovery: e.target.value })
                  }
                  placeholder="Es. Buon recupero tra le sedute..."
                  className="w-full h-10 rounded-xl px-3 text-base border outline-none"
                  style={{
                    backgroundColor: 'var(--md-surface-low)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface)',
                  }}
                />
              </div>
              <div>
                <label
                  htmlFor="input-week-knee"
                  className="block text-xs font-semibold mb-1"
                  style={{ color: 'var(--md-on-surface-variant)' }}
                >
                  Ginocchio & Caviglia Dx (settimana)
                </label>
                <input
                  id="input-week-knee"
                  type="text"
                  value={activeWeek.weeklyNotes.kneeAndAnkle}
                  onChange={(e) =>
                    onUpdateWeeklyNotes(activeWeek.weekNumber, { kneeAndAnkle: e.target.value })
                  }
                  placeholder="Es. Nessun gonfiore, mobilità in miglioramento..."
                  className="w-full h-10 rounded-xl px-3 text-base border outline-none"
                  style={{
                    backgroundColor: 'var(--md-surface-low)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface)',
                  }}
                />
              </div>
              {activeWeek.weeklyNotes.ptNextWeek && (
                <div
                  className="rounded-xl p-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--md-primary-container)',
                    color: 'var(--md-on-primary-container)',
                  }}
                >
                  <span className="font-semibold">Nota PT: </span>
                  {activeWeek.weeklyNotes.ptNextWeek}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <button
            id="btn-finish-session"
            type="button"
            disabled={isSyncing}
            onClick={() => onSaveAndSync(activeWeek.weekNumber, activeDay.dayNumber)}
            className="md-pill-btn w-full min-h-[52px] px-5 py-3.5 font-semibold text-base flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--md-primary)',
              color: 'var(--md-on-primary)',
            }}
          >
            <CloudUpload className="w-5 h-5" />
            <span>
              {isSyncing
                ? 'Sincronizzazione in corso...'
                : isDriveConfigured
                  ? 'Salva & Sincronizza'
                  : 'Salva Seduta (Locale)'}
            </span>
          </button>

          <button
            id="btn-session-share-json"
            type="button"
            onClick={onShareJson}
            className="md-pill-btn w-full min-h-[46px] px-4 py-2.5 text-sm font-semibold border flex items-center justify-center gap-2 cursor-pointer"
            style={{
              backgroundColor: 'var(--md-secondary-container)',
              borderColor: 'transparent',
              color: 'var(--md-on-secondary-container)',
            }}
          >
            <Share2 className="w-4 h-4" />
            <span>Condividi file allenamento dal telefono</span>
          </button>
        </div>
      </section>

      <TechniqueSheet
        exercise={techniqueExercise}
        lcaRule={activeCycle.rules.lcaRule}
        tempoLegend={activeCycle.rules.tempoLegend}
        onClose={() => setTechniqueExercise(null)}
      />
    </div>
  );
}
