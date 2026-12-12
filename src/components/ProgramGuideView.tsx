import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Flame,
  Layers,
  Lock,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  formatDecimalIt,
  formatDisplayDateIt,
  formatRestSec,
  getDayStats,
  getDayStatusLabel,
  getSessionLockInfo,
} from '../lib/metrics';
import type { WorkoutDatabase, WorkoutDay } from '../types/workout';

interface ProgramGuideViewProps {
  db: WorkoutDatabase;
  sequentialLock: boolean;
}

type GuideSubTab = 'plan' | 'templates' | 'rules';

export function ProgramGuideView({ db, sequentialLock }: ProgramGuideViewProps) {
  const { activeCycle, athlete } = db;
  const [subTab, setSubTab] = useState<GuideSubTab>('plan');

  // Default expanded week: first week with an incomplete day
  const defaultExpandedWeek = useMemo(() => {
    const open = activeCycle.weeks.find((w) =>
      w.days.some((d) => d.status !== 'completed')
    );
    return open?.weekNumber ?? activeCycle.weeks[0]?.weekNumber ?? 1;
  }, [activeCycle.weeks]);

  const [expandedWeeks, setExpandedWeeks] = useState<Record<number, boolean>>({
    [defaultExpandedWeek]: true,
  });
  const [expandedDayKeys, setExpandedDayKeys] = useState<Record<string, boolean>>({
    [`w${defaultExpandedWeek}-d1`]: true,
  });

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

  const loadedWeekNumbers = useMemo(
    () => new Set(activeCycle.weeks.map((w) => w.weekNumber)),
    [activeCycle.weeks]
  );

  const upcomingPhases = useMemo(() => {
    const maxLoaded = Math.max(0, ...activeCycle.weeks.map((w) => w.weekNumber));
    return activeCycle.phases.filter((p) => {
      const nums = p.weeks.match(/\d+/g)?.map(Number) ?? [];
      const maxInPhase = nums.length > 0 ? Math.max(...nums) : 0;
      return maxInPhase > maxLoaded;
    });
  }, [activeCycle.phases, activeCycle.weeks]);

  const toggleWeek = (weekNum: number) => {
    setExpandedWeeks((prev) => ({ ...prev, [weekNum]: !prev[weekNum] }));
  };

  const toggleDay = (key: string) => {
    setExpandedDayKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-4 pb-6">
      <h1 className="sr-only">Scheda & Guida</h1>

      {/* Panoramica Compatta Mesociclo */}
      <section className="md-card p-4 space-y-2.5" aria-label="Panoramica mesociclo">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--md-primary)' }}>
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
            {activeCycle.durationWeeks} sett.
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs font-medium">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1"
            style={{ backgroundColor: 'var(--md-surface-low)' }}
          >
            <Layers className="w-3.5 h-3.5" style={{ color: 'var(--md-primary)' }} />
            <span>{activeCycle.frequencyPerWeek}/sett.</span>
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
      </section>

      {/* 3 Sotto-schede Material 3 */}
      <div
        className="grid grid-cols-3 gap-1 p-1 rounded-full border md:max-w-md"
        style={{
          backgroundColor: 'var(--md-surface-low)',
          borderColor: 'var(--md-outline-variant)',
        }}
        role="tablist"
        aria-label="Sezioni della scheda"
      >
        {[
          { key: 'plan' as const, label: `Piano (${activeCycle.durationWeeks}s)` },
          { key: 'templates' as const, label: 'Sedute A / B' },
          { key: 'rules' as const, label: 'Regole & LCA' },
        ].map(({ key, label }) => {
          const active = subTab === key;
          return (
            <button
              key={key}
              id={`btn-guide-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(key)}
              className="md-pill-btn min-h-[40px] px-2 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--md-primary)' : 'transparent',
                color: active ? 'var(--md-on-primary)' : 'var(--md-on-surface-variant)',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Piano Completo (Settimana per Settimana) */}
      {subTab === 'plan' && (
        <div
          className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start"
          aria-label="Piano completo settimana per settimana"
        >
          {activeCycle.weeks.map((week) => {
            const isExpanded = Boolean(expandedWeeks[week.weekNumber]);
            const doneDays = week.days.filter((d) => d.status === 'completed').length;
            return (
              <section key={week.weekNumber} className="md-card overflow-hidden">
                <button
                  id={`btn-plan-week-${week.weekNumber}`}
                  type="button"
                  onClick={() => toggleWeek(week.weekNumber)}
                  className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold">Settimana {week.weekNumber}</h3>
                      <span
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: 'var(--md-secondary-container)',
                          color: 'var(--md-on-secondary-container)',
                        }}
                      >
                        {week.phase}
                      </span>
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: 'var(--md-surface-low)',
                          color: 'var(--md-on-surface-variant)',
                        }}
                      >
                        {week.pattern}
                      </span>
                    </div>
                    <p className="text-xs tabular-nums" style={{ color: 'var(--md-on-surface-variant)' }}>
                      {doneDays}/{week.days.length} sedute completate · Tocca per vedere esercizi e target
                    </p>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 shrink-0 opacity-70" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0 opacity-70" />
                  )}
                </button>

                {isExpanded && (
                  <div
                    className="px-3.5 pb-3.5 pt-2 border-t space-y-2.5"
                    style={{ borderColor: 'var(--md-outline-variant)' }}
                  >
                    {week.days.map((day) => {
                      const dayKey = `w${week.weekNumber}-d${day.dayNumber}`;
                      const dayOpen = Boolean(expandedDayKeys[dayKey]);
                      const stats = getDayStats(day);
                      const locked = getSessionLockInfo(
                        db,
                        { weekNumber: week.weekNumber, dayNumber: day.dayNumber },
                        sequentialLock
                      ).locked;

                      return (
                        <div
                          key={dayKey}
                          className="rounded-2xl border overflow-hidden"
                          style={{
                            backgroundColor: 'var(--md-surface-low)',
                            borderColor: 'var(--md-outline-variant)',
                          }}
                        >
                          <button
                            id={`btn-plan-day-${dayKey}`}
                            type="button"
                            onClick={() => toggleDay(dayKey)}
                            className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold">
                                  Giorno {day.dayNumber} · Seduta {day.sessionCode}
                                </span>
                                {day.status === 'completed' ? (
                                  <CheckCircle2
                                    className="w-3.5 h-3.5 shrink-0"
                                    style={{ color: 'var(--lca-verde-active)' }}
                                  />
                                ) : locked ? (
                                  <Lock
                                    className="w-3 h-3 shrink-0"
                                    style={{ color: 'var(--md-on-surface-variant)' }}
                                  />
                                ) : null}
                                <span
                                  className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                                  style={{
                                    backgroundColor:
                                      day.status === 'completed'
                                        ? 'var(--lca-verde-bg)'
                                        : 'var(--md-surface)',
                                    color:
                                      day.status === 'completed'
                                        ? 'var(--lca-verde-text)'
                                        : 'var(--md-on-surface-variant)',
                                  }}
                                >
                                  {day.date
                                    ? formatDisplayDateIt(day.date)
                                    : getDayStatusLabel(day.status)}
                                </span>
                              </div>
                              <p
                                className="text-xs truncate mt-0.5"
                                style={{ color: 'var(--md-on-surface-variant)' }}
                              >
                                {(day.title.includes('·')
                                  ? day.title.split('·').slice(1).join('·').trim()
                                  : day.title)}{' '}
                                · {stats.completedSets}/{stats.totalSets} serie
                              </p>
                            </div>
                            {dayOpen ? (
                              <ChevronUp className="w-4 h-4 shrink-0 opacity-70" />
                            ) : (
                              <ChevronDown className="w-4 h-4 shrink-0 opacity-70" />
                            )}
                          </button>

                          {dayOpen && (
                            <div
                              className="px-3.5 pb-3 pt-2 border-t space-y-2"
                              style={{
                                backgroundColor: 'var(--md-surface)',
                                borderColor: 'var(--md-outline-variant)',
                              }}
                            >
                              {day.exercises.map((ex) => (
                                <div
                                  key={ex.id}
                                  className="flex items-start justify-between gap-2 text-xs py-1.5 border-b last:border-b-0"
                                  style={{ borderColor: 'var(--md-outline-variant)' }}
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-bold">{ex.order}. {ex.name}</span>
                                      {ex.isUnilateral && ex.startSide && (
                                        <span
                                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                                          style={{
                                            backgroundColor: 'var(--md-primary-container)',
                                            color: 'var(--md-on-primary-container)',
                                          }}
                                        >
                                          ★ {ex.startSide}
                                        </span>
                                      )}
                                    </div>
                                    <p
                                      className="text-[11px] mt-0.5"
                                      style={{ color: 'var(--md-on-surface-variant)' }}
                                    >
                                      {ex.target.sets}×{ex.target.reps}
                                      {ex.target.perSide ? '/lato' : ''} · Tempo {ex.target.tempo} · Rec{' '}
                                      {formatRestSec(ex.target.restSec)} · RIR{' '}
                                      {formatDecimalIt(ex.target.rirTarget)}
                                    </p>
                                  </div>
                                  <span
                                    className="text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 tabular-nums"
                                    style={{
                                      backgroundColor: 'var(--md-surface-low)',
                                      color: 'var(--md-primary)',
                                    }}
                                  >
                                    {ex.target.suggestedKg !== null
                                      ? `${formatDecimalIt(ex.target.suggestedKg)} kg`
                                      : 'BW'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}

          {/* Fasi future del mesociclo non ancora caricate dal PT */}
          {upcomingPhases.length > 0 && (
            <section className="md-card p-4 space-y-3" aria-label="Prossime fasi del mesociclo">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
                  <h3 className="text-sm font-bold">Prossime Fasi ({activeCycle.durationWeeks} settimane)</h3>
                </div>
                <span className="text-[11px]" style={{ color: 'var(--md-on-surface-variant)' }}>
                  Caricate {loadedWeekNumbers.size}/{activeCycle.durationWeeks}
                </span>
              </div>

              <div className="space-y-2">
                {upcomingPhases.map((phase) => (
                  <div
                    key={phase.weeks}
                    className="rounded-2xl p-3 border"
                    style={{
                      backgroundColor: 'var(--md-surface-low)',
                      borderColor: 'var(--md-outline-variant)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold">
                        Sett. {phase.weeks} · {phase.name}
                      </span>
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: 'var(--md-surface)',
                          color: 'var(--md-on-surface-variant)',
                        }}
                      >
                        In attesa dal PT
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--md-on-surface-variant)' }}>
                      {phase.summary}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: Modelli Seduta A / Seduta B con cue tecnici */}
      {subTab === 'templates' && (
        <section className="md-card p-4 space-y-3" aria-label="Dettaglio Seduta A e Seduta B">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold truncate">Esercizi & Cue</h2>
            <div
              className="inline-flex shrink-0 rounded-full p-1 border"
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
                    className="md-pill-btn whitespace-nowrap px-3 py-1.5 text-xs font-semibold cursor-pointer"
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
            <div className="space-y-3">
              <p className="text-xs font-medium" style={{ color: 'var(--md-on-surface-variant)' }}>
                {activeTemplate.title}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Regole LCA, Legende, Attrezzatura & Riscaldamento */}
      {subTab === 'rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <section className="md-card p-4 space-y-3" aria-label="Fasi e attrezzatura">
            <h2 className="text-sm font-bold">Fasi del Mesociclo & Attrezzatura</h2>
            <div className="space-y-2">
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
                    <span className="text-xs font-bold">{phase.name}</span>
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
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

            <div className="space-y-1.5 pt-1">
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
                Regola Unilaterali & Simmetria ({athlete.name} · Lato LCA:{' '}
                {athlete.clinicalNotes.lcaSide === 'right' ? 'Destro' : athlete.clinicalNotes.lcaSide})
              </p>
              <p>{activeCycle.rules.lcaRule}</p>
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
      )}
    </div>
  );
}
