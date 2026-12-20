import React, { useEffect } from 'react';
import { Trash2, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

interface ConfirmDeleteModalProps {
  open: boolean;
  mode: 'selected' | 'all';
  count: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  open,
  mode,
  count,
  onConfirm,
  onCancel,
}) => {
  const { t } = useLanguage();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const isAll = mode === 'all';
  const title = isAll
    ? t('Hapus Semua File?', 'Clear All Files?')
    : t('Hapus File Terpilih?', 'Remove Selected Files?');
  const description = isAll
    ? t(
        `Semua ${count} file akan dihapus dari daftar kerja ini. File asli di perangkat Anda tetap aman dan tidak berubah.`,
        `All ${count} file${count === 1 ? '' : 's'} will be removed from this workspace. Your original files on disk remain completely untouched.`
      )
    : t(
        `${count} file yang dipilih akan dihapus dari daftar kerja ini. File asli di perangkat Anda tetap aman dan tidak berubah.`,
        `${count} selected file${count === 1 ? '' : 's'} will be removed from this workspace. Your original files on disk remain completely untouched.`
      );
  const confirmLabel = isAll
    ? t(`Hapus Semua (${count})`, `Clear All (${count})`)
    : t(`Hapus Terpilih (${count})`, `Remove Selected (${count})`);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
      data-testid="confirm-delete-modal"
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-[2px] animate-modal-backdrop"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-surface border border-hairline rounded-2xl shadow-2xl overflow-hidden animate-modal-panel"
      >
        <div className="p-5 sm:p-6 flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-danger-soft border border-red-200 text-danger flex items-center justify-center shrink-0">
            <Trash2 className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="confirm-delete-title" className="text-base font-semibold text-ink">
              {title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">{description}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label={t('Tutup dialog konfirmasi', 'Close confirmation dialog')}
            className="p-1.5 -mt-1 -mr-1 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 sm:px-6 py-3.5 border-t border-hairline bg-canvas/50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            data-testid="confirm-delete-cancel"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium text-ink bg-surface border border-hairline rounded-lg hover:bg-surface-subtle cursor-pointer whitespace-nowrap"
          >
            {t('Batal', 'Cancel')}
          </button>
          <button
            type="button"
            data-testid="confirm-delete-confirm"
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-danger rounded-lg shadow-sm hover:bg-red-800 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
