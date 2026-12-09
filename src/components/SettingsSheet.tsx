import {
  Cloud,
  CloudDownload,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  Monitor,
  Moon,
  RotateCcw,
  Sun,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { formatTimestampIt } from '../lib/metrics';
import { playTimerCompleteChime } from '../lib/sound';
import { isSyncConfigured } from '../lib/sync';
import type { SyncConfig, ThemeMode, UiPrefs } from '../types/workout';

interface SettingsSheetProps {
  open: boolean;
  prefs: UiPrefs;
  syncConfig: SyncConfig;
  isSyncing: boolean;
  onClose: () => void;
  onUpdatePrefs: (patch: Partial<UiPrefs>) => void;
  onSaveSyncConfig: (url: string, token: string, testAfterSave: boolean) => void;
  onManualPull: () => void;
  onManualPush: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onResetTestLogs: () => void;
}

export function SettingsSheet({
  open,
  prefs,
  syncConfig,
  isSyncing,
  onClose,
  onUpdatePrefs,
  onSaveSyncConfig,
  onManualPull,
  onManualPush,
  onExportJson,
  onImportJson,
  onResetTestLogs,
}: SettingsSheetProps) {
  const [urlInput, setUrlInput] = useState<string>(syncConfig.scriptUrl);
  const [tokenInput, setTokenInput] = useState<string>(syncConfig.secretToken);
  const [showToken, setShowToken] = useState<boolean>(false);
  const [confirmResetArmed, setConfirmResetArmed] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const configured = isSyncConfigured({
    ...syncConfig,
    scriptUrl: urlInput,
    secretToken: tokenInput,
  });

  const themes: Array<{ mode: ThemeMode; label: string; icon: typeof Sun }> = [
    { mode: 'system', label: 'Automatico', icon: Monitor },
    { mode: 'light', label: 'Chiaro', icon: Sun },
    { mode: 'dark', label: 'Scuro', icon: Moon },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-sheet-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 pb-8 pb-safe border max-h-[90vh] overflow-y-auto space-y-5"
        style={{
          backgroundColor: 'var(--md-surface)',
          borderColor: 'var(--md-outline-variant)',
          color: 'var(--md-on-surface)',
          boxShadow: 'var(--md-shadow-elevated)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="settings-sheet-title" className="text-lg font-bold">
              Impostazioni & Sync Drive
            </h2>
            <p className="text-xs" style={{ color: 'var(--md-on-surface-variant)' }}>
              Tema, feedback recupero e collegamento Google Drive
            </p>
          </div>
          <button
            id="btn-close-settings"
            type="button"
            onClick={onClose}
            aria-label="Chiudi impostazioni"
            className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'var(--md-surface-low)',
              color: 'var(--md-on-surface-variant)',
            }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tema */}
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--md-on-surface-variant)' }}>
            Tema Aspetto
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {themes.map(({ mode, label, icon: Icon }) => {
              const active = prefs.theme === mode;
              return (
                <button
                  key={mode}
                  id={`btn-theme-${mode}`}
                  type="button"
                  onClick={() => onUpdatePrefs({ theme: mode })}
                  className="md-pill-btn min-h-[44px] px-3 py-2 text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? 'var(--md-primary-container)'
                      : 'var(--md-surface-low)',
                    color: active
                      ? 'var(--md-on-primary-container)'
                      : 'var(--md-on-surface)',
                    borderColor: active ? 'var(--md-primary)' : 'var(--md-outline-variant)',
                  }}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Timer Feedback */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--md-on-surface-variant)' }}>
              Timer Recupero
            </h3>
            <button
              id="btn-test-sound"
              type="button"
              onClick={() => playTimerCompleteChime()}
              className="text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              style={{ color: 'var(--md-primary)' }}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Prova suono</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              id="btn-toggle-sound"
              type="button"
              onClick={() => onUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
              className="md-pill-btn min-h-[44px] px-3 text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor: prefs.soundEnabled
                  ? 'var(--md-secondary-container)'
                  : 'var(--md-surface-low)',
                color: prefs.soundEnabled
                  ? 'var(--md-on-secondary-container)'
                  : 'var(--md-on-surface-variant)',
                borderColor: prefs.soundEnabled
                  ? 'var(--md-primary)'
                  : 'var(--md-outline-variant)',
              }}
            >
              Audio fine recupero: {prefs.soundEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              id="btn-toggle-vibration"
              type="button"
              onClick={() => onUpdatePrefs({ vibrationEnabled: !prefs.vibrationEnabled })}
              className="md-pill-btn min-h-[44px] px-3 text-xs font-semibold border cursor-pointer"
              style={{
                backgroundColor: prefs.vibrationEnabled
                  ? 'var(--md-secondary-container)'
                  : 'var(--md-surface-low)',
                color: prefs.vibrationEnabled
                  ? 'var(--md-on-secondary-container)'
                  : 'var(--md-on-surface-variant)',
                borderColor: prefs.vibrationEnabled
                  ? 'var(--md-primary)'
                  : 'var(--md-outline-variant)',
              }}
            >
              Vibrazione: {prefs.vibrationEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </section>

        {/* Sync Google Drive (Apps Script) */}
        <section
          className="rounded-2xl p-4 border space-y-3"
          style={{
            backgroundColor: 'var(--md-surface-low)',
            borderColor: 'var(--md-outline-variant)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cloud className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
              <h3 className="text-sm font-bold">Google Drive · Apps Script</h3>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--md-on-surface-variant)' }}>
              Ultimo sync: {formatTimestampIt(syncConfig.lastSyncedAt)}
            </span>
          </div>

          <p className="text-xs leading-relaxed" style={{ color: 'var(--md-on-surface-variant)' }}>
            URL e PIN restano salvati <strong>solo su questo dispositivo</strong> (mai su GitHub).
          </p>

          <div className="space-y-2.5">
            <div>
              <label htmlFor="input-sync-url" className="block text-xs font-semibold mb-1">
                URL Web App Apps Script
              </label>
              <input
                id="input-sync-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full h-11 rounded-xl px-3 text-base border outline-none"
                style={{
                  backgroundColor: 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              />
            </div>

            <div>
              <label htmlFor="input-sync-token" className="block text-xs font-semibold mb-1">
                Token / PIN segreto personale
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="input-sync-token"
                  type={showToken ? 'text' : 'password'}
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Inserisci il tuo PIN segreto"
                  className="w-full h-11 rounded-xl px-3 text-base border outline-none"
                  style={{
                    backgroundColor: 'var(--md-surface)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface)',
                  }}
                />
                <button
                  id="btn-toggle-token-visibility"
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={showToken ? 'Nascondi PIN' : 'Mostra PIN'}
                  className="w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--md-surface)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface-variant)',
                  }}
                >
                  {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {syncConfig.lastSyncError && (
            <p className="text-xs font-medium" style={{ color: 'var(--lca-rosso-text)' }}>
              Ultimo errore: {syncConfig.lastSyncError}
            </p>
          )}

          <div className="space-y-2 pt-1">
            <button
              id="btn-save-test-sync"
              type="button"
              disabled={isSyncing}
              onClick={() => onSaveSyncConfig(urlInput, tokenInput, true)}
              className="md-pill-btn w-full min-h-[44px] px-4 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--md-primary)',
                color: 'var(--md-on-primary)',
              }}
            >
              {isSyncing ? 'Verifica in corso...' : 'Salva & Testa Collegamento Drive'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                id="btn-pull-now"
                type="button"
                disabled={!configured || isSyncing}
                onClick={onManualPull}
                className="md-pill-btn min-h-[42px] px-3 text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              >
                <CloudDownload className="w-4 h-4" />
                <span>Scarica da Drive</span>
              </button>
              <button
                id="btn-push-now"
                type="button"
                disabled={!configured || isSyncing}
                onClick={onManualPush}
                className="md-pill-btn min-h-[42px] px-3 text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--md-surface)',
                  borderColor: 'var(--md-outline-variant)',
                  color: 'var(--md-on-surface)',
                }}
              >
                <CloudUpload className="w-4 h-4" />
                <span>Invia a Drive</span>
              </button>
            </div>
          </div>
        </section>

        {/* Gestione Dati & Prova Generale */}
        <section className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--md-on-surface-variant)' }}>
            Backup & Prova Generale
          </h3>

          <div className="grid grid-cols-2 gap-2">
            <button
              id="btn-export-json"
              type="button"
              onClick={onExportJson}
              className="md-pill-btn min-h-[44px] px-3 text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                borderColor: 'var(--md-outline-variant)',
                color: 'var(--md-on-surface)',
              }}
            >
              <Download className="w-4 h-4" />
              <span>Esporta JSON</span>
            </button>

            <button
              id="btn-import-json"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="md-pill-btn min-h-[44px] px-3 text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--md-surface-low)',
                borderColor: 'var(--md-outline-variant)',
                color: 'var(--md-on-surface)',
              }}
            >
              <Upload className="w-4 h-4" />
              <span>Importa JSON</span>
            </button>
            <input
              ref={fileInputRef}
              id="input-import-json"
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJson(file);
                e.target.value = '';
              }}
            />
          </div>

          {!confirmResetArmed ? (
            <button
              id="btn-reset-logs-arm"
              type="button"
              onClick={() => setConfirmResetArmed(true)}
              className="md-pill-btn w-full min-h-[44px] px-4 text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--lca-rosso-bg)',
                borderColor: 'var(--lca-rosso-border)',
                color: 'var(--lca-rosso-text)',
              }}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Azzera log di test (mantieni scheda PT)</span>
            </button>
          ) : (
            <div
              className="rounded-2xl p-3 border space-y-2"
              style={{
                backgroundColor: 'var(--lca-rosso-bg)',
                borderColor: 'var(--lca-rosso-border)',
                color: 'var(--lca-rosso-text)',
              }}
            >
              <p className="text-xs font-semibold">
                Confermi di azzerare tutte le serie registrate, date e note mantenendo intatta la scheda PT?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  id="btn-reset-logs-cancel"
                  type="button"
                  onClick={() => setConfirmResetArmed(false)}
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
                  id="btn-reset-logs-confirm"
                  type="button"
                  onClick={() => {
                    onResetTestLogs();
                    setConfirmResetArmed(false);
                  }}
                  className="md-pill-btn h-10 px-3 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: 'var(--lca-rosso-active)',
                    color: '#FFFFFF',
                  }}
                >
                  Conferma Azzeramento
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
