import {
  BookOpen,
  Clock,
  Dumbbell,
  Flame,
  Layers,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatDecimalIt, formatRestSec } from '../lib/metrics';
import type { WorkoutDatabase, WorkoutDay } from '../types/workout';

interface ProgramGuideViewProps {
  db: WorkoutDatabase;
}

export function ProgramGuideView({ db }: ProgramGuideViewProps) {
  const { activeCycle, athlete } = db;

  const sessionTemplates = useMemo(() => {
    const byCode = new Map<string, WorkoutDay>();
    for (const week of activeCycle.weeks) {
      for (const day of week.days) {
        if (!byCode.has(day.sessionCode)) {
          byCode.set(day.sessionCode, day);
        }
      }
    }
    return Array.from(byCode.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [activeCycle.weeks]);

  const [selectedCode, setSelectedCode] = useState<string>(
    sessionTemplates[0]?.[0] ?? 'A'
  );

  const activeTemplate =
    sessionTemplates.find(([code]) => code === selectedCode)?.[1] ??
    sessionTemplates[0]?.[1];

  return (
    <div className="space-y-4 pb-6">
      <h1 className="sr-only">Scheda & Guida</h1>

      {/* Panoramica Mesociclo */}
      <section className="md-card p-4 space-y-3" aria-label="Panoramica mesociclo">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--md-primary)' }}>
              {activeCycle.id}
            </p>
            <h2 className="text-lg font-bold leading-snug">{activeCycle.title}</h2>
          </div>
          <span
            className="rounded-full px-3 py-1 text-xs font-semibold shrink-0"
            style={{
              backgroundColor: 'var(--md-primary-container)',
              color: 'var(--md-on-primary-container)',
            }}
          >
            {activeCycle.durationWeeks} settimane
          </span>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-medium">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1"
            style={{ backgroundColor: 'var(--md-surface-low)' }}
          >
            <Layers className="w-3.5 h-3.5" style={{ color: 'var(--md-primary)' }} />
            <span>{activeCycle.frequencyPerWeek} sedute/settimana</span>
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1"
            style={{ backgroundColor: 'var(--md-surface-low)' }}
          >
            <Clock className="w-3.5 h-3.5" style={{ color: 'var(--md-primary)' }} />
            <span>{activeCycle.sessionDurationMin} min</span>
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1"
            style={{ backgroundColor: 'var(--md-surface-low)' }}
          >
            <Dumbbell className="w-3.5 h-3.5" style={{ color: 'var(--md-primary)' }} />
            <span>Scala {athlete.effortScale}</span>
          </span>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-semibold" style={{ color: 'var(--md-on-surface-variant)' }}>
            Attrezzatura prevista:
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {activeCycle.equipment.map((item) => (
              <li
                key={item}
                className="text-xs px-2.5 py-1 rounded-full border"
                style={{
                  backgroundColor: 'var(--md-surface-low)',
                  borderColor: 'var(--md-outline-variant)',
                }}
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Struttura delle 6 Settimane */}
      <section className="md-card p-4 space-y-3" aria-label="Fasi e progressione">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
          <h2 className="text-sm font-bold">Struttura Mesociclo ({activeCycle.durationWeeks} Settimane)</h2>
        </div>
        <div className="space-y-2.5">
          {activeCycle.phases.map((phase) => (
            <div
              key={phase.weeks}
              className="rounded-2xl p-3 border"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                borderColor: 'var(--md-outline-variant)',
              }}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-sm font-bold">{phase.name}</span>
                <span
                  className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
                  style={{
                    backgroundColor: 'var(--md-secondary-container)',
                    color: 'var(--md-on-secondary-container)',
                  }}
                >
                  Sett. {phase.weeks}
                </span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--md-on-surface-variant)' }}>
                {phase.summary}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Seduta A vs Seduta B */}
      <section className="md-card p-4 space-y-3" aria-label="Dettaglio Seduta A e Seduta B">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Esercizi per Seduta</h2>
          <div
            className="inline-flex rounded-full p-1 border"
            style={{
              backgroundColor: 'var(--md-surface-low)',
              borderColor: 'var(--md-outline-variant)',
            }}
          >
            {sessionTemplates.map(([code]) => {
              const active = code === selectedCode;
              return (
                <button
                  key={code}
                  id={`btn-guide-seduta-${code.toLowerCase()}`}
                  type="button"
                  onClick={() => setSelectedCode(code)}
                  className="md-pill-btn px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--md-primary)' : 'transparent',
                    color: active ? 'var(--md-on-primary)' : 'var(--md-on-surface-variant)',
                  }}
                >
                  Seduta {code}
                </button>
              );
            })}
          </div>
        </div>

        {activeTemplate && (
          <div className="space-y-2.5">
            <p className="text-xs font-medium" style={{ color: 'var(--md-on-surface-variant)' }}>
              {activeTemplate.title}
            </p>
            {activeTemplate.exercises.map((ex) => (
              <div
                key={ex.id}
                className="rounded-2xl p-3.5 border space-y-1.5"
                style={{
                  backgroundColor: 'var(--md-surface-low)',
                  borderColor: 'var(--md-outline-variant)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-5 h-5 rounded-full text-xs font-bold inline-flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--md-primary-container)',
                        color: 'var(--md-on-primary-container)',
                      }}
                    >
                      {ex.order}
                    </span>
                    <h3 className="text-sm font-bold truncate">{ex.name}</h3>
                  </div>
                  {ex.isUnilateral && ex.startSide && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold shrink-0"
                      style={{
                        backgroundColor: 'var(--md-primary-container)',
                        color: 'var(--md-on-primary-container)',
                      }}
                    >
                      <Star className="w-3 h-3 fill-current" />
                      <span>{ex.startSide}</span>
                    </span>
                  )}
                </div>

                <p className="text-xs font-semibold" style={{ color: 'var(--md-primary)' }}>
                  {ex.target.sets}×{ex.target.reps}
                  {ex.target.perSide ? '/lato' : ''} · Tempo {ex.target.tempo} · Rec{' '}
                  {formatRestSec(ex.target.restSec)} · RIR {formatDecimalIt(ex.target.rirTarget)} ·{' '}
                  {ex.target.suggestedKg !== null
                    ? `Obj ${formatDecimalIt(ex.target.suggestedKg)} kg`
                    : 'Corpo libero'}
                </p>

                <p className="text-xs leading-relaxed" style={{ color: 'var(--md-on-surface-variant)' }}>
                  {ex.cues}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Regole LCA, Tempo, RIR e Riscaldamento */}
      <section className="md-card p-4 space-y-3" aria-label="Regole cliniche e legende">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
          <h2 className="text-sm font-bold">Regole LCA & Legende</h2>
        </div>

        <div
          className="rounded-2xl p-3.5 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--md-primary-container)',
            color: 'var(--md-on-primary-container)',
          }}
        >
          <p className="font-bold mb-1">
            Regola Unilaterali & Simmetria ({athlete.name} · Lato LCA: {athlete.clinicalNotes.lcaSide === 'right' ? 'Destro' : athlete.clinicalNotes.lcaSide})
          </p>
          <p>{activeCycle.rules.lcaRule}</p>
          <p className="mt-1.5 opacity-90">
            Riferimenti iniziali: asimmetria coscia {formatDecimalIt(athlete.clinicalNotes.thighAsymmetryCm)} cm · dorsiflessione caviglia Dx {athlete.clinicalNotes.ankleDorsiflexionRightCm} cm.
          </p>
        </div>

        <div className="space-y-2">
          {(['Verde', 'Giallo', 'Rosso'] as const).map((level) => {
            const varPrefix =
              level === 'Verde' ? 'verde' : level === 'Giallo' ? 'giallo' : 'rosso';
            return (
              <div
                key={level}
                className="rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border"
                style={{
                  backgroundColor: `var(--lca-${varPrefix}-bg)`,
                  color: `var(--lca-${varPrefix}-text)`,
                  borderColor: `var(--lca-${varPrefix}-border)`,
                }}
              >
                <span className="font-bold">Semaforo {level}: </span>
                {activeCycle.rules.trafficLight[level]}
              </div>
            );
          })}
        </div>

        <div
          className="rounded-2xl p-3.5 text-xs leading-relaxed space-y-2"
          style={{ backgroundColor: 'var(--md-surface-low)' }}
        >
          <p>
            <strong className="font-bold">Legenda Tempo (es. 3-1-1-0):</strong>{' '}
            {activeCycle.rules.tempoLegend}
          </p>
          <p>
            <strong className="font-bold">Scala RIR (Reps in Reserve):</strong>{' '}
            ripetizioni pulite ancora disponibili a fine serie prima del cedimento tecnico (es. RIR 3 = fermati quando potresti farne ancora 3).
          </p>
        </div>

        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Flame className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
            <span>Riscaldamento Fisso ({activeCycle.warmup.durationMin} min)</span>
          </div>
          {activeCycle.warmup.steps.map((s) => (
            <div
              key={s.phase}
              className="rounded-2xl p-3 text-xs leading-relaxed"
              style={{ backgroundColor: 'var(--md-surface-low)' }}
            >
              <p className="font-semibold" style={{ color: 'var(--md-primary)' }}>
                {s.phase}
              </p>
              <p>{s.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
