import { Check, Info, Star } from 'lucide-react';
import { useRef } from 'react';
import {
  calculateEstimated1Rm,
  formatDecimalIt,
  formatRestSec,
  getLoadTypeUnitLabel,
  parseDecimalInput,
  parseIntInput,
} from '../lib/metrics';
import type { ExerciseEntry, SetLog } from '../types/workout';

interface ExerciseCardProps {
  exercise: ExerciseEntry;
  onUpdateSet: (setNumber: number, patch: Partial<SetLog>, triggeredRestSec?: number) => void;
  onUpdateNote: (note: string) => void;
  onOpenTechnique: (exercise: ExerciseEntry) => void;
}

export function ExerciseCard({
  exercise,
  onUpdateSet,
  onUpdateNote,
  onOpenTechnique,
}: ExerciseCardProps) {
  const { target, loadType } = exercise;
  const isBodyweight = loadType === 'bodyweight';
  const completedCount = exercise.sets.filter((s) => s.completed).length;
  const allCompleted = completedCount === exercise.sets.length;

  const autoFilledSetsRef = useRef<Set<number>>(new Set());
  const manuallyEditedSetsRef = useRef<Set<number>>(new Set());

  const markManualEdit = (setNumber: number) => {
    autoFilledSetsRef.current.delete(setNumber);
    manuallyEditedSetsRef.current.add(setNumber);
  };

  const handleToggleComplete = (set: SetLog, index: number) => {
    const nextCompleted = !set.completed;
    if (!nextCompleted) {
      const wasAutoFilled = autoFilledSetsRef.current.has(set.setNumber);
      const matchesDefaultTarget =
        !manuallyEditedSetsRef.current.has(set.setNumber) &&
        (isBodyweight ? set.kg === null : set.kg === target.suggestedKg) &&
        set.reps === target.reps &&
        set.rir === target.rirTarget;

      autoFilledSetsRef.current.delete(set.setNumber);
      if (wasAutoFilled || matchesDefaultTarget) {
        onUpdateSet(set.setNumber, {
          kg: null,
          reps: null,
          rir: null,
          completed: false,
        });
      } else {
        onUpdateSet(set.setNumber, { completed: false });
      }
      return;
    }

    const wasCompletelyEmpty =
      (isBodyweight || set.kg === null) && set.reps === null && set.rir === null;

    // One-thumb autofill: se alcuni campi sono vuoti alla spunta, eredita dalla serie precedente o dal target PT
    const prevSet = index > 0 ? exercise.sets[index - 1] : undefined;
    const filledKg =
      isBodyweight
        ? null
        : set.kg !== null
          ? set.kg
          : prevSet?.kg !== null && prevSet?.kg !== undefined
            ? prevSet.kg
            : target.suggestedKg;
    const filledReps =
      set.reps !== null
        ? set.reps
        : prevSet?.reps !== null && prevSet?.reps !== undefined
          ? prevSet.reps
          : target.reps;
    const filledRir =
      set.rir !== null
        ? set.rir
        : prevSet?.rir !== null && prevSet?.rir !== undefined
          ? prevSet.rir
          : target.rirTarget;

    if (wasCompletelyEmpty) {
      autoFilledSetsRef.current.add(set.setNumber);
      manuallyEditedSetsRef.current.delete(set.setNumber);
    }

    onUpdateSet(
      set.setNumber,
      {
        kg: filledKg,
        reps: filledReps,
        rir: filledRir,
        completed: true,
      },
      target.restSec
    );
  };

  return (
    <article
      className="md-card p-4 space-y-3"
      style={{
        borderColor: allCompleted ? 'var(--lca-verde-border)' : 'var(--md-outline-variant)',
      }}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="w-6 h-6 rounded-full text-xs font-bold inline-flex items-center justify-center shrink-0 tabular-nums"
              style={{
                backgroundColor: allCompleted
                  ? 'var(--lca-verde-bg)'
                  : 'var(--md-primary-container)',
                color: allCompleted
                  ? 'var(--lca-verde-text)'
                  : 'var(--md-on-primary-container)',
              }}
            >
              {exercise.order}
            </span>
            <h2 className="text-base font-bold leading-snug">{exercise.name}</h2>
          </div>

          {exercise.isUnilateral && exercise.startSide && (
            <div className="pt-0.5">
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--md-primary-container)',
                  color: 'var(--md-on-primary-container)',
                }}
              >
                <Star className="w-3 h-3 fill-current" />
                <span>
                  Parti da {exercise.startSide}
                  {exercise.lcaPriority ? ' (LCA)' : ''}
                </span>
              </span>
            </div>
          )}
        </div>

        <button
          id={`btn-cues-${exercise.id}`}
          type="button"
          onClick={() => onOpenTechnique(exercise)}
          aria-label={`Tecnica per ${exercise.name}`}
          className="md-pill-btn shrink-0 h-9 px-3 text-xs font-semibold flex items-center gap-1.5 border cursor-pointer"
          style={{
            backgroundColor: 'var(--md-surface-low)',
            borderColor: 'var(--md-outline-variant)',
            color: 'var(--md-primary)',
          }}
        >
          <Info className="w-4 h-4" />
          <span>Tecnica</span>
        </button>
      </div>

      {/* Parameter Chips */}
      <div className="flex flex-wrap gap-1.5 text-xs font-medium">
        <span
          className="rounded-full px-2.5 py-1"
          style={{
            backgroundColor: 'var(--md-surface-low)',
            color: 'var(--md-on-surface)',
          }}
        >
          {target.sets}×{target.reps}
          {target.perSide ? '/lato' : ''}
        </span>
        <span
          className="rounded-full px-2.5 py-1"
          style={{
            backgroundColor: 'var(--md-surface-low)',
            color: 'var(--md-on-surface)',
          }}
        >
          {target.tempo}
        </span>
        <span
          className="rounded-full px-2.5 py-1"
          style={{
            backgroundColor: 'var(--md-surface-low)',
            color: 'var(--md-on-surface)',
          }}
        >
          Rec {formatRestSec(target.restSec)}
        </span>
        <span
          className="rounded-full px-2.5 py-1"
          style={{
            backgroundColor: 'var(--md-surface-low)',
            color: 'var(--md-on-surface)',
          }}
        >
          RIR {formatDecimalIt(target.rirTarget)}
        </span>
        <span
          className="rounded-full px-2.5 py-1 font-semibold"
          style={{
            backgroundColor: 'var(--md-secondary-container)',
            color: 'var(--md-on-secondary-container)',
          }}
        >
          {target.suggestedKg !== null
            ? `Obj ${formatDecimalIt(target.suggestedKg)} kg`
            : 'Corpo libero'}
        </span>
      </div>

      {/* Column Headers */}
      <div
        className="grid items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide"
        style={{
          gridTemplateColumns: '32px minmax(0,1.1fr) minmax(0,0.9fr) minmax(0,0.85fr) 54px 44px',
          color: 'var(--md-on-surface-variant)',
        }}
      >
        <span>Set</span>
        <span>{isBodyweight ? 'Carico' : getLoadTypeUnitLabel(loadType)}</span>
        <span className="text-center">Reps</span>
        <span className="text-center">RIR</span>
        <span className="text-center">1RM</span>
        <span className="text-center">OK</span>
      </div>

      {/* Set Rows */}
      <div className="space-y-2">
        {exercise.sets.map((set, idx) => {
          const est1Rm = calculateEstimated1Rm(set.kg, set.reps, set.rir, loadType);
          const rowBg = set.completed ? 'var(--lca-verde-bg)' : 'var(--md-surface-low)';
          const rowBorder = set.completed
            ? 'var(--lca-verde-border)'
            : 'var(--md-outline-variant)';

          return (
            <div
              key={set.setNumber}
              className="grid items-center gap-1.5 rounded-2xl p-1.5 border transition-colors"
              style={{
                gridTemplateColumns:
                  '32px minmax(0,1.1fr) minmax(0,0.9fr) minmax(0,0.85fr) 54px 44px',
                backgroundColor: rowBg,
                borderColor: rowBorder,
              }}
            >
              <span
                className="text-xs font-bold text-center tabular-nums"
                style={{
                  color: set.completed ? 'var(--lca-verde-text)' : 'var(--md-on-surface-variant)',
                }}
              >
                S{set.setNumber}
              </span>

              {isBodyweight ? (
                <div
                  className="h-10 rounded-xl px-2 flex items-center justify-center text-xs font-medium text-center leading-tight"
                  style={{
                    backgroundColor: 'var(--md-surface)',
                    color: 'var(--md-on-surface-variant)',
                  }}
                >
                  Corpo libero
                </div>
              ) : (
                <input
                  id={`input-kg-${exercise.id}-${set.setNumber}`}
                  type="text"
                  inputMode="decimal"
                  aria-label={`${exercise.name} Serie ${set.setNumber} Kg`}
                  placeholder={target.suggestedKg !== null ? formatDecimalIt(target.suggestedKg) : '0'}
                  value={set.kg !== null ? formatDecimalIt(set.kg) : ''}
                  onChange={(e) => {
                    markManualEdit(set.setNumber);
                    const val = e.target.value;
                    if (val.trim() === '') {
                      onUpdateSet(set.setNumber, { kg: null });
                    } else {
                      const parsed = parseDecimalInput(val);
                      if (parsed !== null) onUpdateSet(set.setNumber, { kg: parsed });
                    }
                  }}
                  className="w-full h-10 rounded-xl px-1.5 text-center text-base font-semibold tabular-nums border outline-none"
                  style={{
                    backgroundColor: 'var(--md-surface)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface)',
                  }}
                />
              )}

              <input
                id={`input-reps-${exercise.id}-${set.setNumber}`}
                type="text"
                inputMode="numeric"
                aria-label={`${exercise.name} Serie ${set.setNumber} Ripetizioni`}
                placeholder={String(target.reps)}
                value={set.reps !== null ? String(set.reps) : ''}
                onChange={(e) => {
                  markManualEdit(set.setNumber);
                  const val = e.target.value;
                  if (val.trim() === '') {
                    onUpdateSet(set.setNumber, { reps: null });
                  } else {
                    const parsed = parseIntInput(val);
                    if (parsed !== null) onUpdateSet(set.setNumber, { reps: parsed });
                  }
                }}
                className="w-full h-10 rounded-xl px-1.5 text-center text-base font-semibold tabular-nums border outline-none"
                style={{
                  backgroundColor: 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              />

              <input
                id={`input-rir-${exercise.id}-${set.setNumber}`}
                type="text"
                inputMode="decimal"
                aria-label={`${exercise.name} Serie ${set.setNumber} RIR`}
                placeholder={formatDecimalIt(target.rirTarget)}
                value={set.rir !== null ? formatDecimalIt(set.rir) : ''}
                onChange={(e) => {
                  markManualEdit(set.setNumber);
                  const val = e.target.value;
                  if (val.trim() === '') {
                    onUpdateSet(set.setNumber, { rir: null });
                  } else {
                    const parsed = parseDecimalInput(val);
                    if (parsed !== null) onUpdateSet(set.setNumber, { rir: parsed });
                  }
                }}
                className="w-full h-10 rounded-xl px-1.5 text-center text-base font-semibold tabular-nums border outline-none"
                style={{
                  backgroundColor: 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              />

              <div className="flex items-center justify-center">
                <span
                  className="text-xs font-semibold tabular-nums px-1.5 py-1 rounded-lg text-center w-full"
                  style={{
                    backgroundColor: est1Rm !== null ? 'var(--md-primary-container)' : 'transparent',
                    color:
                      est1Rm !== null
                        ? 'var(--md-on-primary-container)'
                        : 'var(--md-on-surface-variant)',
                  }}
                >
                  {isBodyweight ? 'BW' : est1Rm !== null ? `${formatDecimalIt(est1Rm)}` : '–'}
                </span>
              </div>

              <button
                id={`btn-set-complete-${exercise.id}-${set.setNumber}`}
                type="button"
                onClick={() => handleToggleComplete(set, idx)}
                aria-pressed={set.completed}
                aria-label={`Segna completata serie ${set.setNumber} di ${exercise.name}`}
                className="w-11 h-11 rounded-full flex items-center justify-center border cursor-pointer transition-all"
                style={{
                  backgroundColor: set.completed ? 'var(--lca-verde-active)' : 'var(--md-surface)',
                  borderColor: set.completed
                    ? 'var(--lca-verde-active)'
                    : 'var(--md-outline-variant)',
                  color: set.completed ? '#FFFFFF' : 'var(--md-on-surface-variant)',
                }}
              >
                <Check className="w-5 h-5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Compact Note Dx vs Sx */}
      <div>
        <label htmlFor={`input-note-${exercise.id}`} className="sr-only">
          Note Dx vs Sx per {exercise.name}
        </label>
        <input
          id={`input-note-${exercise.id}`}
          type="text"
          value={exercise.note}
          onChange={(e) => onUpdateNote(e.target.value)}
          placeholder="Note (Dx vs Sx, sensazioni, tecnica)..."
          className="w-full h-10 rounded-xl px-3 text-base border outline-none"
          style={{
            backgroundColor: 'var(--md-surface-low)',
            borderColor: 'var(--md-outline-variant)',
            color: 'var(--md-on-surface)',
          }}
        />
      </div>
    </article>
  );
}
