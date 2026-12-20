import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  Undo2,
  Redo2,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Archive,
  Download,
  Play,
  X,
  Globe,
  Wand2,
} from 'lucide-react';
import { FileDropZone } from './components/FileDropZone';
import { Sidebar } from './components/Sidebar';
import { ToolPanels } from './components/ToolPanels';
import { PreviewTable, INTERNAL_DRAG_TYPE } from './components/PreviewTable';
import { HistoryView } from './components/HistoryView';
import { GuideView } from './components/GuideView';
import { ProcessingModal, type ProcessingState } from './components/ProcessingModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { ContentProtectionGuard } from './components/ContentProtectionGuard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useLanguage } from './contexts/LanguageContext';
import { getReasonLabel } from './utils/i18n';
import {
  buildPreviewRows,
  createDefaultPipelineConfig,
  getPreviewSummary,
  hasAnyActiveRule,
  hasAnyFeatureEnabled,
  validateFileName,
} from './utils/renameEngine';
import {
  createManagedFileFromFile,
  generateId,
  generateThumbnailDataUrl,
  getNormalizedExtension,
  isImageFile,
  isVectorImageFile,
  reorderFileOrderMap,
  revokePreviewUrl,
  splitFileName,
} from './utils/fileHelpers';
import {
  loadActiveCategory,
  loadAdvancedSettings,
  loadHighlightDiff,
  loadHistory,
  loadPipelineConfig,
  loadSavedTemplates,
  loadViewMode,
  saveActiveCategory,
  saveAdvancedSettings,
  saveHighlightDiff,
  saveHistory,
  savePipelineConfig,
  saveTemplates,
  saveViewMode,
  type PreviewViewMode,
} from './utils/storage';
import {
  clearSessionFiles,
  deleteSessionFileIds,
  loadSessionFiles,
  saveMetaBackup,
  updateSessionThumbnail,
  upsertSessionFiles,
} from './utils/sessionDb';
import { buildFlatRenamedZip } from './utils/zipBuilder';
import { triggerBlobDownload, triggerTextDownload } from './utils/exportHelpers';
import { sanitizeZipFileName } from './utils/nameDiff';
import { buildPresetExportJson, parseAndValidatePresetImport } from './utils/presetBackup';
import { isDirectoryPickerSupported, saveRenamedFilesToLocalFolder } from './utils/localFolderSaver';
import { isEditableElement } from './utils/contentProtection';
import type {
  AdvancedSettings,
  ExecutionItemResult,
  HistoryEntry,
  ManagedFile,
  NavCategory,
  PipelineConfig,
  ProcessingReport,
  SavedTemplate,
  UndoStackEntry,
} from './utils/types';

const INITIAL_PROC_STATE: ProcessingState = {
  active: false,
  phase: 'Preparing batch…',
  completed: 0,
  total: 0,
  success: 0,
  failed: 0,
  skipped: 0,
  percent: 0,
  currentFile: '',
};

interface UploadProgressState {
  active: boolean;
  processed: number;
  total: number;
  failed: number;
  percent: number;
}

const INITIAL_UPLOAD_PROGRESS: UploadProgressState = {
  active: false,
  processed: 0,
  total: 0,
  failed: 0,
  percent: 0,
};

const UPLOAD_CHUNK_SIZE = 50;
const THUMBNAIL_CONCURRENCY = 2;

interface ThumbnailTask {
  id: string;
  file: File;
  token: number;
}

function describeActiveOperations(pipeline: PipelineConfig): string {
  const parts: string[] = [];
  if (pipeline.findReplaceRules.some((r) => r.enabled && r.find)) parts.push('Find & Replace');
  if (pipeline.wordRemover.enabled && pipeline.wordRemover.words.length > 0) parts.push('Word Remover');
  if (pipeline.cleanup.enabled) parts.push('Cleanup');
  if (pipeline.caseMode !== 'none') parts.push('Case Converter');
  if (pipeline.prefixSuffix.enabled) parts.push('Prefix & Suffix');
  if (pipeline.numbering.enabled) parts.push('Bulk Numbering');
  if (pipeline.template.enabled) parts.push('Template');
  if (!pipeline.extension.preserveOriginal && pipeline.extension.changeConfirmed) {
    parts.push('Extension Change');
  }
  return parts.length > 0 ? parts.join(' + ') : 'Manual Rename';
}

export default function App() {
  const { lang, t } = useLanguage();
  const [activeCategory, setActiveCategory] = useState<NavCategory>(() => loadActiveCategory());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [files, setFiles] = useState<ManagedFile[]>([]);
  const [sessionHydrated, setSessionHydrated] = useState(false);
  const [pipeline, setPipeline] = useState<PipelineConfig>(() => loadPipelineConfig());
  const [settings, setSettings] = useState<AdvancedSettings>(() => loadAdvancedSettings());

  const [searchQuery, setSearchQuery] = useState('');
  const [extensionFilter, setExtensionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState<PreviewViewMode>(() => loadViewMode());
  const [highlightDiff, setHighlightDiff] = useState<boolean>(() => loadHighlightDiff());

  const [savedTemplates, setSavedTemplates] = useState<SavedTemplate[]>(() => loadSavedTemplates());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [undoStack, setUndoStack] = useState<UndoStackEntry[]>([]);
  const [redoStack, setRedoStack] = useState<UndoStackEntry[]>([]);

  const [processing, setProcessing] = useState<ProcessingState>(INITIAL_PROC_STATE);
  const [report, setReport] = useState<ProcessingReport | null>(null);
  const [lastZipBlob, setLastZipBlob] = useState<Blob | null>(null);
  const [lastZipDate, setLastZipDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [savingToFolder, setSavingToFolder] = useState(false);
  const folderPickerSupported = useMemo(() => isDirectoryPickerSupported(), []);
  const visibleIdsRef = useRef<string[]>([]);

  const [isWindowDragging, setIsWindowDragging] = useState(false);
  const dragDepthRef = useRef(0);

  const [notice, setNotice] = useState<{ id: number; type: 'info' | 'error'; text: string } | null>(null);
  const [noticePaused, setNoticePaused] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ mode: 'selected' | 'all' } | null>(null);
  const noticeSeqRef = useRef(0);
  const noticeRemainingRef = useRef(5000);
  const noticeStartRef = useRef(0);
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState>(INITIAL_UPLOAD_PROGRESS);
  const abortControllerRef = useRef<AbortController | null>(null);
  const uploadTokenRef = useRef(0);
  const saveTimerRef = useRef<number | null>(null);
  const hasUserUploadedRef = useRef(false);
  const filesRef = useRef<ManagedFile[]>(files);
  const thumbnailQueueRef = useRef<ThumbnailTask[]>([]);
  const thumbnailActiveRef = useRef(0);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    return () => {
      uploadTokenRef.current += 1;
      thumbnailQueueRef.current = [];
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      for (const f of filesRef.current) {
        revokePreviewUrl(f.previewUrl);
      }
    };
  }, []);

  const showNotice = useCallback((type: 'info' | 'error', text: string) => {
    noticeSeqRef.current += 1;
    noticeRemainingRef.current = 5000;
    setNoticePaused(false);
    setNotice({ id: noticeSeqRef.current, type, text });
  }, []);

  // Auto-dismiss floating toast notification after 5 seconds (pauses while hovered/focused)
  useEffect(() => {
    if (!notice || noticePaused) return;
    noticeStartRef.current = Date.now();
    const timer = window.setTimeout(() => {
      setNotice((curr) => (curr && curr.id === notice.id ? null : curr));
    }, Math.max(0, noticeRemainingRef.current));
    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - noticeStartRef.current;
      noticeRemainingRef.current = Math.max(0, noticeRemainingRef.current - elapsed);
    };
  }, [notice, noticePaused]);

  const pumpThumbnailQueue = useCallback(() => {
    while (
      thumbnailActiveRef.current < THUMBNAIL_CONCURRENCY &&
      thumbnailQueueRef.current.length > 0
    ) {
      const task = thumbnailQueueRef.current.shift()!;
      if (task.token !== uploadTokenRef.current) {
        continue;
      }
      thumbnailActiveRef.current += 1;
      void (async () => {
        try {
          const dataUrl = await generateThumbnailDataUrl(task.file);
          if (dataUrl && task.token === uploadTokenRef.current) {
            const exists = filesRef.current.some((f) => f.id === task.id);
            if (exists) {
              setFiles((prev) =>
                prev.map((f) => (f.id === task.id ? { ...f, previewUrl: dataUrl } : f))
              );
              void updateSessionThumbnail(task.id, dataUrl);
            }
          }
        } catch {
          // Skip broken/undecodable images safely; format icon remains visible
        } finally {
          thumbnailActiveRef.current = Math.max(0, thumbnailActiveRef.current - 1);
          if (thumbnailQueueRef.current.length > 0) {
            window.setTimeout(pumpThumbnailQueue, 0);
          }
        }
      })();
    }
  }, []);

  const enqueueThumbnails = useCallback(
    (items: ManagedFile[], token: number) => {
      let added = false;
      for (const item of items) {
        if (
          item.file &&
          isImageFile(item.originalName, item.mimeType) &&
          !isVectorImageFile(item.originalName, item.mimeType) &&
          !item.previewUrl
        ) {
          thumbnailQueueRef.current.push({ id: item.id, file: item.file, token });
          added = true;
        }
      }
      if (added) {
        window.setTimeout(pumpThumbnailQueue, 0);
      }
    },
    [pumpThumbnailQueue]
  );

  const scheduleMetadataPersist = useCallback((nextFiles?: ManagedFile[]) => {
    const snapshot = nextFiles ?? filesRef.current;
    saveMetaBackup(snapshot);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (snapshot.length === 0) return;
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void upsertSessionFiles(filesRef.current, {
        includeBlobs: false,
        preserveExisting: true,
      });
    }, 250);
  }, []);

  // Restore any uploaded session files from IndexedDB (with localStorage metadata fallback) after reload / WebView return
  useEffect(() => {
    let active = true;
    loadSessionFiles().then((restored) => {
      if (!active) return;
      if (!hasUserUploadedRef.current && restored.length > 0 && filesRef.current.length === 0) {
        filesRef.current = restored;
        setFiles(restored);
        const missingBlobCount = restored.filter((f) => !f.file).length;
        if (missingBlobCount > 0) {
          showNotice(
            'info',
            t(
              `Memulihkan ${restored.length} file dari sesi sebelumnya. Pilih ulang file jika ingin mengunduh isi aslinya.`,
              `Restored ${restored.length} file${restored.length > 1 ? 's' : ''} from your previous session. Re-select files if you need to download original contents.`
            )
          );
        }
      }
      setSessionHydrated(true);
    });
    return () => {
      active = false;
    };
  }, [showNotice, t]);

  // Never auto-clear IndexedDB when files.length === 0 on mount/remount;
  // clearing only happens on explicit user actions ("Clear All" or removing the last item).
  useEffect(() => {
    if (!sessionHydrated || uploadProgress.active) return;
    if (files.length === 0) return;
    saveMetaBackup(files);
  }, [files, sessionHydrated, uploadProgress.active]);

  useEffect(() => {
    saveTemplates(savedTemplates);
  }, [savedTemplates]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    savePipelineConfig(pipeline);
  }, [pipeline]);

  useEffect(() => {
    saveAdvancedSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveActiveCategory(activeCategory);
  }, [activeCategory]);

  useEffect(() => {
    saveViewMode(viewMode);
  }, [viewMode]);

  useEffect(() => {
    saveHighlightDiff(highlightDiff);
  }, [highlightDiff]);

  const previewRows = useMemo(
    () => buildPreviewRows(files, pipeline, settings),
    [files, pipeline, settings]
  );
  const summary = useMemo(() => getPreviewSummary(previewRows), [previewRows]);
  const selectedCount = summary.selected;
  const rulesActive = useMemo(() => hasAnyActiveRule(pipeline), [pipeline]);
  const anyFeatureEnabled = useMemo(() => hasAnyFeatureEnabled(pipeline), [pipeline]);
  const inlineRenamedCount = useMemo(
    () => files.filter((f) => f.currentName !== f.originalName).length,
    [files]
  );
  const conflictCount = summary.duplicate + summary.conflict;
  const downloadRenamedZipRef = useRef<() => Promise<void>>(async () => {});

  const activeIndicators = useMemo<Partial<Record<NavCategory, boolean>>>(
    () => ({
      numbering: pipeline.numbering.enabled,
      'find-replace':
        pipeline.findReplaceRules.some((r) => r.enabled && r.find) ||
        (pipeline.wordRemover.enabled && pipeline.wordRemover.words.length > 0),
      case: pipeline.caseMode !== 'none',
      'prefix-suffix': pipeline.prefixSuffix.enabled,
      cleanup: pipeline.cleanup.enabled,
      templates: pipeline.template.enabled,
      extensions:
        !pipeline.extension.preserveOriginal &&
        pipeline.extension.changeConfirmed &&
        (pipeline.extension.newExtension.trim().length > 0 ||
          pipeline.extension.caseTransform !== 'preserve'),
    }),
    [pipeline]
  );

  // Add individual files progressively in async chunks so UI stays responsive even for 1,000+ files
  const handleAddFiles = useCallback(
    (incoming: File[], rejectedFoldersCount: number) => {
      if (incoming.length === 0 && rejectedFoldersCount === 0) return;
      hasUserUploadedRef.current = true;
      const runToken = uploadTokenRef.current;
      const total = incoming.length;

      if (total === 0) {
        if (rejectedFoldersCount > 0) {
          showNotice(
            'error',
            t(
              `Mengabaikan ${rejectedFoldersCount} item bukan file. Hanya file satuan yang diterima.`,
              `Ignored ${rejectedFoldersCount} non-file item${rejectedFoldersCount > 1 ? 's' : ''}. Only individual files are accepted.`
            )
          );
        }
        return;
      }

      const existingByKey = new Map<string, ManagedFile>();
      for (const f of filesRef.current) {
        existingByKey.set(`${f.originalName}::${f.size}::${f.lastModified}`, f);
      }
      const seenKeys = new Set(existingByKey.keys());
      let nextOrder =
        filesRef.current.reduce((max, f) => Math.max(max, f.customOrder), -1) + 1;
      let totalAdded = 0;
      let totalReattached = 0;
      let totalFailed = 0;
      let totalDuplicates = 0;
      let seq = filesRef.current.length;

      const showProgress = total > UPLOAD_CHUNK_SIZE;
      if (showProgress) {
        setUploadProgress({
          active: true,
          processed: 0,
          total,
          failed: 0,
          percent: 0,
        });
      }

      const processChunk = (startIdx: number) => {
        if (runToken !== uploadTokenRef.current) return;

        const endIdx = Math.min(startIdx + UPLOAD_CHUNK_SIZE, total);
        const chunkAdded: ManagedFile[] = [];
        const reattachedList: ManagedFile[] = [];

        for (let i = startIdx; i < endIdx; i++) {
          const file = incoming[i];
          try {
            if (!file || typeof file.name !== 'string') {
              totalFailed++;
              continue;
            }
            const key = `${file.name}::${file.size}::${file.lastModified}`;
            const existing = existingByKey.get(key);
            if (existing && !existing.file) {
              // Re-attach live File object to a metadata-only restored session item
              const hydrated: ManagedFile = {
                ...existing,
                file,
                mimeType: existing.mimeType || file.type || '',
                previewUrl:
                  existing.previewUrl ||
                  (isVectorImageFile(file.name, file.type)
                    ? createManagedFileFromFile(file, existing.customOrder, seq++).previewUrl
                    : undefined),
              };
              reattachedList.push(hydrated);
              existingByKey.set(key, hydrated);
              totalReattached++;
              continue;
            }
            if (seenKeys.has(key)) {
              totalDuplicates++;
              continue;
            }
            seenKeys.add(key);
            const managed = createManagedFileFromFile(file, nextOrder++, seq++);
            existingByKey.set(key, managed);
            chunkAdded.push(managed);
            totalAdded++;
          } catch {
            totalFailed++;
          }
        }

        if (chunkAdded.length > 0 || reattachedList.length > 0) {
          const reattachedMap = new Map(reattachedList.map((r) => [r.id, r]));
          const prevList = filesRef.current;
          const liveKeys = new Set(
            prevList.map((f) => `${f.originalName}::${f.size}::${f.lastModified}`)
          );
          let liveOrder = prevList.reduce((max, f) => Math.max(max, f.customOrder), -1) + 1;
          const uniqueChunk: ManagedFile[] = [];
          for (const item of chunkAdded) {
            const key = `${item.originalName}::${item.size}::${item.lastModified}`;
            if (liveKeys.has(key)) continue;
            liveKeys.add(key);
            uniqueChunk.push({ ...item, customOrder: liveOrder++ });
          }

          const updatedList = prevList.map((f) => reattachedMap.get(f.id) ?? f);
          const nextList =
            uniqueChunk.length > 0 ? [...updatedList, ...uniqueChunk] : updatedList;

          filesRef.current = nextList;
          setFiles(nextList);

          // Persist immediately (synchronous localStorage metadata + incremental IndexedDB put)
          // so even an instant mobile reload or WebView kill never drops uploaded files.
          saveMetaBackup(nextList);
          const toPersist = [...reattachedList, ...uniqueChunk];
          if (toPersist.length > 0) {
            void upsertSessionFiles(toPersist, {
              includeBlobs: nextList.length <= 25,
              preserveExisting: true,
            });
            enqueueThumbnails(toPersist, runToken);
          }
        }

        if (endIdx < total) {
          if (showProgress) {
            setUploadProgress({
              active: true,
              processed: endIdx,
              total,
              failed: totalFailed,
              percent: Math.round((endIdx / total) * 100),
            });
          }
          window.setTimeout(() => processChunk(endIdx), 0);
          return;
        }

        setUploadProgress(INITIAL_UPLOAD_PROGRESS);

        if (totalAdded > 0 || totalReattached > 0) {
          const extras: string[] = [];
          if (totalReattached > 0) {
            extras.push(t(`${totalReattached} ditautkan ulang`, `${totalReattached} re-linked`));
          }
          if (totalDuplicates > 0) {
            extras.push(t(`${totalDuplicates} duplikat dilewati`, `${totalDuplicates} duplicate skipped`));
          }
          if (totalFailed > 0) {
            extras.push(t(`${totalFailed} gagal dibaca`, `${totalFailed} unreadable skipped`));
          }
          if (rejectedFoldersCount > 0) {
            extras.push(
              t(
                `${rejectedFoldersCount} bukan file dilewati`,
                `${rejectedFoldersCount} non-file item skipped`
              )
            );
          }
          showNotice(
            'info',
            totalAdded > 0
              ? t(
                  `Menambahkan ${totalAdded} file${extras.length > 0 ? ` (${extras.join(', ')})` : ''}.`,
                  `Added ${totalAdded} file${totalAdded > 1 ? 's' : ''}${
                    extras.length > 0 ? ` (${extras.join(', ')})` : ''
                  }.`
                )
              : t(
                  `Menautkan ulang ${totalReattached} file untuk diunduh.`,
                  `Re-linked ${totalReattached} file${totalReattached > 1 ? 's' : ''} for download.`
                )
          );
        } else if (totalFailed > 0) {
          showNotice(
            'error',
            t(
              `Tidak dapat membaca ${totalFailed} file yang dipilih.`,
              `Could not read ${totalFailed} selected file${totalFailed > 1 ? 's' : ''}.`
            )
          );
        } else if (rejectedFoldersCount > 0) {
          showNotice(
            'error',
            t(
              `Mengabaikan ${rejectedFoldersCount} item bukan file. Hanya file satuan yang diterima.`,
              `Ignored ${rejectedFoldersCount} non-file item${rejectedFoldersCount > 1 ? 's' : ''}. Only individual files are accepted.`
            )
          );
        } else {
          showNotice(
            'info',
            t(
              'Semua file yang dipilih sudah ada di daftar.',
              'All selected files are already in the list.'
            )
          );
        }
      };

      processChunk(0);
    },
    [showNotice, enqueueThumbnails, t]
  );

  // Prevent browser from navigating/reloading when external files are dragged outside the dropbox
  useEffect(() => {
    const isFileDrag = (e: DragEvent) => {
      const types = Array.from(e.dataTransfer?.types ?? []);
      const hasFiles = types.includes('Files') || (e.dataTransfer?.files?.length ?? 0) > 0;
      return hasFiles && !types.includes(INTERNAL_DRAG_TYPE);
    };

    const onDragEnter = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsWindowDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
    };

    const onDragLeave = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsWindowDragging(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsWindowDragging(false);

      const dt = e.dataTransfer;
      if (!dt) return;
      const acceptedFiles: File[] = [];
      let rejectedFolders = 0;

      if (dt.items && dt.items.length > 0) {
        for (let i = 0; i < dt.items.length; i++) {
          const item = dt.items[i];
          if (item.kind !== 'file') continue;
          const entry =
            typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null;
          if (entry && entry.isDirectory) {
            rejectedFolders++;
            continue;
          }
          const file = item.getAsFile();
          if (file) acceptedFiles.push(file);
        }
      }
      if (acceptedFiles.length === 0 && rejectedFolders === 0 && dt.files && dt.files.length > 0) {
        for (let i = 0; i < dt.files.length; i++) {
          acceptedFiles.push(dt.files[i]);
        }
      }

      handleAddFiles(acceptedFiles, rejectedFolders);
    };

    const resetDrag = () => {
      dragDepthRef.current = 0;
      setIsWindowDragging(false);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragend', resetDrag);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('dragend', resetDrag);
    };
  }, [handleAddFiles]);

  const handleToggleSelect = useCallback((fileId: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, selected: !f.selected } : f))
    );
  }, []);

  const handleRangeSelect = useCallback((ids: string[], selected: boolean) => {
    if (ids.length === 0) return;
    const targetSet = new Set(ids);
    setFiles((prev) =>
      prev.map((f) => (targetSet.has(f.id) ? { ...f, selected } : f))
    );
  }, []);

  const handleInvertSelection = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const targetSet = new Set(ids);
    setFiles((prev) =>
      prev.map((f) => (targetSet.has(f.id) ? { ...f, selected: !f.selected } : f))
    );
  }, []);

  const handleVisibleIdsChange = useCallback((ids: string[]) => {
    visibleIdsRef.current = ids;
  }, []);

  const handleSelectAll = useCallback(() => {
    setFiles((prev) => prev.map((f) => ({ ...f, selected: true })));
  }, []);

  const handleDeselectAll = useCallback(() => {
    setFiles((prev) => prev.map((f) => ({ ...f, selected: false })));
  }, []);

  const handleSelectByExtension = useCallback(
    (ext: string) => {
      setFiles((prev) =>
        prev.map((f) => {
          const fExt = getNormalizedExtension(f.currentName) || '(none)';
          return { ...f, selected: fExt === ext };
        })
      );
      showNotice(
        'info',
        t(
          `Memilih file berekstensi ${ext === '(none)' ? 'tanpa ekstensi' : `.${ext.toUpperCase()}`}.`,
          `Selected files with ${ext === '(none)' ? 'no extension' : `.${ext.toUpperCase()}`}.`
        )
      );
    },
    [showNotice, t]
  );

  const handleRemoveFile = useCallback((fileId: string) => {
    const target = filesRef.current.find((f) => f.id === fileId);
    if (!target) return;
    revokePreviewUrl(target.previewUrl);
    const next = filesRef.current.filter((f) => f.id !== fileId);
    filesRef.current = next;
    setFiles(next);
    if (next.length === 0) {
      uploadTokenRef.current += 1;
      thumbnailQueueRef.current = [];
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      setUploadProgress(INITIAL_UPLOAD_PROGRESS);
      void clearSessionFiles();
    } else {
      saveMetaBackup(next);
      void deleteSessionFileIds([fileId]);
    }
  }, []);

  const handleRemoveSelected = useCallback(() => {
    const removedIds: string[] = [];
    const next: ManagedFile[] = [];
    for (const f of filesRef.current) {
      if (f.selected) {
        removedIds.push(f.id);
        revokePreviewUrl(f.previewUrl);
      } else {
        next.push(f);
      }
    }
    if (removedIds.length === 0) return;
    filesRef.current = next;
    setFiles(next);
    if (next.length === 0) {
      uploadTokenRef.current += 1;
      thumbnailQueueRef.current = [];
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      setUploadProgress(INITIAL_UPLOAD_PROGRESS);
      void clearSessionFiles();
    } else {
      saveMetaBackup(next);
      void deleteSessionFileIds(removedIds);
    }
    showNotice(
      'info',
      t(
        `Menghapus ${removedIds.length} file terpilih.`,
        `Removed ${removedIds.length} selected file${removedIds.length > 1 ? 's' : ''}.`
      )
    );
  }, [showNotice, t]);

  const handleClearAll = useCallback(() => {
    const count = filesRef.current.length;
    uploadTokenRef.current += 1;
    thumbnailQueueRef.current = [];
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    for (const f of filesRef.current) {
      revokePreviewUrl(f.previewUrl);
    }
    filesRef.current = [];
    setUploadProgress(INITIAL_UPLOAD_PROGRESS);
    setFiles([]);
    setUndoStack([]);
    setRedoStack([]);
    setLastZipBlob(null);
    setReport(null);
    void clearSessionFiles();
    if (count > 0) {
      showNotice(
        'info',
        t(
          `Semua ${count} file telah dihapus dari daftar.`,
          `Cleared all ${count} file${count === 1 ? '' : 's'} from the list.`
        )
      );
    }
  }, [showNotice, t]);

  const handleConfirmDelete = useCallback(() => {
    const mode = confirmDelete?.mode;
    setConfirmDelete(null);
    if (mode === 'all') {
      handleClearAll();
    } else if (mode === 'selected') {
      handleRemoveSelected();
    }
  }, [confirmDelete, handleClearAll, handleRemoveSelected]);

  const handleManualOverride = useCallback(
    (fileId: string, overrideName: string | undefined) => {
      const next = filesRef.current.map((f) =>
        f.id === fileId ? { ...f, manualOverride: overrideName } : f
      );
      filesRef.current = next;
      setFiles(next);
      scheduleMetadataPersist(next);
    },
    [scheduleMetadataPersist]
  );

  const handleInlineRename = useCallback(
    (fileId: string, nextFullName: string): { ok: boolean; error?: string } => {
      const currentFiles = filesRef.current;
      const target = currentFiles.find((f) => f.id === fileId);
      if (!target) {
        return { ok: false, error: t('File tidak ditemukan.', 'File not found.') };
      }

      const { ext } = splitFileName(target.currentName);
      const validity = validateFileName(nextFullName, ext);
      if (validity.status !== 'ok') {
        return {
          ok: false,
          error:
            getReasonLabel(validity.reason, lang) ||
            t('Nama file tidak valid.', 'Invalid file name.'),
        };
      }

      const lowerCandidate = nextFullName.toLowerCase();
      const duplicate = currentFiles.find(
        (f) => f.id !== fileId && f.currentName.toLowerCase() === lowerCandidate
      );
      if (duplicate) {
        return {
          ok: false,
          error: t('Nama file ini sudah digunakan.', 'A file with this name already exists.'),
        };
      }

      if (target.currentName === nextFullName) {
        return { ok: true };
      }

      const previousName = target.currentName;
      const now = Date.now();
      const historyId = generateId('hist_inline');

      const updated: ManagedFile = {
        ...target,
        currentName: nextFullName,
        manualOverride: undefined,
      };
      // Update currentName only — originalName, extension, type, size, previewUrl, and File object stay untouched
      const nextList = currentFiles.map((f) => (f.id === fileId ? updated : f));
      filesRef.current = nextList;
      setFiles(nextList);
      saveMetaBackup(nextList);
      void upsertSessionFiles([updated], { includeBlobs: false, preserveExisting: true });

      setUndoStack((prev) => [
        {
          id: generateId('undo'),
          historyId,
          label: 'Inline Rename',
          timestamp: now,
          changes: [{ fileId, beforeName: previousName, afterName: nextFullName }],
        },
        ...prev,
      ]);
      setRedoStack([]);
      showNotice(
        'info',
        t(`Nama diubah menjadi "${nextFullName}".`, `Renamed to "${nextFullName}".`)
      );
      return { ok: true };
    },
    [showNotice, t, lang]
  );

  const handleMoveCustomOrder = useCallback(
    (fileId: string, direction: 'up' | 'down') => {
      setSettings((prev) => (prev.sortField === 'custom' ? prev : { ...prev, sortField: 'custom' }));
      const sorted = [...filesRef.current].sort((a, b) => a.customOrder - b.customOrder);
      const idx = sorted.findIndex((f) => f.id === fileId);
      if (idx === -1) return;
      const target = direction === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= sorted.length) return;
      const nextOrderA = sorted[target].customOrder;
      const nextOrderB = sorted[idx].customOrder;
      const next = filesRef.current.map((f) => {
        if (f.id === sorted[idx].id) return { ...f, customOrder: nextOrderA };
        if (f.id === sorted[target].id) return { ...f, customOrder: nextOrderB };
        return f;
      });
      filesRef.current = next;
      setFiles(next);
      scheduleMetadataPersist(next);
    },
    [scheduleMetadataPersist]
  );

  const handleReorderFiles = useCallback(
    (draggedId: string, targetId: string) => {
      const orderedIds = previewRows.map((r) => r.fileId);
      const orderMap = reorderFileOrderMap(orderedIds, draggedId, targetId);
      if (!orderMap) return;
      setSettings((prev) => (prev.sortField === 'custom' ? prev : { ...prev, sortField: 'custom' }));
      const next = filesRef.current.map((f) => {
        const nextOrder = orderMap.get(f.id);
        return nextOrder !== undefined ? { ...f, customOrder: nextOrder } : f;
      });
      filesRef.current = next;
      setFiles(next);
      scheduleMetadataPersist(next);
    },
    [previewRows, scheduleMetadataPersist]
  );

  const handleResetAllRules = useCallback(() => {
    setPipeline(createDefaultPipelineConfig());
    setFiles((prev) => prev.map((f) => ({ ...f, manualOverride: undefined })));
    showNotice('info', t('Semua aturan rename telah direset.', 'All rename rules have been reset.'));
  }, [showNotice, t]);

  const handleSaveTemplate = useCallback(
    (tpl: SavedTemplate) => {
      setSavedTemplates((prev) => {
        const idx = prev.findIndex((x) => x.id === tpl.id);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = tpl;
          return copy;
        }
        return [tpl, ...prev];
      });
      showNotice('info', t(`Template "${tpl.name}" disimpan.`, `Saved template "${tpl.name}".`));
    },
    [showNotice, t]
  );

  const handleDeleteTemplate = useCallback(
    (id: string) => {
      setSavedTemplates((prev) => prev.filter((item) => item.id !== id));
      showNotice('info', t('Template dihapus.', 'Template deleted.'));
    },
    [showNotice, t]
  );

  const handleExportPresets = useCallback(() => {
    const json = buildPresetExportJson(pipeline, settings, savedTemplates);
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerTextDownload(
      json,
      `batch-rename-presets-${dateStamp}.json`,
      'application/json;charset=utf-8;'
    );
    showNotice(
      'info',
      t(
        'Preset aturan & template berhasil diekspor ke JSON.',
        'Rule presets and custom templates exported to JSON.'
      )
    );
  }, [pipeline, settings, savedTemplates, showNotice, t]);

  const handleImportPresets = useCallback(
    (rawJson: string) => {
      const result = parseAndValidatePresetImport(rawJson);
      if (result.ok === false) {
        const msg =
          result.errorKey === 'unsupported-version'
            ? t('Versi file preset tidak didukung.', 'Preset file version is not supported.')
            : result.errorKey === 'invalid-json'
              ? t('File JSON tidak valid atau rusak.', 'Invalid or corrupted JSON file.')
              : t(
                  'Format file bukan ekspor preset Batch Rename.',
                  'File is not a valid Batch Rename preset export.'
                );
        showNotice('error', msg);
        return;
      }

      setPipeline(result.pipeline);
      if (Object.keys(result.settingsPatch).length > 0) {
        setSettings((prev) => ({ ...prev, ...result.settingsPatch }));
      }
      if (result.templates.length > 0) {
        setSavedTemplates((prev) => {
          const byId = new Map(prev.map((item) => [item.id, item]));
          for (const tpl of result.templates) {
            if (!byId.get(tpl.id)?.isPreset) {
              byId.set(tpl.id, tpl);
            }
          }
          return Array.from(byId.values());
        });
      }
      showNotice(
        'info',
        t(
          `Preset berhasil diimpor (${result.ruleCount} aturan aktif, ${result.templates.length} template).`,
          `Presets imported (${result.ruleCount} active rule${result.ruleCount === 1 ? '' : 's'}, ${result.templates.length} template${result.templates.length === 1 ? '' : 's'}).`
        )
      );
    },
    [showNotice, t]
  );

  // Batch Rename Execution + Flat ZIP Generation
  const handleApplyRename = useCallback(async () => {
    if (filesRef.current.length === 0) {
      showNotice(
        'info',
        t(
          'Unggah file terlebih dahulu sebelum menerapkan rename.',
          'Upload files first before applying rename.'
        )
      );
      return;
    }

    const selectedRows = previewRows.filter((r) => r.file.selected);
    if (selectedRows.length === 0) {
      showNotice(
        'error',
        t(
          'Pilih minimal satu file sebelum menerapkan rename.',
          'Select at least one file before applying rename.'
        )
      );
      return;
    }

    const canSkipConflicts = settings.conflictStrategy === 'skip';
    const hardInvalid = selectedRows.filter(
      (r) => r.status === 'invalid' || r.status === 'empty' || r.status === 'permission-denied' || r.status === 'error'
    );
    const conflictRows = selectedRows.filter(
      (r) => r.status === 'duplicate' || r.status === 'conflict'
    );

    if (hardInvalid.length > 0) {
      setStatusFilter('issues');
      showNotice(
        'error',
        t(
          `Perbaiki ${hardInvalid.length} nama file yang tidak valid sebelum menerapkan.`,
          `Resolve ${hardInvalid.length} invalid or blocked file name${hardInvalid.length > 1 ? 's' : ''} before applying.`
        )
      );
      return;
    }

    if (conflictRows.length > 0 && !canSkipConflicts) {
      setStatusFilter('issues');
      showNotice(
        'error',
        t(
          `Selesaikan ${conflictRows.length} nama duplikat/konflik, atau aktifkan lewati konflik di Pengaturan.`,
          `Resolve ${conflictRows.length} duplicate/conflicting name${conflictRows.length > 1 ? 's' : ''}, or enable auto-resolve/skip in Advanced Settings.`
        )
      );
      return;
    }

    const readyRows = selectedRows.filter((r) => r.status === 'ready');
    if (readyRows.length === 0) {
      if (inlineRenamedCount > 0) {
        await downloadRenamedZipRef.current();
        return;
      }
      showNotice(
        'info',
        anyFeatureEnabled
          ? t(
              'Tidak ada file yang perlu diubah — nama file sudah sesuai dengan aturan aktif.',
              'No files need changes — all selected names already match the active rules.'
            )
          : t(
              'Tidak ada perubahan nama file untuk diterapkan.',
              'No files have pending name changes to apply.'
            )
      );
      return;
    }

    const startedAt = performance.now();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const chunkSize = Math.max(10, settings.chunkSize);
    const opLabel = describeActiveOperations(pipeline);

    setProcessing({
      active: true,
      phase: t('Memvalidasi dan mengganti nama file…', 'Validating and renaming batch…'),
      completed: 0,
      total: selectedRows.length,
      success: 0,
      failed: 0,
      skipped: 0,
      percent: 0,
      currentFile: '',
    });

    const items: ExecutionItemResult[] = [];
    const undoChanges: UndoStackEntry['changes'] = [];
    const renamedMap = new Map<string, string>();
    let success = 0;
    let failed = 0;
    let skipped = 0;
    let unchanged = 0;
    let cancelled = false;

    try {
      for (let i = 0; i < selectedRows.length; i++) {
        if (controller.signal.aborted) {
          cancelled = true;
          break;
        }
        const row = selectedRows[i];
        const { ext: origExt } = splitFileName(row.oldName);

        if (row.status === 'ready') {
          items.push({
            fileId: row.fileId,
            originalName: row.oldName,
            newName: row.newName,
            originalExt: origExt,
            result: 'success',
          });
          undoChanges.push({
            fileId: row.fileId,
            beforeName: row.oldName,
            afterName: row.newName,
          });
          renamedMap.set(row.fileId, row.newName);
          success++;
        } else if (row.status === 'duplicate' || row.status === 'conflict') {
          items.push({
            fileId: row.fileId,
            originalName: row.oldName,
            newName: row.newName,
            originalExt: origExt,
            result: 'skipped',
            message: row.reason || 'Skipped due to conflict strategy.',
          });
          skipped++;
        } else if (row.status === 'unchanged') {
          items.push({
            fileId: row.fileId,
            originalName: row.oldName,
            newName: row.oldName,
            originalExt: origExt,
            result: 'unchanged',
          });
          unchanged++;
        } else {
          items.push({
            fileId: row.fileId,
            originalName: row.oldName,
            newName: row.newName,
            originalExt: origExt,
            result: 'failed',
            message: row.reason || 'Validation failed.',
          });
          failed++;
        }

        if ((i + 1) % chunkSize === 0 || i === selectedRows.length - 1) {
          setProcessing({
            active: true,
            phase: t('Memproses antrean file…', 'Processing file queue…'),
            completed: i + 1,
            total: selectedRows.length,
            success,
            failed,
            skipped,
            percent: Math.round(((i + 1) / selectedRows.length) * 50),
            currentFile: row.newName,
          });
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      }

      if (cancelled) {
        showNotice(
          'info',
          t(
            'Proses dibatalkan. Tidak ada nama file yang diubah.',
            'Processing cancelled. No file names were changed.'
          )
        );
        setProcessing(INITIAL_PROC_STATE);
        return;
      }

      // Build flat ZIP containing ONLY the renamed copies (no folders, exact original file bytes)
      const zipEntries = previewRows
        .filter((r) => renamedMap.has(r.fileId) && r.file.file)
        .map((r) => ({
          file: r.file,
          targetName: renamedMap.get(r.fileId)!,
        }));

      let generatedZip: Blob | null = null;
      if (zipEntries.length > 0) {
        setProcessing((prev) => ({
          ...prev,
          phase: t('Menyiapkan arsip ZIP untuk ditinjau…', 'Packaging ZIP archive for review…'),
          percent: 55,
        }));
        generatedZip = await buildFlatRenamedZip(zipEntries, {
          signal: controller.signal,
          chunkSize,
          onProgress: (p) => {
            setProcessing((prev) => ({
              ...prev,
              percent: Math.max(55, p.percent),
              currentFile: p.currentFile,
            }));
          },
        });
      }

      const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
      const reportId = generateId('rep');
      const historyId = generateId('hist');
      const now = Date.now();

      // Update active workspace names and clear overrides & active transformation so preview reflects completed state cleanly
      const updatedAfterBatch = filesRef.current.map((f) => {
        const nextName = renamedMap.get(f.id);
        if (!nextName) return f;
        return {
          ...f,
          currentName: nextName,
          manualOverride: undefined,
        };
      });
      filesRef.current = updatedAfterBatch;
      setFiles(updatedAfterBatch);
      scheduleMetadataPersist(updatedAfterBatch);

      // Preserve all user rule values; only pause numbering/template toggles to avoid accidental double-numbering
      setPipeline((prev) => ({
        ...prev,
        numbering: { ...prev.numbering, enabled: false },
        template: { ...prev.template, enabled: false },
      }));

      const newReport: ProcessingReport = {
        id: reportId,
        timestamp: now,
        operationType: opLabel,
        totalSelected: selectedRows.length,
        totalSuccess: success,
        totalFailed: failed,
        totalSkipped: skipped,
        totalUnchanged: unchanged,
        durationMs,
        items,
        outputMethod: generatedZip ? 'zip' : 'session',
      };

      const historyEntry: HistoryEntry = {
        id: historyId,
        timestamp: now,
        operationType: opLabel,
        totalProcessed: selectedRows.length,
        totalSuccess: success,
        totalFailed: failed,
        totalSkipped: skipped,
        status: failed > 0 ? (success > 0 ? 'Partial' : 'Failed') : 'Completed',
        items,
      };

      setHistory((prev) => [historyEntry, ...prev]);
      if (undoChanges.length > 0) {
        setUndoStack((prev) => [
          {
            id: generateId('undo'),
            historyId,
            label: opLabel,
            timestamp: now,
            changes: undoChanges,
          },
          ...prev,
        ]);
        setRedoStack([]);
      }

      setLastZipBlob(generatedZip);
      setLastZipDate(new Date(now).toISOString().slice(0, 10));
      setReport(newReport);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        showNotice(
          'info',
          t(
            'Proses dibatalkan dengan aman. Nama asli dipertahankan.',
            'Processing cancelled safely. Original names were kept.'
          )
        );
      } else {
        const message =
          err instanceof Error
            ? err.message
            : t('Terjadi kesalahan tak terduga saat memproses.', 'Unexpected processing error.');
        showNotice('error', message);
      }
    } finally {
      abortControllerRef.current = null;
      setProcessing(INITIAL_PROC_STATE);
    }
  }, [previewRows, settings, pipeline, showNotice, scheduleMetadataPersist, t, anyFeatureEnabled, inlineRenamedCount]);

  const handleCancelProcessing = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const handleDownloadZip = useCallback(() => {
    if (!lastZipBlob) {
      showNotice(
        'error',
        t('Belum ada arsip ZIP yang tersedia.', 'No ZIP archive is available yet.')
      );
      return;
    }
    const finalName = sanitizeZipFileName(settings.zipFileName, lastZipDate);
    triggerBlobDownload(lastZipBlob, finalName);
  }, [lastZipBlob, settings.zipFileName, lastZipDate, showNotice, t]);

  const handleSaveToLocalFolder = useCallback(async () => {
    if (!report) return;
    if (!folderPickerSupported) {
      showNotice(
        'error',
        t(
          'Browser ini belum mendukung simpan langsung ke folder. Gunakan tombol Unduh ZIP.',
          'This browser does not support direct local folder saving. Use Download ZIP instead.'
        )
      );
      return;
    }

    const fileById = new Map(filesRef.current.map((f) => [f.id, f]));
    const saveItems = report.items
      .filter((item) => item.result === 'success')
      .map((item) => ({
        file: fileById.get(item.fileId),
        targetName: item.newName,
      }))
      .filter((entry): entry is { file: ManagedFile; targetName: string } =>
        Boolean(entry.file && entry.file.file)
      );

    if (saveItems.length === 0) {
      showNotice(
        'error',
        t(
          'Tidak ada data file aktif yang bisa disimpan ke folder.',
          'No active file data available to save to a local folder.'
        )
      );
      return;
    }

    setSavingToFolder(true);
    try {
      const result = await saveRenamedFilesToLocalFolder(saveItems);
      showNotice(
        result.failed > 0 ? 'error' : 'info',
        result.failed > 0
          ? t(
              `Menyimpan ${result.saved} file ke folder "${result.folderName || 'terpilih'}" (${result.failed} gagal).`,
              `Saved ${result.saved} file${result.saved === 1 ? '' : 's'} to "${result.folderName || 'selected folder'}" (${result.failed} failed).`
            )
          : t(
              `Berhasil menyimpan ${result.saved} file ke folder "${result.folderName || 'terpilih'}".`,
              `Saved ${result.saved} file${result.saved === 1 ? '' : 's'} directly to "${result.folderName || 'selected folder'}".`
            )
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        showNotice('info', t('Pemilihan folder dibatalkan.', 'Folder selection cancelled.'));
      } else {
        showNotice(
          'error',
          t(
            'Gagal menyimpan ke folder lokal. Coba gunakan Unduh ZIP.',
            'Failed to save to the local folder. Try downloading the ZIP instead.'
          )
        );
      }
    } finally {
      setSavingToFolder(false);
    }
  }, [report, folderPickerSupported, showNotice, t]);

  const handleDownloadRenamedZip = useCallback(async () => {
    const targetFiles = filesRef.current.filter(
      (f) => f.currentName !== f.originalName && Boolean(f.file)
    );
    if (targetFiles.length === 0) {
      showNotice(
        'error',
        t(
          'Tidak ada file hasil rename dengan data aktif untuk ditinjau.',
          'No renamed files with active file data are available to review.'
        )
      );
      return;
    }

    const startedAt = performance.now();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setProcessing({
      active: true,
      phase: t('Menyiapkan pratinjau dan arsip ZIP…', 'Preparing review and ZIP archive…'),
      completed: 0,
      total: targetFiles.length,
      success: targetFiles.length,
      failed: 0,
      skipped: 0,
      percent: 25,
      currentFile: targetFiles[0].currentName,
    });

    try {
      const zipEntries = targetFiles.map((file) => ({
        file,
        targetName: file.currentName,
      }));
      const zipBlob = await buildFlatRenamedZip(zipEntries, {
        signal: controller.signal,
        chunkSize: Math.max(10, settings.chunkSize),
        onProgress: (p) => {
          setProcessing((prev) => ({
            ...prev,
            completed: Math.max(1, Math.round((p.percent / 100) * targetFiles.length)),
            percent: Math.max(25, p.percent),
            currentFile: p.currentFile,
          }));
        },
      });
      const now = Date.now();
      setLastZipBlob(zipBlob);
      setLastZipDate(new Date(now).toISOString().slice(0, 10));

      const items: ExecutionItemResult[] = targetFiles.map((f) => ({
        fileId: f.id,
        originalName: f.originalName,
        newName: f.currentName,
        originalExt: splitFileName(f.originalName).ext,
        result: 'success',
      }));

      const reviewReport: ProcessingReport = {
        id: generateId('rev'),
        timestamp: now,
        operationType: 'Review',
        totalSelected: targetFiles.length,
        totalSuccess: targetFiles.length,
        totalFailed: 0,
        totalSkipped: 0,
        totalUnchanged: Math.max(0, filesRef.current.length - targetFiles.length),
        durationMs: Math.max(1, Math.round(performance.now() - startedAt)),
        items,
        outputMethod: 'zip',
      };
      setReport(reviewReport);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        showNotice('info', t('Pembuatan arsip ZIP dibatalkan.', 'ZIP packaging cancelled.'));
      } else {
        const message =
          err instanceof Error
            ? err.message
            : t('Gagal membuat arsip ZIP.', 'Failed to build ZIP archive.');
        showNotice('error', message);
      }
    } finally {
      abortControllerRef.current = null;
      setProcessing(INITIAL_PROC_STATE);
    }
  }, [settings.chunkSize, showNotice, t]);

  useEffect(() => {
    downloadRenamedZipRef.current = handleDownloadRenamedZip;
  }, [handleDownloadRenamedZip]);

  const handleAutoFixConflicts = useCallback(() => {
    setSettings((prev) => ({ ...prev, conflictStrategy: 'auto-number' }));
    showNotice(
      'info',
      t(
        'Konflik diperbaiki otomatis dengan penomoran.',
        'Conflicts auto-resolved with numbering.'
      )
    );
  }, [showNotice, t]);

  const handleDownloadSingleFile = useCallback(
    (fileId: string) => {
      const target = filesRef.current.find((f) => f.id === fileId);
      if (!target || !target.file) {
        showNotice(
          'error',
          t(
            'Data file asli tidak tersedia untuk diunduh. Silakan unggah ulang file.',
            'Original file data is not available for download. Please re-upload the file.'
          )
        );
        return;
      }
      triggerBlobDownload(target.file, target.currentName);
      showNotice(
        'info',
        t(`Mengunduh "${target.currentName}".`, `Downloaded "${target.currentName}".`)
      );
    },
    [showNotice, t]
  );

  const handleUndoLast = useCallback(() => {
    if (undoStack.length === 0) return;
    const [latest, ...rest] = undoStack;

    // Validate no name conflict when reverting
    const revertMap = new Map(latest.changes.map((c) => [c.fileId, c.beforeName]));
    const existingOther = new Set(
      files.filter((f) => !revertMap.has(f.id)).map((f) => f.currentName.toLowerCase())
    );
    const conflict = latest.changes.find((c) => existingOther.has(c.beforeName.toLowerCase()));
    if (conflict) {
      showNotice(
        'error',
        t(
          `Tidak dapat mengurungkan: "${conflict.beforeName}" bentrok dengan file lain.`,
          `Cannot undo: "${conflict.beforeName}" conflicts with another file.`
        )
      );
      return;
    }

    const nextAfterUndo = filesRef.current.map((f) => {
      const before = revertMap.get(f.id);
      return before ? { ...f, currentName: before, manualOverride: undefined } : f;
    });
    filesRef.current = nextAfterUndo;
    setFiles(nextAfterUndo);
    scheduleMetadataPersist(nextAfterUndo);
    setUndoStack(rest);
    setRedoStack((prev) => [latest, ...prev]);
    setHistory((prev) =>
      prev.map((h) => (h.id === latest.historyId ? { ...h, status: 'Undone', undone: true } : h))
    );
    showNotice(
      'info',
      t(
        `Mengurungkan perubahan (${latest.changes.length} file dipulihkan).`,
        `Undid "${latest.label}" (${latest.changes.length} files restored).`
      )
    );
  }, [undoStack, files, showNotice, scheduleMetadataPersist, t]);

  const handleRedoLast = useCallback(() => {
    if (redoStack.length === 0) return;
    const [next, ...rest] = redoStack;
    const applyMap = new Map(next.changes.map((c) => [c.fileId, c.afterName]));

    const existingOther = new Set(
      files.filter((f) => !applyMap.has(f.id)).map((f) => f.currentName.toLowerCase())
    );
    const conflict = next.changes.find((c) => existingOther.has(c.afterName.toLowerCase()));
    if (conflict) {
      showNotice(
        'error',
        t(
          `Tidak dapat mengulangi: "${conflict.afterName}" bentrok dengan file lain.`,
          `Cannot redo: "${conflict.afterName}" conflicts with another file.`
        )
      );
      return;
    }

    const nextAfterRedo = filesRef.current.map((f) => {
      const after = applyMap.get(f.id);
      return after ? { ...f, currentName: after, manualOverride: undefined } : f;
    });
    filesRef.current = nextAfterRedo;
    setFiles(nextAfterRedo);
    scheduleMetadataPersist(nextAfterRedo);
    setRedoStack(rest);
    setUndoStack((prev) => [next, ...prev]);
    setHistory((prev) =>
      prev.map((h) => (h.id === next.historyId ? { ...h, status: 'Completed', undone: false } : h))
    );
    showNotice(
      'info',
      t(
        `Mengulangi perubahan (${next.changes.length} file diperbarui).`,
        `Redid "${next.label}" (${next.changes.length} files updated).`
      )
    );
  }, [redoStack, files, showNotice, scheduleMetadataPersist, t]);

  const handleRestoreHistoryEntry = useCallback(
    (entry: HistoryEntry) => {
      const successItems = entry.items.filter((i) => i.result === 'success');
      if (successItems.length === 0) {
        showNotice(
          'info',
          t(
            'Entri riwayat ini tidak memiliki file yang diubah.',
            'This history entry has no renamed files to restore.'
          )
        );
        return;
      }

      const fileIds = new Set(files.map((f) => f.id));
      const matched = successItems.filter((i) => fileIds.has(i.fileId));
      if (matched.length === 0) {
        showNotice(
          'error',
          t(
            'File tersebut sudah tidak ada di sesi ini. Unggah ulang file untuk memulihkannya.',
            'Those files are no longer loaded in the current session. Re-upload the files to restore them.'
          )
        );
        return;
      }

      const restoreMap = new Map(matched.map((m) => [m.fileId, m.originalName]));
      const existingOther = new Set(
        files.filter((f) => !restoreMap.has(f.id)).map((f) => f.currentName.toLowerCase())
      );
      const conflict = matched.find((m) => existingOther.has(m.originalName.toLowerCase()));
      if (conflict) {
        showNotice(
          'error',
          t(
            `Pemulihan diblokir: "${conflict.originalName}" sudah ada.`,
            `Restore blocked: "${conflict.originalName}" already exists.`
          )
        );
        return;
      }

      const nextAfterRestore = filesRef.current.map((f) => {
        const restored = restoreMap.get(f.id);
        return restored ? { ...f, currentName: restored, manualOverride: undefined } : f;
      });
      filesRef.current = nextAfterRestore;
      setFiles(nextAfterRestore);
      scheduleMetadataPersist(nextAfterRestore);
      setActiveCategory('quick');
      showNotice(
        'info',
        t(
          `Memulihkan ${matched.length} file ke nama sebelumnya.`,
          `Restored ${matched.length} file${matched.length > 1 ? 's' : ''} to their previous names.`
        )
      );
    },
    [files, showNotice, scheduleMetadataPersist, t]
  );

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    showNotice('info', t('Riwayat rename dihapus.', 'Rename history cleared.'));
  }, [showNotice, t]);

  // Global keyboard shortcuts: Ctrl/Cmd+Z (Undo), Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y (Redo), Ctrl/Cmd+A (Select visible files)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const key = (e.key || '').toLowerCase();

      if (key === 'z' && !e.shiftKey) {
        if (undoStack.length > 0 && !processing.active) {
          e.preventDefault();
          handleUndoLast();
        }
        return;
      }

      if ((key === 'z' && e.shiftKey) || key === 'y') {
        if (redoStack.length > 0 && !processing.active) {
          e.preventDefault();
          handleRedoLast();
        }
        return;
      }

      if (key === 'a' && !e.shiftKey) {
        if (
          filesRef.current.length > 0 &&
          activeCategory !== 'guide' &&
          activeCategory !== 'history' &&
          !report &&
          !processing.active &&
          !confirmDelete
        ) {
          e.preventDefault();
          const ids =
            visibleIdsRef.current.length > 0
              ? visibleIdsRef.current
              : filesRef.current.map((f) => f.id);
          handleRangeSelect(ids, true);
          showNotice(
            'info',
            t(
              `Memilih semua ${ids.length} file yang tampil (Ctrl+A).`,
              `Selected all ${ids.length} visible file${ids.length === 1 ? '' : 's'} (Ctrl+A).`
            )
          );
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    undoStack.length,
    redoStack.length,
    processing.active,
    activeCategory,
    report,
    confirmDelete,
    handleUndoLast,
    handleRedoLast,
    handleRangeSelect,
    showNotice,
    t,
  ]);

  const applyBadgeCount = summary.ready > 0 ? summary.ready : inlineRenamedCount;
  const canApply =
    !processing.active &&
    (summary.ready > 0 ||
      inlineRenamedCount > 0 ||
      anyFeatureEnabled ||
      (files.length > 0 && selectedCount > 0 && summary.blockingCount > 0));

  return (
    <div className="relative min-h-screen flex flex-col bg-canvas text-ink">
      <div
        aria-hidden="true"
        data-testid="watermark-layer"
        className="watermark-layer fixed inset-0 z-[5] pointer-events-none select-none"
      />
      {/* Top Bar — responsive across phone, iPad, and desktop */}
      <header className="sticky top-0 z-30 h-14 bg-surface/90 backdrop-blur-md border-b border-hairline px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8 transition-colors">
        {/* Zone 1: Single-line Brand wordmark */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label={t('Buka menu navigasi', 'Open navigation menu')}
            className="lg:hidden p-2 -ml-1.5 sm:-ml-2 text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-lg cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveCategory('quick');
            }}
            className="text-[16px] sm:text-[17px] font-bold tracking-tight text-ink hover:text-accent transition-colors whitespace-nowrap shrink-0"
          >
            Batch Rename
          </a>
        </div>

        {/* Zone 2: 4 concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium text-ink-secondary">
          <button
            type="button"
            onClick={() => setActiveCategory('quick')}
            className={`whitespace-nowrap shrink-0 hover:text-ink transition-colors cursor-pointer ${
              activeCategory === 'quick' ? 'text-ink underline underline-offset-8 decoration-accent decoration-2' : ''
            }`}
          >
            {t('Ruang Kerja', 'Workspace')}
          </button>
          <button
            type="button"
            onClick={() => setActiveCategory('templates')}
            className={`whitespace-nowrap shrink-0 hover:text-ink transition-colors cursor-pointer ${
              activeCategory === 'templates' ? 'text-ink underline underline-offset-8 decoration-accent decoration-2' : ''
            }`}
          >
            {t('Template', 'Templates')}
          </button>
          <button
            type="button"
            onClick={() => setActiveCategory('history')}
            className={`whitespace-nowrap shrink-0 hover:text-ink transition-colors cursor-pointer ${
              activeCategory === 'history' ? 'text-ink underline underline-offset-8 decoration-accent decoration-2' : ''
            }`}
          >
            {t('Riwayat', 'History')}
          </button>
          <button
            type="button"
            onClick={() => setActiveCategory('settings')}
            className={`whitespace-nowrap shrink-0 hover:text-ink transition-colors cursor-pointer ${
              activeCategory === 'settings' ? 'text-ink underline underline-offset-8 decoration-accent decoration-2' : ''
            }`}
          >
            {t('Pengaturan', 'Settings')}
          </button>
          <button
            type="button"
            data-testid="top-nav-guide"
            onClick={() => setActiveCategory('guide')}
            className={`whitespace-nowrap shrink-0 hover:text-ink transition-colors cursor-pointer ${
              activeCategory === 'guide' ? 'text-ink underline underline-offset-8 decoration-accent decoration-2' : ''
            }`}
          >
            {t('Guide', 'Guide')}
          </button>
        </nav>

        {/* Zone 3: PWA install + Language toggle + primary action */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <PWAInstallButton />
          <LanguageToggle />
          <button
            type="button"
            data-testid="top-apply-button"
            onClick={handleApplyRename}
            disabled={!canApply}
            title={
              canApply
                ? t('Terapkan perubahan nama file', 'Apply file name changes')
                : t('Aktifkan minimal satu fitur rename terlebih dahulu', 'Enable at least one rename feature first')
            }
            className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              applyBadgeCount > 0 ? 'animate-apply-ready' : 'shadow-sm'
            }`}
          >
            <Play className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">
              {t('Terapkan Rename', 'Apply Rename')}
              {applyBadgeCount > 0 ? ` (${applyBadgeCount})` : ''}
            </span>
            <span className="sm:hidden">
              {t('Terapkan', 'Apply')}
              {applyBadgeCount > 0 ? ` (${applyBadgeCount})` : ''}
            </span>
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex-1 flex min-w-0">
        <Sidebar
          activeCategory={activeCategory}
          onSelect={setActiveCategory}
          activeIndicators={activeIndicators}
          historyCount={history.length}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
        />

        <main className="flex-1 min-w-0 p-3 sm:p-4 lg:p-6">
          <div className="max-w-6xl mx-auto space-y-4 sm:space-y-5">
            {/* Live Upload Progress Banner */}
            {uploadProgress.active && (
              <div
                role="status"
                aria-live="polite"
                data-testid="upload-progress-banner"
                className="px-4 py-3 rounded-xl border border-hairline bg-surface shadow-sm space-y-2 animate-panel-in"
              >
                <div className="flex items-center justify-between gap-3 text-xs text-ink tabular-nums">
                  <span className="font-medium">
                    {t('Memuat file…', 'Loading files…')} {uploadProgress.processed} / {uploadProgress.total}
                    {uploadProgress.failed > 0
                      ? ` (${uploadProgress.failed} ${t('gagal', 'failed')})`
                      : ''}
                  </span>
                  <span className="text-ink-secondary font-medium">{uploadProgress.percent}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-surface-subtle overflow-hidden">
                  <div
                    className="h-full progress-bar-animated transition-[width] duration-200 ease-out"
                    style={{ width: `${uploadProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {/* Guide / History View */}
            {activeCategory === 'guide' ? (
              <GuideView onNavigate={setActiveCategory} />
            ) : activeCategory === 'history' ? (
              <HistoryView
                history={history}
                canUndo={undoStack.length > 0}
                canRedo={redoStack.length > 0}
                onUndoLast={handleUndoLast}
                onRedoLast={handleRedoLast}
                onRestoreEntry={handleRestoreHistoryEntry}
                onClearHistory={handleClearHistory}
              />
            ) : (
              <>
                {/* Upload Area */}
                <FileDropZone
                  fileCount={files.length}
                  selectedCount={selectedCount}
                  onAddFiles={handleAddFiles}
                  onRemoveSelected={() => {
                    if (selectedCount > 0) setConfirmDelete({ mode: 'selected' });
                  }}
                  onClearAll={() => {
                    if (files.length > 0) setConfirmDelete({ mode: 'all' });
                  }}
                  compact={files.length > 0}
                />

                {/* Tool Configuration Panel */}
                <ToolPanels
                  activeCategory={activeCategory}
                  pipeline={pipeline}
                  onChangePipeline={setPipeline}
                  settings={settings}
                  onChangeSettings={setSettings}
                  savedTemplates={savedTemplates}
                  onSaveTemplate={handleSaveTemplate}
                  onDeleteTemplate={handleDeleteTemplate}
                  files={files}
                  onResetAllRules={handleResetAllRules}
                  onNavigate={setActiveCategory}
                  onExportPresets={handleExportPresets}
                  onImportPresets={handleImportPresets}
                />

                {/* Action & Safety Summary Bar */}
                {files.length > 0 && (
                  <div className="bg-surface border border-hairline rounded-xl px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3 animate-panel-in">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                      <span className="font-medium text-ink">
                        {summary.selected} {t('dipilih', 'selected')}
                      </span>
                      <span className="text-ok font-medium">
                        {summary.ready} {t('siap', 'ready')}
                      </span>
                      {summary.blockingCount > 0 && (
                        <span className="text-danger font-medium">
                          {summary.blockingCount}{' '}
                          {t(
                            'masalah menghambat',
                            summary.blockingCount === 1 ? 'issue blocking' : 'issues blocking'
                          )}
                        </span>
                      )}
                      {conflictCount > 0 && (
                        <button
                          type="button"
                          data-testid="auto-fix-conflicts-button"
                          onClick={handleAutoFixConflicts}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-accent bg-accent-soft border border-orange-200 rounded-lg hover:bg-orange-100 cursor-pointer whitespace-nowrap"
                        >
                          <Wand2 className="w-3.5 h-3.5" />
                          {t('Perbaiki Otomatis', 'Auto-Fix Conflicts')}
                        </button>
                      )}
                      <span className="text-ink-muted">
                        {summary.unchanged} {t('tetap', 'unchanged')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleUndoLast}
                        disabled={undoStack.length === 0}
                        title={t('Urungkan perubahan terakhir (Ctrl+Z)', 'Undo last change (Ctrl+Z)')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary border border-hairline rounded-lg hover:bg-surface-subtle disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                        {t('Urungkan', 'Undo')}
                      </button>
                      <button
                        type="button"
                        onClick={handleRedoLast}
                        disabled={redoStack.length === 0}
                        title={t('Ulangi perubahan (Ctrl+Shift+Z)', 'Redo change (Ctrl+Shift+Z)')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary border border-hairline rounded-lg hover:bg-surface-subtle disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <Redo2 className="w-3.5 h-3.5" />
                        {t('Ulangi', 'Redo')}
                      </button>
                      {rulesActive && (
                        <button
                          type="button"
                          onClick={handleResetAllRules}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {t('Batalkan Perubahan', 'Cancel Changes')}
                        </button>
                      )}
                      {inlineRenamedCount > 0 && (
                        <button
                          type="button"
                          data-testid="download-inline-renamed"
                          onClick={() => void handleDownloadRenamedZip()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-accent rounded-lg shadow-sm hover:bg-accent-hover cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {t(
                            `Tinjau & Unduh ZIP (${inlineRenamedCount})`,
                            `Review & Download ZIP (${inlineRenamedCount})`
                          )}
                        </button>
                      )}
                      {lastZipBlob && (
                        <button
                          type="button"
                          onClick={handleDownloadZip}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-accent bg-accent-soft rounded-lg hover:bg-orange-100 cursor-pointer whitespace-nowrap"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          {t('Unduh ZIP Terakhir', 'Download Last ZIP')}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Preview Table (always shown once files are uploaded) */}
                {files.length > 0 && (
                  <PreviewTable
                    rows={previewRows}
                    viewMode={viewMode}
                    onViewModeChange={setViewMode}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    extensionFilter={extensionFilter}
                    onExtensionFilterChange={setExtensionFilter}
                    statusFilter={statusFilter}
                    onStatusFilterChange={setStatusFilter}
                    sortField={settings.sortField}
                    onSortChange={(nextSort) =>
                      setSettings((prev) => ({ ...prev, sortField: nextSort }))
                    }
                    onToggleSelect={handleToggleSelect}
                    onSelectAll={handleSelectAll}
                    onDeselectAll={handleDeselectAll}
                    onInvertSelection={handleInvertSelection}
                    onRangeSelect={handleRangeSelect}
                    onSelectByExtension={handleSelectByExtension}
                    onManualOverride={handleManualOverride}
                    onInlineRename={handleInlineRename}
                    onDownloadFile={handleDownloadSingleFile}
                    onRemoveFile={handleRemoveFile}
                    onMoveCustomOrder={handleMoveCustomOrder}
                    onReorderFiles={handleReorderFiles}
                    minSizeKB={settings.minSizeKB}
                    maxSizeKB={settings.maxSizeKB}
                    dateFrom={settings.dateFrom}
                    dateTo={settings.dateTo}
                    conflictCount={conflictCount}
                    onAutoFixConflicts={handleAutoFixConflicts}
                    highlightDiff={highlightDiff}
                    onHighlightDiffChange={setHighlightDiff}
                    onVisibleIdsChange={handleVisibleIdsChange}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      <footer className="border-t border-hairline bg-surface px-4 lg:px-6 py-4 text-center">
        <p className="text-xs font-medium text-ink-secondary">
          © 2026 PT Artha Digital Works. All Rights Reserved.
        </p>
      </footer>

      {/* Global drag-and-drop overlay so dropping files anywhere never reloads the page */}
      {isWindowDragging && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center bg-accent/10 backdrop-blur-[2px] animate-modal-backdrop"
        >
          <div className="px-7 py-5 rounded-2xl border-2 border-dashed border-accent bg-surface shadow-lg text-center animate-modal-panel">
            <p className="text-base font-semibold text-accent">
              {t('Lepas file di mana saja untuk menambahkan', 'Drop files anywhere to add them')}
            </p>
            <p className="text-xs text-ink-secondary mt-1">
              {t(
                'Hanya file satuan — item bukan file dilewati otomatis',
                'Individual files only — non-file items are skipped safely'
              )}
            </p>
          </div>
        </div>
      )}

      {/* Floating Top Toast Notification — auto-dismisses after 5 seconds */}
      {notice && (
        <div
          key={notice.id}
          role={notice.type === 'error' ? 'alert' : 'status'}
          aria-live={notice.type === 'error' ? 'assertive' : 'polite'}
          data-testid="floating-toast"
          onMouseEnter={() => setNoticePaused(true)}
          onMouseLeave={() => setNoticePaused(false)}
          onFocus={() => setNoticePaused(true)}
          onBlur={() => setNoticePaused(false)}
          className={`toast-root fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,28rem)] rounded-xl border shadow-[0_12px_32px_rgba(23,28,38,0.14)] backdrop-blur-md overflow-hidden animate-toast-in ${
            notice.type === 'error'
              ? 'bg-danger-soft/95 border-red-200 text-danger'
              : 'bg-surface/95 border-hairline text-ink'
          }`}
        >
          <div className="flex items-start gap-2.5 px-4 py-3 text-sm">
            {notice.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 mt-0.5 text-accent shrink-0" />
            )}
            <span className="flex-1 min-w-0 leading-snug break-words">{notice.text}</span>
            <button
              type="button"
              data-testid="floating-toast-close"
              onClick={() => setNotice(null)}
              aria-label={t('Tutup pemberitahuan', 'Dismiss notification')}
              className="p-0.5 -mr-1 text-ink-muted hover:text-ink rounded-md cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="h-0.5 w-full bg-black/5">
            <div
              className={`toast-progress h-full ${
                notice.type === 'error' ? 'bg-danger' : 'bg-accent'
              }`}
            />
          </div>
        </div>
      )}

      {/* Confirm Delete Files Modal */}
      <ConfirmDeleteModal
        open={confirmDelete !== null}
        mode={confirmDelete?.mode ?? 'selected'}
        count={confirmDelete?.mode === 'all' ? files.length : selectedCount}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />

      {/* Batch Processing & Review-Before-Download Modal */}
      <ProcessingModal
        processing={processing}
        report={report}
        hasZipBlob={Boolean(lastZipBlob)}
        zipFileName={settings.zipFileName}
        onZipFileNameChange={(nextName) =>
          setSettings((prev) => ({ ...prev, zipFileName: nextName }))
        }
        canSaveToFolder={Boolean(
          report &&
            report.items.some(
              (item) =>
                item.result === 'success' &&
                files.some((f) => f.id === item.fileId && Boolean(f.file))
            )
        )}
        folderPickerSupported={folderPickerSupported}
        savingToFolder={savingToFolder}
        onSaveToFolder={() => void handleSaveToLocalFolder()}
        onCancelProcessing={handleCancelProcessing}
        onDownloadZip={handleDownloadZip}
        onDownloadSingleItem={handleDownloadSingleFile}
        onUndoLast={handleUndoLast}
        onCloseReport={() => setReport(null)}
      />

      {/* Website Copy Protection Floating Warning */}
      <ContentProtectionGuard />

      {/* PWA Offline Mode Notice */}
      <OfflineIndicator />
    </div>
  );
}

function LanguageToggle() {
  const { lang, setLang } = useLanguage();
  const nextLang = lang === 'id' ? 'en' : 'id';
  const label = lang === 'id' ? 'ID' : 'EN';
  const tooltip =
    lang === 'id' ? 'Ganti bahasa ke English (EN)' : 'Switch language to Bahasa Indonesia (ID)';

  return (
    <button
      type="button"
      data-testid="lang-toggle-button"
      onClick={() => setLang(nextLang)}
      title={tooltip}
      aria-label={tooltip}
      className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-ink-secondary bg-surface-subtle border border-hairline rounded-lg hover:bg-accent-soft hover:border-orange-200 hover:text-accent transition-all whitespace-nowrap shrink-0 cursor-pointer"
    >
      <Globe className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </button>
  );
}
