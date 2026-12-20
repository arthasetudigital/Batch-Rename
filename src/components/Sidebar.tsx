import React from 'react';
import {
  Zap,
  Hash,
  SearchCode,
  CaseSensitive,
  BookType,
  Sparkles,
  FileCode2,
  FileType,
  History,
  SlidersHorizontal,
  BookOpen,
  X,
} from 'lucide-react';
import type { NavCategory } from '../utils/types';
import { useLanguage } from '../contexts/LanguageContext';

export interface NavItem {
  id: NavCategory;
  labelId: string;
  labelEn: string;
  icon: React.FC<{ className?: string }>;
  active?: boolean;
}

interface SidebarProps {
  activeCategory: NavCategory;
  onSelect: (category: NavCategory) => void;
  activeIndicators: Partial<Record<NavCategory, boolean>>;
  historyCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'quick', labelId: 'Ubah Cepat', labelEn: 'Quick Rename', icon: Zap },
  { id: 'numbering', labelId: 'Alat Penomoran', labelEn: 'Numbering Tools', icon: Hash },
  { id: 'find-replace', labelId: 'Cari & Ganti', labelEn: 'Find & Replace', icon: SearchCode },
  { id: 'case', labelId: 'Format Huruf', labelEn: 'Text Formatting', icon: CaseSensitive },
  { id: 'prefix-suffix', labelId: 'Awalan & Akhiran', labelEn: 'Prefix & Suffix', icon: BookType },
  { id: 'cleanup', labelId: 'Bersihkan Nama', labelEn: 'Cleanup Tools', icon: Sparkles },
  { id: 'templates', labelId: 'Template Kustom', labelEn: 'Custom Templates', icon: FileCode2 },
  { id: 'extensions', labelId: 'Kelola Ekstensi', labelEn: 'Extension Management', icon: FileType },
  { id: 'history', labelId: 'Riwayat Rename', labelEn: 'Rename History', icon: History },
  { id: 'settings', labelId: 'Pengaturan Lanjutan', labelEn: 'Advanced Settings', icon: SlidersHorizontal },
  { id: 'guide', labelId: 'Guide', labelEn: 'Guide', icon: BookOpen },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeCategory,
  onSelect,
  activeIndicators,
  historyCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const { lang, t } = useLanguage();

  const navContent = (
    <nav aria-label={t('Navigasi alat rename', 'Rename tools navigation')} className="flex flex-col gap-0.5 p-3">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeCategory === item.id;
        const hasRule = Boolean(activeIndicators[item.id]);
        const label = lang === 'id' ? item.labelId : item.labelEn;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelect(item.id);
              onCloseMobile();
            }}
            aria-current={isActive ? 'page' : undefined}
            className={`group relative flex items-center justify-between gap-2.5 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-left whitespace-nowrap cursor-pointer ${
              isActive
                ? 'bg-accent-soft text-accent'
                : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
            }`}
          >
            {isActive && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-accent animate-check-pop"
              />
            )}
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-accent' : 'text-ink-muted group-hover:text-ink-secondary'
                }`}
              />
              <span className="truncate">{label}</span>
            </span>

            {item.id === 'history' && historyCount > 0 ? (
              <span className="text-xs font-mono tabular-nums text-ink-muted">
                {historyCount}
              </span>
            ) : hasRule ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent">
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-check-pop" aria-hidden="true" />
                {t('Aktif', 'On')}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 border-r border-hairline bg-surface">
        <div className="sticky top-14 max-h-[calc(100vh-3.5rem)] overflow-y-auto">
          {navContent}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-ink/35 backdrop-blur-[1px] animate-modal-backdrop"
            aria-hidden="true"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-surface border-r border-hairline flex flex-col h-full shadow-2xl animate-drawer-in">
            <div className="flex items-center justify-between px-4 h-14 border-b border-hairline">
              <span className="text-sm font-semibold tracking-tight text-ink">Batch Rename</span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label={t('Tutup menu navigasi', 'Close navigation menu')}
                className="p-2 rounded-md text-ink-secondary hover:bg-surface-subtle hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{navContent}</div>
          </aside>
        </div>
      )}
    </>
  );
};
