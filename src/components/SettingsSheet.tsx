import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Monitor,
  Moon,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Unlock,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  buildAppsScriptCode,
  copyTextToClipboard,
  generateRandomPin,
} from '../lib/appsScriptTemplate';
import { formatTimestampIt } from '../lib/metrics';
import { playTimerCompleteChime } from '../lib/sound';
import { isSyncConfigured } from '../lib/sync';
import type { SyncConfig, ThemeMode, UiPrefs } from '../types/workout';

interface SettingsSheetProps {
  open: boolean;
  prefs: UiPrefs;
  syncConfig: SyncConfig;
  isSyncing: boolean;
  isCalendarSyncing: boolean;
  onClose: () => void;
  onUpdatePrefs: (patch: Partial<UiPrefs>) => void;
  onSaveSyncConfig: (url: string, token: string, testAfterSave: boolean) => void;
  onManualPull: () => void;
  onManualPush: () => void;
  onSyncGoogleCalendar: () => void;
  onExportJson: () => void;
  onShareJson: () => void;
  onImportJson: (file: File) => void;
  onResetTestLogs: () => void;
  onShowToast: (text: string, tone?: 'info' | 'ok' | 'warn' | 'err') => void;
}

export function SettingsSheet({
  open,
  prefs,
  syncConfig,
  isSyncing,
  isCalendarSyncing,
  onClose,
  onUpdatePrefs,
  onSaveSyncConfig,
  onManualPull,
  onManualPush,
  onSyncGoogleCalendar,
  onExportJson,
  onShareJson,
  onImportJson,
  onResetTestLogs,
  onShowToast,
}: SettingsSheetProps) {
  const isSavedConfigured = isSyncConfigured(syncConfig);
  const [urlInput, setUrlInput] = useState<string>(syncConfig.scriptUrl);
  const [tokenInput, setTokenInput] = useState<string>(syncConfig.secretToken);
  const [showToken, setShowToken] = useState<boolean>(false);
  const [confirmResetArmed, setConfirmResetArmed] = useState<boolean>(false);
  const [copiedScript, setCopiedScript] = useState<boolean>(false);
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(() => !isSavedConfigured);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setUrlInput(syncConfig.scriptUrl);
      setTokenInput(syncConfig.secretToken);
      setAdvancedOpen(!isSyncConfigured(syncConfig));
      setConfirmResetArmed(false);
    }
  }, [open, syncConfig]);

  useEffect(() => {
    if (!copiedScript) return;
    const t = window.setTimeout(() => setCopiedScript(false), 3000);
    return () => window.clearTimeout(t);
  }, [copiedScript]);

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
              Impostazioni
            </h2>
            <p className="text-xs" style={{ color: 'var(--md-on-surface-variant)' }}>
              Tema, recupero, progressione e sync Google Drive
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

        {/* 1. Tema */}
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

        {/* 2. Timer Recupero */}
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

        {/* 3. Blocco sequenziale sedute */}
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--md-on-surface-variant)' }}>
            Progressione Sedute
          </h3>
          <button
            id="btn-toggle-sequential-lock"
            type="button"
            onClick={() => onUpdatePrefs({ sequentialLock: !prefs.sequentialLock })}
            className="md-pill-btn w-full min-h-[44px] px-4 text-xs font-semibold border flex items-center justify-center gap-2 cursor-pointer"
            style={{
              backgroundColor: prefs.sequentialLock
                ? 'var(--md-secondary-container)'
                : 'var(--md-surface-low)',
              color: prefs.sequentialLock
                ? 'var(--md-on-secondary-container)'
                : 'var(--md-on-surface-variant)',
              borderColor: prefs.sequentialLock
                ? 'var(--md-primary)'
                : 'var(--md-outline-variant)',
            }}
          >
            {prefs.sequentialLock ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            <span>
              Blocco sequenziale giorni/settimane: {prefs.sequentialLock ? 'ON' : 'OFF'}
            </span>
          </button>
          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--md-on-surface-variant)' }}>
            Quando è attivo, i giorni futuri sono consultabili in anteprima ma richiedono conferma
            prima di essere avviati.
          </p>
        </section>

        {/* 4. Stato Google Drive & Calendar */}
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
              <h3 className="text-sm font-bold">Google Drive & Calendar</h3>
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: isSavedConfigured
                    ? 'var(--lca-verde-bg)'
                    : 'var(--md-surface-container)',
                  color: isSavedConfigured
                    ? 'var(--lca-verde-text)'
                    : 'var(--md-on-surface-variant)',
                }}
              >
                {isSavedConfigured ? 'Collegato' : 'Non collegato'}
              </span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--md-on-surface-variant)' }}>
              {formatTimestampIt(syncConfig.lastSyncedAt)}
            </span>
          </div>

          {syncConfig.lastSyncError && (
            <p className="text-xs font-medium" style={{ color: 'var(--lca-rosso-text)' }}>
              Ultimo errore: {syncConfig.lastSyncError}
            </p>
          )}

          {isSavedConfigured ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  id="btn-pull-now"
                  type="button"
                  disabled={isSyncing}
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
                  disabled={isSyncing}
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

              <div className="grid grid-cols-2 gap-2">
                <button
                  id="btn-sync-calendar-settings"
                  type="button"
                  disabled={isCalendarSyncing}
                  onClick={onSyncGoogleCalendar}
                  className="md-pill-btn min-h-[42px] px-3 text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: 'var(--md-surface)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface)',
                  }}
                >
                  {isCalendarSyncing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Calendar className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
                  )}
                  <span>Sync Calendar</span>
                </button>

                <button
                  id="btn-toggle-auto-calendar"
                  type="button"
                  onClick={() =>
                    onUpdatePrefs({ autoSyncCalendar: !prefs.autoSyncCalendar })
                  }
                  className="md-pill-btn min-h-[42px] px-3 text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: prefs.autoSyncCalendar
                      ? 'var(--md-secondary-container)'
                      : 'var(--md-surface)',
                    color: prefs.autoSyncCalendar
                      ? 'var(--md-on-secondary-container)'
                      : 'var(--md-on-surface-variant)',
                    borderColor: prefs.autoSyncCalendar
                      ? 'var(--md-primary)'
                      : 'var(--md-outline-variant)',
                  }}
                >
                  <span>Auto Calendar: {prefs.autoSyncCalendar ? 'ON' : 'OFF'}</span>
                </button>
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--md-on-surface-variant)' }}>
                Con Auto Calendar attivo, ogni seduta chiusa viene aggiunta o aggiornata sul calendario
                Google &ldquo;Workout&rdquo; (richiede Apps Script aggiornato).
              </p>
            </div>
          ) : (
            <p className="text-xs leading-relaxed" style={{ color: 'var(--md-on-surface-variant)' }}>
              Inserisci URL Apps Script e PIN nella sezione qui sotto per sincronizzare in
              automatico con Google Drive e Google Calendar.
            </p>
          )}
        </section>

        {/* 5. Impostazioni avanzate (collassabile: Config Drive + Backup JSON + Reset) */}
        <section
          className="rounded-2xl border overflow-hidden"
          style={{ borderColor: 'var(--md-outline-variant)' }}
        >
          <button
            id="btn-toggle-advanced-settings"
            type="button"
            onClick={() => setAdvancedOpen((v) => !v)}
            aria-expanded={advancedOpen}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--md-surface-low)',
              color: 'var(--md-on-surface)',
            }}
          >
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4" style={{ color: 'var(--md-primary)' }} />
              <span>Impostazioni avanzate (Config Drive · Backup · Reset)</span>
            </span>
            {advancedOpen ? (
              <ChevronUp className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </button>

          {advancedOpen && (
            <div
              className="p-4 space-y-5 border-t"
              style={{
                backgroundColor: 'var(--md-surface)',
                borderColor: 'var(--md-outline-variant)',
              }}
            >
              {/* Configurazione Apps Script */}
              <div className="space-y-3">
                <h4
                  className="text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--md-on-surface-variant)' }}
                >
                  Configurazione Drive (Apps Script)
                </h4>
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
                        backgroundColor: 'var(--md-surface-low)',
                        borderColor: 'var(--md-outline-variant)',
                        color: 'var(--md-on-surface)',
                      }}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label htmlFor="input-sync-token" className="block text-xs font-semibold">
                        Token / PIN segreto personale
                      </label>
                      <button
                        id="btn-generate-pin"
                        type="button"
                        onClick={() => {
                          const nextPin = generateRandomPin();
                          setTokenInput(nextPin);
                          setShowToken(true);
                          onSaveSyncConfig(urlInput, nextPin, false);
                          onShowToast('PIN generato e salvato su questo dispositivo.', 'ok');
                        }}
                        className="md-pill-btn px-2.5 py-1 text-[11px] font-semibold border inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--md-surface-low)',
                          borderColor: 'var(--md-outline-variant)',
                          color: 'var(--md-primary)',
                        }}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>Genera PIN</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="input-sync-token"
                        type={showToken ? 'text' : 'password'}
                        value={tokenInput}
                        onChange={(e) => setTokenInput(e.target.value)}
                        placeholder="Inserisci o genera PIN"
                        className="w-full h-11 rounded-xl px-3 text-base border outline-none"
                        style={{
                          backgroundColor: 'var(--md-surface-low)',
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
                          backgroundColor: 'var(--md-surface-low)',
                          borderColor: 'var(--md-outline-variant)',
                          color: 'var(--md-on-surface-variant)',
                        }}
                      >
                        {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    id="btn-copy-apps-script"
                    type="button"
                    onClick={async () => {
                      let activePin = tokenInput.trim();
                      if (!activePin) {
                        activePin = generateRandomPin();
                        setTokenInput(activePin);
                        setShowToken(true);
                      }
                      onSaveSyncConfig(urlInput, activePin, false);
                      const code = buildAppsScriptCode(activePin);
                      const copied = await copyTextToClipboard(code);
                      if (copied) {
                        setCopiedScript(true);
                        onShowToast('Codice Apps Script copiato col tuo PIN!', 'ok');
                      } else {
                        onShowToast('Copia non riuscita dal browser: riprova.', 'warn');
                      }
                    }}
                    className="md-pill-btn w-full min-h-[42px] px-3.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    style={{
                      backgroundColor: copiedScript
                        ? 'var(--lca-verde-bg)'
                        : 'var(--md-secondary-container)',
                      color: copiedScript
                        ? 'var(--lca-verde-text)'
                        : 'var(--md-on-secondary-container)',
                    }}
                  >
                    {copiedScript ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>
                      {copiedScript
                        ? 'Codice copiato col tuo PIN!'
                        : 'Copia codice Apps Script (già pronto col tuo PIN)'}
                    </span>
                  </button>

                  <button
                    id="btn-save-test-sync"
                    type="button"
                    disabled={isSyncing || !configured}
                    onClick={() => onSaveSyncConfig(urlInput, tokenInput, true)}
                    className="md-pill-btn w-full min-h-[44px] px-4 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--md-primary)',
                      color: 'var(--md-on-primary)',
                    }}
                  >
                    {isSyncing ? 'Verifica in corso...' : 'Salva & Testa Collegamento Drive'}
                  </button>
                </div>
              </div>

              {/* Backup & Reset */}
              <div
                className="pt-4 border-t space-y-2.5"
                style={{ borderColor: 'var(--md-outline-variant)' }}
              >
                <h4
                  className="text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--md-on-surface-variant)' }}
                >
                  Backup JSON & Reset
                </h4>

                <button
                  id="btn-share-json"
                  type="button"
                  onClick={onShareJson}
                  className="md-pill-btn w-full min-h-[44px] px-4 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--md-secondary-container)',
                    color: 'var(--md-on-secondary-container)',
                  }}
                >
                  <Share2 className="w-4 h-4" />
                  <span>Condividi dal Telefono (Drive / Chat PT / File)</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    id="btn-export-json"
                    type="button"
                    onClick={onExportJson}
                    className="md-pill-btn min-h-[42px] px-3 text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer"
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
                    className="md-pill-btn min-h-[42px] px-3 text-xs font-semibold border flex items-center justify-center gap-1.5 cursor-pointer"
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
                      Confermi di azzerare tutte le serie registrate, date e note mantenendo
                      intatta la scheda PT?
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
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
