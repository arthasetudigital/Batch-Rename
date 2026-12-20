import React, { useRef, useState } from 'react';
import { Upload, Plus, AlertTriangle, FileUp, Trash2 } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

interface FileDropZoneProps {
  fileCount: number;
  selectedCount: number;
  onAddFiles: (files: File[], rejectedFoldersCount: number) => void;
  onClearAll: () => void;
  onRemoveSelected: () => void;
  compact?: boolean;
}

export const FileDropZone: React.FC<FileDropZoneProps> = ({
  fileCount,
  selectedCount,
  onAddFiles,
  onClearAll,
  onRemoveSelected,
  compact = false,
}) => {
  const { t } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = 'rename-file-upload-input';
  const [isDragging, setIsDragging] = useState(false);
  const [rejectedNotice, setRejectedNotice] = useState<string | null>(null);

  const handleFileInputClick = (e: React.MouseEvent<HTMLInputElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.value = '';
    } catch {
      // Ignore browsers that block resetting value programmatically
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const list = e.target.files;
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    setRejectedNotice(null);
    onAddFiles(files, 0);
    try {
      e.target.value = '';
    } catch {
      // Ignore browsers that block resetting value programmatically
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    setRejectedNotice(null);
  };

  return (
    <section aria-label={t('Area unggah file', 'File upload area')} className="w-full">
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        multiple
        onClick={handleFileInputClick}
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label={t('Pilih file untuk diubah namanya', 'Choose files to rename')}
        tabIndex={-1}
      />

      {compact && fileCount > 0 ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-surface border rounded-xl shadow-[0_1px_2px_rgba(23,28,38,0.03)] transition-all duration-200 ${
            isDragging ? 'border-accent bg-accent-soft/50 scale-[1.005]' : 'border-hairline'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="text-sm font-semibold text-ink tabular-nums whitespace-nowrap">
              {fileCount} {t('file dimuat', fileCount === 1 ? 'file loaded' : 'files loaded')}
            </div>
            <span className="text-hairline-strong" aria-hidden="true">
              ·
            </span>
            <div className="text-sm text-ink-secondary tabular-nums whitespace-nowrap">
              {selectedCount} {t('dipilih', 'selected')}
            </div>
            {isDragging && (
              <span className="text-sm font-medium text-accent whitespace-nowrap">
                {t('Lepaskan file untuk menambahkan', 'Drop files to add them')}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
            <label
              htmlFor={inputId}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs sm:text-sm font-medium text-accent bg-accent-soft border border-orange-200/80 hover:bg-orange-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer select-none"
            >
              <Plus className="w-4 h-4" />
              {t('Tambah File', 'Add More Files')}
            </label>
            <button
              type="button"
              onClick={onRemoveSelected}
              disabled={selectedCount === 0}
              data-testid="remove-selected-button"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs sm:text-sm font-medium text-ink-secondary border border-hairline bg-surface hover:text-danger hover:border-red-200 hover:bg-danger-soft rounded-lg disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              {t(
                `Hapus Terpilih${selectedCount > 0 ? ` (${selectedCount})` : ''}`,
                `Remove Selected${selectedCount > 0 ? ` (${selectedCount})` : ''}`
              )}
            </button>
            <button
              type="button"
              onClick={onClearAll}
              data-testid="clear-all-button"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 text-xs sm:text-sm font-medium text-danger bg-danger-soft border border-red-200 hover:bg-red-100 hover:border-red-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              {t('Hapus Semua', 'Clear All')}
            </button>
          </div>

          {rejectedNotice && (
            <div
              role="alert"
              className="w-full flex items-center gap-2 text-xs text-warn bg-warn-soft border border-amber-200 rounded-md px-3 py-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{rejectedNotice}</span>
            </div>
          )}
        </div>
      ) : (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`w-full rounded-2xl border border-dashed px-6 py-10 md:py-12 text-center shadow-[0_1px_3px_rgba(23,28,38,0.03)] transition-all duration-200 ${
            isDragging
              ? 'border-accent bg-accent-soft/60 scale-[1.005]'
              : 'border-hairline-strong bg-surface hover:border-slate-400'
          }`}
        >
          <div
            className={`mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent transition-transform duration-200 ${
              isDragging ? 'scale-110' : 'animate-icon-float'
            }`}
          >
            {isDragging ? <FileUp className="h-6 w-6" /> : <Upload className="h-6 w-6" />}
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-ink">
            {t('Unggah file untuk diubah namanya', 'Upload files to rename')}
          </h1>
          <p className="mt-2 mx-auto max-w-lg text-sm leading-relaxed text-ink-secondary">
            {t(
              'Seret dan lepas satu atau ribuan file sekaligus di sini, atau pilih langsung dari perangkat Anda. Ekstensi dan isi asli file tetap aman.',
              'Drag and drop one or thousands of individual files here, or browse to select multiple files at once. Extensions and file contents are preserved automatically.'
            )}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <label
              htmlFor={inputId}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-accent-hover hover:shadow whitespace-nowrap shrink-0 cursor-pointer select-none"
            >
              <Upload className="h-4 w-4" />
              {t('Pilih File', 'Browse Files')}
            </label>
            <label
              htmlFor={inputId}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  inputRef.current?.click();
                }
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-hairline bg-surface px-5 py-2.5 text-sm font-medium text-ink hover:bg-surface-subtle hover:border-hairline-strong whitespace-nowrap shrink-0 cursor-pointer select-none"
            >
              {t('Pilih Banyak File', 'Select Multiple Files')}
            </label>
          </div>

          <p className="mt-6 text-xs text-ink-muted">
            {t(
              'Mendukung PDF, JPG, PNG, DOCX, XLSX, PPTX, TXT, CSV, ZIP, MP3, MP4, PSD, AI, SVG, JSON, XML, dan semua format file lainnya.',
              'Supports PDF, JPG, PNG, DOCX, XLSX, PPTX, TXT, CSV, ZIP, MP3, MP4, PSD, AI, SVG, JSON, XML, and all other individual file formats.'
            )}
          </p>
          <p className="mt-1.5 text-xs text-ink-muted">
            {t(
              'Diproses langsung di browser · Isi file asli tidak pernah diubah · Output ZIP datar',
              'Processed locally in your browser · Original contents never modified · Flat ZIP output'
            )}
          </p>

          {rejectedNotice && (
            <div
              role="alert"
              className="mt-6 mx-auto max-w-md flex items-center justify-center gap-2 text-xs text-warn bg-warn-soft border border-amber-200 rounded-md px-3 py-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{rejectedNotice}</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
