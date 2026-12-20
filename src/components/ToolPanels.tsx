import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Save,
  AlertTriangle,
  Pencil,
  Check,
  X,
  ChevronDown,
  Sparkles,
  CaseSensitive,
  Download,
  Upload,
} from 'lucide-react';
import {
  applyBulkNumbering,
  applyLetterCase,
  applyTemplate,
  validateRegexPattern,
} from '../utils/renameEngine';
import { generateId, getNormalizedExtension, splitFileName } from '../utils/fileHelpers';
import { sanitizeZipFileName } from '../utils/nameDiff';
import { getTemplatePresetName } from '../utils/i18n';
import { useLanguage } from '../contexts/LanguageContext';
import type {
  AdvancedSettings,
  CaseMode,
  CleanupConfig,
  ConflictStrategy,
  DateFormatPattern,
  FindReplaceRule,
  ManagedFile,
  NavCategory,
  NumberPosition,
  PipelineConfig,
  RulePositionScope,
  SavedTemplate,
  SortField,
} from '../utils/types';

interface ToolPanelsProps {
  activeCategory: NavCategory;
  pipeline: PipelineConfig;
  onChangePipeline: React.Dispatch<React.SetStateAction<PipelineConfig>>;
  settings: AdvancedSettings;
  onChangeSettings: React.Dispatch<React.SetStateAction<AdvancedSettings>>;
  savedTemplates: SavedTemplate[];
  onSaveTemplate: (template: SavedTemplate) => void;
  onDeleteTemplate: (id: string) => void;
  files: ManagedFile[];
  onResetAllRules: () => void;
  onNavigate: (cat: NavCategory) => void;
  onExportPresets?: () => void;
  onImportPresets?: (rawJson: string) => void;
}

const DATE_FORMATS: DateFormatPattern[] = [
  'YYYY-MM-DD',
  'YYYYMMDD',
  'DD-MM-YYYY',
  'MM-DD-YYYY',
  'YYYY_MM_DD',
  'YYYY',
];

const PLACEHOLDERS = [
  '{number}',
  '{name}',
  '{extension}',
  '{date}',
  '{year}',
  '{month}',
  '{day}',
  '{prefix}',
  '{suffix}',
  '{index}',
];

type CleanupBoolKey = {
  [K in keyof CleanupConfig]: CleanupConfig[K] extends boolean ? K : never;
}[keyof CleanupConfig];

interface CleanupOptionMeta {
  key: Exclude<CleanupBoolKey, 'enabled'>;
  labelId: string;
  labelEn: string;
  group: 'spaces' | 'symbols' | 'numbers';
}

const CLEANUP_OPTIONS: CleanupOptionMeta[] = [
  { key: 'removeExtraSpaces', labelId: 'Hapus Spasi Berlebih', labelEn: 'Remove Extra Spaces', group: 'spaces' },
  { key: 'removeLeadingSpaces', labelId: 'Hapus Spasi di Awal', labelEn: 'Remove Leading Spaces', group: 'spaces' },
  { key: 'removeTrailingSpaces', labelId: 'Hapus Spasi di Akhir', labelEn: 'Remove Trailing Spaces', group: 'spaces' },
  { key: 'removeDuplicateSpaces', labelId: 'Hapus Spasi Ganda', labelEn: 'Remove Duplicate Spaces', group: 'spaces' },
  { key: 'removeSpecialChars', labelId: 'Hapus Karakter Spesial', labelEn: 'Remove Special Characters', group: 'symbols' },
  { key: 'removePunctuation', labelId: 'Hapus Tanda Baca Terpilih', labelEn: 'Remove Selected Punctuation', group: 'symbols' },
  { key: 'removeParentheses', labelId: 'Hapus Tanda Kurung ( )', labelEn: 'Remove Parentheses ( )', group: 'symbols' },
  { key: 'removeBrackets', labelId: 'Hapus Kurung Siku [ ]', labelEn: 'Remove Brackets [ ]', group: 'symbols' },
  { key: 'removeUnderscores', labelId: 'Hapus Garis Bawah _', labelEn: 'Remove Underscores _', group: 'symbols' },
  { key: 'removeHyphens', labelId: 'Hapus Tanda Strip -', labelEn: 'Remove Hyphens -', group: 'symbols' },
  { key: 'removeNumbers', labelId: 'Hapus Semua Angka', labelEn: 'Remove All Numbers', group: 'numbers' },
  { key: 'removeRepeatedChars', labelId: 'Hapus Karakter Berulang', labelEn: 'Remove Repeated Characters', group: 'numbers' },
];

const CASE_MODES: Array<{ id: CaseMode; labelId: string; labelEn: string }> = [
  { id: 'none', labelId: 'Biarkan Asli', labelEn: 'Keep Original' },
  { id: 'upper', labelId: 'HURUF BESAR', labelEn: 'UPPERCASE' },
  { id: 'lower', labelId: 'huruf kecil', labelEn: 'lowercase' },
  { id: 'title', labelId: 'Huruf Judul', labelEn: 'Title Case' },
  { id: 'sentence', labelId: 'Huruf Kalimat', labelEn: 'Sentence Case' },
  { id: 'capitalize', labelId: 'Kapital Setiap Kata', labelEn: 'Capitalize Each Word' },
  { id: 'toggle', labelId: 'Tukar Besar/Kecil', labelEn: 'Toggle Case' },
];

const labelCls = 'block text-xs font-medium text-ink-secondary mb-1.5';
const inputCls =
  'w-full px-3 py-2 text-sm bg-canvas border border-hairline rounded-lg text-ink placeholder:text-ink-muted hover:border-hairline-strong focus:bg-surface focus:border-accent focus:outline-none';
const checkCls = 'h-4 w-4 rounded border-hairline-strong accent-accent cursor-pointer';
const cardCls =
  'bg-surface border border-hairline rounded-2xl shadow-[0_1px_3px_rgba(23,28,38,0.035),0_8px_24px_-16px_rgba(23,28,38,0.08)] p-5 space-y-5 animate-panel-in';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ checked, onChange, label }) => (
  <label className="inline-flex items-center gap-2.5 text-sm font-medium text-ink cursor-pointer select-none">
    <span className="relative inline-flex items-center">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="sr-only peer"
      />
      <span className="w-9 h-5 rounded-full bg-hairline-strong/80 peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40 peer-focus-visible:ring-offset-1 transition-colors duration-200 ease-out" />
      <span className="absolute left-0.5 top-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out peer-checked:translate-x-4" />
    </span>
    <span>{label}</span>
  </label>
);

export const ToolPanels: React.FC<ToolPanelsProps> = ({
  activeCategory,
  pipeline,
  onChangePipeline,
  settings,
  onChangeSettings,
  savedTemplates,
  onSaveTemplate,
  onDeleteTemplate,
  files,
  onResetAllRules,
  onNavigate,
  onExportPresets,
  onImportPresets,
}) => {
  const { lang, t } = useLanguage();
  const [wordInput, setWordInput] = useState('');
  const [newRuleFind, setNewRuleFind] = useState('');
  const [newRuleReplace, setNewRuleReplace] = useState('');
  const [newRuleMode, setNewRuleMode] = useState<'replace' | 'remove'>('replace');
  const [newRuleRegex, setNewRuleRegex] = useState(false);
  const [templateNameInput, setTemplateNameInput] = useState('');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [showExtConfirmModal, setShowExtConfirmModal] = useState(false);
  const presetFileInputRef = useRef<HTMLInputElement>(null);

  const handlePresetFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onImportPresets) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportPresets(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const [cleanupMenuOpen, setCleanupMenuOpen] = useState(false);
  const [caseMenuOpen, setCaseMenuOpen] = useState(false);
  const cleanupMenuRef = useRef<HTMLDivElement>(null);
  const caseMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCleanupMenuOpen(false);
    setCaseMenuOpen(false);
  }, [activeCategory]);

  useEffect(() => {
    if (cleanupMenuOpen && cleanupMenuRef.current) {
      cleanupMenuRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (caseMenuOpen && caseMenuRef.current) {
      caseMenuRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [cleanupMenuOpen, caseMenuOpen]);

  useEffect(() => {
    if (!cleanupMenuOpen && !caseMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (cleanupMenuOpen && cleanupMenuRef.current && !cleanupMenuRef.current.contains(target)) {
        setCleanupMenuOpen(false);
      }
      if (caseMenuOpen && caseMenuRef.current && !caseMenuRef.current.contains(target)) {
        setCaseMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCleanupMenuOpen(false);
        setCaseMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [cleanupMenuOpen, caseMenuOpen]);

  const sampleFileName = files[0]?.currentName || 'Laporan Keuangan 2026.pdf';
  const { base: sampleBase, ext: sampleExt } = splitFileName(sampleFileName);

  const uniqueExtensions = Array.from(
    new Set(files.map((f) => getNormalizedExtension(f.currentName)).filter(Boolean))
  ).sort();

  const updateNumbering = (patch: Partial<PipelineConfig['numbering']>) => {
    onChangePipeline((prev) => ({
      ...prev,
      numbering: { ...prev.numbering, ...patch },
    }));
  };

  const updateRemover = (patch: Partial<PipelineConfig['wordRemover']>) => {
    onChangePipeline((prev) => ({
      ...prev,
      wordRemover: { ...prev.wordRemover, ...patch },
    }));
  };

  const updatePrefixSuffix = (patch: Partial<PipelineConfig['prefixSuffix']>) => {
    onChangePipeline((prev) => ({
      ...prev,
      prefixSuffix: { ...prev.prefixSuffix, ...patch },
    }));
  };

  const updateCleanup = (patch: Partial<PipelineConfig['cleanup']>) => {
    onChangePipeline((prev) => ({
      ...prev,
      cleanup: { ...prev.cleanup, ...patch },
    }));
  };

  const updateTemplate = (patch: Partial<PipelineConfig['template']>) => {
    onChangePipeline((prev) => ({
      ...prev,
      template: { ...prev.template, ...patch },
    }));
  };

  const updateExtension = (patch: Partial<PipelineConfig['extension']>) => {
    onChangePipeline((prev) => ({
      ...prev,
      extension: { ...prev.extension, ...patch },
    }));
  };

  const addFindReplaceRule = (e?: React.SyntheticEvent) => {
    e?.preventDefault();
    if (!newRuleFind) return;
    if (newRuleRegex && !validateRegexPattern(newRuleFind).valid) return;
    const rule: FindReplaceRule = {
      id: generateId('rule'),
      enabled: true,
      mode: newRuleMode,
      find: newRuleFind,
      replace: newRuleMode === 'remove' ? '' : newRuleReplace,
      caseSensitive: false,
      wholeWord: false,
      replaceAll: true,
      position: 'anywhere',
      useRegex: newRuleRegex,
    };
    onChangePipeline((prev) => ({
      ...prev,
      findReplaceRules: [...prev.findReplaceRules, rule],
    }));
    setNewRuleFind('');
    setNewRuleReplace('');
  };

  const updateRule = (id: string, patch: Partial<FindReplaceRule>) => {
    onChangePipeline((prev) => ({
      ...prev,
      findReplaceRules: prev.findReplaceRules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  };

  const moveRule = (index: number, direction: 'up' | 'down') => {
    onChangePipeline((prev) => {
      const next = [...prev.findReplaceRules];
      const target = direction === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, findReplaceRules: next };
    });
  };

  const removeRule = (id: string) => {
    onChangePipeline((prev) => ({
      ...prev,
      findReplaceRules: prev.findReplaceRules.filter((r) => r.id !== id),
    }));
  };

  const addWordToRemove = () => {
    const trimmed = wordInput.trim();
    if (!trimmed) return;
    const additions = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onChangePipeline((prev) => ({
      ...prev,
      wordRemover: {
        ...prev.wordRemover,
        enabled: true,
        words: Array.from(new Set([...prev.wordRemover.words, ...additions])),
      },
    }));
    setWordInput('');
  };

  const removeWordChip = (word: string) => {
    onChangePipeline((prev) => {
      const nextWords = prev.wordRemover.words.filter((w) => w !== word);
      return {
        ...prev,
        wordRemover: {
          ...prev.wordRemover,
          words: nextWords,
          enabled: nextWords.length > 0 ? prev.wordRemover.enabled : false,
        },
      };
    });
  };

  const handleSaveTemplate = () => {
    const name = templateNameInput.trim();
    if (!name || !pipeline.template.template.trim()) return;
    onSaveTemplate({
      id: editingTemplateId ?? generateId('tpl'),
      name,
      template: pipeline.template.template,
      dateFormat: pipeline.template.dateFormat,
      prefix: pipeline.template.prefix,
      suffix: pipeline.template.suffix,
    });
    setTemplateNameInput('');
    setEditingTemplateId(null);
  };

  const applyQuickPreset = (
    preset: 'clean-spaces' | 'title-case' | 'numbers-only' | 'number-prefix' | 'date-prefix'
  ) => {
    onChangePipeline((prev) => {
      if (preset === 'clean-spaces') {
        return {
          ...prev,
          cleanup: {
            ...prev.cleanup,
            enabled: true,
            removeExtraSpaces: true,
            removeDuplicateSpaces: true,
            removeUnderscores: true,
          },
        };
      }
      if (preset === 'title-case') {
        return { ...prev, caseMode: 'title' };
      }
      if (preset === 'numbers-only') {
        return {
          ...prev,
          numbering: {
            ...prev.numbering,
            enabled: true,
            position: 'replace',
            customBaseName: '',
            separator: '',
            prefix: '',
            suffix: '',
          },
          prefixSuffix: {
            ...prev.prefixSuffix,
            enabled: false,
            addDatePrefix: false,
            addDateSuffix: false,
          },
          template: {
            ...prev.template,
            enabled: false,
          },
        };
      }
      if (preset === 'number-prefix') {
        return {
          ...prev,
          numbering: {
            ...prev.numbering,
            enabled: true,
            position: 'before',
            digits: prev.numbering.digits || 3,
            separator: ' ',
          },
        };
      }
      return {
        ...prev,
        prefixSuffix: {
          ...prev.prefixSuffix,
          enabled: true,
          addDatePrefix: true,
          dateFormat: 'YYYY-MM-DD',
          separator: ' ',
        },
      };
    });
  };

  if (activeCategory === 'quick') {
    return (
      <section key="quick" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {t('Ubah Cepat', 'Quick Rename')}
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              {t(
                'Gabungkan cari & ganti, penomoran, atau format huruf secara instan. Semua perubahan tampil di pratinjau sebelum diterapkan.',
                'Combine instant find & replace, numbering, or case formatting. All changes appear in the live preview before execution.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onResetAllRules}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-lg cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t('Reset Semua Aturan', 'Reset All Rules')}
          </button>
        </div>

        <div
          role="group"
          aria-label={t('Cari dan ganti cepat', 'Quick find and replace')}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && newRuleFind) {
              e.preventDefault();
              addFindReplaceRule(e);
            }
          }}
        >
          <div className="md:col-span-5">
            <label htmlFor="quick-find" className={labelCls}>
              {t('Cari teks', 'Find text')}
            </label>
            <input
              id="quick-find"
              type="text"
              value={newRuleFind}
              onChange={(e) => setNewRuleFind(e.target.value)}
              placeholder={t('mis. Draft', 'e.g. Draft')}
              className={inputCls}
            />
          </div>
          <div className="md:col-span-5">
            <label htmlFor="quick-replace" className={labelCls}>
              {t('Ganti dengan (kosongkan untuk hapus)', 'Replace with (leave empty to remove)')}
            </label>
            <input
              id="quick-replace"
              type="text"
              value={newRuleReplace}
              onChange={(e) => setNewRuleReplace(e.target.value)}
              placeholder={t('mis. Final', 'e.g. Final')}
              className={inputCls}
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => addFindReplaceRule()}
              disabled={!newRuleFind}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium bg-accent text-white rounded-lg shadow-xs hover:bg-accent-hover disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {t('Tambah', 'Add Rule')}
            </button>
          </div>
        </div>

        {pipeline.findReplaceRules.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
            <span className="font-medium text-ink">
              {t('Aturan aktif:', 'Active replace rules:')}
            </span>
            {pipeline.findReplaceRules.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => removeRule(r.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-canvas border border-hairline rounded-lg hover:border-danger hover:text-danger hover:bg-danger-soft/50 cursor-pointer font-mono"
                title={t('Klik untuk hapus aturan', 'Click to remove rule')}
              >
                <span>{r.find}</span>
                <span>→</span>
                <span>
                  {r.mode === 'remove'
                    ? t('(hapus)', '(remove)')
                    : r.replace || t('(kosong)', '(empty)')}
                </span>
                <X className="w-3 h-3 ml-0.5" />
              </button>
            ))}
          </div>
        )}

        <div className="pt-3 border-t border-hairline">
          <div className="text-xs font-medium text-ink-secondary mb-2.5">
            {t('Preset sekali klik', 'One-click presets')}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyQuickPreset('numbers-only')}
              className="px-3 py-1.5 text-xs font-medium bg-canvas border border-hairline rounded-lg hover:bg-surface hover:border-accent/50 hover:text-accent cursor-pointer whitespace-nowrap"
            >
              {t('Hanya Angka (001, 002…)', 'Numbers Only (001, 002…)')}
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('number-prefix')}
              className="px-3 py-1.5 text-xs font-medium bg-canvas border border-hairline rounded-lg hover:bg-surface hover:border-accent/50 hover:text-accent cursor-pointer whitespace-nowrap"
            >
              {t('Awalan Angka (001 Nama)', 'Number Prefix (001 Name)')}
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('title-case')}
              className="px-3 py-1.5 text-xs font-medium bg-canvas border border-hairline rounded-lg hover:bg-surface hover:border-accent/50 hover:text-accent cursor-pointer whitespace-nowrap"
            >
              {t('Ubah ke Huruf Judul', 'Convert to Title Case')}
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('clean-spaces')}
              className="px-3 py-1.5 text-xs font-medium bg-canvas border border-hairline rounded-lg hover:bg-surface hover:border-accent/50 hover:text-accent cursor-pointer whitespace-nowrap"
            >
              {t('Rapikan Spasi & Garis Bawah', 'Clean Extra Spaces & Underscores')}
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('date-prefix')}
              className="px-3 py-1.5 text-xs font-medium bg-canvas border border-hairline rounded-lg hover:bg-surface hover:border-accent/50 hover:text-accent cursor-pointer whitespace-nowrap"
            >
              {t('Tambah Tanggal (YYYY-MM-DD)', 'Add Date Prefix (YYYY-MM-DD)')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('templates')}
              className="px-3 py-1.5 text-xs font-medium text-accent bg-accent-soft rounded-lg hover:bg-orange-100 cursor-pointer whitespace-nowrap"
            >
              {t('Buka Editor Template', 'Open Template Editor')}
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (activeCategory === 'numbering') {
    const n = pipeline.numbering;
    const sampleOut = applyBulkNumbering(sampleBase, { ...n, enabled: true }, 0) + sampleExt;
    const sampleOut2 = applyBulkNumbering(sampleBase, { ...n, enabled: true }, 1) + sampleExt;
    return (
      <section key="numbering" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {t('Penomoran Massal', 'Bulk Number Rename')}
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              {t(
                'Ubah nama secara berurutan dengan angka saja atau dikombinasikan dengan nama asli. Tidak menambahkan strip atau tanggal otomatis.',
                'Apply sequential numbering as numbers only or combined with original names. No automatic dashes or dates are added.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                updateNumbering({
                  enabled: true,
                  position: 'replace',
                  customBaseName: '',
                  separator: '',
                  prefix: '',
                  suffix: '',
                })
              }
              className="px-3 py-1.5 text-xs font-medium text-accent bg-accent-soft hover:bg-orange-100 rounded-lg cursor-pointer whitespace-nowrap"
            >
              {t('Mode Angka Saja', 'Numbers Only Mode')}
            </button>
            <ToggleSwitch
              checked={n.enabled}
              onChange={(checked) => updateNumbering({ enabled: checked })}
              label={t('Aktifkan', 'Enable')}
            />
          </div>
        </div>

        <div className="px-3.5 py-2.5 bg-accent-soft/60 border border-orange-200/80 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-ink-secondary">
            {t('Contoh hasil:', 'Preview example:')}{' '}
            <span className="font-mono text-ink">{sampleFileName}</span>
          </span>
          <span className="font-mono font-semibold text-accent break-all">
            {sampleOut}, {sampleOut2}…
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="num-position" className={labelCls}>
              {t('Posisi Angka', 'Number Position')}
            </label>
            <select
              id="num-position"
              value={n.position}
              onChange={(e) => updateNumbering({ position: e.target.value as NumberPosition, enabled: true })}
              className={inputCls}
            >
              <option value="replace">{t('Ganti seluruh nama (001, 002…)', 'Replace name (001, 002…)')}</option>
              <option value="before">{t('Di depan nama (001Dokumen)', 'Before name (001Document)')}</option>
              <option value="after">{t('Di belakang nama (Dokumen001)', 'After name (Document001)')}</option>
            </select>
          </div>

          {n.position === 'replace' && (
            <div>
              <label htmlFor="num-base" className={labelCls}>
                {t('Nama Dasar (opsional)', 'Base Name (optional)')}
              </label>
              <input
                id="num-base"
                type="text"
                value={n.customBaseName}
                onChange={(e) => updateNumbering({ customBaseName: e.target.value, enabled: true })}
                placeholder={t('Kosongkan untuk angka saja', 'Leave blank for numbers only')}
                className={inputCls}
              />
            </div>
          )}

          <div>
            <label htmlFor="num-start" className={labelCls}>
              {t('Mulai dari Angka', 'Starting Number')}
            </label>
            <input
              id="num-start"
              type="number"
              min={0}
              value={n.startNumber}
              onChange={(e) => updateNumbering({ startNumber: Math.max(0, Number(e.target.value) || 0), enabled: true })}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="num-digits" className={labelCls}>
              {t('Jumlah Digit', 'Number of Digits')}
            </label>
            <input
              id="num-digits"
              type="number"
              min={1}
              max={10}
              value={n.digits}
              onChange={(e) => updateNumbering({ digits: Math.min(10, Math.max(1, Number(e.target.value) || 1)), enabled: true })}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="num-inc" className={labelCls}>
              {t('Kelipatan / Loncatan', 'Increment Step')}
            </label>
            <input
              id="num-inc"
              type="number"
              min={1}
              value={n.increment}
              onChange={(e) => updateNumbering({ increment: Math.max(1, Number(e.target.value) || 1), enabled: true })}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="num-sep" className={labelCls}>
              {t('Pemisah (opsional)', 'Separator (optional)')}
            </label>
            <input
              id="num-sep"
              type="text"
              value={n.separator}
              onChange={(e) => updateNumbering({ separator: e.target.value, enabled: true })}
              placeholder={t('Kosong (tanpa pemisah)', 'Empty (no separator)')}
              className={`${inputCls} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="num-prefix" className={labelCls}>
              {t('Awalan (opsional)', 'Optional Prefix')}
            </label>
            <input
              id="num-prefix"
              type="text"
              value={n.prefix}
              onChange={(e) => updateNumbering({ prefix: e.target.value, enabled: true })}
              placeholder={t('Kosongkan jika angka saja', 'Leave blank for numbers only')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="num-suffix" className={labelCls}>
              {t('Akhiran (opsional)', 'Optional Suffix')}
            </label>
            <input
              id="num-suffix"
              type="text"
              value={n.suffix}
              onChange={(e) => updateNumbering({ suffix: e.target.value, enabled: true })}
              placeholder={t('Kosongkan jika angka saja', 'Leave blank for numbers only')}
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="num-sort" className={labelCls}>
              {t('Urutan Penomoran', 'Numbering Order')}
            </label>
            <select
              id="num-sort"
              value={settings.sortField}
              onChange={(e) => onChangeSettings((prev) => ({ ...prev, sortField: e.target.value as SortField }))}
              className={inputCls}
            >
              <option value="custom">{t('Urutan Kustom (Geser)', 'Custom Order')}</option>
              <option value="name-asc">{t('Nama A–Z', 'Name A–Z')}</option>
              <option value="name-desc">{t('Nama Z–A', 'Name Z–A')}</option>
              <option value="date-modified-asc">{t('Tanggal Ubah (Terlama)', 'Modified Date (Oldest)')}</option>
              <option value="date-modified-desc">{t('Tanggal Ubah (Terbaru)', 'Modified Date (Newest)')}</option>
              <option value="size-asc">{t('Ukuran (Terkecil)', 'Size (Smallest)')}</option>
              <option value="size-desc">{t('Ukuran (Terbesar)', 'Size (Largest)')}</option>
              <option value="ext-asc">{t('Ekstensi', 'Extension')}</option>
            </select>
          </div>
        </div>
      </section>
    );
  }

  if (activeCategory === 'find-replace') {
    const wr = pipeline.wordRemover;
    return (
      <div key="find-replace" className="space-y-4 animate-panel-in">
        {/* Bulk Word Remover */}
        <section className={cardCls}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-ink">
                {t('Hapus Kata Massal', 'Bulk Word Remover')}
              </h2>
              <p className="text-xs text-ink-secondary mt-0.5">
                {t(
                  'Hapus satu atau beberapa kata dari nama file sesuai posisi dan sensitivitas huruf.',
                  'Remove one or multiple words from base file names by position and case preference.'
                )}
              </p>
            </div>
            <ToggleSwitch
              checked={wr.enabled}
              onChange={(checked) => updateRemover({ enabled: checked })}
              label={t('Aktifkan', 'Enable Remover')}
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={wordInput}
              onChange={(e) => setWordInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addWordToRemove();
                }
              }}
              aria-label={t('Kata yang ingin dihapus (pisahkan dengan koma)', 'Words to remove (comma separated)')}
              placeholder={t(
                'Masukkan kata yang dihapus, pisahkan koma (mis. Draft, Revisi)',
                'Enter word(s) to remove, comma-separated (e.g. Draft, Copy)'
              )}
              className={inputCls}
            />
            <button
              type="button"
              onClick={addWordToRemove}
              disabled={!wordInput.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium bg-accent text-white rounded-lg shadow-xs hover:bg-accent-hover disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t('Tambah Kata', 'Add Word')}
            </button>
          </div>

          {wr.words.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {wr.words.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => removeWordChip(word)}
                  aria-label={t(`Hapus kata "${word}" dari daftar`, `Remove word "${word}" from list`)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono bg-canvas border border-hairline rounded-lg hover:border-danger hover:text-danger hover:bg-danger-soft/50 cursor-pointer"
                >
                  {word}
                  <X className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-5 pt-1 text-sm text-ink-secondary">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={wr.caseSensitive}
                onChange={(e) => updateRemover({ caseSensitive: e.target.checked })}
                className={checkCls}
              />
              {t('Peka huruf besar/kecil', 'Case-sensitive')}
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={wr.wholeWord}
                onChange={(e) => updateRemover({ wholeWord: e.target.checked })}
                className={checkCls}
              />
              {t('Cocokkan kata utuh', 'Match whole word')}
            </label>
            <div className="flex items-center gap-2">
              <label htmlFor="wr-pos" className="text-xs font-medium">
                {t('Posisi:', 'Position:')}
              </label>
              <select
                id="wr-pos"
                value={wr.position}
                onChange={(e) => updateRemover({ position: e.target.value as RulePositionScope })}
                className="px-2.5 py-1.5 text-xs bg-canvas border border-hairline rounded-lg text-ink focus:bg-surface focus:border-accent focus:outline-none"
              >
                <option value="anywhere">{t('Di mana saja', 'Anywhere')}</option>
                <option value="start">{t('Di awal', 'Beginning')}</option>
                <option value="middle">{t('Di tengah', 'Middle')}</option>
                <option value="end">{t('Di akhir', 'End')}</option>
              </select>
            </div>
          </div>
        </section>

        {/* Prioritized Find & Replace Rules */}
        <section className="bg-surface border border-hairline rounded-2xl shadow-[0_1px_3px_rgba(23,28,38,0.035),0_8px_24px_-16px_rgba(23,28,38,0.08)] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {t('Aturan Cari & Ganti Massal', 'Bulk Find & Replace Rules')}
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              {t(
                'Aturan dijalankan berurutan dari atas ke bawah. Gunakan tombol panah untuk mengatur prioritas.',
                'Rules run sequentially from top to bottom. Reorder priorities with the arrow buttons.'
              )}
            </p>
          </div>

          <div
            role="group"
            aria-label={t('Tambah aturan cari dan ganti', 'Add find and replace rule')}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newRuleFind) {
                e.preventDefault();
                addFindReplaceRule(e);
              }
            }}
          >
            <div className="md:col-span-2">
              <label htmlFor="fr-mode" className={labelCls}>
                {t('Aksi', 'Action')}
              </label>
              <select
                id="fr-mode"
                value={newRuleMode}
                onChange={(e) => setNewRuleMode(e.target.value as 'replace' | 'remove')}
                className={inputCls}
              >
                <option value="replace">{t('Ganti', 'Replace')}</option>
                <option value="remove">{t('Hapus', 'Remove')}</option>
              </select>
            </div>
            <div className="md:col-span-4">
              <label htmlFor="fr-find" className={labelCls}>
                {newRuleRegex
                  ? t('Pola Regex', 'Regex Pattern')
                  : t('Cari Teks', 'Find Text')}
              </label>
              <input
                id="fr-find"
                type="text"
                value={newRuleFind}
                onChange={(e) => setNewRuleFind(e.target.value)}
                placeholder={
                  newRuleRegex
                    ? t('mis. \\d+ atau (IMG)_(\\d+)', 'e.g. \\d+ or (IMG)_(\\d+)')
                    : t('mis. Departemen', 'e.g. Department')
                }
                className={`${inputCls} ${newRuleRegex ? 'font-mono' : ''} ${
                  newRuleRegex && newRuleFind && !validateRegexPattern(newRuleFind).valid
                    ? 'border-danger focus:border-danger'
                    : ''
                }`}
              />
            </div>
            <div className="md:col-span-4">
              <label htmlFor="fr-replace" className={labelCls}>
                {t('Ganti Dengan', 'Replace With')}
              </label>
              <input
                id="fr-replace"
                type="text"
                disabled={newRuleMode === 'remove'}
                value={newRuleMode === 'remove' ? '' : newRuleReplace}
                onChange={(e) => setNewRuleReplace(e.target.value)}
                placeholder={
                  newRuleMode === 'remove'
                    ? t('(dihapus)', '(removed)')
                    : newRuleRegex
                      ? t('mis. $1-$2', 'e.g. $1-$2')
                      : t('mis. Divisi', 'e.g. Division')
                }
                className={`${inputCls} ${newRuleRegex ? 'font-mono' : ''} disabled:opacity-50`}
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="button"
                data-testid="fr-add-rule-button"
                onClick={() => addFindReplaceRule()}
                disabled={
                  !newRuleFind ||
                  (newRuleRegex && !validateRegexPattern(newRuleFind).valid)
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium bg-accent text-white rounded-lg shadow-xs hover:bg-accent-hover disabled:opacity-40 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t('Tambah', 'Add Rule')}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex items-center gap-2 text-ink-secondary cursor-pointer">
              <input
                type="checkbox"
                data-testid="fr-add-regex"
                checked={newRuleRegex}
                onChange={(e) => setNewRuleRegex(e.target.checked)}
                className={checkCls}
              />
              <span className="font-medium text-ink">
                {t('Gunakan Pola Lanjutan (Regex)', 'Use Regex Pattern')}
              </span>
              <code className="px-1.5 py-0.5 rounded bg-canvas border border-hairline font-mono text-[11px] text-ink-muted">
                .*
              </code>
            </label>
            {newRuleRegex && newRuleFind && !validateRegexPattern(newRuleFind).valid ? (
              <span
                role="alert"
                data-testid="fr-regex-error"
                className="inline-flex items-center gap-1 text-danger font-medium"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {t('Pola regex tidak valid', 'Invalid regex pattern')}
              </span>
            ) : newRuleRegex ? (
              <span className="text-ink-muted">
                {t(
                  'Mendukung grup tangkapan seperti $1, $2, atau $&.',
                  'Supports capture groups like $1, $2, or $&.'
                )}
              </span>
            ) : null}
          </div>

          {pipeline.findReplaceRules.length === 0 ? (
            <p className="text-xs text-ink-muted py-5 text-center border border-dashed border-hairline rounded-xl">
              {t(
                'Belum ada aturan cari & ganti. Tambahkan aturan di atas untuk melihat pratinjau langsung.',
                'No find & replace rules added yet. Add a rule above to preview replacements live.'
              )}
            </p>
          ) : (
            <div className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
              {pipeline.findReplaceRules.map((rule, idx) => (
                <div key={rule.id} className="p-3.5 flex flex-col gap-2.5 bg-surface hover:bg-canvas/40 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={(e) => updateRule(rule.id, { enabled: e.target.checked })}
                        aria-label={t(`Aktifkan aturan ${idx + 1}`, `Enable rule ${idx + 1}`)}
                        className={checkCls}
                      />
                      <span className="text-xs font-mono text-ink-muted tabular-nums">
                        #{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={rule.find}
                        onChange={(e) => updateRule(rule.id, { find: e.target.value })}
                        aria-label={t(`Teks yang dicari aturan ${idx + 1}`, `Find text for rule ${idx + 1}`)}
                        className="px-2.5 py-1 text-xs font-mono bg-canvas border border-hairline rounded-lg w-36 text-ink focus:bg-surface focus:border-accent focus:outline-none"
                      />
                      <span className="text-xs text-ink-muted">→</span>
                      <input
                        type="text"
                        disabled={rule.mode === 'remove'}
                        value={rule.mode === 'remove' ? '' : rule.replace}
                        onChange={(e) => updateRule(rule.id, { replace: e.target.value })}
                        placeholder={rule.mode === 'remove' ? t('(hapus)', '(remove)') : t('(kosong)', '(empty)')}
                        aria-label={t(`Teks pengganti aturan ${idx + 1}`, `Replace text for rule ${idx + 1}`)}
                        className="px-2.5 py-1 text-xs font-mono bg-canvas border border-hairline rounded-lg w-36 text-ink disabled:opacity-50 focus:bg-surface focus:border-accent focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveRule(idx, 'up')}
                        aria-label={t(`Geser aturan ${idx + 1} ke atas`, `Move rule ${idx + 1} up`)}
                        className="p-1.5 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-lg disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === pipeline.findReplaceRules.length - 1}
                        onClick={() => moveRule(idx, 'down')}
                        aria-label={t(`Geser aturan ${idx + 1} ke bawah`, `Move rule ${idx + 1} down`)}
                        className="p-1.5 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-lg disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRule(rule.id)}
                        aria-label={t(`Hapus aturan ${idx + 1}`, `Delete rule ${idx + 1}`)}
                        className="p-1.5 text-danger hover:bg-danger-soft rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 pl-6 text-xs text-ink-secondary">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.caseSensitive}
                        onChange={(e) => updateRule(rule.id, { caseSensitive: e.target.checked })}
                        className={checkCls}
                      />
                      {t('Peka huruf besar/kecil', 'Case-sensitive')}
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.wholeWord}
                        onChange={(e) => updateRule(rule.id, { wholeWord: e.target.checked })}
                        className={checkCls}
                      />
                      {t('Kata utuh', 'Whole word')}
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rule.replaceAll}
                        onChange={(e) => updateRule(rule.id, { replaceAll: e.target.checked })}
                        className={checkCls}
                      />
                      {t('Ganti semua kecocokan', 'Replace all matches')}
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        data-testid={`fr-rule-regex-${idx}`}
                        checked={Boolean(rule.useRegex)}
                        onChange={(e) => updateRule(rule.id, { useRegex: e.target.checked })}
                        className={checkCls}
                      />
                      <span className={rule.useRegex ? 'font-semibold text-accent' : ''}>
                        Regex (.*)
                      </span>
                    </label>
                    <select
                      aria-label={t(`Cakupan posisi aturan ${idx + 1}`, `Position scope for rule ${idx + 1}`)}
                      value={rule.position}
                      onChange={(e) =>
                        updateRule(rule.id, { position: e.target.value as RulePositionScope })
                      }
                      className="px-2.5 py-1 bg-canvas border border-hairline rounded-lg text-ink"
                    >
                      <option value="anywhere">{t('Di mana saja', 'Anywhere')}</option>
                      <option value="start">{t('Di awal', 'Beginning')}</option>
                      <option value="middle">{t('Di tengah', 'Middle')}</option>
                      <option value="end">{t('Di akhir', 'End')}</option>
                    </select>
                  </div>
                  {rule.useRegex && rule.find && !validateRegexPattern(rule.find).valid && (
                    <div
                      role="alert"
                      data-testid={`fr-rule-regex-error-${idx}`}
                      className="pl-6 inline-flex items-center gap-1.5 text-xs text-danger font-medium"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {t('Pola regex tidak valid', 'Invalid regex pattern')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  if (activeCategory === 'case') {
    const activeMode = CASE_MODES.find((m) => m.id === pipeline.caseMode) ?? CASE_MODES[0];
    const previewOutput = applyLetterCase(sampleBase, pipeline.caseMode) + sampleExt;
    const numberingReplacesName =
      pipeline.numbering.enabled && pipeline.numbering.position === 'replace';
    const templateDropsName =
      pipeline.template.enabled && !/\{name\}/i.test(pipeline.template.template);
    const excludedSet = new Set(
      pipeline.extension.excludedExtensions.map((e) => e.toLowerCase().replace(/^\./, ''))
    );
    const affectedCount =
      pipeline.caseMode === 'none'
        ? 0
        : files.filter((f) => {
            if (!f.selected) return false;
            const { base, ext } = splitFileName(f.currentName);
            if (excludedSet.has(ext.replace(/^\./, '').toLowerCase())) return false;
            return applyLetterCase(base, pipeline.caseMode) !== base;
          }).length;

    return (
      <section key="case" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {t('Pengubah Format Huruf', 'Letter Case Converter')}
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              {t(
                'Hanya mengubah huruf besar/kecil pada nama dasar file. Ekstensi tetap utuh.',
                'Changes capitalization on the base file name only. Extensions remain untouched.'
              )}
            </p>
          </div>
          {pipeline.caseMode !== 'none' && (
            <button
              type="button"
              onClick={() => onChangePipeline((prev) => ({ ...prev, caseMode: 'none' }))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t('Reset', 'Reset')}
            </button>
          )}
        </div>

        {/* Unified single control dropdown for Letter Case Converter */}
        <div ref={caseMenuRef} className="relative">
          <button
            type="button"
            data-testid="case-mode-trigger"
            aria-haspopup="listbox"
            aria-expanded={caseMenuOpen}
            onClick={() => setCaseMenuOpen((prev) => !prev)}
            className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left cursor-pointer ${
              caseMenuOpen
                ? 'border-accent bg-surface ring-2 ring-accent/15 shadow-sm'
                : pipeline.caseMode !== 'none'
                  ? 'border-accent/50 bg-accent-soft/50 hover:bg-accent-soft/80'
                  : 'border-hairline bg-canvas hover:bg-surface hover:border-hairline-strong'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                  pipeline.caseMode !== 'none'
                    ? 'bg-accent text-white shadow-xs'
                    : 'bg-surface border border-hairline text-ink-secondary'
                }`}
              >
                <CaseSensitive className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink truncate">
                  {t(activeMode.labelId, activeMode.labelEn)}
                </span>
                <span className="block text-xs font-mono text-ink-secondary truncate mt-0.5">
                  {previewOutput}
                </span>
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-ink-muted shrink-0 transition-transform duration-200 ${
                caseMenuOpen ? 'rotate-180 text-accent' : ''
              }`}
            />
          </button>

          {caseMenuOpen && (
            <div
              role="listbox"
              aria-label={t('Pilih format huruf', 'Choose letter case')}
              data-testid="case-mode-listbox"
              className="mt-2 w-full rounded-xl border border-hairline bg-surface shadow-[0_14px_34px_-10px_rgba(23,28,38,0.16)] overflow-hidden z-30 animate-dropdown-in p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5"
            >
              {CASE_MODES.map((m) => {
                const active = pipeline.caseMode === m.id;
                const formattedSample = applyLetterCase(sampleBase, m.id) + sampleExt;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onChangePipeline((prev) => ({ ...prev, caseMode: m.id }));
                      setCaseMenuOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-3 text-left cursor-pointer ${
                      active
                        ? 'bg-accent-soft text-accent'
                        : 'bg-surface text-ink hover:bg-canvas'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`text-sm font-medium ${active ? 'text-accent' : 'text-ink'}`}>
                        {t(m.labelId, m.labelEn)}
                      </div>
                      <div className="text-xs font-mono text-ink-secondary truncate mt-0.5">
                        {formattedSample}
                      </div>
                    </div>
                    {active && <Check className="w-4 h-4 text-accent shrink-0 animate-check-pop" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {(numberingReplacesName || templateDropsName) && (
          <div
            role="alert"
            data-testid="case-override-warning"
            className="px-3.5 py-2.5 bg-warn-soft border border-amber-300/90 rounded-xl flex flex-wrap items-center justify-between gap-2.5 text-xs animate-panel-in"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
              <span className="text-ink leading-snug">
                {numberingReplacesName
                  ? t(
                      'Alat Penomoran (mode ganti seluruh nama) sedang aktif dan menimpa nama dasar sehingga hasil Format Huruf tidak terlihat.',
                      'Numbering Tools (replace name mode) is active and overwrites the base name, hiding letter case changes.'
                    )
                  : t(
                      'Template Kustom tanpa {name} sedang aktif dan menimpa nama dasar sehingga hasil Format Huruf tidak terlihat.',
                      'Custom Template without {name} is active and overwrites the base name, hiding letter case changes.'
                    )}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (numberingReplacesName) updateNumbering({ enabled: false });
                if (templateDropsName) updateTemplate({ enabled: false });
              }}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover cursor-pointer whitespace-nowrap shrink-0"
            >
              {numberingReplacesName && templateDropsName
                ? t('Matikan Penomoran & Template', 'Disable Numbering & Template')
                : numberingReplacesName
                  ? t('Matikan Penomoran', 'Disable Numbering')
                  : t('Matikan Template', 'Disable Template')}
            </button>
          </div>
        )}

        {pipeline.caseMode !== 'none' && !numberingReplacesName && !templateDropsName && (
          <div className="px-3.5 py-2.5 bg-accent-soft/65 border border-orange-200/80 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs animate-panel-in">
            <span className="text-ink-secondary font-mono truncate">{sampleFileName}</span>
            <div className="flex flex-wrap items-center gap-2.5">
              {files.length > 0 && (
                <span className="font-sans font-medium text-ink-secondary">
                  {affectedCount > 0
                    ? t(`${affectedCount} file berubah`, `${affectedCount} files change`)
                    : t('Nama sudah sesuai', 'Already matches')}
                </span>
              )}
              <span className="font-mono font-semibold text-accent break-all">
                → {previewOutput}
              </span>
            </div>
          </div>
        )}
      </section>
    );
  }

  if (activeCategory === 'prefix-suffix') {
    const p = pipeline.prefixSuffix;
    return (
      <section key="prefix-suffix" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {t('Pengelola Awalan & Akhiran', 'Prefix & Suffix Manager')}
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              {t(
                'Tambah atau hapus awalan, akhiran, tanggal, kode, atau nomor otomatis tanpa menduplikasi teks yang sudah ada.',
                'Add or remove prefixes, suffixes, dates, custom codes, or auto-numbers without duplicating existing tags.'
              )}
            </p>
          </div>
          <ToggleSwitch
            checked={p.enabled}
            onChange={(checked) => updatePrefixSuffix({ enabled: checked })}
            label={t('Aktifkan', 'Enable Prefix / Suffix')}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="ps-prefix" className={labelCls}>
              {t('Awalan Kustom', 'Custom Prefix')}
            </label>
            <input
              id="ps-prefix"
              type="text"
              value={p.prefix}
              onChange={(e) => updatePrefixSuffix({ prefix: e.target.value, enabled: true })}
              placeholder={t('mis. HR', 'e.g. HR')}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="ps-suffix" className={labelCls}>
              {t('Akhiran Kustom', 'Custom Suffix')}
            </label>
            <input
              id="ps-suffix"
              type="text"
              value={p.suffix}
              onChange={(e) => updatePrefixSuffix({ suffix: e.target.value, enabled: true })}
              placeholder={t('mis. 2026', 'e.g. 2026')}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="ps-sep" className={labelCls}>
              {t('Pemisah', 'Separator')}
            </label>
            <input
              id="ps-sep"
              type="text"
              value={p.separator}
              onChange={(e) => updatePrefixSuffix({ separator: e.target.value, enabled: true })}
              placeholder=" - "
              className={`${inputCls} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="ps-code" className={labelCls}>
              {t('Kode Kustom', 'Custom Code')}
            </label>
            <input
              id="ps-code"
              type="text"
              value={p.customCode}
              onChange={(e) => updatePrefixSuffix({ customCode: e.target.value, enabled: true })}
              placeholder={t('mis. OPS-Q4', 'e.g. OPS-Q4')}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="ps-code-pos" className={labelCls}>
              {t('Posisi Kode Kustom', 'Custom Code Position')}
            </label>
            <select
              id="ps-code-pos"
              value={p.codePosition}
              onChange={(e) =>
                updatePrefixSuffix({ codePosition: e.target.value as 'prefix' | 'suffix' })
              }
              className={inputCls}
            >
              <option value="prefix">{t('Di depan nama (awalan)', 'Before name (prefix)')}</option>
              <option value="suffix">{t('Di belakang nama (akhiran)', 'After name (suffix)')}</option>
            </select>
          </div>
          <div>
            <label htmlFor="ps-date-fmt" className={labelCls}>
              {t('Format Tanggal', 'Date Format')}
            </label>
            <select
              id="ps-date-fmt"
              value={p.dateFormat}
              onChange={(e) => updatePrefixSuffix({ dateFormat: e.target.value as DateFormatPattern })}
              className={`${inputCls} font-mono`}
            >
              {DATE_FORMATS.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ps-rem-pre" className={labelCls}>
              {t('Hapus Awalan yang Ada', 'Remove Existing Prefix')}
            </label>
            <input
              id="ps-rem-pre"
              type="text"
              value={p.removeExistingPrefix}
              onChange={(e) =>
                updatePrefixSuffix({ removeExistingPrefix: e.target.value, enabled: true })
              }
              placeholder={t('mis. LAMA', 'e.g. OLD')}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="ps-rem-suf" className={labelCls}>
              {t('Hapus Akhiran yang Ada', 'Remove Existing Suffix')}
            </label>
            <input
              id="ps-rem-suf"
              type="text"
              value={p.removeExistingSuffix}
              onChange={(e) =>
                updatePrefixSuffix({ removeExistingSuffix: e.target.value, enabled: true })
              }
              placeholder={t('mis. draft', 'e.g. draft')}
              className={inputCls}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 pt-3 border-t border-hairline text-sm text-ink-secondary">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={p.addDatePrefix}
              onChange={(e) => updatePrefixSuffix({ addDatePrefix: e.target.checked, enabled: true })}
              className={checkCls}
            />
            {t('Tambah Awalan Tanggal', 'Add Date Prefix')}
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={p.addDateSuffix}
              onChange={(e) => updatePrefixSuffix({ addDateSuffix: e.target.checked, enabled: true })}
              className={checkCls}
            />
            {t('Tambah Akhiran Tanggal', 'Add Date Suffix')}
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={p.addAutoNumber}
              onChange={(e) => updatePrefixSuffix({ addAutoNumber: e.target.checked, enabled: true })}
              className={checkCls}
            />
            {t('Tambah Nomor Otomatis', 'Add Auto Numbering')}
          </label>
          {p.addAutoNumber && (
            <select
              aria-label={t('Posisi nomor otomatis', 'Auto number position')}
              value={p.numberPosition}
              onChange={(e) =>
                updatePrefixSuffix({ numberPosition: e.target.value as 'prefix' | 'suffix' })
              }
              className="px-2.5 py-1.5 text-xs bg-canvas border border-hairline rounded-lg text-ink"
            >
              <option value="prefix">{t('Nomor sebagai Awalan', 'Number as Prefix')}</option>
              <option value="suffix">{t('Nomor sebagai Akhiran', 'Number as Suffix')}</option>
            </select>
          )}
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={p.preventDuplicates}
              onChange={(e) => updatePrefixSuffix({ preventDuplicates: e.target.checked })}
              className={checkCls}
            />
            {t('Cegah awalan/akhiran ganda', 'Prevent duplicate prefix/suffix')}
          </label>
        </div>
      </section>
    );
  }

  if (activeCategory === 'cleanup') {
    const c = pipeline.cleanup;
    const activeOptions = CLEANUP_OPTIONS.filter((opt) => Boolean(c[opt.key]));
    const activeSummary =
      activeOptions.length === 0
        ? t('Pilih opsi pembersihan yang ingin diterapkan', 'Choose cleanup options to apply')
        : activeOptions
            .slice(0, 2)
            .map((opt) => t(opt.labelId, opt.labelEn))
            .join(', ') +
          (activeOptions.length > 2 ? ` +${activeOptions.length - 2}` : '');

    const groupedOptions: Array<{
      id: CleanupOptionMeta['group'];
      titleId: string;
      titleEn: string;
    }> = [
      { id: 'spaces', titleId: 'Spasi', titleEn: 'Spaces' },
      { id: 'symbols', titleId: 'Simbol & Tanda Baca', titleEn: 'Symbols & Punctuation' },
      { id: 'numbers', titleId: 'Angka & Pengulangan', titleEn: 'Numbers & Repetition' },
    ];

    const selectAllCleanup = () => {
      const patch: Partial<CleanupConfig> = { enabled: true };
      for (const opt of CLEANUP_OPTIONS) {
        patch[opt.key] = true;
      }
      updateCleanup(patch);
    };

    const clearAllCleanup = () => {
      const patch: Partial<CleanupConfig> = {};
      for (const opt of CLEANUP_OPTIONS) {
        patch[opt.key] = false;
      }
      updateCleanup(patch);
    };

    return (
      <section key="cleanup" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {t('Hapus Karakter Berlebih', 'Remove Extra Characters')}
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              {t(
                'Bersihkan spasi, simbol, dan karakter berulang pada nama dasar saja. Ekstensi file tidak pernah terhapus.',
                'Clean spaces, symbols, and repeated characters from base names only. Extensions are never stripped.'
              )}
            </p>
          </div>
          <ToggleSwitch
            checked={c.enabled}
            onChange={(checked) => updateCleanup({ enabled: checked })}
            label={t('Aktifkan', 'Enable Cleanup')}
          />
        </div>

        {/* Unified single multi-select dropdown for all 12 cleanup options */}
        <div ref={cleanupMenuRef} className="relative">
          <button
            type="button"
            data-testid="cleanup-options-trigger"
            aria-expanded={cleanupMenuOpen}
            aria-haspopup="dialog"
            onClick={() => setCleanupMenuOpen((prev) => !prev)}
            className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left cursor-pointer ${
              cleanupMenuOpen
                ? 'border-accent bg-surface ring-2 ring-accent/15 shadow-sm'
                : activeOptions.length > 0
                  ? 'border-accent/50 bg-accent-soft/50 hover:bg-accent-soft/80'
                  : 'border-hairline bg-canvas hover:bg-surface hover:border-hairline-strong'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                  activeOptions.length > 0
                    ? 'bg-accent text-white shadow-xs'
                    : 'bg-surface border border-hairline text-ink-secondary'
                }`}
              >
                <Sparkles className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <span className="truncate">{t('Opsi Pembersihan', 'Cleanup Options')}</span>
                  {activeOptions.length > 0 && (
                    <span
                      data-testid="cleanup-options-count"
                      className="text-xs font-medium text-accent tabular-nums shrink-0"
                    >
                      ({activeOptions.length}/{CLEANUP_OPTIONS.length})
                    </span>
                  )}
                </span>
                <span className="block text-xs text-ink-secondary truncate mt-0.5">
                  {activeSummary}
                </span>
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 text-ink-muted shrink-0 transition-transform duration-200 ${
                cleanupMenuOpen ? 'rotate-180 text-accent' : ''
              }`}
            />
          </button>

          {cleanupMenuOpen && (
            <div
              role="dialog"
              aria-label={t('Daftar opsi pembersihan karakter', 'Cleanup options checklist')}
              data-testid="cleanup-options-panel"
              className="mt-2 w-full rounded-xl border border-hairline bg-surface shadow-[0_14px_34px_-10px_rgba(23,28,38,0.16)] overflow-hidden z-30 animate-dropdown-in"
            >
              <div className="px-4 py-2.5 bg-canvas/80 border-b border-hairline flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-ink-secondary">
                  {t(
                    `${activeOptions.length} dari ${CLEANUP_OPTIONS.length} dipilih`,
                    `${activeOptions.length} of ${CLEANUP_OPTIONS.length} selected`
                  )}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={selectAllCleanup}
                    className="px-2.5 py-1 text-xs font-medium text-accent hover:bg-accent-soft rounded-md cursor-pointer"
                  >
                    {t('Pilih Semua', 'Select All')}
                  </button>
                  <button
                    type="button"
                    onClick={clearAllCleanup}
                    disabled={activeOptions.length === 0}
                    className="px-2.5 py-1 text-xs font-medium text-ink-secondary hover:text-danger hover:bg-danger-soft rounded-md disabled:opacity-40 cursor-pointer"
                  >
                    {t('Kosongkan', 'Clear')}
                  </button>
                </div>
              </div>

              <div className="max-h-[26rem] overflow-y-auto divide-y divide-hairline">
                {groupedOptions.map((grp) => {
                  const items = CLEANUP_OPTIONS.filter((o) => o.group === grp.id);
                  return (
                    <div key={grp.id} className="p-3 space-y-1.5">
                      <div className="px-2 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        {t(grp.titleId, grp.titleEn)}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {items.map((item) => {
                          const checked = Boolean(c[item.key]);
                          return (
                            <label
                              key={item.key}
                              className={`flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-lg text-sm cursor-pointer ${
                                checked
                                  ? 'bg-accent-soft/75 text-accent font-medium'
                                  : 'text-ink hover:bg-canvas'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    updateCleanup({ [item.key]: e.target.checked, enabled: true })
                                  }
                                  className={checkCls}
                                />
                                <span className="truncate">{t(item.labelId, item.labelEn)}</span>
                              </span>
                              {checked && <Check className="w-3.5 h-3.5 text-accent shrink-0 animate-check-pop" />}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="px-4 py-2.5 border-t border-hairline bg-canvas/60 flex justify-end">
                <button
                  type="button"
                  onClick={() => setCleanupMenuOpen(false)}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-accent rounded-lg hover:bg-accent-hover cursor-pointer"
                >
                  {t('Selesai', 'Done')}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-hairline">
          <div>
            <label htmlFor="cl-punct" className={labelCls}>
              {t('Tanda Baca yang Dihapus', 'Selected Punctuation to Remove')}
            </label>
            <input
              id="cl-punct"
              type="text"
              value={c.selectedPunctuation}
              onChange={(e) => updateCleanup({ selectedPunctuation: e.target.value, enabled: true })}
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="cl-nums" className={labelCls}>
              {t('Angka Tertentu (pisahkan koma)', 'Specific Numbers (comma-separated)')}
            </label>
            <input
              id="cl-nums"
              type="text"
              value={c.specificNumbers}
              onChange={(e) => updateCleanup({ specificNumbers: e.target.value, enabled: true })}
              placeholder={t('mis. 2024, 99', 'e.g. 2024, 99')}
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="cl-custom" className={labelCls}>
              {t('Karakter Kustom yang Dihapus', 'Custom Characters to Remove')}
            </label>
            <input
              id="cl-custom"
              type="text"
              value={c.customCharsToRemove}
              onChange={(e) => updateCleanup({ customCharsToRemove: e.target.value, enabled: true })}
              placeholder={t('mis. @#$~', 'e.g. @#$~')}
              className={`${inputCls} font-mono`}
            />
          </div>
        </div>
      </section>
    );
  }

  if (activeCategory === 'templates') {
    const tplCfg = pipeline.template;
    const sampleOut =
      applyTemplate(sampleBase, sampleExt, { ...tplCfg, enabled: true }, 0) + sampleExt;

    return (
      <section key="templates" className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-ink">
              {t('Template Rename Kustom', 'Custom Rename Template')}
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              {t(
                'Buat pola nama konsisten dengan placeholder. Nama dasar dan ekstensi selalu diproses terpisah.',
                'Generate consistent names with placeholders. Base name and extension are always processed separately.'
              )}
            </p>
          </div>
          <ToggleSwitch
            checked={tplCfg.enabled}
            onChange={(checked) => updateTemplate({ enabled: checked })}
            label={t('Aktifkan Template', 'Enable Template')}
          />
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="tpl-editor" className={labelCls}>
              {t('Pola Template', 'Template Pattern')}
            </label>
            <input
              id="tpl-editor"
              type="text"
              value={tplCfg.template}
              onChange={(e) => updateTemplate({ template: e.target.value, enabled: true })}
              placeholder="{number}"
              className={`${inputCls} font-mono`}
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PLACEHOLDERS.map((ph) => (
              <button
                key={ph}
                type="button"
                onClick={() => updateTemplate({ template: `${tplCfg.template}${ph}`, enabled: true })}
                className="px-2.5 py-1 text-xs font-mono bg-canvas border border-hairline rounded-lg hover:border-accent hover:text-accent hover:bg-accent-soft/40 cursor-pointer"
              >
                {ph}
              </button>
            ))}
          </div>

          <div className="px-3.5 py-2.5 bg-accent-soft/60 border border-orange-200/80 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-ink-secondary">
              {t('Contoh', 'Sample')} (<span className="font-mono">{sampleFileName}</span>):
            </span>
            <span className="font-mono font-semibold text-accent break-all">{sampleOut}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="tpl-prefix" className={labelCls}>
              {'{prefix}'}
            </label>
            <input
              id="tpl-prefix"
              type="text"
              value={tplCfg.prefix}
              onChange={(e) => updateTemplate({ prefix: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="tpl-suffix" className={labelCls}>
              {'{suffix}'}
            </label>
            <input
              id="tpl-suffix"
              type="text"
              value={tplCfg.suffix}
              onChange={(e) => updateTemplate({ suffix: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="tpl-date" className={labelCls}>
              {t('Format Tanggal', 'Date Format')}
            </label>
            <select
              id="tpl-date"
              value={tplCfg.dateFormat}
              onChange={(e) => updateTemplate({ dateFormat: e.target.value as DateFormatPattern })}
              className={`${inputCls} font-mono`}
            >
              {DATE_FORMATS.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="tpl-start" className={labelCls}>
              {t('Angka Awal', 'Start Number')}
            </label>
            <input
              id="tpl-start"
              type="number"
              min={0}
              value={tplCfg.startNumber}
              onChange={(e) => updateTemplate({ startNumber: Math.max(0, Number(e.target.value) || 0) })}
              className={`${inputCls} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="tpl-digits" className={labelCls}>
              {t('Digit', 'Digits')}
            </label>
            <input
              id="tpl-digits"
              type="number"
              min={1}
              max={10}
              value={tplCfg.digits}
              onChange={(e) => updateTemplate({ digits: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })}
              className={`${inputCls} tabular-nums`}
            />
          </div>
        </div>

        {/* Save / Edit / Delete Templates */}
        <div className="pt-4 border-t border-hairline space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={templateNameInput}
              onChange={(e) => setTemplateNameInput(e.target.value)}
              placeholder={
                editingTemplateId
                  ? t('Ubah nama template tersimpan…', 'Rename saved template…')
                  : t('Nama template untuk disimpan…', 'Template name to save…')
              }
              aria-label={t('Nama template untuk disimpan', 'Template name to save')}
              className={inputCls}
            />
            <button
              type="button"
              onClick={handleSaveTemplate}
              disabled={!templateNameInput.trim() || !tplCfg.template.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium bg-accent text-white rounded-lg shadow-xs hover:bg-accent-hover disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {editingTemplateId
                ? t('Perbarui Template', 'Update Template')
                : t('Simpan Template', 'Save Template')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {savedTemplates.map((tpl) => {
              const displayName = tpl.isPreset
                ? getTemplatePresetName(tpl.id, tpl.name, lang)
                : tpl.name;
              return (
                <div
                  key={tpl.id}
                  className="flex items-center justify-between gap-2 p-3 border border-hairline rounded-xl hover:bg-canvas hover:border-hairline-strong transition-colors"
                >
                  <button
                    type="button"
                    onClick={() =>
                      updateTemplate({
                        enabled: true,
                        template: tpl.template,
                        dateFormat: tpl.dateFormat,
                        prefix: tpl.prefix,
                        suffix: tpl.suffix,
                      })
                    }
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="text-sm font-medium text-ink truncate">{displayName}</div>
                    <div className="text-xs font-mono text-ink-secondary truncate">{tpl.template}</div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={t(`Ubah template ${displayName}`, `Edit template ${displayName}`)}
                      onClick={() => {
                        setEditingTemplateId(tpl.id);
                        setTemplateNameInput(displayName);
                        updateTemplate({
                          template: tpl.template,
                          dateFormat: tpl.dateFormat,
                          prefix: tpl.prefix,
                          suffix: tpl.suffix,
                        });
                      }}
                      className="p-1.5 text-ink-muted hover:text-ink hover:bg-surface-subtle rounded-lg cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {!tpl.isPreset && (
                      <button
                        type="button"
                        aria-label={t(`Hapus template ${displayName}`, `Delete template ${displayName}`)}
                        onClick={() => onDeleteTemplate(tpl.id)}
                        className="p-1.5 text-danger hover:bg-danger-soft rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {(onExportPresets || onImportPresets) && (
          <div className="pt-4 border-t border-hairline flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">
                {t('Cadangkan & Bagikan Preset Aturan', 'Backup & Share Rule Presets')}
              </h3>
              <p className="text-xs text-ink-secondary mt-0.5">
                {t(
                  'Ekspor seluruh aturan aktif dan template kustom ke file JSON, atau impor dari perangkat lain.',
                  'Export all active rules and custom templates to JSON, or import from another device.'
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={presetFileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handlePresetFileChange}
                aria-label={t('Pilih file preset JSON untuk diimpor', 'Choose JSON preset file to import')}
                className="sr-only"
                tabIndex={-1}
              />
              {onExportPresets && (
                <button
                  type="button"
                  data-testid="export-presets-button"
                  onClick={onExportPresets}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-ink bg-canvas border border-hairline rounded-lg hover:bg-surface hover:border-hairline-strong cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t('Ekspor Preset (JSON)', 'Export Presets (JSON)')}
                </button>
              )}
              {onImportPresets && (
                <button
                  type="button"
                  data-testid="import-presets-button"
                  onClick={() => presetFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-accent bg-accent-soft border border-orange-200 rounded-lg hover:bg-orange-100 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {t('Impor Preset (JSON)', 'Import Presets (JSON)')}
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }

  if (activeCategory === 'extensions') {
    const extCfg = pipeline.extension;
    const toggleExcluded = (ext: string) => {
      const exists = extCfg.excludedExtensions.includes(ext);
      updateExtension({
        excludedExtensions: exists
          ? extCfg.excludedExtensions.filter((x) => x !== ext)
          : [...extCfg.excludedExtensions, ext],
      });
    };

    return (
      <section key="extensions" className={cardCls}>
        <div>
          <h2 className="text-base font-semibold text-ink">
            {t('Pengelolaan Ekstensi File', 'File Extension Management')}
          </h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            {t(
              'Ekstensi dipertahankan secara bawaan. Kecualikan format tertentu atau konfirmasi dulu sebelum mengubah ekstensi.',
              'Extensions are preserved by default. Exclude specific formats or confirm explicitly before renaming an extension.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <ToggleSwitch
            checked={extCfg.preserveOriginal}
            onChange={(checked) => {
              if (checked) {
                updateExtension({
                  preserveOriginal: true,
                  allowExtensionChange: false,
                  changeConfirmed: false,
                });
              } else {
                setShowExtConfirmModal(true);
              }
            }}
            label={t('Pertahankan Ekstensi Asli (Disarankan)', 'Preserve Original Extension (Recommended)')}
          />
        </div>

        {showExtConfirmModal && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ext-confirm-title"
            className="p-4 rounded-xl border border-amber-300 bg-warn-soft space-y-3 animate-dropdown-in"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-warn shrink-0 mt-0.5" />
              <div>
                <h3 id="ext-confirm-title" className="text-sm font-semibold text-ink">
                  {t('Konfirmasi perubahan ekstensi', 'Confirm extension modification')}
                </h3>
                <p className="text-xs text-ink-secondary mt-1">
                  {t(
                    'Mengubah ekstensi file tidak mengonversi format asli file dan dapat membuat file tidak bisa dibuka. Lanjutkan hanya jika Anda benar-benar ingin mengganti label ekstensi.',
                    'Changing a file extension does not convert the file format and may prevent apps from opening it. Only proceed if you intentionally want to rename the extension label.'
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  updateExtension({
                    preserveOriginal: false,
                    allowExtensionChange: true,
                    changeConfirmed: true,
                  });
                  setShowExtConfirmModal(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-warn text-white rounded-lg hover:bg-amber-800 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {t('Saya Mengerti, Aktifkan Ubah Ekstensi', 'I Understand, Unlock Extension Rename')}
              </button>
              <button
                type="button"
                onClick={() => setShowExtConfirmModal(false)}
                className="px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface rounded-lg cursor-pointer"
              >
                {t('Batal', 'Cancel')}
              </button>
            </div>
          </div>
        )}

        {!extCfg.preserveOriginal && extCfg.allowExtensionChange && extCfg.changeConfirmed && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-canvas border border-hairline rounded-xl animate-panel-in">
            <div>
              <label htmlFor="ext-new" className={labelCls}>
                {t(
                  'Ekstensi Baru (tanpa titik, kosongkan untuk tetap)',
                  'New Extension (without dot, leave blank to keep current)'
                )}
              </label>
              <input
                id="ext-new"
                type="text"
                value={extCfg.newExtension}
                onChange={(e) => updateExtension({ newExtension: e.target.value })}
                placeholder={t('mis. jpg', 'e.g. jpg')}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="ext-case" className={labelCls}>
                {t('Format Huruf Ekstensi', 'Extension Case')}
              </label>
              <select
                id="ext-case"
                value={extCfg.caseTransform}
                onChange={(e) =>
                  updateExtension({
                    caseTransform: e.target.value as 'preserve' | 'lower' | 'upper',
                  })
                }
                className={inputCls}
              >
                <option value="preserve">{t('Pertahankan Huruf Asli', 'Preserve Original Case')}</option>
                <option value="lower">{t('huruf kecil (.pdf)', 'lowercase (.pdf)')}</option>
                <option value="upper">{t('HURUF BESAR (.PDF)', 'UPPERCASE (.PDF)')}</option>
              </select>
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-hairline space-y-2.5">
          <div className="text-xs font-medium text-ink-secondary">
            {t('Kecualikan ekstensi dari proses rename', 'Exclude extensions from renaming')}
          </div>
          {uniqueExtensions.length === 0 ? (
            <p className="text-xs text-ink-muted">
              {t(
                'Unggah file untuk melihat ekstensi yang dimuat dan mengecualikan tipe tertentu.',
                'Upload files to inspect loaded extensions and exclude specific types.'
              )}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {uniqueExtensions.map((ext) => {
                const excluded = extCfg.excludedExtensions.includes(ext);
                return (
                  <button
                    key={ext}
                    type="button"
                    onClick={() => toggleExcluded(ext)}
                    className={`px-3 py-1.5 text-xs font-mono rounded-lg border cursor-pointer transition-colors ${
                      excluded
                        ? 'bg-danger-soft border-red-200 text-danger line-through'
                        : 'bg-canvas border-hairline text-ink hover:border-hairline-strong'
                    }`}
                  >
                    .{ext} {excluded ? t('(Dikecualikan)', '(Excluded)') : ''}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>
    );
  }

  if (activeCategory === 'settings') {
    return (
      <section key="settings" className={cardCls}>
        <div>
          <h2 className="text-base font-semibold text-ink">
            {t('Pengaturan Lanjutan', 'Advanced Settings')}
          </h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            {t(
              'Atur urutan, filter ukuran/tanggal, ukuran batch, dan cara menangani konflik nama file.',
              'Configure sorting, size and date filters, batch chunk size, and conflict resolution strategies for file-only processing.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="adv-sort" className={labelCls}>
              {t('Urutan Pemrosesan', 'Processing Sort Order')}
            </label>
            <select
              id="adv-sort"
              value={settings.sortField}
              onChange={(e) =>
                onChangeSettings((prev) => ({ ...prev, sortField: e.target.value as SortField }))
              }
              className={inputCls}
            >
              <option value="custom">{t('Urutan Kustom', 'Custom Order')}</option>
              <option value="name-asc">{t('Nama A–Z', 'Name A–Z')}</option>
              <option value="name-desc">{t('Nama Z–A', 'Name Z–A')}</option>
              <option value="date-created-asc">{t('Tanggal Dibuat (Terlama)', 'Creation Date (Oldest)')}</option>
              <option value="date-created-desc">{t('Tanggal Dibuat (Terbaru)', 'Creation Date (Newest)')}</option>
              <option value="date-modified-asc">{t('Tanggal Diubah (Terlama)', 'Modified Date (Oldest)')}</option>
              <option value="date-modified-desc">{t('Tanggal Diubah (Terbaru)', 'Modified Date (Newest)')}</option>
              <option value="size-asc">{t('Ukuran File (Terkecil)', 'File Size (Smallest)')}</option>
              <option value="size-desc">{t('Ukuran File (Terbesar)', 'File Size (Largest)')}</option>
              <option value="ext-asc">{t('Ekstensi A–Z', 'Extension A–Z')}</option>
            </select>
          </div>

          <div>
            <label htmlFor="adv-conflict" className={labelCls}>
              {t('Penanganan Konflik', 'Conflict Management')}
            </label>
            <select
              id="adv-conflict"
              value={settings.conflictStrategy}
              onChange={(e) =>
                onChangeSettings((prev) => ({
                  ...prev,
                  conflictStrategy: e.target.value as ConflictStrategy,
                }))
              }
              className={inputCls}
            >
              <option value="block">{t('Tinjau Manual (Blokir Konflik)', 'Manual Resolution (Block Conflicts)')}</option>
              <option value="skip">{t('Lewati File yang Konflik', 'Skip Conflicting Files')}</option>
              <option value="auto-number">{t('Tambah Nomor Otomatis: Nama (2)', 'Auto-Add Number: Name (2)')}</option>
              <option value="auto-suffix">{t('Tambah Akhiran Kustom Otomatis', 'Auto-Add Custom Suffix')}</option>
              <option value="sequential">{t('Urutkan Nomor: Nama_01', 'Rename Sequentially: Name_01')}</option>
            </select>
          </div>

          {settings.conflictStrategy === 'auto-suffix' && (
            <div>
              <label htmlFor="adv-suffix" className={labelCls}>
                {t('Akhiran Konflik Otomatis', 'Auto Conflict Suffix')}
              </label>
              <input
                id="adv-suffix"
                type="text"
                value={settings.autoSuffixText}
                onChange={(e) =>
                  onChangeSettings((prev) => ({ ...prev, autoSuffixText: e.target.value }))
                }
                placeholder={t('salinan', 'copy')}
                className={inputCls}
              />
            </div>
          )}

          <div>
            <label htmlFor="adv-chunk" className={labelCls}>
              {t('Ukuran Batch Proses', 'Batch Chunk Size')}
            </label>
            <input
              id="adv-chunk"
              type="number"
              min={10}
              max={1000}
              step={10}
              value={settings.chunkSize}
              onChange={(e) =>
                onChangeSettings((prev) => ({
                  ...prev,
                  chunkSize: Math.min(1000, Math.max(10, Number(e.target.value) || 100)),
                }))
              }
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="adv-min-kb" className={labelCls}>
              {t('Ukuran Minimum (KB)', 'Min File Size (KB)')}
            </label>
            <input
              id="adv-min-kb"
              type="number"
              min={0}
              value={settings.minSizeKB}
              onChange={(e) =>
                onChangeSettings((prev) => ({ ...prev, minSizeKB: e.target.value }))
              }
              placeholder={t('Tanpa minimum', 'No minimum')}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="adv-max-kb" className={labelCls}>
              {t('Ukuran Maksimum (KB)', 'Max File Size (KB)')}
            </label>
            <input
              id="adv-max-kb"
              type="number"
              min={0}
              value={settings.maxSizeKB}
              onChange={(e) =>
                onChangeSettings((prev) => ({ ...prev, maxSizeKB: e.target.value }))
              }
              placeholder={t('Tanpa maksimum', 'No maximum')}
              className={`${inputCls} tabular-nums`}
            />
          </div>

          <div>
            <label htmlFor="adv-date-from" className={labelCls}>
              {t('Diubah Mulai Dari', 'Modified From')}
            </label>
            <input
              id="adv-date-from"
              type="date"
              value={settings.dateFrom}
              onChange={(e) =>
                onChangeSettings((prev) => ({ ...prev, dateFrom: e.target.value }))
              }
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor="adv-date-to" className={labelCls}>
              {t('Diubah Sampai Dengan', 'Modified To')}
            </label>
            <input
              id="adv-date-to"
              type="date"
              value={settings.dateTo}
              onChange={(e) =>
                onChangeSettings((prev) => ({ ...prev, dateTo: e.target.value }))
              }
              className={inputCls}
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3 pt-3 border-t border-hairline grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-7">
              <label htmlFor="adv-zip-name" className={labelCls}>
                {t('Nama File ZIP Kustom (opsional)', 'Custom ZIP File Name (optional)')}
              </label>
              <div className="flex items-center rounded-lg border border-hairline bg-canvas overflow-hidden focus-within:bg-surface focus-within:border-accent">
                <input
                  id="adv-zip-name"
                  data-testid="settings-zip-name-input"
                  type="text"
                  value={settings.zipFileName}
                  onChange={(e) =>
                    onChangeSettings((prev) => ({ ...prev, zipFileName: e.target.value }))
                  }
                  placeholder={sanitizeZipFileName('').replace(/\.zip$/i, '')}
                  className="flex-1 min-w-0 px-3 py-2 text-sm font-mono text-ink bg-transparent focus:outline-none"
                />
                <span className="px-3 py-2 text-xs font-mono text-ink-muted bg-surface-subtle border-l border-hairline shrink-0">
                  .zip
                </span>
              </div>
              <p className="text-[11px] text-ink-muted mt-1 font-mono truncate">
                {t('Hasil:', 'Output:')} {sanitizeZipFileName(settings.zipFileName)}
              </p>
            </div>
            {(onExportPresets || onImportPresets) && (
              <div className="sm:col-span-5 flex flex-wrap sm:justify-end gap-2 pb-5">
                <input
                  ref={presetFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handlePresetFileChange}
                  aria-label={t('Pilih file preset JSON untuk diimpor', 'Choose JSON preset file to import')}
                  className="sr-only"
                  tabIndex={-1}
                />
                {onExportPresets && (
                  <button
                    type="button"
                    onClick={onExportPresets}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-ink bg-canvas border border-hairline rounded-lg hover:bg-surface hover:border-hairline-strong cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t('Ekspor JSON', 'Export JSON')}
                  </button>
                )}
                {onImportPresets && (
                  <button
                    type="button"
                    onClick={() => presetFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-accent bg-accent-soft border border-orange-200 rounded-lg hover:bg-orange-100 cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {t('Impor JSON', 'Import JSON')}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  return null;
};
