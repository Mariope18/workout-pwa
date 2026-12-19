import {
  Check,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Flame,
  NotebookPen,
  RotateCcw,
  Share2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
  onCancelSession: (weekNumber: number, dayNumber: number) => void;
  onShareJson: () => void;
}

export function SessionView({
  db,
  selectedSession,
  isSyncing,
  isDriveConfigured,
  onToggleWarmup,
  onUpdateSet,
  onUpdateExerciseNote,
  onUpdateLca,
  onUpdateSessionMeta,
  onUpdateWeeklyNotes,
  onSaveAndSync,
  onCancelSession,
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
  const [headerLcaOpen, setHeaderLcaOpen] = useState<boolean>(false);
  const [weeklyNotesOpen, setWeeklyNotesOpen] = useState<boolean>(false);
  const [confirmCancelArmed, setConfirmCancelArmed] = useState<boolean>(false);
  const [techniqueExercise, setTechniqueExercise] = useState<ExerciseEntry | null>(null);

  useEffect(() => {
    setWarmupOpen(!(activeDay?.warmupCompleted ?? false));
    setHeaderLcaOpen(false);
    setConfirmCancelArmed(false);
  }, [selectedSession.weekNumber, selectedSession.dayNumber]);

  if (!activeWeek || !activeDay) return null;

  const stats = getDayStats(activeDay);
  const progressPct =
    stats.totalSets > 0 ? Math.round((stats.completedSets / stats.totalSets) * 100) : 0;

  const focusSubtitle = activeDay.title.includes('·')
    ? activeDay.title.split('·').slice(1).join('·').trim()
    : activeDay.title;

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

      {/* Top Row: Fixed Session Header + Collapsible Warmup */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Clean Fixed Active Session Header */}
      <section className="md-card p-4 space-y-3 lg:col-span-7" aria-label="Intestazione seduta attiva">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-xs font-semibold uppercase tracking-wide whitespace-nowrap" style={{ color: 'var(--md-primary)' }}>
                Sett. {activeWeek.weekNumber} · Giorno {activeDay.dayNumber} · Seduta {activeDay.sessionCode}
              </p>
              <span
                className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor:
                    activeDay.status === 'completed'
                      ? 'var(--lca-verde-bg)'
                      : 'var(--md-surface-low)',
                  color:
                    activeDay.status === 'completed'
                      ? 'var(--lca-verde-text)'
                      : 'var(--md-on-surface-variant)',
                }}
              >
                {getDayStatusLabel(activeDay.status)}
              </span>
            </div>
            <h2 className="text-base font-bold leading-snug">{focusSubtitle}</h2>
          </div>

          <button
            id="btn-session-header-lca"
            type="button"
            onClick={() => setHeaderLcaOpen((v) => !v)}
            aria-expanded={headerLcaOpen}
            aria-label="Cambia stato Semaforo LCA"
            className="shrink-0 cursor-pointer"
          >
            <LcaBadge status={activeDay.lcaStatus} />
          </button>
        </div>

        {headerLcaOpen && (
          <div
            className="pt-2.5 border-t space-y-2"
            style={{ borderColor: 'var(--md-outline-variant)' }}
          >
            <p className="text-xs font-semibold" style={{ color: 'var(--md-on-surface-variant)' }}>
              Aggiorna Semaforo LCA · Ginocchio Dx
            </p>
            <LcaSelector
              idPrefix="chip-header-lca"
              value={activeDay.lcaStatus}
              onChange={(status) => {
                onUpdateLca(activeWeek.weekNumber, activeDay.dayNumber, status);
                setHeaderLcaOpen(false);
              }}
              guidanceText={activeCycle.rules.trafficLight[activeDay.lcaStatus]}
            />
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span style={{ color: 'var(--md-on-surface-variant)' }}>Avanzamento seduta</span>
            <span className="font-bold tabular-nums" style={{ color: 'var(--md-primary)' }}>
              {stats.completedSets}/{stats.totalSets} serie
            </span>
          </div>
          <div
            className="h-2 w-full rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--md-surface-container)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${progressPct}%`,
                backgroundColor:
                  progressPct === 100 ? 'var(--lca-verde-active)' : 'var(--md-primary)',
              }}
            />
          </div>
        </div>
      </section>

      {/* Collapsible Warmup 7' */}
      <section
        id="card-warmup"
        className="md-card overflow-hidden lg:col-span-5"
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
      </div>

      {/* Exercise Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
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

          {!isDriveConfigured && (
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
          )}

          {(activeDay.status === 'in_progress' || activeDay.status === 'completed') &&
            (!confirmCancelArmed ? (
              <button
                id="btn-cancel-session-arm"
                type="button"
                onClick={() => setConfirmCancelArmed(true)}
                className="md-pill-btn w-full min-h-[42px] px-4 text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: 'transparent',
                  borderColor: 'var(--lca-rosso-border)',
                  color: 'var(--lca-rosso-text)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {activeDay.status === 'completed'
                    ? 'Elimina / Azzera seduta'
                    : 'Annulla seduta in corso'}
                </span>
              </button>
            ) : (
              <div
                className="rounded-2xl p-3.5 border space-y-2.5"
                style={{
                  backgroundColor: 'var(--lca-rosso-bg)',
                  borderColor: 'var(--lca-rosso-border)',
                  color: 'var(--lca-rosso-text)',
                }}
              >
                <p className="text-xs font-semibold leading-relaxed">
                  {activeDay.status === 'completed'
                    ? 'Vuoi eliminare questa seduta completata e riportarla a «In programma»? Tutte le serie, la data e le note verranno svuotate.'
                    : 'Vuoi annullare questa seduta e riportarla a «In programma»? Tutte le serie e le note inserite in questa giornata verranno svuotate.'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    id="btn-cancel-session-abort"
                    type="button"
                    onClick={() => setConfirmCancelArmed(false)}
                    className="md-pill-btn h-10 px-3 text-xs font-semibold border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--md-surface)',
                      borderColor: 'var(--md-outline-variant)',
                      color: 'var(--md-on-surface)',
                    }}
                  >
                    Annulla
                  </button>
                  <button
                    id="btn-cancel-session-confirm"
                    type="button"
                    onClick={() => {
                      setConfirmCancelArmed(false);
                      onCancelSession(activeWeek.weekNumber, activeDay.dayNumber);
                    }}
                    className="md-pill-btn h-10 px-3 text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--lca-rosso-active)',
                      color: '#FFFFFF',
                    }}
                  >
                    {activeDay.status === 'completed' ? 'Conferma elimina' : 'Conferma annulla'}
                  </button>
                </div>
              </div>
            ))}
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
