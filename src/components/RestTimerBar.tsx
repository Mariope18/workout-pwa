import { CheckCircle2, Minus, Plus, SkipForward, Timer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatTimerClock } from '../lib/metrics';
import { playTimerCompleteChime, triggerTimerVibration } from '../lib/sound';
import type { ActiveTimerState } from '../types/workout';

interface RestTimerBarProps {
  timer: ActiveTimerState | null;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  onAdjust: (deltaSec: number) => void;
  onSkip: () => void;
}

export function RestTimerBar({
  timer,
  soundEnabled,
  vibrationEnabled,
  onAdjust,
  onSkip,
}: RestTimerBarProps) {
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [finishedBanner, setFinishedBanner] = useState<boolean>(false);
  const completedStampRef = useRef<number | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    if (!timer) {
      setRemainingSec(0);
      setFinishedBanner(false);
      completedStampRef.current = null;
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      return;
    }

    setFinishedBanner(false);

    // Request Wake Lock while timer is active
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock && !wakeLockRef.current) {
      nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          wakeLockRef.current = sentinel;
        })
        .catch(() => {});
    }

    const syncClock = () => {
      const diffMs = timer.endAtMs - Date.now();
      if (diffMs <= 0) {
        setRemainingSec(0);
        if (completedStampRef.current !== timer.startedAtMs) {
          completedStampRef.current = timer.startedAtMs;
          setFinishedBanner(true);
          if (soundEnabled) playTimerCompleteChime();
          if (vibrationEnabled) triggerTimerVibration();
        }
      } else {
        setRemainingSec(Math.ceil(diffMs / 1000));
        setFinishedBanner(false);
      }
    };

    syncClock();
    const interval = window.setInterval(syncClock, 250);
    const onVisChange = () => syncClock();
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [timer, soundEnabled, vibrationEnabled]);

  useEffect(() => {
    if (!finishedBanner) return;
    const timeout = window.setTimeout(() => {
      onSkip();
    }, 4000);
    return () => window.clearTimeout(timeout);
  }, [finishedBanner, onSkip]);

  useEffect(() => {
    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, []);

  if (!timer) return null;

  const progressPct =
    timer.durationSec > 0
      ? Math.max(0, Math.min(100, ((timer.durationSec - remainingSec) / timer.durationSec) * 100))
      : 100;

  return (
    <div
      className="fixed left-0 right-0 md:left-20 lg:left-60 z-30 px-3 md:px-6 bottom-nav-offset pointer-events-none"
      role="status"
      aria-live="polite"
    >
      <div
        className="mx-auto max-w-xl rounded-2xl border overflow-hidden pointer-events-auto"
        style={{
          backgroundColor: finishedBanner ? 'var(--lca-verde-bg)' : 'var(--md-surface)',
          borderColor: finishedBanner ? 'var(--lca-verde-border)' : 'var(--md-outline-variant)',
          color: finishedBanner ? 'var(--lca-verde-text)' : 'var(--md-on-surface)',
          boxShadow: 'var(--md-shadow-elevated)',
        }}
      >
        <div className="h-1 w-full" style={{ backgroundColor: 'var(--md-surface-container)' }}>
          <div
            className="h-full transition-all duration-200"
            style={{
              width: `${progressPct}%`,
              backgroundColor: finishedBanner ? 'var(--lca-verde-active)' : 'var(--md-primary)',
            }}
          />
        </div>

        <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: finishedBanner
                  ? 'var(--lca-verde-active)'
                  : 'var(--md-primary-container)',
                color: finishedBanner ? '#FFFFFF' : 'var(--md-on-primary-container)',
              }}
            >
              {finishedBanner ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <Timer className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span className="text-lg font-bold tabular-nums leading-none">
                  {finishedBanner ? 'Pronto!' : formatTimerClock(remainingSec)}
                </span>
                <span className="text-xs font-semibold opacity-80 whitespace-nowrap">
                  {finishedBanner ? 'Recupero completato' : `· S${timer.setNumber}`}
                </span>
              </div>
              <p className="text-xs opacity-75 truncate mt-0.5">{timer.exerciseName}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!finishedBanner && (
              <>
                <button
                  id="btn-timer-minus"
                  type="button"
                  onClick={() => onAdjust(-15)}
                  aria-label="Riduci recupero di 15 secondi"
                  className="md-pill-btn h-9 px-2 text-xs font-semibold border flex items-center gap-0.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--md-surface-low)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface)',
                  }}
                >
                  <Minus className="w-3 h-3" />
                  <span>15s</span>
                </button>
                <button
                  id="btn-timer-plus"
                  type="button"
                  onClick={() => onAdjust(15)}
                  aria-label="Aggiungi 15 secondi di recupero"
                  className="md-pill-btn h-9 px-2 text-xs font-semibold border flex items-center gap-0.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--md-surface-low)',
                    borderColor: 'var(--md-outline-variant)',
                    color: 'var(--md-on-surface)',
                  }}
                >
                  <Plus className="w-3 h-3" />
                  <span>15s</span>
                </button>
              </>
            )}
            <button
              id="btn-timer-skip"
              type="button"
              onClick={onSkip}
              aria-label="Salta timer recupero"
              className="md-pill-btn h-9 px-2.5 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: finishedBanner
                  ? 'var(--lca-verde-active)'
                  : 'var(--md-primary)',
                color: finishedBanner ? '#FFFFFF' : 'var(--md-on-primary)',
              }}
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>{finishedBanner ? 'Chiudi' : 'Salta'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
