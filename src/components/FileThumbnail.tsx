import React, { useEffect, useState } from 'react';
import {
  Image as ImageIcon,
  FileText,
  FileSpreadsheet,
  Film,
  Music,
  FileArchive,
  FileCode2,
  Presentation,
  File as FileIcon,
} from 'lucide-react';
import {
  getNormalizedExtension,
  isImageFile,
  isVectorImageFile,
} from '../utils/fileHelpers';

export function getFormatIconComponent(
  fileName: string,
  mimeType?: string
): React.FC<{ className?: string }> {
  const ext = getNormalizedExtension(fileName);
  if (isImageFile(fileName, mimeType)) return ImageIcon;
  if (['xls', 'xlsx', 'csv'].includes(ext)) return FileSpreadsheet;
  if (['ppt', 'pptx'].includes(ext)) return Presentation;
  if (['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(ext) || mimeType?.startsWith('video/')) return Film;
  if (['mp3', 'wav', 'flac', 'ogg', 'm4a'].includes(ext) || mimeType?.startsWith('audio/')) return Music;
  if (['zip', 'rar', '7z', 'tar', 'gz', 'tar.gz'].includes(ext)) return FileArchive;
  if (['json', 'xml', 'js', 'ts', 'tsx', 'jsx', 'html', 'css', 'svg'].includes(ext)) return FileCode2;
  if (['pdf', 'doc', 'docx', 'txt', 'md', 'rtf'].includes(ext) || mimeType?.startsWith('text/')) return FileText;
  return FileIcon;
}

export function getFormatToneClass(fileName: string, mimeType?: string): string {
  const ext = getNormalizedExtension(fileName);
  if (isImageFile(fileName, mimeType)) return 'text-orange-600 bg-orange-50';
  if (ext === 'pdf') return 'text-red-600 bg-red-50';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'text-emerald-700 bg-emerald-50';
  if (['ppt', 'pptx'].includes(ext)) return 'text-amber-700 bg-amber-50';
  if (['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(ext) || mimeType?.startsWith('video/')) return 'text-indigo-600 bg-indigo-50';
  if (['mp3', 'wav', 'flac', 'ogg', 'm4a'].includes(ext) || mimeType?.startsWith('audio/')) return 'text-violet-600 bg-violet-50';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'tar.gz'].includes(ext)) return 'text-amber-800 bg-amber-50';
  if (['json', 'xml', 'js', 'ts', 'tsx', 'jsx', 'html', 'css'].includes(ext)) return 'text-slate-700 bg-slate-100';
  return 'text-slate-600 bg-slate-100';
}

interface FormatIconProps {
  fileName: string;
  mimeType?: string;
  className?: string;
}

export const FormatIcon: React.FC<FormatIconProps> = React.memo(
  ({ fileName, mimeType, className = 'w-3.5 h-3.5' }) => {
    const Icon = getFormatIconComponent(fileName, mimeType);
    return <Icon className={className} />;
  }
);
FormatIcon.displayName = 'FormatIcon';

interface FileThumbnailProps {
  file?: File;
  previewUrl?: string;
  fileName: string;
  mimeType?: string;
  variant?: 'list' | 'grid';
}

export const FileThumbnail: React.FC<FileThumbnailProps> = React.memo(
  ({ previewUrl, fileName, mimeType, variant = 'list' }) => {
    const [imgError, setImgError] = useState(false);

    const isImg = isImageFile(fileName, mimeType);
    const isVector = isVectorImageFile(fileName, mimeType);
    const activeUrl = previewUrl;

    useEffect(() => {
      setImgError(false);
    }, [activeUrl]);

    const Icon = getFormatIconComponent(fileName, mimeType);
    const toneClass = getFormatToneClass(fileName, mimeType);
    const ext = getNormalizedExtension(fileName).toUpperCase() || 'FILE';
    const showRealImage = isImg && !imgError && Boolean(activeUrl);

    if (variant === 'grid') {
      return (
        <div className="relative w-full aspect-[4/3] max-h-36 bg-canvas border-b border-hairline overflow-hidden flex items-center justify-center">
          {showRealImage && activeUrl ? (
            <img
              src={activeUrl}
              alt={fileName}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className={`w-full h-full select-none pointer-events-none ${
                isVector ? 'object-contain p-2' : 'object-cover'
              }`}
              draggable={false}
            />
          ) : (
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${toneClass}`}>
              <Icon className="w-6 h-6" />
            </div>
          )}
        </div>
      );
    }

    return (
      <div
        className={`w-10 h-10 rounded-md overflow-hidden shrink-0 border border-hairline flex items-center justify-center ${
          showRealImage ? 'bg-canvas' : toneClass
        }`}
        title={ext}
      >
        {showRealImage && activeUrl ? (
          <img
            src={activeUrl}
            alt={fileName}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`w-full h-full select-none pointer-events-none ${
              isVector ? 'object-contain p-0.5' : 'object-cover'
            }`}
            draggable={false}
          />
        ) : (
          <Icon className="w-4 h-4" />
        )}
      </div>
    );
  }
);
FileThumbnail.displayName = 'FileThumbnail';
