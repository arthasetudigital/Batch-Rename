import {
  createDefaultAdvancedSettings,
  createDefaultPipelineConfig,
} from './renameEngine';
import type {
  AdvancedSettings,
  HistoryEntry,
  NavCategory,
  PipelineConfig,
  SavedTemplate,
} from './types';

const TEMPLATES_KEY = 'rename_file_saved_templates_v1';
const HISTORY_KEY = 'rename_file_history_v1';
const PIPELINE_KEY = 'rename_file_pipeline_v1';
const SETTINGS_KEY = 'rename_file_settings_v1';
const CATEGORY_KEY = 'rename_file_category_v1';

const VALID_CATEGORIES = new Set<NavCategory>([
  'quick',
  'numbering',
  'find-replace',
  'case',
  'prefix-suffix',
  'cleanup',
  'templates',
  'extensions',
  'history',
  'settings',
  'guide',
]);

export const DEFAULT_TEMPLATE_PRESETS: SavedTemplate[] = [
  {
    id: 'preset_number_only',
    name: 'Numbers Only (001, 002…)',
    template: '{number}',
    dateFormat: 'YYYY-MM-DD',
    prefix: '',
    suffix: '',
    isPreset: true,
  },
  {
    id: 'preset_number_name',
    name: 'Number - Name',
    template: '{number} - {name}',
    dateFormat: 'YYYY-MM-DD',
    prefix: '',
    suffix: '',
    isPreset: true,
  },
  {
    id: 'preset_date_name',
    name: 'Date - Name',
    template: '{date} - {name}',
    dateFormat: 'YYYY-MM-DD',
    prefix: '',
    suffix: '',
    isPreset: true,
  },
  {
    id: 'preset_prefix_name_num',
    name: 'Prefix + Name + Number',
    template: '{prefix}{name}{number}',
    dateFormat: 'YYYY-MM-DD',
    prefix: 'DOC_',
    suffix: '',
    isPreset: true,
  },
  {
    id: 'preset_name_year',
    name: 'Name - Year',
    template: '{name} - {year}',
    dateFormat: 'YYYY-MM-DD',
    prefix: '',
    suffix: '',
    isPreset: true,
  },
  {
    id: 'preset_num_prefix_name',
    name: 'Number + Prefix + Name',
    template: '{number}_{prefix}{name}',
    dateFormat: 'YYYY-MM-DD',
    prefix: 'FILE_',
    suffix: '',
    isPreset: true,
  },
];

export function loadSavedTemplates(): SavedTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    if (!raw) return DEFAULT_TEMPLATE_PRESETS;
    const parsed = JSON.parse(raw) as SavedTemplate[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_TEMPLATE_PRESETS;
    return parsed;
  } catch {
    return DEFAULT_TEMPLATE_PRESETS;
  }
}

export function saveTemplates(templates: SavedTemplate[]): void {
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HistoryEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  try {
    // Keep latest 100 entries to prevent unbounded storage growth
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, 100)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadPipelineConfig(): PipelineConfig {
  const defaults = createDefaultPipelineConfig();
  try {
    const raw = localStorage.getItem(PIPELINE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PipelineConfig>;
    return {
      findReplaceRules: Array.isArray(parsed.findReplaceRules)
        ? parsed.findReplaceRules
        : defaults.findReplaceRules,
      wordRemover: { ...defaults.wordRemover, ...(parsed.wordRemover ?? {}) },
      cleanup: { ...defaults.cleanup, ...(parsed.cleanup ?? {}) },
      caseMode: parsed.caseMode ?? defaults.caseMode,
      prefixSuffix: { ...defaults.prefixSuffix, ...(parsed.prefixSuffix ?? {}) },
      numbering: { ...defaults.numbering, ...(parsed.numbering ?? {}) },
      template: { ...defaults.template, ...(parsed.template ?? {}) },
      extension: { ...defaults.extension, ...(parsed.extension ?? {}) },
    };
  } catch {
    return defaults;
  }
}

export function savePipelineConfig(config: PipelineConfig): void {
  try {
    localStorage.setItem(PIPELINE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadAdvancedSettings(): AdvancedSettings {
  const defaults = createDefaultAdvancedSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AdvancedSettings>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

export function saveAdvancedSettings(settings: AdvancedSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadActiveCategory(): NavCategory {
  try {
    const raw = localStorage.getItem(CATEGORY_KEY) as NavCategory | null;
    if (raw && VALID_CATEGORIES.has(raw)) return raw;
    return 'quick';
  } catch {
    return 'quick';
  }
}

export function saveActiveCategory(category: NavCategory): void {
  try {
    localStorage.setItem(CATEGORY_KEY, category);
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export type PreviewViewMode = 'list' | 'grid';
const VIEW_MODE_KEY = 'rename_file_view_mode_v1';

export function loadViewMode(): PreviewViewMode {
  try {
    const raw = localStorage.getItem(VIEW_MODE_KEY);
    return raw === 'grid' ? 'grid' : 'list';
  } catch {
    return 'list';
  }
}

export function saveViewMode(mode: PreviewViewMode): void {
  try {
    localStorage.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // Ignore storage quota errors gracefully
  }
}

const HIGHLIGHT_DIFF_KEY = 'rename_file_highlight_diff_v1';

export function loadHighlightDiff(): boolean {
  try {
    const raw = localStorage.getItem(HIGHLIGHT_DIFF_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveHighlightDiff(enabled: boolean): void {
  try {
    localStorage.setItem(HIGHLIGHT_DIFF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors gracefully
  }
}
