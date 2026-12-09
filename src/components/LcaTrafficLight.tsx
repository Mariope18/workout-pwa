import type { LcaTrafficLight as LcaStatus } from '../types/workout';

interface LcaBadgeProps {
  status: LcaStatus;
  compact?: boolean;
}

const LCA_STYLES: Record<
  LcaStatus,
  { bg: string; text: string; border: string; dot: string; label: string }
> = {
  Verde: {
    bg: 'var(--lca-verde-bg)',
    text: 'var(--lca-verde-text)',
    border: 'var(--lca-verde-border)',
    dot: 'var(--lca-verde-active)',
    label: 'LCA Verde',
  },
  Giallo: {
    bg: 'var(--lca-giallo-bg)',
    text: 'var(--lca-giallo-text)',
    border: 'var(--lca-giallo-border)',
    dot: 'var(--lca-giallo-active)',
    label: 'LCA Giallo',
  },
  Rosso: {
    bg: 'var(--lca-rosso-bg)',
    text: 'var(--lca-rosso-text)',
    border: 'var(--lca-rosso-border)',
    dot: 'var(--lca-rosso-active)',
    label: 'LCA Rosso',
  },
};

export function LcaBadge({ status, compact = false }: LcaBadgeProps) {
  const s = LCA_STYLES[status];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
      style={{
        backgroundColor: s.bg,
        color: s.text,
        border: `1px solid ${s.border}`,
      }}
    >
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: s.dot }}
        aria-hidden="true"
      />
      <span>{compact ? status : s.label}</span>
    </span>
  );
}

interface LcaSelectorProps {
  value: LcaStatus;
  onChange: (next: LcaStatus) => void;
  idPrefix: string;
  guidanceText?: string;
}

const OPTIONS: LcaStatus[] = ['Verde', 'Giallo', 'Rosso'];

export function LcaSelector({ value, onChange, idPrefix, guidanceText }: LcaSelectorProps) {
  const currentStyle = LCA_STYLES[value];

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Semaforo LCA">
        {OPTIONS.map((opt) => {
          const s = LCA_STYLES[opt];
          const active = value === opt;
          return (
            <button
              key={opt}
              id={`${idPrefix}-${opt.toLowerCase()}`}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(opt)}
              className="md-pill-btn flex items-center justify-center gap-2 min-h-[44px] px-3 py-2 text-sm font-semibold border cursor-pointer"
              style={{
                backgroundColor: active ? s.bg : 'var(--md-surface-low)',
                color: active ? s.text : 'var(--md-on-surface-variant)',
                borderColor: active ? s.dot : 'var(--md-outline-variant)',
                boxShadow: active ? `0 0 0 1px ${s.dot}` : 'none',
              }}
            >
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: s.dot }}
                aria-hidden="true"
              />
              <span>{opt}</span>
            </button>
          );
        })}
      </div>

      {guidanceText && (
        <div
          className="rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border"
          style={{
            backgroundColor: currentStyle.bg,
            color: currentStyle.text,
            borderColor: currentStyle.border,
          }}
        >
          <span className="font-semibold">Semaforo {value}: </span>
          {guidanceText}
        </div>
      )}
    </div>
  );
}
