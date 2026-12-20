import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  getBlockedProtectionReason,
  getProtectionWarningCopy,
  isDraggableElement,
  isEditableElement,
  type ProtectionReason,
} from '../utils/contentProtection';

interface FloatingWarningState {
  id: number;
  reason: ProtectionReason;
}

const WARNING_DURATION_MS = 3500;

export const ContentProtectionGuard: React.FC = () => {
  const { lang, t } = useLanguage();
  const [warning, setWarning] = useState<FloatingWarningState | null>(null);
  const [paused, setPaused] = useState(false);
  const lastShownRef = useRef(0);
  const nextIdRef = useRef(1);
  const timerRef = useRef<number | null>(null);
  const remainingRef = useRef(WARNING_DURATION_MS);
  const startedAtRef = useRef(0);
  const warningOpenRef = useRef(false);

  useEffect(() => {
    warningOpenRef.current = warning !== null;
  }, [warning]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimer();
    setPaused(false);
    setWarning(null);
  }, [clearTimer]);

  const triggerWarning = useCallback((reason: ProtectionReason) => {
    const now = Date.now();
    if (now - lastShownRef.current < 250) return;
    lastShownRef.current = now;
    remainingRef.current = WARNING_DURATION_MS;
    startedAtRef.current = now;
    setPaused(false);
    setWarning({ id: nextIdRef.current++, reason });
  }, []);

  useEffect(() => {
    if (!warning) {
      clearTimer();
      return;
    }
    if (paused) {
      clearTimer();
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(400, remainingRef.current - elapsed);
      return;
    }
    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      setWarning(null);
      timerRef.current = null;
    }, remainingRef.current);
    return clearTimer;
  }, [warning, paused, clearTimer]);

  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      triggerWarning('contextmenu');
    };

    const onCopyOrCut = (e: ClipboardEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      try {
        e.clipboardData?.setData('text/plain', '');
      } catch {
        // Ignore browsers that forbid writing clipboardData inside event handler
      }
      try {
        window.getSelection()?.removeAllRanges();
      } catch {
        // Ignore selection clear errors
      }
      triggerWarning('copy');
    };

    const onSelectStart = (e: Event) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
    };

    const onDragStart = (e: DragEvent) => {
      if (isEditableElement(e.target) || isDraggableElement(e.target)) return;
      e.preventDefault();
      triggerWarning('drag');
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && warningOpenRef.current) {
        dismiss();
        return;
      }
      const editable = isEditableElement(e.target);
      const reason = getBlockedProtectionReason(e, editable);
      if (reason) {
        e.preventDefault();
        triggerWarning(reason);
      }
    };

    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('copy', onCopyOrCut);
    document.addEventListener('cut', onCopyOrCut);
    document.addEventListener('selectstart', onSelectStart);
    document.addEventListener('dragstart', onDragStart);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('copy', onCopyOrCut);
      document.removeEventListener('cut', onCopyOrCut);
      document.removeEventListener('selectstart', onSelectStart);
      document.removeEventListener('dragstart', onDragStart);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [dismiss, triggerWarning]);

  if (!warning) return null;

  const copy = getProtectionWarningCopy(warning.reason, lang);

  return (
    <div
      key={warning.id}
      role="alert"
      aria-live="assertive"
      data-testid="protection-warning-toast"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="toast-root fixed bottom-6 sm:bottom-16 left-1/2 -translate-x-1/2 z-[70] w-[min(92vw,24rem)] rounded-2xl border border-orange-200 bg-surface/95 backdrop-blur-md shadow-[0_14px_36px_rgba(23,28,38,0.18)] overflow-hidden animate-float-warning-in"
    >
      <div className="flex items-start gap-3 px-4 py-3.5">
        <div className="w-8 h-8 rounded-xl bg-accent-soft border border-orange-200 text-accent flex items-center justify-center shrink-0">
          <ShieldAlert className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink leading-snug">{copy.title}</p>
          <p className="mt-0.5 text-xs text-ink-secondary leading-snug">{copy.message}</p>
        </div>
        <button
          type="button"
          data-testid="protection-warning-close"
          onClick={dismiss}
          aria-label={t('Tutup peringatan', 'Dismiss warning')}
          className="p-1 -mt-0.5 -mr-1 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-lg cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="h-0.5 w-full bg-orange-100">
        <div className="toast-progress-short h-full bg-accent" />
      </div>
    </div>
  );
};

