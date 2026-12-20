import type { ManagedFile } from './types';

interface DirectoryPickerWindow {
  showDirectoryPicker?: (options?: {
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<FileSystemDirectoryHandle>;
}

export function isDirectoryPickerSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as unknown as DirectoryPickerWindow).showDirectoryPicker === 'function';
}

export interface SaveToFolderItem {
  file: ManagedFile;
  targetName: string;
}

export interface SaveToFolderResult {
  saved: number;
  failed: number;
  folderName: string;
}

function sanitizeFlatEntryName(name: string): string {
  const cleaned = name.replace(/[/\\]+/g, '_').trim();
  return cleaned || 'unnamed_file';
}

/**
 * Prompts the user to pick a local directory via the File System Access API
 * and writes exact original file bytes under each renamed file name.
 */
export async function saveRenamedFilesToLocalFolder(
  items: SaveToFolderItem[],
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: { completed: number; total: number; currentFile: string }) => void;
  } = {}
): Promise<SaveToFolderResult> {
  const picker = (window as unknown as DirectoryPickerWindow).showDirectoryPicker;
  if (typeof picker !== 'function') {
    throw new Error('UNSUPPORTED_DIRECTORY_PICKER');
  }

  const dirHandle = await picker({ mode: 'readwrite', startIn: 'downloads' });
  const total = items.length;
  let saved = 0;
  let failed = 0;

  for (let i = 0; i < total; i++) {
    if (options.signal?.aborted) {
      throw new DOMException('Folder export cancelled by user.', 'AbortError');
    }
    const item = items[i];
    const safeName = sanitizeFlatEntryName(item.targetName);
    options.onProgress?.({ completed: i, total, currentFile: safeName });

    if (!item.file.file) {
      failed++;
      continue;
    }

    try {
      const fileHandle = await dirHandle.getFileHandle(safeName, { create: true });
      const writable = await fileHandle.createWritable();
      try {
        await writable.write(item.file.file);
        await writable.close();
        saved++;
      } catch (writeErr) {
        try {
          await writable.abort();
        } catch {
          // Ignore abort cleanup error
        }
        throw writeErr;
      }
    } catch {
      failed++;
    }

    options.onProgress?.({ completed: i + 1, total, currentFile: safeName });
  }

  return { saved, failed, folderName: dirHandle.name || '' };
}
