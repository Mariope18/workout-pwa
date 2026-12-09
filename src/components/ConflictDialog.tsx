import { AlertTriangle, CloudDownload, CloudUpload, GitMerge, X } from 'lucide-react';
import { formatTimestampIt } from '../lib/metrics';
import type { WorkoutDatabase } from '../types/workout';

interface ConflictDialogProps {
  remoteUpdatedAt: string | null;
  remoteDb: WorkoutDatabase | null;
  isBusy: boolean;
  onMergeAndPush: () => void;
  onAcceptRemote: () => void;
  onForcePushLocal: () => void;
  onCancel: () => void;
}

export function ConflictDialog({
  remoteUpdatedAt,
  remoteDb,
  isBusy,
  onMergeAndPush,
  onAcceptRemote,
  onForcePushLocal,
  onCancel,
}: ConflictDialogProps) {
  if (!remoteDb && !remoteUpdatedAt) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflict-dialog-title"
    >
      <div
        className="animate-sheet-up w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 pb-7 pb-safe border space-y-4"
        style={{
          backgroundColor: 'var(--md-surface)',
          borderColor: 'var(--md-outline-variant)',
          color: 'var(--md-on-surface)',
          boxShadow: 'var(--md-shadow-elevated)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--lca-giallo-bg)',
                color: 'var(--lca-giallo-text)',
              }}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 id="conflict-dialog-title" className="text-base font-bold">
                Aggiornamento rilevato su Drive
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--md-on-surface-variant)' }}>
                Versione su Drive aggiornata il {formatTimestampIt(remoteUpdatedAt)}. Come vuoi procedere?
              </p>
            </div>
          </div>

          <button
            id="btn-conflict-cancel"
            type="button"
            onClick={onCancel}
            aria-label="Chiudi finestra conflitto"
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--md-surface-low)',
              color: 'var(--md-on-surface-variant)',
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <button
            id="btn-conflict-merge"
            type="button"
            disabled={isBusy || !remoteDb}
            onClick={onMergeAndPush}
            className="md-pill-btn w-full min-h-[48px] px-4 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--md-primary)',
              color: 'var(--md-on-primary)',
            }}
          >
            <GitMerge className="w-4 h-4 shrink-0" />
            <span>Unisci modifiche PT + Allenamento locale (Consigliato)</span>
          </button>

          <button
            id="btn-conflict-pull"
            type="button"
            disabled={isBusy || !remoteDb}
            onClick={onAcceptRemote}
            className="md-pill-btn w-full min-h-[44px] px-4 py-2 text-xs font-semibold border flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--md-surface-low)',
              borderColor: 'var(--md-outline-variant)',
              color: 'var(--md-on-surface)',
            }}
          >
            <CloudDownload className="w-4 h-4 shrink-0" />
            <span>Scarica versione da Drive (sovrascrive locale)</span>
          </button>

          <button
            id="btn-conflict-force-push"
            type="button"
            disabled={isBusy}
            onClick={onForcePushLocal}
            className="md-pill-btn w-full min-h-[44px] px-4 py-2 text-xs font-semibold border flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--lca-giallo-bg)',
              borderColor: 'var(--lca-giallo-border)',
              color: 'var(--lca-giallo-text)',
            }}
          >
            <CloudUpload className="w-4 h-4 shrink-0" />
            <span>Mantieni versione del telefono (forza invio su Drive)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
