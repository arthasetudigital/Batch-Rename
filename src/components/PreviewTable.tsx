import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  MinusCircle,
  Lock,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  GripVertical,
  LayoutGrid,
  List as ListIcon,
  Pencil,
  Download,
  X,
  SlidersHorizontal,
  Wand2,
  GitCompareArrows,
  ArrowLeftRight,
} from 'lucide-react';
import {
  formatDate,
  formatFileSize,
  getFriendlyFileType,
  getNormalizedExtension,
  resolveFileTypeLabel,
  stripDuplicateExtension,
} from '../utils/fileHelpers';
import { computeRangeSelectionIds } from '../utils/nameDiff';
import { FileThumbnail, FormatIcon } from './FileThumbnail';
import { NameDiffView } from './NameDiffView';
import { useLanguage } from '../contexts/LanguageContext';
import { getReasonLabel, type Language } from '../utils/i18n';
import type { PreviewViewMode } from '../utils/storage';
import type { PreviewRow, PreviewStatus, SortField } from '../utils/types';

export const INTERNAL_DRAG_TYPE = 'application/x-rename-file-id';

interface PreviewTableProps {
  rows: PreviewRow[];
  viewMode: PreviewViewMode;
  onViewModeChange: (mode: PreviewViewMode) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  extensionFilter: string;
  onExtensionFilterChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  sortField: SortField;
  onSortChange: (value: SortField) => void;
  onToggleSelect: (fileId: string, shiftKey?: boolean) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onInvertSelection?: (ids: string[]) => void;
  onRangeSelect?: (ids: string[], selected: boolean) => void;
  onSelectByExtension: (ext: string) => void;
  onManualOverride: (fileId: string, overrideName: string | undefined) => void;
  onInlineRename: (fileId: string, nextFullName: string) => { ok: boolean; error?: string };
  onRemoveFile: (fileId: string) => void;
  onDownloadFile?: (fileId: string) => void;
  onMoveCustomOrder: (fileId: string, direction: 'up' | 'down') => void;
  onReorderFiles: (draggedId: string, targetId: string) => void;
  minSizeKB: string;
  maxSizeKB: string;
  dateFrom: string;
  dateTo: string;
  conflictCount?: number;
  onAutoFixConflicts?: () => void;
  highlightDiff?: boolean;
  onHighlightDiffChange?: (enabled: boolean) => void;
  onVisibleIdsChange?: (ids: string[]) => void;
}

const STATUS_META: Record<
  PreviewStatus,
  { labelId: string; labelEn: string; colorClass: string; Icon: React.FC<{ className?: string }> }
> = {
  ready: { labelId: 'Siap', labelEn: 'Ready', colorClass: 'text-ok', Icon: CheckCircle2 },
  duplicate: { labelId: 'Duplikat', labelEn: 'Duplicate', colorClass: 'text-warn', Icon: AlertTriangle },
  conflict: { labelId: 'Konflik', labelEn: 'Conflict', colorClass: 'text-warn', Icon: AlertTriangle },
  invalid: { labelId: 'Tidak Valid', labelEn: 'Invalid Name', colorClass: 'text-danger', Icon: XCircle },
  empty: { labelId: 'Kosong', labelEn: 'Empty Name', colorClass: 'text-danger', Icon: XCircle },
  unchanged: { labelId: 'Tetap', labelEn: 'Unchanged', colorClass: 'text-ink-muted', Icon: MinusCircle },
  'permission-denied': { labelId: 'Izin Ditolak', labelEn: 'Permission Denied', colorClass: 'text-danger', Icon: Lock },
  error: { labelId: 'Error', labelEn: 'Error', colorClass: 'text-danger', Icon: XCircle },
};

function getStatusLabel(status: PreviewStatus, lang: Language): string {
  const m = STATUS_META[status];
  return lang === 'id' ? m.labelId : m.labelEn;
}

const QUICK_EXT_FILTERS = ['pdf', 'jpg', 'png', 'docx', 'xlsx', 'mp4'];
const PAGE_SIZE_OPTIONS = [60, 120, 240];

function getDisplayedNewBase(row: PreviewRow): string {
  const hasManual = row.file.manualOverride !== undefined;
  const changed = row.newName !== row.oldName;
  if (!hasManual && !changed) {
    return '';
  }
  return row.newBase;
}

function getRowTypeLabel(row: PreviewRow): string {
  return row.file.type || resolveFileTypeLabel(row.file.originalName, row.file.mimeType);
}

interface InlineEditableFileNameProps {
  row: PreviewRow;
  variant: 'list' | 'grid';
  onInlineRename: (fileId: string, nextFullName: string) => { ok: boolean; error?: string };
  onEditingChange?: (editing: boolean) => void;
}

const InlineEditableFileName: React.FC<InlineEditableFileNameProps> = ({
  row,
  variant,
  onInlineRename,
  onEditingChange,
}) => {
  const { t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [draftBase, setDraftBase] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(false);
  const blurTimerRef = useRef<number | null>(null);

  const displayedName = row.oldName; // currentName (initially identical to originalName)
  const originalName = row.file.originalName;
  const extWithDot = row.oldExt;
  const isRenamedFromOriginal = displayedName !== originalName;

  useEffect(() => {
    return () => {
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const clearBlurTimer = () => {
    if (blurTimerRef.current !== null) {
      window.clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
  };

  const startEditing = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    clearBlurTimer();
    cancelRef.current = false;
    setDraftBase(row.oldBase);
    setError(null);
    setEditing(true);
    onEditingChange?.(true);
  };

  const closeEditing = () => {
    clearBlurTimer();
    setEditing(false);
    setError(null);
    onEditingChange?.(false);
  };

  const commitEdit = () => {
    if (cancelRef.current) {
      cancelRef.current = false;
      closeEditing();
      return;
    }
    const cleanedBase = stripDuplicateExtension(draftBase, extWithDot);
    if (cleanedBase.trim().length === 0) {
      setError(t('Nama file tidak boleh kosong.', 'File name cannot be empty.'));
      return;
    }
    const nextFullName = `${cleanedBase}${extWithDot}`;
    const res = onInlineRename(row.fileId, nextFullName);
    if (!res.ok) {
      setError(res.error || t('Nama file tidak valid.', 'Invalid file name.'));
      return;
    }
    cancelRef.current = true;
    closeEditing();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEdit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelRef.current = true;
      closeEditing();
    }
  };

  const handleBlur = () => {
    if (cancelRef.current) {
      cancelRef.current = false;
      closeEditing();
      return;
    }
    const cleanedBase = stripDuplicateExtension(draftBase, extWithDot);
    if (cleanedBase.trim().length === 0 || `${cleanedBase}${extWithDot}` === displayedName) {
      closeEditing();
      return;
    }
    const res = onInlineRename(row.fileId, `${cleanedBase}${extWithDot}`);
    if (res.ok) {
      closeEditing();
    } else {
      // Revert invalid blur cleanly so previous valid name is never lost
      setError(res.error || t('Nama file tidak valid.', 'Invalid file name.'));
      clearBlurTimer();
      blurTimerRef.current = window.setTimeout(() => {
        blurTimerRef.current = null;
        closeEditing();
      }, 1600);
    }
  };

  if (editing) {
    return (
      <div
        className="min-w-0 space-y-1"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          className={`flex items-center rounded-md border bg-surface overflow-hidden ${
            error ? 'border-red-400 ring-1 ring-red-200' : 'border-accent ring-1 ring-accent/30'
          }`}
        >
          <input
            ref={inputRef}
            data-testid="inline-rename-input"
            type="text"
            value={draftBase}
            onChange={(e) => {
              setDraftBase(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
            aria-label={t(`Ubah nama file untuk ${displayedName}`, `Edit filename for ${displayedName}`)}
            className="min-w-0 flex-1 px-2 py-1 text-xs font-mono text-ink bg-surface focus:outline-none"
          />
          {extWithDot && (
            <span
              data-testid="inline-rename-ext"
              className="px-1.5 py-1 text-[11px] font-mono text-ink-secondary bg-surface-subtle border-l border-hairline shrink-0 select-none"
            >
              {extWithDot}
            </span>
          )}
        </div>
        {error && (
          <div
            role="alert"
            data-testid="inline-rename-error"
            className="text-[11px] text-danger leading-tight"
          >
            {error}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <div
        role="button"
        tabIndex={0}
        data-testid="original-file-name"
        data-original-name={originalName}
        onClick={startEditing}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            startEditing(e);
          }
        }}
        title={
          isRenamedFromOriginal
            ? `${displayedName} (${t('Asli', 'Original')}: ${originalName}) — ${t('Klik untuk ubah', 'Click to edit')}`
            : `${displayedName} — ${t('Klik untuk ubah', 'Click to edit')}`
        }
        className={`group/name inline-flex items-start gap-1 max-w-full cursor-pointer rounded px-0.5 -mx-0.5 hover:bg-accent-soft/60 hover:text-accent focus:outline-none focus:ring-1 focus:ring-accent/40 transition-colors ${
          variant === 'grid' ? 'w-full' : ''
        }`}
      >
        <span
          className={
            variant === 'grid'
              ? 'text-xs font-mono font-medium text-ink group-hover/name:text-accent leading-snug line-clamp-2 break-words min-w-0 flex-1'
              : 'font-mono text-[13px] text-ink group-hover/name:text-accent truncate min-w-0'
          }
        >
          {displayedName}
        </span>
        <Pencil
          aria-hidden="true"
          className="w-3 h-3 shrink-0 mt-0.5 text-ink-muted opacity-0 group-hover/name:opacity-100 group-focus/name:opacity-100 transition-opacity"
        />
      </div>
      {isRenamedFromOriginal && (
        <div
          title={`${t('Asli', 'Original')}: ${originalName}`}
          className="text-[10px] font-mono text-ink-muted truncate mt-0.5"
        >
          {t('Asli', 'Original')}: {originalName}
        </div>
      )}
    </div>
  );
};

interface PreviewItemSharedProps {
  row: PreviewRow;
  isFirst: boolean;
  isLast: boolean;
  isDragged: boolean;
  isDragOver: boolean;
  highlightDiff: boolean;
  onCheckboxClick: (fileId: string, shiftKey: boolean, nextChecked: boolean) => void;
  onBaseNameChange: (row: PreviewRow, value: string) => void;
  onManualOverride: (fileId: string, overrideName: string | undefined) => void;
  onInlineRename: (fileId: string, nextFullName: string) => { ok: boolean; error?: string };
  onRemoveFile: (fileId: string) => void;
  onDownloadFile?: (fileId: string) => void;
  onMoveCustomOrder: (fileId: string, direction: 'up' | 'down') => void;
  onDragStart: (e: React.DragEvent, fileId: string) => void;
  onDragOver: (e: React.DragEvent, targetId: string) => void;
  onDrop: (e: React.DragEvent, targetId: string) => void;
  onDragEnd: () => void;
}

function arePreviewItemPropsEqual(
  prev: PreviewItemSharedProps,
  next: PreviewItemSharedProps
): boolean {
  if (prev.isFirst !== next.isFirst) return false;
  if (prev.isLast !== next.isLast) return false;
  if (prev.isDragged !== next.isDragged) return false;
  if (prev.isDragOver !== next.isDragOver) return false;
  if (prev.highlightDiff !== next.highlightDiff) return false;
  if (prev.onCheckboxClick !== next.onCheckboxClick) return false;
  if (prev.onBaseNameChange !== next.onBaseNameChange) return false;
  if (prev.onManualOverride !== next.onManualOverride) return false;
  if (prev.onInlineRename !== next.onInlineRename) return false;
  if (prev.onRemoveFile !== next.onRemoveFile) return false;
  if (prev.onDownloadFile !== next.onDownloadFile) return false;
  if (prev.onMoveCustomOrder !== next.onMoveCustomOrder) return false;
  if (prev.onDragStart !== next.onDragStart) return false;
  if (prev.onDragOver !== next.onDragOver) return false;
  if (prev.onDrop !== next.onDrop) return false;
  if (prev.onDragEnd !== next.onDragEnd) return false;

  const pr = prev.row;
  const nr = next.row;
  return (
    pr.fileId === nr.fileId &&
    pr.oldName === nr.oldName &&
    pr.oldBase === nr.oldBase &&
    pr.newName === nr.newName &&
    pr.newBase === nr.newBase &&
    pr.oldExt === nr.oldExt &&
    pr.newExt === nr.newExt &&
    pr.status === nr.status &&
    pr.reason === nr.reason &&
    pr.file.originalName === nr.file.originalName &&
    pr.file.currentName === nr.file.currentName &&
    pr.file.type === nr.file.type &&
    pr.file.size === nr.file.size &&
    pr.file.mimeType === nr.file.mimeType &&
    pr.file.lastModified === nr.file.lastModified &&
    pr.file.selected === nr.file.selected &&
    pr.file.manualOverride === nr.file.manualOverride &&
    pr.file.previewUrl === nr.file.previewUrl &&
    pr.file.file === nr.file.file
  );
}

const PreviewGridCard = React.memo<PreviewItemSharedProps>(
  ({
    row,
    isFirst,
    isLast,
    isDragged,
    isDragOver,
    highlightDiff,
    onCheckboxClick,
    onManualOverride,
    onInlineRename,
    onRemoveFile,
    onDownloadFile,
    onMoveCustomOrder,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
  }) => {
    const { lang, t } = useLanguage();
    const [isInlineEditing, setIsInlineEditing] = useState(false);
    const meta = STATUS_META[row.status];
    const statusLabel = getStatusLabel(row.status, lang);
    const localizedReason = getReasonLabel(row.reason, lang);
    const StatusIcon = meta.Icon;
    const hasManual = row.file.manualOverride !== undefined;
    const displayNewBase = getDisplayedNewBase(row);
    const hasAppliedRename =
      !displayNewBase && row.file.currentName !== row.file.originalName;
    const resultText = displayNewBase
      ? `${displayNewBase}${row.newExt || row.oldExt}`
      : hasAppliedRename
        ? row.oldName
        : '';
    const originalFileName = row.file.originalName;
    const fileTypeLabel = getRowTypeLabel(row);
    const friendlyType = getFriendlyFileType(originalFileName, row.file.mimeType);
    const formattedSize = formatFileSize(row.file.size);

    return (
      <div
        data-testid="preview-grid-card"
        draggable={!isInlineEditing}
        onDragStart={(e) => onDragStart(e, row.fileId)}
        onDragOver={(e) => onDragOver(e, row.fileId)}
        onDrop={(e) => onDrop(e, row.fileId)}
        onDragEnd={onDragEnd}
        className={`group rounded-xl border bg-surface overflow-hidden flex flex-col animate-card-in transition-all duration-200 ease-out hover:shadow-[0_8px_22px_-4px_rgba(23,28,38,0.09)] hover:-translate-y-0.5 ${
          isDragOver
            ? 'border-accent ring-2 ring-accent/30 scale-[1.01]'
            : row.status === 'duplicate' || row.status === 'conflict'
              ? 'border-amber-300 bg-warn-soft/30'
              : row.status === 'invalid' || row.status === 'empty'
                ? 'border-red-300 bg-danger-soft/30'
                : 'border-hairline hover:border-hairline-strong'
        } ${isDragged ? 'opacity-45 scale-[0.97]' : ''} ${
          !row.file.selected ? 'opacity-65' : ''
        }`}
      >
        {/* Thumbnail Preview */}
        <div className="relative">
          <FileThumbnail
            file={row.file.file}
            previewUrl={row.file.previewUrl}
            fileName={originalFileName}
            mimeType={row.file.mimeType}
            variant="grid"
          />
          <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none">
            <label
              className="pointer-events-auto inline-flex items-center justify-center w-7 h-7 rounded-lg bg-surface/92 backdrop-blur-[2px] border border-hairline shadow-xs cursor-pointer"
              title={t('Klik (atau Shift+Klik untuk rentang)', 'Click (or Shift+Click for range)')}
            >
              <input
                type="checkbox"
                checked={row.file.selected}
                onChange={() => {
                  // Handled in onClick so we can inspect shiftKey reliably
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onCheckboxClick(row.fileId, e.shiftKey, !row.file.selected);
                }}
                aria-label={`${t('Pilih', 'Select')} ${row.oldName}`}
                className="h-4 w-4 rounded accent-accent cursor-pointer"
              />
            </label>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemoveFile(row.fileId);
              }}
              aria-label={`${t('Hapus', 'Remove')} ${row.oldName}`}
              title={`${t('Hapus', 'Remove')} ${row.oldName}`}
              className="pointer-events-auto inline-flex items-center justify-center w-7 h-7 rounded-lg bg-surface/92 backdrop-blur-[2px] border border-hairline shadow-xs text-ink-secondary hover:text-danger hover:bg-danger-soft hover:border-red-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Card Body */}
        <div className="p-2.5 sm:p-3 flex-1 flex flex-col gap-2 min-w-0">
          <div className="min-w-0">
            <div className="min-h-[2rem]">
              <InlineEditableFileName
                row={row}
                variant="grid"
                onInlineRename={onInlineRename}
                onEditingChange={setIsInlineEditing}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-ink-secondary tabular-nums min-w-0">
              <span
                data-testid="file-type"
                title={friendlyType}
                className="inline-flex items-center gap-1 min-w-0 truncate"
              >
                <FormatIcon
                  fileName={originalFileName}
                  mimeType={row.file.mimeType}
                  className="w-3.5 h-3.5 shrink-0 text-ink-muted"
                />
                <span className="truncate font-medium">{fileTypeLabel}</span>
              </span>
              <span
                data-testid="file-size"
                className="whitespace-nowrap shrink-0 text-ink"
              >
                {formattedSize}
              </span>
            </div>
          </div>

          {/* Hasil Rename (read-only view of rename result) */}
          <div className="space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                {t('Hasil Rename', 'Rename Result')}
              </span>
              {hasManual && (
                <span className="text-[10px] font-medium text-accent">
                  {t('Manual', 'Manual')}
                </span>
              )}
            </div>
            <div
              data-testid="grid-rename-result-view"
              title={resultText || t('Belum ada perubahan', 'No changes yet')}
              className={`px-2 py-1.5 rounded-md border font-mono text-[11px] truncate select-none ${
                row.status === 'invalid' || row.status === 'empty'
                  ? 'border-red-300 bg-danger-soft/40 text-danger'
                  : row.status === 'duplicate' || row.status === 'conflict'
                    ? 'border-amber-300 bg-warn-soft/40 text-warn'
                    : displayNewBase
                      ? highlightDiff && row.newName !== row.oldName
                        ? 'border-emerald-200/90 bg-surface text-ink'
                        : 'border-accent/45 bg-accent-soft/45 text-accent font-semibold'
                      : hasAppliedRename
                        ? 'border-emerald-200 bg-ok-soft/60 text-ok font-semibold'
                        : 'border-hairline bg-canvas text-ink-muted'
              }`}
            >
              {displayNewBase && highlightDiff && row.newName !== row.oldName ? (
                <NameDiffView
                  oldBase={row.oldBase}
                  newBase={row.newBase}
                  oldExt={row.oldExt}
                  newExt={row.newExt}
                  className="text-[11px]"
                />
              ) : (
                resultText || t('Belum ada perubahan', 'No changes yet')
              )}
            </div>
            {localizedReason && row.status !== 'unchanged' && (
              <div className="text-[10px] text-ink-muted truncate" title={localizedReason}>
                {localizedReason}
              </div>
            )}
          </div>

          <div className="mt-auto pt-2 border-t border-hairline flex items-center justify-between gap-1.5">
            {row.status !== 'unchanged' ? (
              <span
                title={localizedReason}
                className={`inline-flex items-center gap-1 text-[11px] font-medium truncate ${meta.colorClass}`}
              >
                <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{statusLabel}</span>
              </span>
            ) : (
              <span className="flex-1" aria-hidden="true" />
            )}

            <div className="inline-flex items-center gap-0.5 shrink-0">
              {onDownloadFile && row.file.file && row.file.currentName !== row.file.originalName && (
                <button
                  type="button"
                  onClick={() => onDownloadFile(row.fileId)}
                  aria-label={`${t('Unduh', 'Download')} ${row.oldName}`}
                  title={`${t('Unduh', 'Download')} ${row.oldName}`}
                  className="p-1 text-accent hover:bg-accent-soft rounded cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onMoveCustomOrder(row.fileId, 'up')}
                disabled={isFirst}
                aria-label={t(`Pindahkan ${row.oldName} lebih awal`, `Move ${row.oldName} earlier`)}
                className="p-1 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded disabled:opacity-30 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMoveCustomOrder(row.fileId, 'down')}
                disabled={isLast}
                aria-label={t(`Pindahkan ${row.oldName} lebih akhir`, `Move ${row.oldName} later`)}
                className="p-1 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded disabled:opacity-30 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              {hasManual && (
                <button
                  type="button"
                  onClick={() => onManualOverride(row.fileId, undefined)}
                  aria-label={t(`Hapus hasil rename untuk ${row.oldName}`, `Clear rename result for ${row.oldName}`)}
                  className="p-1 text-ink-muted hover:text-danger hover:bg-danger-soft rounded cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  },
  arePreviewItemPropsEqual
);
PreviewGridCard.displayName = 'PreviewGridCard';

const PreviewListRow = React.memo<PreviewItemSharedProps>(
  ({
    row,
    isFirst,
    isLast,
    isDragged,
    isDragOver,
    highlightDiff,
    onCheckboxClick,
    onManualOverride,
    onInlineRename,
    onRemoveFile,
    onDownloadFile,
    onMoveCustomOrder,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
  }) => {
    const { lang, t } = useLanguage();
    const [isInlineEditing, setIsInlineEditing] = useState(false);
    const meta = STATUS_META[row.status];
    const statusLabel = getStatusLabel(row.status, lang);
    const localizedReason = getReasonLabel(row.reason, lang);
    const StatusIcon = meta.Icon;
    const hasManual = row.file.manualOverride !== undefined;
    const displayNewBase = getDisplayedNewBase(row);
    const hasAppliedRename =
      !displayNewBase && row.file.currentName !== row.file.originalName;
    const resultText = displayNewBase
      ? `${displayNewBase}${row.newExt || row.oldExt}`
      : hasAppliedRename
        ? row.oldName
        : '';
    const originalFileName = row.file.originalName;
    const fileTypeLabel = getRowTypeLabel(row);
    const friendlyType = getFriendlyFileType(originalFileName, row.file.mimeType);
    const formattedSize = formatFileSize(row.file.size);

    return (
      <tr
        data-testid="preview-list-row"
        draggable={!isInlineEditing}
        onDragStart={(e) => onDragStart(e, row.fileId)}
        onDragOver={(e) => onDragOver(e, row.fileId)}
        onDrop={(e) => onDrop(e, row.fileId)}
        onDragEnd={onDragEnd}
        className={`transition-colors hover:bg-canvas/60 ${
          !row.file.selected ? 'opacity-60' : ''
        } ${isDragged ? 'opacity-40' : ''} ${
          isDragOver ? 'shadow-[inset_0_2px_0_0_#E04F10] bg-accent-soft/40' : ''
        } ${
          row.status === 'duplicate' || row.status === 'conflict'
            ? 'bg-warn-soft/40'
            : row.status === 'invalid' || row.status === 'empty'
              ? 'bg-danger-soft/40'
              : ''
        }`}
      >
        <td className="py-2.5 pl-4 pr-2 align-middle">
          <div className="flex items-center gap-1.5">
            <span
              title={t('Seret untuk mengurutkan', 'Drag to reorder')}
              className="text-ink-muted hover:text-ink cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripVertical className="w-4 h-4" />
            </span>
            <input
              type="checkbox"
              checked={row.file.selected}
              onChange={() => {
                // Handled in onClick so shiftKey is captured reliably
              }}
              onClick={(e) => {
                e.stopPropagation();
                onCheckboxClick(row.fileId, e.shiftKey, !row.file.selected);
              }}
              title={t('Klik (atau Shift+Klik untuk rentang)', 'Click (or Shift+Click for range)')}
              aria-label={`${t('Pilih', 'Select')} ${row.oldName}`}
              className="h-4 w-4 rounded border-hairline-strong accent-accent cursor-pointer shrink-0"
            />
          </div>
        </td>

        <td className="py-2.5 px-3 align-middle">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileThumbnail
              file={row.file.file}
              previewUrl={row.file.previewUrl}
              fileName={originalFileName}
              mimeType={row.file.mimeType}
              variant="list"
            />
            <div className="min-w-0 flex-1">
              <InlineEditableFileName
                row={row}
                variant="list"
                onInlineRename={onInlineRename}
                onEditingChange={setIsInlineEditing}
              />
            </div>
          </div>
        </td>

        <td className="py-2.5 px-3 align-middle">
          <div className="space-y-0.5 min-w-0">
            <div
              data-testid="list-rename-result-view"
              title={resultText || t('Belum ada perubahan', 'No changes yet')}
              className={`w-full px-2.5 py-1.5 font-mono text-[13px] rounded-md border truncate select-none ${
                row.status === 'invalid' || row.status === 'empty'
                  ? 'border-red-300 bg-danger-soft/40 text-danger'
                  : row.status === 'duplicate' || row.status === 'conflict'
                    ? 'border-amber-300 bg-warn-soft/40 text-warn'
                    : displayNewBase
                      ? highlightDiff && row.newName !== row.oldName
                        ? 'border-emerald-200/90 bg-surface text-ink'
                        : 'border-accent/45 bg-accent-soft/45 text-accent font-medium'
                      : hasAppliedRename
                        ? 'border-emerald-200 bg-ok-soft/60 text-ok font-medium'
                        : 'border-hairline bg-canvas text-ink-muted'
              }`}
            >
              {displayNewBase && highlightDiff && row.newName !== row.oldName ? (
                <NameDiffView
                  oldBase={row.oldBase}
                  newBase={row.newBase}
                  oldExt={row.oldExt}
                  newExt={row.newExt}
                  className="text-[13px]"
                />
              ) : (
                resultText || t('Belum ada perubahan', 'No changes yet')
              )}
            </div>
            {localizedReason && row.status !== 'unchanged' && (
              <div className="text-[11px] text-ink-muted truncate" title={localizedReason}>
                {localizedReason}
              </div>
            )}
          </div>
        </td>

        <td className="py-2.5 px-3 align-middle text-xs">
          <div
            data-testid="file-type"
            title={friendlyType}
            className="flex items-center gap-1.5 min-w-0"
          >
            <FormatIcon
              fileName={originalFileName}
              mimeType={row.file.mimeType}
              className="w-3.5 h-3.5 shrink-0 text-ink-muted"
            />
            <span className="text-ink font-medium truncate">{fileTypeLabel}</span>
          </div>
        </td>

        <td
          data-testid="file-size"
          className="py-2.5 px-3 align-middle whitespace-nowrap text-xs text-ink-secondary tabular-nums"
        >
          {formattedSize}
        </td>

        <td className="py-2.5 px-3 align-middle whitespace-nowrap text-xs text-ink-secondary tabular-nums hidden lg:table-cell">
          {formatDate(row.file.lastModified)}
        </td>

        <td className="py-2.5 px-3 align-middle whitespace-nowrap">
          {row.status !== 'unchanged' && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.colorClass}`}
            >
              <StatusIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{statusLabel}</span>
            </span>
          )}
        </td>

        <td className="py-2.5 pl-2 pr-4 align-middle text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-0.5">
            {onDownloadFile && row.file.file && row.file.currentName !== row.file.originalName && (
              <button
                type="button"
                onClick={() => onDownloadFile(row.fileId)}
                aria-label={`${t('Unduh', 'Download')} ${row.oldName}`}
                title={`${t('Unduh', 'Download')} ${row.oldName}`}
                className="p-1.5 text-accent hover:bg-accent-soft rounded cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onMoveCustomOrder(row.fileId, 'up')}
              disabled={isFirst}
              aria-label={t(`Geser ${row.oldName} ke atas`, `Move ${row.oldName} up`)}
              className="p-1.5 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded disabled:opacity-30 cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onMoveCustomOrder(row.fileId, 'down')}
              disabled={isLast}
              aria-label={t(`Geser ${row.oldName} ke bawah`, `Move ${row.oldName} down`)}
              className="p-1.5 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded disabled:opacity-30 cursor-pointer"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            {hasManual && (
              <button
                type="button"
                onClick={() => onManualOverride(row.fileId, undefined)}
                aria-label={t(`Hapus hasil rename untuk ${row.oldName}`, `Clear rename result for ${row.oldName}`)}
                className="p-1.5 text-ink-muted hover:text-danger hover:bg-danger-soft rounded cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onRemoveFile(row.fileId)}
              aria-label={`${t('Hapus', 'Remove')} ${row.oldName}`}
              title={`${t('Hapus', 'Remove')} ${row.oldName}`}
              className="p-1.5 text-ink-muted hover:text-danger hover:bg-danger-soft rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </td>
      </tr>
    );
  },
  arePreviewItemPropsEqual
);
PreviewListRow.displayName = 'PreviewListRow';

export const PreviewTable: React.FC<PreviewTableProps> = ({
  rows,
  viewMode,
  onViewModeChange,
  searchQuery,
  onSearchChange,
  extensionFilter,
  onExtensionFilterChange,
  statusFilter,
  onStatusFilterChange,
  sortField,
  onSortChange,
  onToggleSelect,
  onSelectAll,
  onDeselectAll,
  onInvertSelection,
  onRangeSelect,
  onSelectByExtension,
  onManualOverride,
  onInlineRename,
  onRemoveFile,
  onDownloadFile,
  onMoveCustomOrder,
  onReorderFiles,
  minSizeKB,
  maxSizeKB,
  dateFrom,
  dateTo,
  conflictCount = 0,
  onAutoFixConflicts,
  highlightDiff = true,
  onHighlightDiffChange,
  onVisibleIdsChange,
}) => {
  const { t } = useLanguage();
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterPopoverRef = useRef<HTMLDivElement>(null);
  const draggedIdRef = useRef<string | null>(null);
  const dragOverIdRef = useRef<string | null>(null);
  const lastClickedAnchorRef = useRef<string | null>(null);

  const activeFilterCount =
    (extensionFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (sortField !== 'custom' ? 1 : 0);

  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [filterOpen]);

  const availableExtensions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of rows) {
      const ext = getNormalizedExtension(r.file.originalName) || '(none)';
      counts.set(ext, (counts.get(ext) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minBytes = minSizeKB !== '' ? Number(minSizeKB) * 1024 : null;
    const maxBytes = maxSizeKB !== '' ? Number(maxSizeKB) * 1024 : null;
    const fromMs = dateFrom ? new Date(dateFrom).setHours(0, 0, 0, 0) : null;
    const toMs = dateTo ? new Date(dateTo).setHours(23, 59, 59, 999) : null;

    return rows.filter((row) => {
      if (q) {
        const hit =
          row.file.originalName.toLowerCase().includes(q) ||
          row.oldName.toLowerCase().includes(q) ||
          row.newName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (extensionFilter !== 'all') {
        const ext = getNormalizedExtension(row.file.originalName) || '(none)';
        if (extensionFilter === 'jpg') {
          if (ext !== 'jpg' && ext !== 'jpeg') return false;
        } else if (ext !== extensionFilter) {
          return false;
        }
      }
      if (statusFilter !== 'all') {
        if (statusFilter === 'issues') {
          if (
            !['duplicate', 'conflict', 'invalid', 'empty', 'permission-denied', 'error'].includes(
              row.status
            )
          ) {
            return false;
          }
        } else if (row.status !== statusFilter) {
          return false;
        }
      }
      if (minBytes !== null && !Number.isNaN(minBytes) && row.file.size < minBytes) return false;
      if (maxBytes !== null && !Number.isNaN(maxBytes) && row.file.size > maxBytes) return false;
      if (fromMs !== null && !Number.isNaN(fromMs) && row.file.lastModified < fromMs) return false;
      if (toMs !== null && !Number.isNaN(toMs) && row.file.lastModified > toMs) return false;
      return true;
    });
  }, [rows, searchQuery, extensionFilter, statusFilter, minSizeKB, maxSizeKB, dateFrom, dateTo]);

  const [pageSize, setPageSize] = useState(60);
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredRows, safePage, pageSize]
  );

  const filteredRowIds = useMemo(() => filteredRows.map((r) => r.fileId), [filteredRows]);

  useEffect(() => {
    onVisibleIdsChange?.(filteredRowIds);
  }, [filteredRowIds, onVisibleIdsChange]);

  const handleCheckboxClick = useCallback(
    (fileId: string, shiftKey: boolean, nextChecked: boolean) => {
      if (shiftKey && onRangeSelect) {
        const rangeIds = computeRangeSelectionIds(
          filteredRowIds,
          lastClickedAnchorRef.current,
          fileId
        );
        if (rangeIds && rangeIds.length > 0) {
          onRangeSelect(rangeIds, nextChecked);
          lastClickedAnchorRef.current = fileId;
          return;
        }
      }
      lastClickedAnchorRef.current = fileId;
      onToggleSelect(fileId);
    },
    [filteredRowIds, onRangeSelect, onToggleSelect]
  );

  const allVisibleSelected = useMemo(
    () => filteredRows.length > 0 && filteredRows.every((r) => r.file.selected),
    [filteredRows]
  );

  const extOptions = useMemo(
    () =>
      Array.from(
        new Set([...QUICK_EXT_FILTERS, ...availableExtensions.map(([e]) => e)])
      ).sort(),
    [availableExtensions]
  );

  const handleBaseNameInputChange = useCallback(
    (row: PreviewRow, value: string) => {
      // User types ONLY base name without extension; preserve extension silently underneath
      if (value.length === 0) {
        onManualOverride(row.fileId, undefined);
        return;
      }
      const targetExt = row.newExt || row.oldExt;
      const cleanValue = stripDuplicateExtension(value, targetExt);
      onManualOverride(row.fileId, `${cleanValue}${targetExt}`);
    },
    [onManualOverride]
  );

  const handleItemDragStart = useCallback((e: React.DragEvent, fileId: string) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'BUTTON' || tag === 'SELECT') {
      e.preventDefault();
      return;
    }
    draggedIdRef.current = fileId;
    setDraggedId(fileId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(INTERNAL_DRAG_TYPE, fileId);
    e.dataTransfer.setData('text/plain', fileId);
  }, []);

  const handleItemDragOver = useCallback((e: React.DragEvent, targetId: string) => {
    const isInternal = Array.from(e.dataTransfer.types).includes(INTERNAL_DRAG_TYPE);
    if (!isInternal && !draggedIdRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIdRef.current !== targetId) {
      dragOverIdRef.current = targetId;
      setDragOverId(targetId);
    }
  }, []);

  const handleItemDrop = useCallback(
    (e: React.DragEvent, targetId: string) => {
      const sourceId = e.dataTransfer.getData(INTERNAL_DRAG_TYPE) || draggedIdRef.current;
      if (!sourceId) return;
      e.preventDefault();
      e.stopPropagation();
      draggedIdRef.current = null;
      dragOverIdRef.current = null;
      setDraggedId(null);
      setDragOverId(null);
      if (sourceId !== targetId) {
        onReorderFiles(sourceId, targetId);
      }
    },
    [onReorderFiles]
  );

  const handleItemDragEnd = useCallback(() => {
    draggedIdRef.current = null;
    dragOverIdRef.current = null;
    setDraggedId(null);
    setDragOverId(null);
  }, []);

  return (
    <section
      aria-label={t('Tabel pratinjau rename', 'Rename preview table')}
      className="bg-surface border border-hairline rounded-2xl shadow-[0_1px_3px_rgba(23,28,38,0.03)] animate-panel-in"
    >
      {/* Toolbar */}
      <div className="p-4 border-b border-hairline flex flex-col gap-3">
        {conflictCount > 0 && onAutoFixConflicts && (
          <div
            role="alert"
            data-testid="preview-conflict-banner"
            className="px-3.5 py-2.5 bg-warn-soft border border-amber-300/90 rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs animate-panel-in"
          >
            <div className="flex items-center gap-2 min-w-0 text-ink">
              <AlertTriangle className="w-4 h-4 text-warn shrink-0" />
              <span className="leading-snug">
                {t(
                  `Ditemukan ${conflictCount} nama file duplikat atau bentrok.`,
                  `Found ${conflictCount} duplicate or conflicting file name${conflictCount > 1 ? 's' : ''}.`
                )}
              </span>
            </div>
            <button
              type="button"
              data-testid="preview-auto-fix-conflicts"
              onClick={onAutoFixConflicts}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover cursor-pointer whitespace-nowrap shrink-0"
            >
              <Wand2 className="w-3.5 h-3.5" />
              {t('Perbaiki Otomatis', 'Auto-Fix Conflicts')}
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-sm font-semibold text-ink whitespace-nowrap">
              {t('Pratinjau Rename', 'Rename Preview')}
            </h2>
            <span className="text-xs text-ink-muted tabular-nums whitespace-nowrap">
              {t(
                `${filteredRows.length} tampil dari ${rows.length}`,
                `${filteredRows.length} shown of ${rows.length}`
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* List / Grid View Switcher */}
            <div
              role="group"
              aria-label={t('Mode tampilan', 'View mode')}
              className="inline-flex items-center p-0.5 bg-surface-subtle rounded-lg border border-hairline"
            >
              <button
                type="button"
                onClick={() => onViewModeChange('list')}
                aria-pressed={viewMode === 'list'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  viewMode === 'list'
                    ? 'bg-surface text-ink shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <ListIcon className="w-3.5 h-3.5" />
                {t('Daftar', 'List')}
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('grid')}
                aria-pressed={viewMode === 'grid'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  viewMode === 'grid'
                    ? 'bg-surface text-ink shadow-sm'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                {t('Kisi', 'Grid')}
              </button>
            </div>

            {onHighlightDiffChange && (
              <button
                type="button"
                data-testid="toggle-diff-highlight"
                aria-pressed={highlightDiff}
                onClick={() => onHighlightDiffChange(!highlightDiff)}
                title={t(
                  'Sorot karakter yang dihapus dan ditambahkan pada hasil rename',
                  'Highlight removed and added characters in rename results'
                )}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap cursor-pointer ${
                  highlightDiff
                    ? 'border-emerald-300 bg-emerald-50/90 text-emerald-800'
                    : 'border-hairline bg-surface text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                }`}
              >
                <GitCompareArrows className="w-3.5 h-3.5 shrink-0" />
                {t('Sorot Diff', 'Diff')}
              </button>
            )}

            <button
              type="button"
              onClick={onSelectAll}
              className="px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-lg whitespace-nowrap cursor-pointer"
            >
              {t('Pilih Semua', 'Select All')}
            </button>
            <button
              type="button"
              onClick={onDeselectAll}
              className="px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-lg whitespace-nowrap cursor-pointer"
            >
              {t('Batal Pilih', 'Deselect All')}
            </button>
            {onInvertSelection && (
              <button
                type="button"
                data-testid="invert-selection-button"
                onClick={() => onInvertSelection(filteredRowIds)}
                disabled={filteredRowIds.length === 0}
                title={t(
                  'Balik pilihan untuk file yang sedang tampil (tips: tahan Shift+Klik untuk pilih rentang)',
                  'Invert selection for visible files (tip: Shift+Click checkboxes for range selection)'
                )}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-lg disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                {t('Balik', 'Invert')}
              </button>
            )}
            <select
              aria-label={t('Pilih file berdasarkan ekstensi', 'Select files by extension')}
              value=""
              onChange={(e) => {
                if (e.target.value) onSelectByExtension(e.target.value);
              }}
              className="px-3 py-1.5 min-w-[140px] text-xs font-medium text-ink-secondary bg-surface border border-hairline rounded-lg hover:border-hairline-strong cursor-pointer"
            >
              <option value="">{t('Pilih Ekstensi…', 'Select by Ext…')}</option>
              {availableExtensions.map(([ext, count]) => (
                <option key={ext} value={ext}>
                  {ext === '(none)' ? t('Tanpa ekstensi', 'No extension') : `.${ext.toUpperCase()}`} ({count})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search & Unified Filter/Sort Row */}
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setPage(1);
              }}
              placeholder={t('Cari nama file…', 'Search file name…')}
              aria-label={t('Cari nama file', 'Search file name')}
              className="w-full pl-9 pr-3 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink placeholder:text-ink-muted focus:bg-surface"
            />
          </div>

          <div ref={filterPopoverRef} className="relative shrink-0">
            <button
              type="button"
              data-testid="filter-sort-toggle"
              aria-expanded={filterOpen}
              aria-haspopup="dialog"
              onClick={() => setFilterOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 text-sm font-medium rounded-lg border whitespace-nowrap cursor-pointer ${
                activeFilterCount > 0 || filterOpen
                  ? 'border-accent/40 bg-accent-soft text-accent'
                  : 'border-hairline bg-canvas text-ink hover:bg-surface hover:border-hairline-strong'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{t('Filter & Urutkan', 'Filter & Sort')}</span>
              <span className="sm:hidden">{t('Filter', 'Filter')}</span>
              {activeFilterCount > 0 && (
                <span
                  data-testid="filter-sort-badge"
                  className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full bg-accent text-white text-[11px] font-semibold tabular-nums"
                >
                  {activeFilterCount}
                </span>
              )}
            </button>

            {filterOpen && (
              <div
                role="dialog"
                aria-label={t('Filter dan urutan file', 'Filter and sort files')}
                data-testid="filter-sort-popover"
                className="absolute right-0 mt-2 w-[min(90vw,19.5rem)] max-h-[75vh] overflow-y-auto rounded-2xl border border-hairline bg-surface shadow-xl z-40 p-3.5 space-y-2.5 animate-popover-in"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-hairline">
                  <span className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                    {t('Filter & Urutkan', 'Filter & Sort')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(false)}
                    aria-label={t('Tutup filter', 'Close filters')}
                    className="p-1 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-md cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-ink-secondary">
                    {t('Jenis File', 'File Type')}
                  </span>
                  <select
                    aria-label={t('Filter berdasarkan ekstensi', 'Filter by extension')}
                    data-testid="filter-extension-select"
                    value={extensionFilter}
                    onChange={(e) => {
                      onExtensionFilterChange(e.target.value);
                      setPage(1);
                    }}
                    className="w-full px-2.5 py-1.5 text-sm bg-canvas border border-hairline rounded-lg text-ink focus:bg-surface cursor-pointer"
                  >
                    <option value="all">{t('Semua Jenis File', 'All File Types')}</option>
                    {extOptions.map((ext) => (
                      <option key={ext} value={ext}>
                        {ext === '(none)'
                          ? t('Tanpa Ekstensi', 'No Extension')
                          : t(`Hanya ${ext.toUpperCase()}`, `${ext.toUpperCase()} Only`)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-ink-secondary">
                    {t('Status', 'Status')}
                  </span>
                  <select
                    aria-label={t('Filter berdasarkan status', 'Filter by status')}
                    data-testid="filter-status-select"
                    value={statusFilter}
                    onChange={(e) => {
                      onStatusFilterChange(e.target.value);
                      setPage(1);
                    }}
                    className="w-full px-2.5 py-1.5 text-sm bg-canvas border border-hairline rounded-lg text-ink focus:bg-surface cursor-pointer"
                  >
                    <option value="all">{t('Semua Status', 'All Statuses')}</option>
                    <option value="ready">{t('Siap', 'Ready')}</option>
                    <option value="issues">{t('Hanya Bermasalah', 'Issues Only')}</option>
                    <option value="duplicate">{t('Duplikat', 'Duplicate')}</option>
                    <option value="conflict">{t('Konflik', 'Conflict')}</option>
                    <option value="invalid">{t('Tidak Valid', 'Invalid Name')}</option>
                    <option value="empty">{t('Kosong', 'Empty Name')}</option>
                    <option value="unchanged">{t('Tetap', 'Unchanged')}</option>
                    <option value="permission-denied">{t('Izin Ditolak', 'Permission Denied')}</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-ink-secondary">
                    {t('Urutkan', 'Sort Order')}
                  </span>
                  <select
                    aria-label={t('Urutkan file', 'Sort files')}
                    data-testid="filter-sort-select"
                    value={sortField}
                    onChange={(e) => onSortChange(e.target.value as SortField)}
                    className="w-full px-2.5 py-1.5 text-sm bg-canvas border border-hairline rounded-lg text-ink focus:bg-surface cursor-pointer"
                  >
                    <option value="custom">{t('Urutan Kustom (Geser)', 'Custom Order (Drag)')}</option>
                    <option value="name-asc">{t('Nama A–Z', 'Name A–Z')}</option>
                    <option value="name-desc">{t('Nama Z–A', 'Name Z–A')}</option>
                    <option value="date-modified-desc">{t('Diubah (Terbaru)', 'Modified (Newest)')}</option>
                    <option value="date-modified-asc">{t('Diubah (Terlama)', 'Modified (Oldest)')}</option>
                    <option value="size-desc">{t('Ukuran (Terbesar)', 'Size (Largest)')}</option>
                    <option value="size-asc">{t('Ukuran (Terkecil)', 'Size (Smallest)')}</option>
                    <option value="ext-asc">{t('Ekstensi A–Z', 'Extension A–Z')}</option>
                  </select>
                </label>

                <div className="pt-2 border-t border-hairline flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={activeFilterCount === 0}
                    onClick={() => {
                      onExtensionFilterChange('all');
                      onStatusFilterChange('all');
                      onSortChange('custom');
                      setPage(1);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-danger hover:bg-danger-soft rounded-lg disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t('Reset', 'Reset')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterOpen(false)}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover cursor-pointer"
                  >
                    {t('Selesai', 'Done')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {pagedRows.length === 0 ? (
        <div className="py-12 px-4 text-center space-y-3">
          <p className="text-sm text-ink-muted">
            {t(
              'Tidak ada file yang cocok dengan pencarian atau filter saat ini.',
              'No files match the current search or filter settings.'
            )}
          </p>
          {(searchQuery || extensionFilter !== 'all' || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onExtensionFilterChange('all');
                onStatusFilterChange('all');
                setPage(1);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-accent bg-accent-soft hover:bg-orange-100 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t('Reset Filter', 'Reset Filters')}
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* GRID (KISI) VIEW */
        <div
          key="grid"
          data-testid="preview-grid"
          className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3 sm:gap-4 rounded-b-2xl animate-view-in"
        >
          {pagedRows.map((row, idx) => (
            <PreviewGridCard
              key={row.fileId}
              row={row}
              isFirst={idx === 0 && safePage === 1}
              isLast={safePage === totalPages && idx === pagedRows.length - 1}
              isDragged={draggedId === row.fileId}
              isDragOver={dragOverId === row.fileId && draggedId !== row.fileId}
              highlightDiff={highlightDiff}
              onCheckboxClick={handleCheckboxClick}
              onBaseNameChange={handleBaseNameInputChange}
              onManualOverride={onManualOverride}
              onInlineRename={onInlineRename}
              onRemoveFile={onRemoveFile}
              onDownloadFile={onDownloadFile}
              onMoveCustomOrder={onMoveCustomOrder}
              onDragStart={handleItemDragStart}
              onDragOver={handleItemDragOver}
              onDrop={handleItemDrop}
              onDragEnd={handleItemDragEnd}
            />
          ))}
        </div>
      ) : (
        /* LIST (DAFTAR) VIEW */
        <div key="list" className="overflow-x-auto rounded-b-2xl animate-view-in">
          <table className="w-full text-left border-collapse table-fixed min-w-[960px]">
            <thead>
              <tr className="border-b border-hairline bg-canvas/70 text-xs font-medium text-ink-secondary">
                <th className="py-2.5 pl-4 pr-2 w-14">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={() => (allVisibleSelected ? onDeselectAll() : onSelectAll())}
                      aria-label={t('Pilih atau batal pilih semua file yang tampil', 'Toggle select all visible files')}
                      className="h-4 w-4 rounded border-hairline-strong accent-accent cursor-pointer"
                    />
                  </div>
                </th>
                <th className="py-2.5 px-3">{t('Nama File', 'File Name')}</th>
                <th className="py-2.5 px-3 w-[24%]">{t('Hasil Rename', 'Rename Result')}</th>
                <th className="py-2.5 px-3 w-28">{t('Tipe', 'Type')}</th>
                <th className="py-2.5 px-3 w-24">{t('Ukuran', 'Size')}</th>
                <th className="py-2.5 px-3 w-28 hidden lg:table-cell">{t('Diubah', 'Modified')}</th>
                <th className="py-2.5 px-3 w-28">{t('Status', 'Status')}</th>
                <th className="py-2.5 pl-2 pr-4 w-32 text-right">{t('Aksi', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline text-sm">
              {pagedRows.map((row, idx) => (
                <PreviewListRow
                  key={row.fileId}
                  row={row}
                  isFirst={idx === 0 && safePage === 1}
                  isLast={safePage === totalPages && idx === pagedRows.length - 1}
                  isDragged={draggedId === row.fileId}
                  isDragOver={dragOverId === row.fileId && draggedId !== row.fileId}
                  highlightDiff={highlightDiff}
                  onCheckboxClick={handleCheckboxClick}
                  onBaseNameChange={handleBaseNameInputChange}
                  onManualOverride={onManualOverride}
                  onInlineRename={onInlineRename}
                  onRemoveFile={onRemoveFile}
                  onDownloadFile={onDownloadFile}
                  onMoveCustomOrder={onMoveCustomOrder}
                  onDragStart={handleItemDragStart}
                  onDragOver={handleItemDragOver}
                  onDrop={handleItemDrop}
                  onDragEnd={handleItemDragEnd}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination & page-size controls */}
      {filteredRows.length > 0 && (totalPages > 1 || filteredRows.length > PAGE_SIZE_OPTIONS[0]) && (
        <div className="px-4 py-3 border-t border-hairline flex flex-wrap items-center justify-between gap-3 text-xs text-ink-secondary">
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span>
              {t(
                `Halaman ${safePage} dari ${totalPages} (${filteredRows.length} file)`,
                `Page ${safePage} of ${totalPages} (${filteredRows.length} files)`
              )}
            </span>
            <label className="inline-flex items-center gap-1.5">
              <span className="text-ink-muted">{t('Per halaman:', 'Per page:')}</span>
              <select
                aria-label={t('Jumlah item per halaman', 'Items per page')}
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="px-2 py-1 bg-canvas border border-hairline rounded-md text-ink cursor-pointer"
              >
                {PAGE_SIZE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 border border-hairline rounded-lg hover:bg-surface-subtle disabled:opacity-40 cursor-pointer"
              >
                {t('Sebelumnya', 'Previous')}
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 border border-hairline rounded-lg hover:bg-surface-subtle disabled:opacity-40 cursor-pointer"
              >
                {t('Berikutnya', 'Next')}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
