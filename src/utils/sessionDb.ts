import {
  createPreviewUrlForFile,
  getNormalizedExtension,
  isVectorImageFile,
  resolveFileTypeLabel,
} from './fileHelpers';
import type { ManagedFile } from './types';

const DB_NAME = 'rename_file_session_db_v1';
const DB_VERSION = 2;
const STORE_NAME = 'files';

const META_BACKUP_KEY = 'rename_file_meta_backup_v1';
const MAX_META_BACKUP_ITEMS = 200;

// Keep raw blob caching conservative so IndexedDB never stalls or causes mobile OOM reloads.
// Compressed JPEG thumbnails (~8 KB data URLs) are always persisted regardless of raw file size.
const MAX_BLOB_FILE_COUNT = 25;
const MAX_SINGLE_BLOB_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_TOTAL_BLOB_BYTES = 12 * 1024 * 1024; // 12 MB

export interface PersistedFileRecord {
  id: string;
  originalName: string;
  currentName: string;
  extension: string;
  type: string;
  size: number;
  mimeType: string;
  lastModified: number;
  selected: boolean;
  manualOverride?: string;
  permissionStatus: 'ok' | 'denied';
  customOrder: number;
  createdAt?: number;
  thumbnailDataUrl?: string;
  blob?: Blob;
}

type MetaBackupRecord = Omit<PersistedFileRecord, 'blob' | 'thumbnailDataUrl'>;

function openSessionDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function toMetaBackupRecord(f: ManagedFile): MetaBackupRecord {
  return {
    id: f.id,
    originalName: f.originalName,
    currentName: f.currentName,
    extension: f.extension || getNormalizedExtension(f.originalName),
    type: f.type || resolveFileTypeLabel(f.originalName, f.mimeType),
    size: f.size,
    mimeType: f.mimeType,
    lastModified: f.lastModified,
    selected: f.selected,
    manualOverride: f.manualOverride,
    permissionStatus: f.permissionStatus,
    customOrder: f.customOrder,
    createdAt: f.createdAt,
  };
}

export function saveMetaBackup(files: ManagedFile[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (files.length === 0) {
      window.localStorage.removeItem(META_BACKUP_KEY);
      return;
    }
    const ordered = [...files]
      .sort((a, b) => a.customOrder - b.customOrder)
      .slice(0, MAX_META_BACKUP_ITEMS)
      .map(toMetaBackupRecord);
    window.localStorage.setItem(META_BACKUP_KEY, JSON.stringify(ordered));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function clearMetaBackup(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(META_BACKUP_KEY);
  } catch {
    // Ignore restrictions
  }
}

function loadMetaBackup(): ManagedFile[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(META_BACKUP_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const restored: ManagedFile[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Partial<MetaBackupRecord>;
      if (typeof rec.id !== 'string' || typeof rec.originalName !== 'string') continue;
      const mimeType = typeof rec.mimeType === 'string' ? rec.mimeType : '';
      restored.push({
        id: rec.id,
        file: undefined,
        originalName: rec.originalName,
        currentName: typeof rec.currentName === 'string' ? rec.currentName : rec.originalName,
        extension:
          typeof rec.extension === 'string'
            ? rec.extension
            : getNormalizedExtension(rec.originalName),
        type:
          typeof rec.type === 'string' && rec.type
            ? rec.type
            : resolveFileTypeLabel(rec.originalName, mimeType),
        size:
          typeof rec.size === 'number' && Number.isFinite(rec.size) && rec.size >= 0
            ? rec.size
            : 0,
        mimeType,
        lastModified: typeof rec.lastModified === 'number' ? rec.lastModified : 0,
        selected: Boolean(rec.selected),
        manualOverride: typeof rec.manualOverride === 'string' ? rec.manualOverride : undefined,
        permissionStatus: rec.permissionStatus === 'denied' ? 'denied' : 'ok',
        customOrder: typeof rec.customOrder === 'number' ? rec.customOrder : restored.length,
        createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : undefined,
        previewUrl: undefined,
        processingStatus: 'ready',
      });
    }
    return restored.sort((a, b) => a.customOrder - b.customOrder);
  } catch {
    return [];
  }
}

function hydrateRecord(rec: PersistedFileRecord): ManagedFile {
  let restoredFile: File | undefined;
  if (rec.blob) {
    try {
      restoredFile = new File([rec.blob], rec.originalName, {
        type: rec.mimeType || rec.blob.type || '',
        lastModified: rec.lastModified || Date.now(),
      });
    } catch {
      restoredFile = undefined;
    }
  }
  const extension = rec.extension ?? getNormalizedExtension(rec.originalName);
  const type = rec.type || resolveFileTypeLabel(rec.originalName, rec.mimeType);
  const size =
    typeof rec.size === 'number' && Number.isFinite(rec.size) && rec.size >= 0
      ? rec.size
      : restoredFile
        ? restoredFile.size
        : 0;
  const mimeType = rec.mimeType || restoredFile?.type || '';
  const hasPersistedThumb =
    typeof rec.thumbnailDataUrl === 'string' && rec.thumbnailDataUrl.startsWith('data:image/');
  const previewUrl = hasPersistedThumb
    ? rec.thumbnailDataUrl
    : isVectorImageFile(rec.originalName, mimeType)
      ? createPreviewUrlForFile(restoredFile, rec.originalName, mimeType)
      : undefined;

  return {
    id: rec.id,
    file: restoredFile,
    originalName: rec.originalName,
    currentName: rec.currentName,
    extension,
    type,
    size,
    mimeType,
    lastModified: rec.lastModified || 0,
    selected: Boolean(rec.selected),
    manualOverride: rec.manualOverride,
    permissionStatus: rec.permissionStatus === 'denied' ? 'denied' : 'ok',
    customOrder: rec.customOrder,
    createdAt: rec.createdAt,
    previewUrl,
    processingStatus: 'ready',
  };
}

/**
 * Incrementally upsert records via store.put (never calls store.clear()).
 * Preserves existing blob and thumbnailDataUrl if the caller updates metadata only.
 */
export async function upsertSessionFiles(
  files: ManagedFile[],
  options: { includeBlobs?: boolean; preserveExisting?: boolean } = {}
): Promise<void> {
  if (files.length === 0) return;
  const db = await openSessionDb();
  if (!db) return;

  try {
    const cacheBlobs =
      options.includeBlobs !== false && files.length <= MAX_BLOB_FILE_COUNT;
    const preserveExisting = options.preserveExisting !== false;
    let totalBytes = 0;

    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);

      for (const f of files) {
        let blobToStore: Blob | undefined;
        if (
          cacheBlobs &&
          f.file &&
          f.size <= MAX_SINGLE_BLOB_BYTES &&
          totalBytes + f.size <= MAX_TOTAL_BLOB_BYTES
        ) {
          blobToStore = f.file;
          totalBytes += f.size;
        }
        const thumbToStore =
          typeof f.previewUrl === 'string' && f.previewUrl.startsWith('data:image/')
            ? f.previewUrl
            : undefined;

        const baseRecord: PersistedFileRecord = {
          id: f.id,
          originalName: f.originalName,
          currentName: f.currentName,
          extension: f.extension || getNormalizedExtension(f.originalName),
          type: f.type || resolveFileTypeLabel(f.originalName, f.mimeType),
          size: f.size,
          mimeType: f.mimeType,
          lastModified: f.lastModified,
          selected: f.selected,
          manualOverride: f.manualOverride,
          permissionStatus: f.permissionStatus,
          customOrder: f.customOrder,
          createdAt: f.createdAt,
          thumbnailDataUrl: thumbToStore,
          blob: blobToStore,
        };

        if (preserveExisting && (!thumbToStore || !blobToStore)) {
          const getReq = store.get(f.id);
          getReq.onsuccess = () => {
            const existing = getReq.result as PersistedFileRecord | undefined;
            if (existing) {
              if (!baseRecord.thumbnailDataUrl && existing.thumbnailDataUrl) {
                baseRecord.thumbnailDataUrl = existing.thumbnailDataUrl;
              }
              if (!baseRecord.blob && existing.blob) {
                baseRecord.blob = existing.blob;
              }
            }
            store.put(baseRecord);
          };
          getReq.onerror = () => {
            store.put(baseRecord);
          };
        } else {
          store.put(baseRecord);
        }
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore quota or IndexedDB restrictions gracefully
  } finally {
    db.close();
  }
}

export async function updateSessionThumbnail(
  id: string,
  thumbnailDataUrl: string
): Promise<void> {
  if (!id || !thumbnailDataUrl.startsWith('data:image/')) return;
  const db = await openSessionDb();
  if (!db) return;

  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const existing = req.result as PersistedFileRecord | undefined;
        if (existing) {
          existing.thumbnailDataUrl = thumbnailDataUrl;
          store.put(existing);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore quota or IndexedDB restrictions gracefully
  } finally {
    db.close();
  }
}

export async function deleteSessionFileIds(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openSessionDb();
  if (!db) return;

  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const id of ids) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore errors
  } finally {
    db.close();
  }
}

export async function loadSessionFiles(): Promise<ManagedFile[]> {
  const db = await openSessionDb();
  if (db) {
    try {
      const records = await new Promise<PersistedFileRecord[]>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as PersistedFileRecord[]) || []);
        req.onerror = () => resolve([]);
      });

      if (records.length > 0) {
        return records
          .sort((a, b) => a.customOrder - b.customOrder)
          .map(hydrateRecord);
      }
    } catch {
      // Fall through to localStorage metadata backup
    } finally {
      db.close();
    }
  }

  return loadMetaBackup();
}

export async function clearSessionFiles(): Promise<void> {
  clearMetaBackup();
  const db = await openSessionDb();
  if (!db) return;

  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Ignore errors
  } finally {
    db.close();
  }
}
