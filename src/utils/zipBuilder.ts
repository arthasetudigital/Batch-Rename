import JSZip from 'jszip';
import type { ManagedFile } from './types';

export interface ZipEntryInput {
  file: ManagedFile;
  targetName: string;
}

export interface ZipBuildProgress {
  completed: number;
  total: number;
  percent: number;
  currentFile: string;
}

function toFlatFileName(name: string): string {
  // Guarantee zero folder paths inside ZIP output
  const stripped = name.replace(/[/\\]+/g, '_').trim();
  return stripped || 'unnamed_file';
}

export async function buildFlatRenamedZip(
  entries: ZipEntryInput[],
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: ZipBuildProgress) => void;
    chunkSize?: number;
  } = {}
): Promise<Blob> {
  const zip = new JSZip();
  const seenNames = new Set<string>();
  const total = entries.length;
  const chunkSize = Math.max(10, options.chunkSize ?? 50);

  for (let i = 0; i < total; i++) {
    if (options.signal?.aborted) {
      throw new DOMException('ZIP generation cancelled by user.', 'AbortError');
    }
    const item = entries[i];
    if (!item.file.file) {
      continue;
    }

    const flatName = toFlatFileName(item.targetName);
    const key = flatName.toLowerCase();
    if (seenNames.has(key)) {
      throw new Error(`Duplicate target name detected before archiving: ${flatName}`);
    }
    seenNames.add(key);

    // Add exact original File object bytes with zero content modification and no folders
    zip.file(flatName, item.file.file, {
      binary: true,
      createFolders: false,
      date: item.file.lastModified ? new Date(item.file.lastModified) : new Date(),
    });

    if ((i + 1) % chunkSize === 0 || i === total - 1) {
      options.onProgress?.({
        completed: i + 1,
        total,
        percent: total > 0 ? Math.round(((i + 1) / total) * 60) : 60,
        currentFile: flatName,
      });
      // Yield to event loop so UI stays responsive on large batches
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  if (options.signal?.aborted) {
    throw new DOMException('ZIP generation cancelled by user.', 'AbortError');
  }

  // Generate flat ZIP blob using DEFLATE store-friendly compression
  return zip.generateAsync(
    {
      type: 'blob',
      compression: 'STORE',
      streamFiles: true,
    },
    (metadata) => {
      if (options.signal?.aborted) return;
      const pct = 60 + Math.round((metadata.percent / 100) * 40);
      options.onProgress?.({
        completed: total,
        total,
        percent: Math.min(100, pct),
        currentFile: metadata.currentFile ?? 'Finalizing archive…',
      });
    }
  );
}
