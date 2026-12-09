import { Info, ShieldAlert, X } from 'lucide-react';
import { formatDecimalIt, formatRestSec } from '../lib/metrics';
import type { ExerciseEntry } from '../types/workout';

interface TechniqueSheetProps {
  exercise: ExerciseEntry | null;
  lcaRule: string;
  tempoLegend: string;
  onClose: () => void;
}

export function TechniqueSheet({
  exercise,
  lcaRule,
  tempoLegend,
  onClose,
}: TechniqueSheetProps) {
  if (!exercise) return null;

  const loadExplanation =
    exercise.loadType === 'dumbbell_pair'
      ? 'Carico riferito al singolo manubrio (2 manubri)'
      : exercise.loadType === 'dumbbell_single'
        ? 'Carico riferito al singolo manubrio'
        : 'Esercizio a corpo libero (nessun sovraccarico richiesto)';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="technique-sheet-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 pb-7 pb-safe border max-h-[85vh] overflow-y-auto"
        style={{
          backgroundColor: 'var(--md-surface)',
          borderColor: 'var(--md-outline-variant)',
          color: 'var(--md-on-surface)',
          boxShadow: 'var(--md-shadow-elevated)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full mx-auto mb-4 opacity-40 sm:hidden" style={{ backgroundColor: 'var(--md-outline)' }} />

        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-start gap-2.5">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: 'var(--md-primary-container)',
                color: 'var(--md-on-primary-container)',
              }}
            >
              <Info className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--md-primary)' }}>
                Tecnica & Indicazioni
              </p>
              <h2 id="technique-sheet-title" className="text-lg font-bold leading-snug">
                {exercise.name}
              </h2>
            </div>
          </div>

          <button
            id="btn-close-technique-sheet"
            type="button"
            onClick={onClose}
            aria-label="Chiudi scheda tecnica"
            className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--md-surface-low)',
              color: 'var(--md-on-surface-variant)',
            }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 mb-4">
          <span
            className="text-xs font-medium px-2.5 py-1 rounded-full"
            style={{
              backgroundColor: 'var(--md-surface-container)',
              color: 'var(--md-on-surface)',
            }}
          >
            {exercise.target.sets}×{exercise.target.reps}
            {exercise.target.perSide ? '/lato' : ''}
          </span>
          <span
            className="text-xs font-medium px-2.5 py-1 rounded-full"
            style={{
              backgroundColor: 'var(--md-surface-container)',
              color: 'var(--md-on-surface)',
            }}
          >
            Tempo {exercise.target.tempo}
          </span>
          <span
            className="text-xs font-medium px-2.5 py-1 rounded-full"
            style={{
              backgroundColor: 'var(--md-surface-container)',
              color: 'var(--md-on-surface)',
            }}
          >
            Rec {formatRestSec(exercise.target.restSec)}
          </span>
          <span
            className="text-xs font-medium px-2.5 py-1 rounded-full"
            style={{
              backgroundColor: 'var(--md-surface-container)',
              color: 'var(--md-on-surface)',
            }}
          >
            RIR {formatDecimalIt(exercise.target.rirTarget)}
          </span>
        </div>

        <div
          className="rounded-2xl p-4 mb-3 text-sm leading-relaxed"
          style={{
            backgroundColor: 'var(--md-surface-low)',
            color: 'var(--md-on-surface)',
          }}
        >
          {exercise.cues}
        </div>

        <p className="text-xs mb-3" style={{ color: 'var(--md-on-surface-variant)' }}>
          <strong className="font-semibold">Carico:</strong> {loadExplanation}.
          <br />
          <strong className="font-semibold">Legenda Tempo:</strong> {tempoLegend}.
        </p>

        {exercise.lcaPriority && (
          <div
            className="rounded-2xl p-3.5 border flex items-start gap-2.5 text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--md-primary-container)',
              color: 'var(--md-on-primary-container)',
              borderColor: 'transparent',
            }}
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold mb-0.5">Priorità LCA · Inizia da {exercise.startSide ?? 'Dx'}</p>
              <p>{lcaRule}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
