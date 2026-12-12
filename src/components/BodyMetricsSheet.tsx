import {
  ChevronDown,
  ChevronUp,
  Plus,
  Ruler,
  Scale,
  ShieldCheck,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  formatDecimalIt,
  formatDisplayDateIt,
  getLocalIsoDate,
  parseDecimalInput,
} from '../lib/metrics';
import type { BodyMeasurementEntry, WorkoutDatabase } from '../types/workout';

interface BodyMetricsSheetProps {
  open: boolean;
  db: WorkoutDatabase;
  isSyncing: boolean;
  isDriveConfigured: boolean;
  onClose: () => void;
  onAddMeasurement: (entry: Omit<BodyMeasurementEntry, 'id'>) => void;
  onDeleteMeasurement: (id: string) => void;
}

type TrendMetricKey = 'bodyweightKg' | 'thighRightCm' | 'ankleRightCm' | 'waistCm';

const TREND_OPTIONS: Array<{ key: TrendMetricKey; label: string; unit: string }> = [
  { key: 'bodyweightKg', label: 'Peso', unit: 'kg' },
  { key: 'thighRightCm', label: 'Coscia Dx', unit: 'cm' },
  { key: 'ankleRightCm', label: 'Caviglia Dx', unit: 'cm' },
  { key: 'waistCm', label: 'Vita', unit: 'cm' },
];

export function BodyMetricsSheet({
  open,
  db,
  isSyncing,
  isDriveConfigured,
  onClose,
  onAddMeasurement,
  onDeleteMeasurement,
}: BodyMetricsSheetProps) {
  const { athlete } = db;
  const measurements = useMemo(
    () =>
      [...(db.bodyMeasurements ?? [])].sort((a, b) => b.date.localeCompare(a.date)),
    [db.bodyMeasurements]
  );

  const latest = measurements[0];
  const latestWeight =
    latest?.bodyweightKg ??
    db.activeCycle.weeks[0]?.bodyweightKg ??
    athlete.referenceBodyweightKg;

  const [date, setDate] = useState<string>(() => getLocalIsoDate());
  const [weightStr, setWeightStr] = useState<string>(() =>
    latestWeight ? formatDecimalIt(latestWeight) : ''
  );
  const [thighRightStr, setThighRightStr] = useState<string>('');
  const [thighLeftStr, setThighLeftStr] = useState<string>('');
  const [ankleRightStr, setAnkleRightStr] = useState<string>('');
  const [ankleLeftStr, setAnkleLeftStr] = useState<string>('');
  const [waistStr, setWaistStr] = useState<string>('');
  const [chestStr, setChestStr] = useState<string>('');
  const [armStr, setArmStr] = useState<string>('');
  const [calfStr, setCalfStr] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [extraOpen, setExtraOpen] = useState<boolean>(false);
  const [trendKey, setTrendKey] = useState<TrendMetricKey>('bodyweightKg');

  const parsedThighR = parseDecimalInput(thighRightStr);
  const parsedThighL = parseDecimalInput(thighLeftStr);
  const liveThighDelta =
    parsedThighR !== null && parsedThighL !== null
      ? Math.round((parsedThighR - parsedThighL) * 10) / 10
      : null;

  const trendOption =
    TREND_OPTIONS.find((t) => t.key === trendKey) ?? TREND_OPTIONS[0];

  const trendPoints = useMemo(() => {
    const asc = [...measurements].reverse();
    const pts: Array<{ id: string; label: string; value: number }> = [];
    for (const m of asc) {
      const val = m[trendKey];
      if (val !== null && val !== undefined) {
        pts.push({
          id: m.id,
          label: formatDisplayDateIt(m.date).slice(0, 5),
          value: val,
        });
      }
    }
    return pts;
  }, [measurements, trendKey]);

  const chartGeom = useMemo(() => {
    if (trendPoints.length === 0) return null;
    const width = 320;
    const height = 120;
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

    return {
      width,
      height,
      coords,
      polyline: coords.map((c) => `${c.x},${c.y}`).join(' '),
    };
  }, [trendPoints]);

  if (!open) return null;

  const handleSave = () => {
    const entry: Omit<BodyMeasurementEntry, 'id'> = {
      date: date || getLocalIsoDate(),
      bodyweightKg: parseDecimalInput(weightStr),
      thighRightCm: parseDecimalInput(thighRightStr),
      thighLeftCm: parseDecimalInput(thighLeftStr),
      ankleRightCm: parseDecimalInput(ankleRightStr),
      ankleLeftCm: parseDecimalInput(ankleLeftStr),
      waistCm: parseDecimalInput(waistStr),
      chestCm: parseDecimalInput(chestStr),
      armCm: parseDecimalInput(armStr),
      calfCm: parseDecimalInput(calfStr),
      note: note.trim(),
    };

    const hasAnyValue =
      entry.bodyweightKg !== null ||
      entry.thighRightCm !== null ||
      entry.thighLeftCm !== null ||
      entry.ankleRightCm !== null ||
      entry.ankleLeftCm !== null ||
      entry.waistCm !== null ||
      entry.chestCm !== null ||
      entry.armCm !== null ||
      entry.calfCm !== null ||
      entry.note.length > 0;

    if (!hasAnyValue) return;

    onAddMeasurement(entry);
    setThighRightStr('');
    setThighLeftStr('');
    setAnkleRightStr('');
    setAnkleLeftStr('');
    setWaistStr('');
    setChestStr('');
    setArmStr('');
    setCalfStr('');
    setNote('');
  };

  return (
    <div
      id="sheet-body-metrics"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="body-metrics-sheet-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 pb-8 pb-safe border max-h-[92vh] overflow-y-auto space-y-5"
        style={{
          backgroundColor: 'var(--md-surface)',
          borderColor: 'var(--md-outline-variant)',
          color: 'var(--md-on-surface)',
          boxShadow: 'var(--md-shadow-elevated)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--md-primary-container)',
                color: 'var(--md-on-primary-container)',
              }}
            >
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h2 id="body-metrics-sheet-title" className="text-lg font-bold leading-tight">
                Profilo & Misure Corporee
              </h2>
              <p className="text-xs" style={{ color: 'var(--md-on-surface-variant)' }}>
                {athlete.name} · Peso, LCA coscia e mobilità caviglia
              </p>
            </div>
          </div>

          <button
            id="btn-close-body-metrics"
            type="button"
            onClick={onClose}
            aria-label="Chiudi profilo e misure"
            className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'var(--md-surface-low)',
              color: 'var(--md-on-surface-variant)',
            }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Riferimenti Clinici PT */}
        <section
          className="rounded-2xl p-3.5 text-xs leading-relaxed flex items-start gap-2.5"
          style={{
            backgroundColor: 'var(--md-primary-container)',
            color: 'var(--md-on-primary-container)',
          }}
        >
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Riferimenti iniziali PT ({athlete.name})</p>
            <p className="opacity-90 mt-0.5">
              Peso rif.: <strong>{formatDecimalIt(athlete.referenceBodyweightKg)} kg</strong> ·
              Coscia LCA ({athlete.clinicalNotes.lcaSide === 'right' ? 'Dx' : athlete.clinicalNotes.lcaSide}):{' '}
              <strong>{formatDecimalIt(athlete.clinicalNotes.thighAsymmetryCm)} cm</strong> ·
              Caviglia Dx: <strong>{athlete.clinicalNotes.ankleDorsiflexionRightCm} cm</strong>
            </p>
          </div>
        </section>

        {/* Form Nuova Misurazione */}
        <section
          className="rounded-2xl p-4 border space-y-3.5"
          style={{
            backgroundColor: 'var(--md-surface-low)',
            borderColor: 'var(--md-outline-variant)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Ruler className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
              <span>Nuova Misurazione</span>
            </h3>
            <span className="text-[11px]" style={{ color: 'var(--md-on-surface-variant)' }}>
              Campi opzionali
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="input-metric-date" className="block text-xs font-semibold mb-1">
                Data
              </label>
              <input
                id="input-metric-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-11 rounded-xl px-2.5 text-base border outline-none"
                style={{
                  backgroundColor: 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              />
            </div>

            <div>
              <label htmlFor="input-metric-weight" className="block text-xs font-semibold mb-1">
                Peso corporeo (kg)
              </label>
              <input
                id="input-metric-weight"
                type="text"
                inputMode="decimal"
                placeholder={formatDecimalIt(latestWeight)}
                value={weightStr}
                onChange={(e) => setWeightStr(e.target.value)}
                className="w-full h-11 rounded-xl px-3 text-base font-semibold tabular-nums border outline-none"
                style={{
                  backgroundColor: 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              />
            </div>
          </div>

          {/* Focus LCA: Coscia & Caviglia */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold" style={{ color: 'var(--md-on-surface-variant)' }}>
                Simmetria Coscia (cm) · LCA
              </span>
              {liveThighDelta !== null && (
                <span
                  className="text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums"
                  style={{
                    backgroundColor:
                      Math.abs(liveThighDelta) <= 0.5
                        ? 'var(--lca-verde-bg)'
                        : 'var(--lca-giallo-bg)',
                    color:
                      Math.abs(liveThighDelta) <= 0.5
                        ? 'var(--lca-verde-text)'
                        : 'var(--lca-giallo-text)',
                  }}
                >
                  Delta Dx-Sx: {liveThighDelta > 0 ? '+' : ''}
                  {formatDecimalIt(liveThighDelta)} cm
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                id="input-metric-thigh-r"
                type="text"
                inputMode="decimal"
                aria-label="Coscia Destra cm"
                placeholder="Dx (cm)"
                value={thighRightStr}
                onChange={(e) => setThighRightStr(e.target.value)}
                className="w-full h-11 rounded-xl px-3 text-base tabular-nums border outline-none"
                style={{
                  backgroundColor: 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              />
              <input
                id="input-metric-thigh-l"
                type="text"
                inputMode="decimal"
                aria-label="Coscia Sinistra cm"
                placeholder="Sx (cm)"
                value={thighLeftStr}
                onChange={(e) => setThighLeftStr(e.target.value)}
                className="w-full h-11 rounded-xl px-3 text-base tabular-nums border outline-none"
                style={{
                  backgroundColor: 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              />
            </div>

            <span className="block text-xs font-semibold pt-1" style={{ color: 'var(--md-on-surface-variant)' }}>
              Test Caviglia Knee-to-Wall (cm)
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                id="input-metric-ankle-r"
                type="text"
                inputMode="decimal"
                aria-label="Caviglia Destra Knee-to-Wall cm"
                placeholder="Dx (cm)"
                value={ankleRightStr}
                onChange={(e) => setAnkleRightStr(e.target.value)}
                className="w-full h-11 rounded-xl px-3 text-base tabular-nums border outline-none"
                style={{
                  backgroundColor: 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              />
              <input
                id="input-metric-ankle-l"
                type="text"
                inputMode="decimal"
                aria-label="Caviglia Sinistra Knee-to-Wall cm"
                placeholder="Sx (cm)"
                value={ankleLeftStr}
                onChange={(e) => setAnkleLeftStr(e.target.value)}
                className="w-full h-11 rounded-xl px-3 text-base tabular-nums border outline-none"
                style={{
                  backgroundColor: 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              />
            </div>
          </div>

          {/* Altre misure opzionali collassabili */}
          <div>
            <button
              id="btn-toggle-extra-metrics"
              type="button"
              onClick={() => setExtraOpen((v) => !v)}
              className="w-full py-1.5 text-xs font-semibold flex items-center justify-between cursor-pointer"
              style={{ color: 'var(--md-primary)' }}
            >
              <span>Altre circonferenze (Vita, Petto, Braccio, Polpaccio)</span>
              {extraOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {extraOpen && (
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <input
                  id="input-metric-waist"
                  type="text"
                  inputMode="decimal"
                  aria-label="Vita cm"
                  placeholder="Vita (cm)"
                  value={waistStr}
                  onChange={(e) => setWaistStr(e.target.value)}
                  className="w-full h-11 rounded-xl px-3 text-base tabular-nums border outline-none"
                  style={{
                    backgroundColor: 'var(--md-surface)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface)',
                  }}
                />
                <input
                  id="input-metric-chest"
                  type="text"
                  inputMode="decimal"
                  aria-label="Petto cm"
                  placeholder="Petto (cm)"
                  value={chestStr}
                  onChange={(e) => setChestStr(e.target.value)}
                  className="w-full h-11 rounded-xl px-3 text-base tabular-nums border outline-none"
                  style={{
                    backgroundColor: 'var(--md-surface)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface)',
                  }}
                />
                <input
                  id="input-metric-arm"
                  type="text"
                  inputMode="decimal"
                  aria-label="Braccio cm"
                  placeholder="Braccio (cm)"
                  value={armStr}
                  onChange={(e) => setArmStr(e.target.value)}
                  className="w-full h-11 rounded-xl px-3 text-base tabular-nums border outline-none"
                  style={{
                    backgroundColor: 'var(--md-surface)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface)',
                  }}
                />
                <input
                  id="input-metric-calf"
                  type="text"
                  inputMode="decimal"
                  aria-label="Polpaccio cm"
                  placeholder="Polpaccio (cm)"
                  value={calfStr}
                  onChange={(e) => setCalfStr(e.target.value)}
                  className="w-full h-11 rounded-xl px-3 text-base tabular-nums border outline-none"
                  style={{
                    backgroundColor: 'var(--md-surface)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface)',
                  }}
                />
              </div>
            )}
          </div>

          <input
            id="input-metric-note"
            type="text"
            placeholder="Nota (es. a digiuno al mattino)..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full h-11 rounded-xl px-3 text-base border outline-none"
            style={{
              backgroundColor: 'var(--md-surface)',
              borderColor: 'var(--md-outline-variant)',
              color: 'var(--md-on-surface)',
            }}
          />

          <button
            id="btn-save-measurement"
            type="button"
            disabled={isSyncing}
            onClick={handleSave}
            className="md-pill-btn w-full min-h-[46px] px-4 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--md-primary)',
              color: 'var(--md-on-primary)',
            }}
          >
            <Plus className="w-4 h-4" />
            <span>
              {isSyncing
                ? 'Sincronizzazione...'
                : isDriveConfigured
                  ? 'Salva & Sincronizza'
                  : 'Salva Misurazione'}
            </span>
          </button>
        </section>

        {/* Trend & Storico Misurazioni */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
              <span>Andamento & Storico</span>
            </h3>
            <span className="text-xs tabular-nums" style={{ color: 'var(--md-on-surface-variant)' }}>
              {measurements.length} {measurements.length === 1 ? 'voce' : 'voci'}
            </span>
          </div>

          {measurements.length > 0 ? (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {TREND_OPTIONS.map((opt) => {
                  const active = opt.key === trendKey;
                  return (
                    <button
                      key={opt.key}
                      id={`btn-metric-trend-${opt.key}`}
                      type="button"
                      onClick={() => setTrendKey(opt.key)}
                      className="md-pill-btn shrink-0 px-3 py-1.5 text-xs font-semibold border cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? 'var(--md-secondary-container)'
                          : 'var(--md-surface-low)',
                        color: active
                          ? 'var(--md-on-secondary-container)'
                          : 'var(--md-on-surface-variant)',
                        borderColor: active ? 'var(--md-primary)' : 'var(--md-outline-variant)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {chartGeom && (
                <div
                  className="rounded-2xl p-2.5 border"
                  style={{
                    backgroundColor: 'var(--md-surface-low)',
                    borderColor: 'var(--md-outline-variant)',
                  }}
                >
                  <svg
                    viewBox={`0 0 ${chartGeom.width} ${chartGeom.height}`}
                    className="w-full h-28 overflow-visible"
                    role="img"
                    aria-label={`Andamento ${trendOption.label}`}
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
                      <g key={pt.id}>
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r="4.5"
                          fill="var(--md-primary)"
                          stroke="var(--md-surface)"
                          strokeWidth="2"
                        />
                        <text
                          x={pt.x}
                          y={pt.y - 9}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="var(--md-on-surface)"
                        >
                          {formatDecimalIt(pt.value)} {trendOption.unit}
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
              )}

              <div className="space-y-2">
                {measurements.map((m) => {
                  const delta =
                    m.thighRightCm !== null && m.thighLeftCm !== null
                      ? Math.round((m.thighRightCm - m.thighLeftCm) * 10) / 10
                      : null;
                  const badges: string[] = [];
                  if (m.bodyweightKg !== null) badges.push(`Peso ${formatDecimalIt(m.bodyweightKg)} kg`);
                  if (m.thighRightCm !== null || m.thighLeftCm !== null) {
                    badges.push(
                      `Coscia ${formatDecimalIt(m.thighRightCm) || '-'} / ${formatDecimalIt(m.thighLeftCm) || '-'} cm` +
                        (delta !== null ? ` (${delta > 0 ? '+' : ''}${formatDecimalIt(delta)})` : '')
                    );
                  }
                  if (m.ankleRightCm !== null || m.ankleLeftCm !== null) {
                    badges.push(
                      `Caviglia ${formatDecimalIt(m.ankleRightCm) || '-'} / ${formatDecimalIt(m.ankleLeftCm) || '-'} cm`
                    );
                  }
                  if (m.waistCm !== null) badges.push(`Vita ${formatDecimalIt(m.waistCm)} cm`);
                  if (m.chestCm !== null) badges.push(`Petto ${formatDecimalIt(m.chestCm)} cm`);
                  if (m.armCm !== null) badges.push(`Braccio ${formatDecimalIt(m.armCm)} cm`);
                  if (m.calfCm !== null) badges.push(`Polpaccio ${formatDecimalIt(m.calfCm)} cm`);

                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl p-3 border flex items-start justify-between gap-2"
                      style={{
                        backgroundColor: 'var(--md-surface-low)',
                        borderColor: 'var(--md-outline-variant)',
                      }}
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="text-xs font-bold">{formatDisplayDateIt(m.date)}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {badges.map((b) => (
                            <span
                              key={b}
                              className="text-[11px] font-medium px-2 py-0.5 rounded-full tabular-nums"
                              style={{
                                backgroundColor: 'var(--md-surface)',
                                color: 'var(--md-on-surface)',
                              }}
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                        {m.note && (
                          <p className="text-xs italic" style={{ color: 'var(--md-on-surface-variant)' }}>
                            “{m.note}”
                          </p>
                        )}
                      </div>

                      <button
                        id={`btn-delete-metric-${m.id}`}
                        type="button"
                        onClick={() => onDeleteMeasurement(m.id)}
                        aria-label={`Elimina misurazione del ${formatDisplayDateIt(m.date)}`}
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--md-surface)',
                          color: 'var(--md-on-surface-variant)',
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div
              className="rounded-2xl p-4 text-center text-xs"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                color: 'var(--md-on-surface-variant)',
              }}
            >
              Nessuna misurazione salvata ancora. Inserisci il tuo peso o le misure qui sopra per
              iniziare lo storico sincronizzato con il PT.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
