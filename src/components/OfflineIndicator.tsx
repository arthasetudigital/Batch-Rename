import React from 'react';
import { WifiOff } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const { t } = useLanguage();
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-indicator"
      className="fixed bottom-4 left-4 right-4 sm:right-auto max-w-[calc(100vw-2rem)] z-[60] inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-warn-soft/95 backdrop-blur-md px-3.5 py-2 text-xs font-medium text-warn shadow-md animate-float-warning-in"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {t(
          'Mode Offline — tetap dapat digunakan tanpa internet.',
          'Offline Mode — works without internet.'
        )}
      </span>
    </div>
  );
};
