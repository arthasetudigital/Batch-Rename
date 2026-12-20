export type ProtectionReason = 'copy' | 'contextmenu' | 'shortcut' | 'drag';

export interface ShortcutLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/**
 * Pure check returning why a keyboard shortcut is blocked, or null if allowed.
 */
export function getBlockedProtectionReason(
  event: ShortcutLike,
  isEditable: boolean
): ProtectionReason | null {
  const key = (event.key || '').toLowerCase();
  const mod = event.ctrlKey || event.metaKey;

  if (key === 'f12') return 'shortcut';

  // DevTools shortcuts
  if (mod && event.shiftKey && (key === 'i' || key === 'j' || key === 'c')) {
    return 'shortcut';
  }

  // View source / Save page / Print page
  if (mod && (key === 'u' || key === 's' || key === 'p')) {
    return 'shortcut';
  }

  // Copy / Cut only blocked outside editable form controls
  if (!isEditable && ((mod && (key === 'c' || key === 'x')) || key === 'copy' || key === 'cut')) {
    return 'copy';
  }

  return null;
}

/**
 * Pure check for browser shortcuts commonly used to copy, save, inspect,
 * or view source code of a website.
 */
export function isBlockedProtectionShortcut(
  event: ShortcutLike,
  isEditable: boolean
): boolean {
  return getBlockedProtectionReason(event, isEditable) !== null;
}

export function getProtectionWarningCopy(
  reason: ProtectionReason,
  lang: 'id' | 'en'
): { title: string; message: string } {
  if (reason === 'contextmenu' || reason === 'copy') {
    return lang === 'id'
      ? {
          title: 'Tidak Bisa Menyalin Teks',
          message: 'Teks di website ini tidak dapat disalin.',
        }
      : {
          title: 'Cannot Copy Text',
          message: 'Text on this website cannot be copied.',
        };
  }

  if (reason === 'drag') {
    return lang === 'id'
      ? {
          title: 'Konten tidak dapat diseret',
          message: 'Konten di website ini tidak dapat disalin atau diseret.',
        }
      : {
          title: 'Content cannot be dragged',
          message: 'Content on this website cannot be copied or dragged.',
        };
  }

  return lang === 'id'
    ? {
        title: 'Tindakan dinonaktifkan',
        message: 'Tindakan ini dinonaktifkan untuk melindungi isi halaman.',
      }
    : {
        title: 'Action disabled',
        message: 'This action is disabled on this page.',
      };
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const node = target as { nodeType?: number; parentElement?: HTMLElement | null; tagName?: string; isContentEditable?: boolean };
  const el = node.nodeType === 3 ? node.parentElement : node;
  if (!el) return false;
  const tag = (el.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return false;
}

export function isDraggableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const node = target as { nodeType?: number; parentElement?: HTMLElement | null; closest?: (selector: string) => Element | null };
  const el = node.nodeType === 3 ? node.parentElement : node;
  if (el && typeof el.closest === 'function') {
    return Boolean(el.closest('[draggable="true"]'));
  }
  return false;
}

