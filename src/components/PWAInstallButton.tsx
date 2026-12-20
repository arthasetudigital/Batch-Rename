import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { t } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        data-testid="pwa-install-button"
        onClick={install}
        title={t('Pasang aplikasi Batch Rename di perangkat Anda', 'Install Batch Rename on your device')}
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-accent bg-accent-soft border border-orange-200 rounded-lg hover:bg-orange-100 transition-all whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">{t('Instal', 'Install')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          data-testid="pwa-install-ios-button"
          onClick={() => setShowIOSGuide(true)}
          title={t('Cara memasang di iPhone / iPad', 'How to install on iPhone / iPad')}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-accent bg-accent-soft border border-orange-200 rounded-lg hover:bg-orange-100 transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">{t('Instal', 'Install')}</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            onClick={() => setShowIOSGuide(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-ink/45 backdrop-blur-[2px] animate-modal-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-surface border border-hairline shadow-2xl overflow-hidden animate-modal-panel"
            >
              <div className="p-5 flex items-start justify-between gap-3 border-b border-hairline">
                <h3 id="ios-install-title" className="text-base font-semibold text-ink">
                  {t('Pasang di iPhone / iPad', 'Install on iPhone / iPad')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label={t('Tutup panduan', 'Close guide')}
                  className="p-1 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3 text-sm text-ink-secondary leading-relaxed">
                <p className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-accent-soft text-accent text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    {t('Ketuk ikon ', 'Tap the ')}
                    <strong className="inline-flex items-center gap-1 text-ink">
                      <Share className="w-3.5 h-3.5 inline" />
                      {t('Bagikan', 'Share')}
                    </strong>
                    {t(' di bilah alat Safari.', ' button in the Safari toolbar.')}
                  </span>
                </p>
                <p className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-accent-soft text-accent text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    {t('Gulir ke bawah lalu pilih ', 'Scroll down and tap ')}
                    <strong className="text-ink">
                      {t('Tambah ke Layar Utama', 'Add to Home Screen')}
                    </strong>
                    .
                  </span>
                </p>
              </div>
              <div className="px-5 py-3.5 border-t border-hairline bg-canvas/50 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover cursor-pointer"
                >
                  {t('Mengerti', 'Got It')}
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
