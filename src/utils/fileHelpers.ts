import type { DateFormatPattern } from './types';

const KNOWN_COMPOUND_EXTENSIONS = new Set([
  'tar.gz',
  'tar.bz2',
  'tar.xz',
  'tar.zst',
  'tar.lz',
  'd.ts',
  'spec.ts',
  'test.ts',
  'spec.js',
  'test.js',
  'min.js',
  'min.css',
  'user.js',
]);

export function splitFileName(fileName: string): { base: string; ext: string } {
  if (!fileName) return { base: '', ext: '' };

  // Leading dotfile with no additional dot (e.g. ".gitignore", ".env")
  const firstDot = fileName.indexOf('.');
  const lastDot = fileName.lastIndexOf('.');
  if (lastDot <= 0 || (firstDot === 0 && lastDot === 0)) {
    return { base: fileName, ext: '' };
  }

  // Check compound extensions like .tar.gz
  const lower = fileName.toLowerCase();
  for (const compound of KNOWN_COMPOUND_EXTENSIONS) {
    const suffix = '.' + compound;
    if (lower.endsWith(suffix) && fileName.length > suffix.length) {
      const idx = fileName.length - suffix.length;
      return {
        base: fileName.slice(0, idx),
        ext: fileName.slice(idx),
      };
    }
  }

  return {
    base: fileName.slice(0, lastDot),
    ext: fileName.slice(lastDot),
  };
}

export function getExtensionLabel(fileName: string): string {
  const { ext } = splitFileName(fileName);
  if (!ext) return 'NO EXT';
  return ext.slice(1).toUpperCase();
}

export function getNormalizedExtension(fileName: string): string {
  const { ext } = splitFileName(fileName);
  return ext ? ext.slice(1).toLowerCase() : '';
}

export function formatFileSize(bytes: number | undefined | null): string {
  if (bytes === undefined || bytes === null || !Number.isFinite(bytes) || bytes < 0) {
    return '0 Bytes';
  }
  if (bytes < 1024) return `${Math.round(bytes)} ${bytes === 1 ? 'Byte' : 'Bytes'}`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1).replace(/\.0$/, '')} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

const MIME_TO_EXT_MAP: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP',
  'image/gif': 'GIF',
  'image/svg+xml': 'SVG',
  'text/plain': 'TXT',
  'text/csv': 'CSV',
  'application/json': 'JSON',
  'application/xml': 'XML',
  'text/xml': 'XML',
  'application/zip': 'ZIP',
  'application/x-rar-compressed': 'RAR',
  'audio/mpeg': 'MP3',
  'audio/wav': 'WAV',
  'video/mp4': 'MP4',
  'video/quicktime': 'MOV',
  'video/x-matroska': 'MKV',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'application/msword': 'DOC',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
  'application/vnd.ms-excel': 'XLS',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'PPTX',
  'application/vnd.ms-powerpoint': 'PPT',
};

export function resolveFileTypeLabel(fileName: string, mimeType?: string): string {
  const ext = getNormalizedExtension(fileName);
  if (ext) return ext.toUpperCase();
  if (mimeType) {
    const lowerMime = mimeType.toLowerCase().trim();
    if (MIME_TO_EXT_MAP[lowerMime]) return MIME_TO_EXT_MAP[lowerMime];
    const parts = lowerMime.split('/');
    if (parts.length === 2 && parts[1] && parts[1] !== 'octet-stream') {
      const cleaned = parts[1].replace(/\+xml$/, '').replace(/^x-/, '').toUpperCase();
      if (cleaned && cleaned.length <= 10) return cleaned;
    }
  }
  return 'UNKNOWN';
}

export function formatDate(timestamp: number | undefined): string {
  if (!timestamp) return '—';
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function formatDateTime(timestamp: number): string {
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateToken(date: Date, pattern: DateFormatPattern): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  switch (pattern) {
    case 'YYYY-MM-DD':
      return `${year}-${month}-${day}`;
    case 'YYYYMMDD':
      return `${year}${month}${day}`;
    case 'DD-MM-YYYY':
      return `${day}-${month}-${year}`;
    case 'MM-DD-YYYY':
      return `${month}-${day}-${year}`;
    case 'YYYY_MM_DD':
      return `${year}_${month}_${day}`;
    case 'YYYY':
      return year;
  }
}

export function getFriendlyFileType(fileName: string, mimeType: string): string {
  const ext = getNormalizedExtension(fileName);
  const map: Record<string, string> = {
    pdf: 'PDF Document',
    doc: 'Word Document',
    docx: 'Word Document',
    xls: 'Excel Spreadsheet',
    xlsx: 'Excel Spreadsheet',
    ppt: 'PowerPoint',
    pptx: 'PowerPoint',
    txt: 'Text File',
    csv: 'CSV Data',
    json: 'JSON Data',
    xml: 'XML Document',
    jpg: 'JPEG Image',
    jpeg: 'JPEG Image',
    png: 'PNG Image',
    webp: 'WebP Image',
    svg: 'SVG Vector',
    psd: 'Photoshop File',
    ai: 'Illustrator File',
    zip: 'ZIP Archive',
    rar: 'RAR Archive',
    mp3: 'MP3 Audio',
    wav: 'WAV Audio',
    mp4: 'MP4 Video',
    mov: 'MOV Video',
    mkv: 'MKV Video',
  };
  if (map[ext]) return map[ext];
  if (mimeType) {
    const [group] = mimeType.split('/');
    if (group === 'image') return 'Image';
    if (group === 'video') return 'Video';
    if (group === 'audio') return 'Audio';
    if (group === 'text') return 'Text File';
  }
  return ext ? `${ext.toUpperCase()} File` : 'Unknown File';
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'svg',
  'bmp',
  'avif',
  'ico',
]);

export function isImageFile(fileName: string, mimeType?: string): boolean {
  if (mimeType && mimeType.startsWith('image/')) return true;
  const ext = getNormalizedExtension(fileName);
  return IMAGE_EXTENSIONS.has(ext);
}

export function isVectorImageFile(fileName: string, mimeType?: string): boolean {
  if (mimeType === 'image/svg+xml') return true;
  return getNormalizedExtension(fileName) === 'svg';
}

export function createPreviewUrlForFile(
  file: File | undefined,
  fileName: string,
  mimeType?: string
): string | undefined {
  if (!file || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return undefined;
  }
  if (!isImageFile(fileName, mimeType)) return undefined;
  try {
    return URL.createObjectURL(file);
  } catch {
    return undefined;
  }
}

export function revokePreviewUrl(url?: string): void {
  if (!url || typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') {
    return;
  }
  try {
    if (url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  } catch {
    // Ignore revoke errors
  }
}

export function stripDuplicateExtension(baseInput: string, extWithDot: string): string {
  if (!extWithDot) return baseInput;
  const trimmed = baseInput.trimEnd();
  if (
    trimmed.length > extWithDot.length &&
    trimmed.toLowerCase().endsWith(extWithDot.toLowerCase())
  ) {
    return trimmed.slice(0, trimmed.length - extWithDot.length);
  }
  return baseInput;
}

const THUMBNAIL_TIMEOUT_MS = 8000;
const THUMBNAIL_MAX_DATA_URL_LENGTH = 150_000;

function fitWithinMaxDimension(
  width: number,
  height: number,
  maxDimension: number
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 1, height: 1 };
  const scale = Math.min(1, maxDimension / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function drawSourceToThumbnailDataUrl(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxDimension: number,
  quality: number
): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const { width, height } = fitWithinMaxDimension(srcWidth, srcHeight, maxDimension);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;
  // White backdrop keeps transparent PNG/WEBP thumbnails crisp instead of black in JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  // Release canvas backing store promptly on memory-constrained mobile WebViews
  canvas.width = 0;
  canvas.height = 0;
  if (!dataUrl.startsWith('data:image/') || dataUrl.length > THUMBNAIL_MAX_DATA_URL_LENGTH) {
    return undefined;
  }
  return dataUrl;
}

function generateThumbnailViaImgElement(
  file: File,
  maxDimension: number,
  quality: number
): Promise<string | undefined> {
  if (
    typeof Image === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve) => {
    let settled = false;
    let tempUrl: string | undefined;
    const img = new Image();
    const finish = (value: string | undefined) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      img.src = '';
      if (tempUrl) revokePreviewUrl(tempUrl);
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(undefined), THUMBNAIL_TIMEOUT_MS);

    try {
      tempUrl = URL.createObjectURL(file);
    } catch {
      finish(undefined);
      return;
    }

    img.decoding = 'async';
    img.onload = () => {
      try {
        finish(
          drawSourceToThumbnailDataUrl(
            img,
            img.naturalWidth || img.width,
            img.naturalHeight || img.height,
            maxDimension,
            quality
          )
        );
      } catch {
        finish(undefined);
      }
    };
    img.onerror = () => finish(undefined);
    img.src = tempUrl;
  });
}

export async function generateThumbnailDataUrl(
  file: File,
  maxDimension = 240,
  quality = 0.68
): Promise<string | undefined> {
  if (!file || typeof document === 'undefined') return undefined;
  if (!isImageFile(file.name, file.type) || isVectorImageFile(file.name, file.type)) {
    return undefined;
  }

  // Prefer createImageBitmap so we can call bitmap.close() immediately and free full-res RGBA RAM
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | undefined;
    let timerId: number | undefined;
    try {
      const decodePromise = createImageBitmap(file);
      const timeoutPromise = new Promise<undefined>((resolve) => {
        timerId = window.setTimeout(() => resolve(undefined), THUMBNAIL_TIMEOUT_MS);
      });
      const result = await Promise.race([decodePromise, timeoutPromise]);
      if (timerId !== undefined) window.clearTimeout(timerId);
      if (result) {
        bitmap = result;
        const dataUrl = drawSourceToThumbnailDataUrl(
          bitmap,
          bitmap.width,
          bitmap.height,
          maxDimension,
          quality
        );
        if (dataUrl) return dataUrl;
      }
    } catch {
      if (timerId !== undefined) window.clearTimeout(timerId);
      // Fall through to HTMLImageElement fallback
    } finally {
      if (bitmap && typeof bitmap.close === 'function') {
        try {
          bitmap.close();
        } catch {
          // Ignore close errors
        }
      }
    }
  }

  return generateThumbnailViaImgElement(file, maxDimension, quality);
}

export function createManagedFileFromFile(
  file: File,
  customOrder: number,
  sequenceIndex: number
): import('./types').ManagedFile {
  const originalName =
    typeof file.name === 'string' && file.name.length > 0
      ? file.name
      : `unnamed_file_${sequenceIndex + 1}`;
  const extension = getNormalizedExtension(originalName);
  const mimeType = typeof file.type === 'string' ? file.type : '';
  const type = resolveFileTypeLabel(originalName, mimeType);
  const size =
    typeof file.size === 'number' && Number.isFinite(file.size) && file.size >= 0
      ? file.size
      : 0;
  const lastModified =
    typeof file.lastModified === 'number' && Number.isFinite(file.lastModified)
      ? file.lastModified
      : Date.now();
  // Only allocate eager object URLs for tiny SVG vectors.
  // Raster photos receive compressed ~8 KB JPEG thumbnails asynchronously to prevent mobile/iframe OOM reloads.
  const previewUrl = isVectorImageFile(originalName, mimeType)
    ? createPreviewUrlForFile(file, originalName, mimeType)
    : undefined;

  return {
    id: `${generateId('file')}_${sequenceIndex}`,
    file,
    originalName,
    currentName: originalName,
    extension,
    type,
    size,
    mimeType,
    lastModified,
    selected: true,
    permissionStatus: 'ok',
    customOrder,
    createdAt: lastModified,
    previewUrl,
    processingStatus: 'ready',
  };
}

export function reorderFileOrderMap(
  orderedIds: string[],
  draggedId: string,
  targetId: string
): Map<string, number> | null {
  if (draggedId === targetId) return null;
  const fromIdx = orderedIds.indexOf(draggedId);
  const toIdx = orderedIds.indexOf(targetId);
  if (fromIdx === -1 || toIdx === -1) return null;

  const next = [...orderedIds];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);

  const map = new Map<string, number>();
  next.forEach((id, idx) => map.set(id, idx));
  return map;
}
