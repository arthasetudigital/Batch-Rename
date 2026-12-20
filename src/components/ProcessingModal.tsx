import React, { useEffect } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileJson,
  Undo2,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  XCircle,
  MinusCircle,
  X,
  Loader2,
  PackageCheck,
  FolderOutput,
} from 'lucide-react';
import { buildReportCsv, buildReportJson, triggerTextDownload } from '../utils/exportHelpers';
import { getOperationLabel, getReasonLabel } from '../utils/i18n';
import { splitFileName } from '../utils/fileHelpers';
import { sanitizeZipFileName } from '../utils/nameDiff';
import { NameDiffView } from './NameDiffView';
import { useLanguage } from '../contexts/LanguageContext';
import type { ProcessingReport } from '../utils/types';

export interface ProcessingState {
  active: boolean;
  phase: string;
  completed: number;
  total: number;
  success: number;
  failed: number;
  skipped: number;
  percent: number;
  currentFile: string;
}

interface ProcessingModalProps {
  processing: ProcessingState;
  report: ProcessingReport | null;
  hasZipBlob: boolean;
  zipFileName: string;
  onZipFileNameChange: (nextName: string) => void;
  canSaveToFolder: boolean;
  folderPickerSupported: boolean;
  savingToFolder: boolean;
  onSaveToFolder: () => void;
  onCancelProcessing: () => void;
  onDownloadZip: () => void;
  onDownloadSingleItem?: (fileId: string) => void;
  onUndoLast: () => void;
  onCloseReport: () => void;
}

export const ProcessingModal: React.FC<ProcessingModalProps> = ({
  processing,
  report,
  hasZipBlob,
  zipFileName,
  onZipFileNameChange,
  canSaveToFolder,
  folderPickerSupported,
  savingToFolder,
  onSaveToFolder,
  onCancelProcessing,
  onDownloadZip,
  onDownloadSingleItem,
  onUndoLast,
  onCloseReport,
}) => {
  const { lang, t } = useLanguage();

  useEffect(() => {
    if (!report || processing.active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseReport();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [report, processing.active, onCloseReport]);

  if (!processing.active && !report) return null;

  if (processing.active) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="proc-title"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-[2px] animate-modal-backdrop"
      >
        <div className="bg-surface border border-hairline rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-5 animate-modal-panel">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 id="proc-title" className="text-base font-semibold text-ink">
                {processing.phase}
              </h2>
              <p className="text-xs text-ink-secondary mt-0.5 truncate font-mono">
                {processing.currentFile || t('Menyiapkan daftar file…', 'Preparing file queue…')}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs text-ink-secondary tabular-nums font-medium">
              <span>
                {processing.completed} / {processing.total} {t('file', 'files')}
              </span>
              <span className="text-ink">{processing.percent}%</span>
            </div>
            <div className="w-full h-2 bg-surface-subtle rounded-full overflow-hidden">
              <div
                className="h-full rounded-full progress-bar-animated transition-[width] duration-200 ease-out"
                style={{ width: `${Math.max(4, processing.percent)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-center tabular-nums">
            <div className="rounded-lg bg-ok-soft/70 px-2 py-2">
              <div className="text-[11px] text-ink-secondary">{t('Berhasil', 'Success')}</div>
              <div className="text-sm font-semibold text-ok">{processing.success}</div>
            </div>
            <div className="rounded-lg bg-danger-soft/70 px-2 py-2">
              <div className="text-[11px] text-ink-secondary">{t('Gagal', 'Failed')}</div>
              <div className="text-sm font-semibold text-danger">{processing.failed}</div>
            </div>
            <div className="rounded-lg bg-surface-subtle px-2 py-2">
              <div className="text-[11px] text-ink-secondary">{t('Dilewati', 'Skipped')}</div>
              <div className="text-sm font-semibold text-ink-secondary">{processing.skipped}</div>
            </div>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="button"
              onClick={onCancelProcessing}
              className="px-4 py-2 text-xs font-medium text-danger border border-red-200 bg-danger-soft rounded-lg hover:bg-red-100 cursor-pointer"
            >
              {t('Batalkan Proses', 'Cancel Processing')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!report) return null;

  const handleExportCsv = () => {
    const csv = buildReportCsv(report);
    triggerTextDownload(csv, `rename-report-${report.id}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleExportJson = () => {
    const json = buildReportJson(report);
    triggerTextDownload(json, `rename-report-${report.id}.json`, 'application/json;charset=utf-8;');
  };

  const opLabel = getOperationLabel(report.operationType, lang);
  const issueCount = report.totalFailed + report.totalSkipped;
  const durationLabel =
    report.durationMs >= 1000
      ? `${(report.durationMs / 1000).toFixed(2)}s`
      : `${report.durationMs} ms`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-title"
      onClick={onCloseReport}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-ink/40 backdrop-blur-[2px] animate-modal-backdrop"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-hairline rounded-2xl shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden animate-modal-panel"
      >
        {/* Clean Header — title + subtitle on left, close X on right */}
        <div className="px-5 sm:px-6 py-4 border-b border-hairline flex items-start justify-between gap-4 bg-surface">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-ok-soft text-ok flex items-center justify-center shrink-0">
              <PackageCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="report-title" className="text-base font-semibold text-ink">
                {t('Tinjau Hasil Rename', 'Review Rename Results')}
              </h2>
              <p className="text-xs text-ink-secondary mt-0.5 tabular-nums">
                {opLabel} · {durationLabel} ·{' '}
                {hasZipBlob
                  ? t(
                      'Periksa daftar di bawah sebelum mengunduh ZIP',
                      'Check the list below before downloading your ZIP'
                    )
                  : t('Perubahan berhasil diterapkan', 'Changes applied cleanly')}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-report-button"
            onClick={onCloseReport}
            aria-label={t('Tutup laporan', 'Close report')}
            title={t('Tutup', 'Close')}
            className="p-2 -mr-1 -mt-1 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-lg cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Balanced Summary Cards */}
        <div className="px-5 sm:px-6 py-3.5 border-b border-hairline bg-canvas/50">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
            <div className="rounded-xl bg-surface border border-hairline px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-ink-muted">
                {t('Total Dipilih', 'Selected')}
              </div>
              <div className="text-lg font-semibold text-ink mt-0.5">{report.totalSelected}</div>
            </div>
            <div className="rounded-xl bg-surface border border-hairline px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-ink-muted">
                {t('Siap / Berhasil', 'Renamed')}
              </div>
              <div
                className={`text-lg font-semibold mt-0.5 ${
                  report.totalSuccess > 0 ? 'text-ok' : 'text-ink-muted'
                }`}
              >
                {report.totalSuccess}
              </div>
            </div>
            <div className="rounded-xl bg-surface border border-hairline px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-ink-muted">
                {t('Tidak Berubah', 'Unchanged')}
              </div>
              <div className="text-lg font-semibold text-ink-secondary mt-0.5">
                {report.totalUnchanged}
              </div>
            </div>
            <div className="rounded-xl bg-surface border border-hairline px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-ink-muted">
                {issueCount > 0 ? t('Gagal / Dilewati', 'Failed / Skipped') : t('Durasi', 'Duration')}
              </div>
              <div
                className={`text-lg font-semibold mt-0.5 ${
                  issueCount > 0 ? 'text-danger' : 'text-ink'
                }`}
              >
                {issueCount > 0 ? issueCount : durationLabel}
              </div>
            </div>
          </div>
        </div>

        {/* Clean Preview List (View Before Download) */}
        <div className="flex-1 overflow-auto">
          {/* Mobile stacked list — prevents awkward mid-word wrapping */}
          <div className="sm:hidden divide-y divide-hairline">
            {report.items.map((item, idx) => (
              <div key={`m-${item.fileId}-${idx}`} className="px-4 py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-ink-muted tabular-nums font-medium">#{idx + 1}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.result === 'success' && (
                      <span className="inline-flex items-center gap-1 font-medium text-ok">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t('Berhasil', 'OK')}
                      </span>
                    )}
                    {item.result === 'failed' && (
                      <span className="inline-flex items-center gap-1 font-medium text-danger">
                        <XCircle className="w-3.5 h-3.5" />
                        {t('Gagal', 'Failed')}
                      </span>
                    )}
                    {item.result === 'skipped' && (
                      <span className="inline-flex items-center gap-1 font-medium text-warn">
                        <MinusCircle className="w-3.5 h-3.5" />
                        {t('Dilewati', 'Skipped')}
                      </span>
                    )}
                    {item.result === 'unchanged' && (
                      <span className="inline-flex items-center gap-1 font-medium text-ink-muted">
                        <MinusCircle className="w-3.5 h-3.5" />
                        {t('Tetap', 'Same')}
                      </span>
                    )}
                    {onDownloadSingleItem && item.result === 'success' && (
                      <button
                        type="button"
                        onClick={() => onDownloadSingleItem(item.fileId)}
                        aria-label={`${t('Unduh', 'Download')} ${item.newName}`}
                        title={`${t('Unduh', 'Download')} ${item.newName}`}
                        className="p-1 text-accent hover:bg-accent-soft rounded-md cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-xs font-mono text-ink-secondary truncate" title={item.originalName}>
                  {item.originalName}
                </div>
                <div className="flex items-center gap-1.5 text-xs font-mono text-ink font-medium min-w-0">
                  <ArrowRight className="w-3.5 h-3.5 text-accent shrink-0" />
                  {item.result === 'success' && item.originalName !== item.newName ? (
                    <span className="truncate" title={item.newName}>
                      <NameDiffView
                        oldBase={splitFileName(item.originalName).base}
                        newBase={splitFileName(item.newName).base}
                        oldExt={splitFileName(item.originalName).ext}
                        newExt={splitFileName(item.newName).ext}
                        className="text-xs"
                      />
                    </span>
                  ) : (
                    <span className="truncate" title={item.newName}>{item.newName}</span>
                  )}
                </div>
                {item.message && (
                  <div className="text-[11px] text-ink-muted">
                    {getReasonLabel(item.message, lang)}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Desktop / tablet table */}
          <table className="hidden sm:table w-full text-left border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-canvas border-b border-hairline text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="py-2.5 pl-6 pr-2 w-10">#</th>
                <th className="py-2.5 px-2 whitespace-nowrap">{t('Nama Asli', 'Original Name')}</th>
                <th className="py-2.5 px-1 w-6 text-center" aria-hidden="true" />
                <th className="py-2.5 px-2 whitespace-nowrap">{t('Hasil Rename', 'Rename Result')}</th>
                <th className="py-2.5 px-3 text-right whitespace-nowrap">
                  {t('Status', 'Status')}
                </th>
                {onDownloadSingleItem && <th className="py-2.5 pl-1 pr-6 w-10" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {report.items.map((item, idx) => (
                <tr
                  key={`${item.fileId}-${idx}`}
                  className="hover:bg-canvas/60 transition-colors"
                >
                  <td className="py-2.5 pl-6 pr-2 text-xs text-ink-muted tabular-nums align-top">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-2 font-mono text-xs text-ink-secondary break-words align-top">
                    {item.originalName}
                  </td>
                  <td className="py-2.5 px-1 text-center text-ink-muted align-top">
                    <ArrowRight className="w-3.5 h-3.5 inline" />
                  </td>
                  <td className="py-2.5 px-2 font-mono text-xs text-ink font-medium break-words align-top">
                    {item.result === 'success' && item.originalName !== item.newName ? (
                      <NameDiffView
                        oldBase={splitFileName(item.originalName).base}
                        newBase={splitFileName(item.newName).base}
                        oldExt={splitFileName(item.originalName).ext}
                        newExt={splitFileName(item.newName).ext}
                        className="text-xs"
                      />
                    ) : (
                      <div>{item.newName}</div>
                    )}
                    {item.message && (
                      <div className="font-sans text-[11px] font-normal text-ink-muted mt-0.5">
                        {getReasonLabel(item.message, lang)}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap text-xs font-medium align-top">
                    {item.result === 'success' && (
                      <span className="inline-flex items-center gap-1 text-ok">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t('Berhasil', 'OK')}
                      </span>
                    )}
                    {item.result === 'failed' && (
                      <span className="inline-flex items-center gap-1 text-danger">
                        <XCircle className="w-3.5 h-3.5" />
                        {t('Gagal', 'Failed')}
                      </span>
                    )}
                    {item.result === 'skipped' && (
                      <span className="inline-flex items-center gap-1 text-warn">
                        <MinusCircle className="w-3.5 h-3.5" />
                        {t('Dilewati', 'Skipped')}
                      </span>
                    )}
                    {item.result === 'unchanged' && (
                      <span className="inline-flex items-center gap-1 text-ink-muted">
                        <MinusCircle className="w-3.5 h-3.5" />
                        {t('Tetap', 'Same')}
                      </span>
                    )}
                  </td>
                  {onDownloadSingleItem && (
                    <td className="py-2 pl-1 pr-6 text-right align-top">
                      {item.result === 'success' && (
                        <button
                          type="button"
                          onClick={() => onDownloadSingleItem(item.fileId)}
                          aria-label={`${t('Unduh', 'Download')} ${item.newName}`}
                          title={`${t('Unduh', 'Download')} ${item.newName}`}
                          className="p-1 text-accent hover:bg-accent-soft rounded-md cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Custom ZIP filename bar */}
        {hasZipBlob && (
          <div className="px-5 sm:px-6 py-2.5 border-t border-hairline bg-canvas/60 flex flex-col sm:flex-row sm:items-center gap-2 text-xs">
            <label
              htmlFor="modal-zip-name"
              className="font-medium text-ink-secondary whitespace-nowrap shrink-0"
            >
              {t('Nama file ZIP:', 'ZIP file name:')}
            </label>
            <div className="flex items-center flex-1 min-w-0 rounded-lg border border-hairline bg-surface overflow-hidden focus-within:border-accent">
              <input
                id="modal-zip-name"
                data-testid="modal-zip-name-input"
                type="text"
                value={zipFileName}
                onChange={(e) => onZipFileNameChange(e.target.value)}
                placeholder={sanitizeZipFileName('')}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono text-ink bg-surface focus:outline-none"
              />
              <span className="px-2 py-1.5 text-[11px] font-mono text-ink-muted bg-surface-subtle border-l border-hairline shrink-0">
                .zip
              </span>
            </div>
            {(() => {
              const sanitized = sanitizeZipFileName(zipFileName);
              const trimmed = zipFileName.trim();
              const rawNormalized = trimmed
                ? trimmed.toLowerCase().endsWith('.zip')
                  ? trimmed
                  : `${trimmed}.zip`
                : '';
              if (!trimmed || sanitized === rawNormalized) return null;
              return (
                <span className="text-[11px] text-ink-muted font-mono truncate max-w-[14rem] hidden md:inline">
                  → {sanitized}
                </span>
              );
            })()}
          </div>
        )}

        {/* Clean Two-Side Footer — Secondary utilities on left, Back + Save to Folder + Download ZIP on right */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-hairline flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 bg-surface">
          <div className="flex items-center justify-center sm:justify-start gap-1.5">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-ink-secondary border border-hairline rounded-lg hover:bg-surface-subtle hover:text-ink cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-ink-secondary border border-hairline rounded-lg hover:bg-surface-subtle hover:text-ink cursor-pointer whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5" />
              JSON
            </button>
            <button
              type="button"
              disabled={report.totalSuccess === 0}
              onClick={() => {
                onUndoLast();
                onCloseReport();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-danger hover:bg-danger-soft rounded-lg disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <Undo2 className="w-3.5 h-3.5" />
              {t('Urungkan', 'Undo')}
            </button>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto sm:justify-end">
            <button
              type="button"
              onClick={onCloseReport}
              className="inline-flex items-center justify-center gap-1.5 flex-1 sm:flex-none px-3.5 py-2 text-xs font-medium text-ink border border-hairline bg-surface rounded-lg hover:bg-surface-subtle cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t('Kembali', 'Back')}
            </button>
            {canSaveToFolder && (
              <button
                type="button"
                data-testid="modal-save-to-folder"
                onClick={onSaveToFolder}
                disabled={!folderPickerSupported || savingToFolder}
                title={
                  folderPickerSupported
                    ? t(
                        'Pilih folder di komputer untuk menyimpan langsung salinan file dengan nama baru',
                        'Choose a local folder to save renamed files directly'
                      )
                    : t(
                        'Browser ini tidak mendukung simpan langsung ke folder. Gunakan unduh ZIP.',
                        'This browser does not support direct folder access. Use Download ZIP instead.'
                      )
                }
                className="inline-flex items-center justify-center gap-1.5 flex-1 sm:flex-none px-3.5 py-2 text-xs font-semibold text-accent bg-accent-soft border border-orange-200 rounded-lg hover:bg-orange-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                {savingToFolder ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <FolderOutput className="w-3.5 h-3.5 shrink-0" />
                )}
                {savingToFolder
                  ? t('Menyimpan…', 'Saving…')
                  : t('Simpan ke Folder', 'Save to Folder')}
              </button>
            )}
            {hasZipBlob && (
              <button
                type="button"
                data-testid="modal-download-zip"
                onClick={onDownloadZip}
                className="inline-flex items-center justify-center gap-2 flex-[1.6] sm:flex-none px-4 py-2 text-xs font-semibold bg-accent text-white rounded-lg shadow-sm hover:bg-accent-hover hover:shadow cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                {t(
                  `Unduh ZIP (${report.totalSuccess})`,
                  `Download ZIP (${report.totalSuccess})`
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
