import {
  createDefaultAdvancedSettings,
  createDefaultPipelineConfig,
  validateRegexPattern,
} from './renameEngine';
import type {
  AdvancedSettings,
  CaseMode,
  ConflictStrategy,
  DateFormatPattern,
  FindReplaceRule,
  PipelineConfig,
  RulePositionScope,
  SavedTemplate,
  SortField,
} from './types';

export const PRESET_SCHEMA_VERSION = 1;

export interface PresetExportBundle {
  format: 'batch-rename-presets';
  version: number;
  exportedAt: string;
  pipeline: PipelineConfig;
  settings: Pick<
    AdvancedSettings,
    'sortField' | 'conflictStrategy' | 'autoSuffixText' | 'chunkSize' | 'zipFileName'
  >;
  templates: SavedTemplate[];
}

const VALID_CASE_MODES = new Set<CaseMode>([
  'none',
  'upper',
  'lower',
  'title',
  'sentence',
  'capitalize',
  'toggle',
]);

const VALID_DATE_FORMATS = new Set<DateFormatPattern>([
  'YYYY-MM-DD',
  'YYYYMMDD',
  'DD-MM-YYYY',
  'MM-DD-YYYY',
  'YYYY_MM_DD',
  'YYYY',
]);

const VALID_POSITIONS = new Set<RulePositionScope>(['anywhere', 'start', 'middle', 'end']);

const VALID_SORT_FIELDS = new Set<SortField>([
  'custom',
  'name-asc',
  'name-desc',
  'date-created-asc',
  'date-created-desc',
  'date-modified-asc',
  'date-modified-desc',
  'size-asc',
  'size-desc',
  'ext-asc',
]);

const VALID_CONFLICT_STRATEGIES = new Set<ConflictStrategy>([
  'block',
  'skip',
  'auto-number',
  'auto-suffix',
  'sequential',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback: string, maxLen = 500): string {
  return typeof value === 'string' ? value.slice(0, maxLen) : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function asStringArray(value: unknown, maxItems = 200, maxItemLen = 120): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === 'string') {
      const cleaned = item.slice(0, maxItemLen);
      if (cleaned.length > 0) out.push(cleaned);
    }
    if (out.length >= maxItems) break;
  }
  return out;
}

export function buildPresetExportJson(
  pipeline: PipelineConfig,
  settings: AdvancedSettings,
  savedTemplates: SavedTemplate[]
): string {
  const customTemplates = savedTemplates.filter((t) => !t.isPreset);
  const bundle: PresetExportBundle = {
    format: 'batch-rename-presets',
    version: PRESET_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    pipeline,
    settings: {
      sortField: settings.sortField,
      conflictStrategy: settings.conflictStrategy,
      autoSuffixText: settings.autoSuffixText,
      chunkSize: settings.chunkSize,
      zipFileName: settings.zipFileName,
    },
    templates: customTemplates,
  };
  return JSON.stringify(bundle, null, 2);
}

export interface PresetImportResult {
  ok: true;
  pipeline: PipelineConfig;
  settingsPatch: Partial<AdvancedSettings>;
  templates: SavedTemplate[];
  ruleCount: number;
}

export interface PresetImportError {
  ok: false;
  errorKey: 'invalid-json' | 'invalid-format' | 'unsupported-version';
}

export function parseAndValidatePresetImport(
  rawJson: string
): PresetImportResult | PresetImportError {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, errorKey: 'invalid-json' };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, errorKey: 'invalid-format' };
  }

  if (parsed.format !== 'batch-rename-presets') {
    return { ok: false, errorKey: 'invalid-format' };
  }

  if (
    typeof parsed.version !== 'number' ||
    !Number.isInteger(parsed.version) ||
    parsed.version < 1 ||
    parsed.version > PRESET_SCHEMA_VERSION
  ) {
    return { ok: false, errorKey: 'unsupported-version' };
  }

  const defPipeline = createDefaultPipelineConfig();
  const defSettings = createDefaultAdvancedSettings();
  const rawPipe = isPlainObject(parsed.pipeline) ? parsed.pipeline : {};

  // Validate find/replace rules safely
  const rawRules = Array.isArray(rawPipe.findReplaceRules) ? rawPipe.findReplaceRules : [];
  const rules: FindReplaceRule[] = [];
  for (let i = 0; i < Math.min(rawRules.length, 100); i++) {
    const r = rawRules[i];
    if (!isPlainObject(r)) continue;
    const find = asString(r.find, '', 300);
    if (!find) continue;
    const useRegex = asBoolean(r.useRegex, false);
    if (useRegex && !validateRegexPattern(find).valid) continue;
    rules.push({
      id: asString(r.id, `imported_rule_${i}`, 80) || `imported_rule_${i}`,
      enabled: asBoolean(r.enabled, true),
      mode: r.mode === 'remove' ? 'remove' : 'replace',
      find,
      replace: asString(r.replace, '', 300),
      caseSensitive: asBoolean(r.caseSensitive, false),
      wholeWord: asBoolean(r.wholeWord, false),
      replaceAll: asBoolean(r.replaceAll, true),
      position: VALID_POSITIONS.has(r.position as RulePositionScope)
        ? (r.position as RulePositionScope)
        : 'anywhere',
      useRegex,
    });
  }

  const rawWr = isPlainObject(rawPipe.wordRemover) ? rawPipe.wordRemover : {};
  const rawCleanup = isPlainObject(rawPipe.cleanup) ? rawPipe.cleanup : {};
  const rawPs = isPlainObject(rawPipe.prefixSuffix) ? rawPipe.prefixSuffix : {};
  const rawNum = isPlainObject(rawPipe.numbering) ? rawPipe.numbering : {};
  const rawTpl = isPlainObject(rawPipe.template) ? rawPipe.template : {};
  const rawExt = isPlainObject(rawPipe.extension) ? rawPipe.extension : {};

  const numPos =
    rawNum.position === 'before' || rawNum.position === 'after' || rawNum.position === 'replace'
      ? rawNum.position
      : defPipeline.numbering.position;

  const pipeline: PipelineConfig = {
    findReplaceRules: rules,
    wordRemover: {
      enabled: asBoolean(rawWr.enabled, defPipeline.wordRemover.enabled),
      words: asStringArray(rawWr.words, 200, 100),
      caseSensitive: asBoolean(rawWr.caseSensitive, defPipeline.wordRemover.caseSensitive),
      position: VALID_POSITIONS.has(rawWr.position as RulePositionScope)
        ? (rawWr.position as RulePositionScope)
        : defPipeline.wordRemover.position,
      wholeWord: asBoolean(rawWr.wholeWord, defPipeline.wordRemover.wholeWord),
    },
    cleanup: {
      enabled: asBoolean(rawCleanup.enabled, defPipeline.cleanup.enabled),
      removeExtraSpaces: asBoolean(rawCleanup.removeExtraSpaces, false),
      removeLeadingSpaces: asBoolean(rawCleanup.removeLeadingSpaces, false),
      removeTrailingSpaces: asBoolean(rawCleanup.removeTrailingSpaces, false),
      removeDuplicateSpaces: asBoolean(rawCleanup.removeDuplicateSpaces, false),
      removeSpecialChars: asBoolean(rawCleanup.removeSpecialChars, false),
      removePunctuation: asBoolean(rawCleanup.removePunctuation, false),
      selectedPunctuation: asString(
        rawCleanup.selectedPunctuation,
        defPipeline.cleanup.selectedPunctuation,
        100
      ),
      removeParentheses: asBoolean(rawCleanup.removeParentheses, false),
      removeBrackets: asBoolean(rawCleanup.removeBrackets, false),
      removeNumbers: asBoolean(rawCleanup.removeNumbers, false),
      specificNumbers: asString(rawCleanup.specificNumbers, '', 200),
      removeUnderscores: asBoolean(rawCleanup.removeUnderscores, false),
      removeHyphens: asBoolean(rawCleanup.removeHyphens, false),
      removeRepeatedChars: asBoolean(rawCleanup.removeRepeatedChars, false),
      customCharsToRemove: asString(rawCleanup.customCharsToRemove, '', 100),
    },
    caseMode: VALID_CASE_MODES.has(rawPipe.caseMode as CaseMode)
      ? (rawPipe.caseMode as CaseMode)
      : defPipeline.caseMode,
    prefixSuffix: {
      enabled: asBoolean(rawPs.enabled, false),
      prefix: asString(rawPs.prefix, '', 120),
      suffix: asString(rawPs.suffix, '', 120),
      separator: asString(rawPs.separator, defPipeline.prefixSuffix.separator, 20),
      addDatePrefix: asBoolean(rawPs.addDatePrefix, false),
      addDateSuffix: asBoolean(rawPs.addDateSuffix, false),
      dateFormat: VALID_DATE_FORMATS.has(rawPs.dateFormat as DateFormatPattern)
        ? (rawPs.dateFormat as DateFormatPattern)
        : defPipeline.prefixSuffix.dateFormat,
      addAutoNumber: asBoolean(rawPs.addAutoNumber, false),
      numberStart: asNumber(rawPs.numberStart, 1, 0, 1_000_000),
      numberDigits: asNumber(rawPs.numberDigits, 3, 1, 10),
      numberPosition: rawPs.numberPosition === 'prefix' ? 'prefix' : 'suffix',
      customCode: asString(rawPs.customCode, '', 80),
      codePosition: rawPs.codePosition === 'suffix' ? 'suffix' : 'prefix',
      removeExistingPrefix: asString(rawPs.removeExistingPrefix, '', 120),
      removeExistingSuffix: asString(rawPs.removeExistingSuffix, '', 120),
      preventDuplicates: asBoolean(rawPs.preventDuplicates, true),
    },
    numbering: {
      enabled: asBoolean(rawNum.enabled, false),
      startNumber: asNumber(rawNum.startNumber, 1, 0, 1_000_000),
      digits: asNumber(rawNum.digits, 3, 1, 10),
      increment: asNumber(rawNum.increment, 1, 1, 10_000),
      separator: asString(rawNum.separator, '', 20),
      position: numPos,
      prefix: asString(rawNum.prefix, '', 80),
      suffix: asString(rawNum.suffix, '', 80),
      customBaseName: asString(rawNum.customBaseName, '', 160),
    },
    template: {
      enabled: asBoolean(rawTpl.enabled, false),
      template: asString(rawTpl.template, defPipeline.template.template, 300),
      dateFormat: VALID_DATE_FORMATS.has(rawTpl.dateFormat as DateFormatPattern)
        ? (rawTpl.dateFormat as DateFormatPattern)
        : defPipeline.template.dateFormat,
      prefix: asString(rawTpl.prefix, '', 80),
      suffix: asString(rawTpl.suffix, '', 80),
      startNumber: asNumber(rawTpl.startNumber, 1, 0, 1_000_000),
      digits: asNumber(rawTpl.digits, 3, 1, 10),
      increment: asNumber(rawTpl.increment, 1, 1, 10_000),
    },
    extension: {
      preserveOriginal: asBoolean(rawExt.preserveOriginal, true),
      allowExtensionChange: asBoolean(rawExt.allowExtensionChange, false),
      changeConfirmed: false, // Require explicit user confirmation for extension changes on import
      newExtension: asString(rawExt.newExtension, '', 20),
      caseTransform:
        rawExt.caseTransform === 'lower' || rawExt.caseTransform === 'upper'
          ? rawExt.caseTransform
          : 'preserve',
      excludedExtensions: asStringArray(rawExt.excludedExtensions, 100, 20),
    },
  };

  const rawSettings = isPlainObject(parsed.settings) ? parsed.settings : {};
  const settingsPatch: Partial<AdvancedSettings> = {};
  if (VALID_SORT_FIELDS.has(rawSettings.sortField as SortField)) {
    settingsPatch.sortField = rawSettings.sortField as SortField;
  }
  if (VALID_CONFLICT_STRATEGIES.has(rawSettings.conflictStrategy as ConflictStrategy)) {
    settingsPatch.conflictStrategy = rawSettings.conflictStrategy as ConflictStrategy;
  }
  if (typeof rawSettings.autoSuffixText === 'string') {
    settingsPatch.autoSuffixText = rawSettings.autoSuffixText.slice(0, 60);
  }
  if (rawSettings.chunkSize !== undefined) {
    settingsPatch.chunkSize = asNumber(rawSettings.chunkSize, defSettings.chunkSize, 10, 1000);
  }
  if (typeof rawSettings.zipFileName === 'string') {
    settingsPatch.zipFileName = rawSettings.zipFileName.slice(0, 200);
  }

  const rawTemplates = Array.isArray(parsed.templates) ? parsed.templates : [];
  const templates: SavedTemplate[] = [];
  for (let i = 0; i < Math.min(rawTemplates.length, 100); i++) {
    const t = rawTemplates[i];
    if (!isPlainObject(t)) continue;
    const name = asString(t.name, '', 120).trim();
    const tplStr = asString(t.template, '', 300).trim();
    if (!name || !tplStr) continue;
    templates.push({
      id: asString(t.id, `imported_tpl_${i}`, 80) || `imported_tpl_${i}`,
      name,
      template: tplStr,
      dateFormat: VALID_DATE_FORMATS.has(t.dateFormat as DateFormatPattern)
        ? (t.dateFormat as DateFormatPattern)
        : 'YYYY-MM-DD',
      prefix: asString(t.prefix, '', 80),
      suffix: asString(t.suffix, '', 80),
      isPreset: false,
    });
  }

  const ruleCount =
    rules.length +
    (pipeline.wordRemover.enabled && pipeline.wordRemover.words.length > 0 ? 1 : 0) +
    (pipeline.cleanup.enabled ? 1 : 0) +
    (pipeline.caseMode !== 'none' ? 1 : 0) +
    (pipeline.prefixSuffix.enabled ? 1 : 0) +
    (pipeline.numbering.enabled ? 1 : 0) +
    (pipeline.template.enabled ? 1 : 0);

  return { ok: true, pipeline, settingsPatch, templates, ruleCount };
}
