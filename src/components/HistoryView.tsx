import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Undo2,
  Redo2,
  RotateCcw,
  Eye,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateTime } from '../utils/fileHelpers';
import { getOperationLabel } from '../utils/i18n';
import { useLanguage } from '../contexts/LanguageContext';
import type { HistoryEntry } from '../utils/types';

interface HistoryViewProps {
  history: HistoryEntry[];
  canUndo: boolean;
  canRedo: boolean;
  onUndoLast: () => void;
  onRedoLast: () => void;
  onRestoreEntry: (entry: HistoryEntry) => void;
  onClearHistory: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  canUndo,
  canRedo,
  onUndoLast,
  onRedoLast,
  onRestoreEntry,
  onClearHistory,
}) => {
  const { lang, t } = useLanguage();
  const [search, setSearch] = useState('');
  const [opFilter, setOpFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [detailEntry, setDetailEntry] = useState<HistoryEntry | null>(null);

  const opTypes = useMemo(() => {
    return Array.from(new Set(history.map((h) => h.operationType))).sort();
  }, [history]);

  const statusLabel = (st: HistoryEntry['status']) => {
    if (lang === 'en') return st;
    if (st === 'Completed') return 'Selesai';
    if (st === 'Partial') return 'Sebagian';
    if (st === 'Cancelled') return 'Dibatalkan';
    if (st === 'Failed') return 'Gagal';
    if (st === 'Undone') return 'Diurungkan';
    return st;
  };

  const resultLabel = (res: string) => {
    if (lang === 'en') return res;
    if (res === 'success') return 'berhasil';
    if (res === 'failed') return 'gagal';
    if (res === 'skipped') return 'dilewati';
    if (res === 'unchanged') return 'tetap';
    return res;
  };

  useEffect(() => {
    if (!detailEntry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailEntry(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailEntry]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((entry) => {
      if (opFilter !== 'all' && entry.operationType !== opFilter) return false;
      if (dateFilter) {
        const d = new Date(entry.timestamp);
        const entryDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (entryDate !== dateFilter) return false;
      }
      if (q) {
        const localizedOp = getOperationLabel(entry.operationType, lang).toLowerCase();
        const hitHeader =
          entry.operationType.toLowerCase().includes(q) || localizedOp.includes(q);
        const hitItem = entry.items.some(
          (i) =>
            i.originalName.toLowerCase().includes(q) || i.newName.toLowerCase().includes(q)
        );
        if (!hitHeader && !hitItem) return false;
      }
      return true;
    });
  }, [history, search, opFilter, dateFilter, lang]);

  return (
    <section
      aria-label={t('Riwayat rename', 'Rename history')}
      className="bg-surface border border-hairline rounded-2xl shadow-[0_1px_3px_rgba(23,28,38,0.03)] overflow-hidden animate-panel-in"
    >
      <div className="p-5 border-b border-hairline space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {t('Riwayat Rename', 'Rename History')}
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              {t(
                'Catatan perubahan nama yang sudah selesai. Anda dapat membatalkan, mengulangi, atau memulihkan nama sebelumnya.',
                'Audit log of completed rename operations. Undo, redo, or restore previous names safely.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onUndoLast}
              disabled={!canUndo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-hairline rounded-lg hover:bg-surface-subtle disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" />
              {t('Urungkan', 'Undo Last')}
            </button>
            <button
              type="button"
              onClick={onRedoLast}
              disabled={!canRedo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-hairline rounded-lg hover:bg-surface-subtle disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Redo2 className="w-3.5 h-3.5" />
              {t('Ulangi', 'Redo')}
            </button>
            {history.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t('Hapus Log', 'Clear Log')}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Cari nama file atau operasi…', 'Search file or operation…')}
              aria-label={t('Cari riwayat rename', 'Search rename history')}
              className="w-full pl-9 pr-3 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink"
            />
          </div>
          <select
            aria-label={t('Filter riwayat menurut operasi', 'Filter history by operation type')}
            value={opFilter}
            onChange={(e) => setOpFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink"
          >
            <option value="all">{t('Semua Jenis Operasi', 'All Operation Types')}</option>
            {opTypes.map((op) => (
              <option key={op} value={op}>
                {getOperationLabel(op, lang)}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label={t('Filter riwayat menurut tanggal', 'Filter history by date')}
            className="w-full px-3 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-16 px-6 text-center text-sm text-ink-muted">
          {history.length === 0
            ? t(
                'Belum ada riwayat perubahan nama. Terapkan rename untuk melihat riwayat di sini.',
                'No rename operations recorded yet. Apply a rename batch to build history.'
              )
            : t(
                'Tidak ada riwayat yang cocok dengan filter saat ini.',
                'No history entries match your current filter.'
              )}
        </div>
      ) : (
        <>
          <div className="md:hidden divide-y divide-hairline">
            {filtered.map((entry) => (
              <div key={entry.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-ink">
                      {getOperationLabel(entry.operationType, lang)}
                    </div>
                    <div className="text-xs font-mono text-ink-muted tabular-nums mt-0.5">
                      {formatDateTime(entry.timestamp)}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium shrink-0 ${
                      entry.status === 'Completed'
                        ? 'text-ok'
                        : entry.status === 'Partial'
                          ? 'text-warn'
                          : entry.status === 'Undone'
                            ? 'text-ink-muted'
                            : 'text-danger'
                    }`}
                  >
                    {statusLabel(entry.status)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-ink-secondary">
                  <span>
                    {entry.totalProcessed} {t('file', entry.totalProcessed === 1 ? 'file' : 'files')}
                  </span>
                  <span className="text-hairline-strong" aria-hidden="true">·</span>
                  <span className="text-ok font-medium">
                    {entry.totalSuccess} {t('berhasil', 'ok')}
                  </span>
                  <span className="text-hairline-strong" aria-hidden="true">·</span>
                  <span className={entry.totalFailed > 0 ? 'text-danger font-medium' : 'text-ink-muted'}>
                    {entry.totalFailed} {t('gagal', 'failed')}
                  </span>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDetailEntry(entry)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-hairline rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-subtle cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {t('Detail', 'Details')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRestoreEntry(entry)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-accent bg-accent-soft rounded-lg hover:bg-orange-100 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t('Pulihkan', 'Restore')}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-hairline bg-canvas/70 text-xs font-medium text-ink-secondary">
                  <th className="py-2.5 pl-5 pr-3 whitespace-nowrap">{t('Tanggal & Waktu', 'Date & Time')}</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">{t('Operasi', 'Operation')}</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">{t('Diproses', 'Processed')}</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">{t('Berhasil / Gagal', 'Success / Failed')}</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">{t('Status', 'Status')}</th>
                  <th className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">{t('Aksi', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline text-sm">
                {filtered.map((entry) => (
                  <tr key={entry.id} className="hover:bg-canvas/60">
                    <td className="py-3 pl-5 pr-3 whitespace-nowrap text-xs font-mono text-ink-secondary tabular-nums">
                      {formatDateTime(entry.timestamp)}
                    </td>
                    <td className="py-3 px-3 text-ink font-medium">
                      {getOperationLabel(entry.operationType, lang)}
                    </td>
                    <td className="py-3 px-3 tabular-nums text-ink-secondary">
                      {entry.totalProcessed} {t('file', entry.totalProcessed === 1 ? 'file' : 'files')}
                    </td>
                    <td className="py-3 px-3 tabular-nums text-xs">
                      <span className="text-ok font-medium">
                        {entry.totalSuccess} {t('berhasil', 'ok')}
                      </span>
                      <span className="mx-1.5 text-hairline-strong" aria-hidden="true">·</span>
                      <span className={entry.totalFailed > 0 ? 'text-danger font-medium' : 'text-ink-muted'}>
                        {entry.totalFailed} {t('gagal', 'failed')}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-xs font-medium">
                      <span
                        className={
                          entry.status === 'Completed'
                            ? 'text-ok'
                            : entry.status === 'Partial'
                              ? 'text-warn'
                              : entry.status === 'Undone'
                                ? 'text-ink-muted'
                                : 'text-danger'
                        }
                      >
                        {statusLabel(entry.status)}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailEntry(entry)}
                          aria-label={`${t('Lihat detail untuk', 'View details for')} ${getOperationLabel(entry.operationType, lang)}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-md cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {t('Detail', 'Details')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRestoreEntry(entry)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent-soft rounded-md cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {t('Pulihkan', 'Restore')}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {detailEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hist-detail-title"
          onClick={() => setDetailEntry(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-[2px] animate-modal-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-surface border border-hairline rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden animate-modal-panel"
          >
            <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
              <div>
                <h3 id="hist-detail-title" className="text-base font-semibold text-ink">
                  {getOperationLabel(detailEntry.operationType, lang)}
                </h3>
                <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
                  {formatDateTime(detailEntry.timestamp)} · {detailEntry.totalProcessed} {t('file', 'files')} · {statusLabel(detailEntry.status)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailEntry(null)}
                aria-label={t('Tutup detail riwayat', 'Close history details')}
                className="p-2 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead className="sticky top-0 bg-canvas border-b border-hairline text-xs font-medium text-ink-secondary">
                  <tr>
                    <th className="py-2.5 pl-5 pr-3">{t('Nama Asli', 'Original Name')}</th>
                    <th className="py-2.5 px-3">{t('Hasil Rename', 'Rename Result')}</th>
                    <th className="py-2.5 px-3">{t('Ekstensi', 'Ext')}</th>
                    <th className="py-2.5 pl-3 pr-5">{t('Hasil', 'Result')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {detailEntry.items.map((item, idx) => (
                    <tr key={`${item.fileId}-${idx}`} className="hover:bg-canvas/50">
                      <td className="py-2.5 pl-5 pr-3 font-mono text-xs text-ink-secondary break-all">
                        {item.originalName}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-ink break-all">
                        {item.newName}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-ink-muted whitespace-nowrap">
                        {item.originalExt || '—'}
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            item.result === 'success'
                              ? 'text-ok'
                              : item.result === 'failed'
                                ? 'text-danger'
                                : 'text-ink-muted'
                          }
                        >
                          {resultLabel(item.result)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-3.5 border-t border-hairline flex justify-end gap-2 bg-surface">
              <button
                type="button"
                onClick={() => {
                  onRestoreEntry(detailEntry);
                  setDetailEntry(null);
                }}
                className="px-4 py-2 text-xs font-medium bg-accent text-white rounded-lg hover:bg-accent-hover cursor-pointer"
              >
                {t('Pulihkan Nama Sebelumnya', 'Restore Previous File Names')}
              </button>
              <button
                type="button"
                onClick={() => setDetailEntry(null)}
                className="px-4 py-2 text-xs font-medium border border-hairline rounded-lg hover:bg-surface-subtle cursor-pointer"
              >
                {t('Tutup', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
