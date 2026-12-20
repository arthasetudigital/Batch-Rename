import {
  escapeRegExp,
  formatDateToken,
  getNormalizedExtension,
  splitFileName,
} from './fileHelpers';
import type {
  AdvancedSettings,
  CaseMode,
  CleanupConfig,
  ConflictStrategy,
  FindReplaceRule,
  ManagedFile,
  NumberingConfig,
  PipelineConfig,
  PrefixSuffixConfig,
  PreviewRow,
  PreviewStatus,
  RulePositionScope,
  SortField,
  TemplateConfig,
  WordRemoverConfig,
} from './types';

const INVALID_CHARS_REGEX = /[<>:"/\\|?*\x00-\x1f]/;
const WINDOWS_RESERVED_REGEX = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
export const MAX_FILENAME_LENGTH = 255;

export function createDefaultPipelineConfig(): PipelineConfig {
  return {
    findReplaceRules: [],
    wordRemover: {
      enabled: false,
      words: [],
      caseSensitive: false,
      position: 'anywhere',
      wholeWord: false,
    },
    cleanup: {
      enabled: false,
      removeExtraSpaces: false,
      removeLeadingSpaces: false,
      removeTrailingSpaces: false,
      removeDuplicateSpaces: false,
      removeSpecialChars: false,
      removePunctuation: false,
      selectedPunctuation: '.,;:!?\'\"',
      removeParentheses: false,
      removeBrackets: false,
      removeNumbers: false,
      specificNumbers: '',
      removeUnderscores: false,
      removeHyphens: false,
      removeRepeatedChars: false,
      customCharsToRemove: '',
    },
    caseMode: 'none',
    prefixSuffix: {
      enabled: false,
      prefix: '',
      suffix: '',
      separator: ' ',
      addDatePrefix: false,
      addDateSuffix: false,
      dateFormat: 'YYYY-MM-DD',
      addAutoNumber: false,
      numberStart: 1,
      numberDigits: 3,
      numberPosition: 'suffix',
      customCode: '',
      codePosition: 'prefix',
      removeExistingPrefix: '',
      removeExistingSuffix: '',
      preventDuplicates: true,
    },
    numbering: {
      enabled: false,
      startNumber: 1,
      digits: 3,
      increment: 1,
      separator: '',
      position: 'replace',
      prefix: '',
      suffix: '',
      customBaseName: '',
    },
    template: {
      enabled: false,
      template: '{number}',
      dateFormat: 'YYYY-MM-DD',
      prefix: '',
      suffix: '',
      startNumber: 1,
      digits: 3,
      increment: 1,
    },
    extension: {
      preserveOriginal: true,
      allowExtensionChange: false,
      changeConfirmed: false,
      newExtension: '',
      caseTransform: 'preserve',
      excludedExtensions: [],
    },
  };
}

export function createDefaultAdvancedSettings(): AdvancedSettings {
  return {
    sortField: 'custom',
    conflictStrategy: 'block',
    autoSuffixText: 'copy',
    chunkSize: 100,
    minSizeKB: '',
    maxSizeKB: '',
    dateFrom: '',
    dateTo: '',
    zipFileName: '',
  };
}

export function hasAnyActiveRule(config: PipelineConfig): boolean {
  const hasFindReplace = config.findReplaceRules.some((r) => r.enabled && r.find.length > 0);
  const hasRemover = config.wordRemover.enabled && config.wordRemover.words.some((w) => w.trim().length > 0);
  const c = config.cleanup;
  const hasCleanup =
    c.enabled &&
    (c.removeExtraSpaces ||
      c.removeLeadingSpaces ||
      c.removeTrailingSpaces ||
      c.removeDuplicateSpaces ||
      c.removeSpecialChars ||
      c.removePunctuation ||
      c.removeParentheses ||
      c.removeBrackets ||
      c.removeNumbers ||
      c.specificNumbers.trim().length > 0 ||
      c.removeUnderscores ||
      c.removeHyphens ||
      c.removeRepeatedChars ||
      c.customCharsToRemove.length > 0);
  const hasCase = config.caseMode !== 'none';
  const p = config.prefixSuffix;
  const hasPrefixSuffix =
    p.enabled &&
    (p.prefix.length > 0 ||
      p.suffix.length > 0 ||
      p.addDatePrefix ||
      p.addDateSuffix ||
      p.addAutoNumber ||
      p.customCode.length > 0 ||
      p.removeExistingPrefix.length > 0 ||
      p.removeExistingSuffix.length > 0);
  const hasNumbering = config.numbering.enabled;
  const hasTemplate = config.template.enabled && config.template.template.trim().length > 0;
  const hasExt =
    !config.extension.preserveOriginal &&
    config.extension.allowExtensionChange &&
    config.extension.changeConfirmed &&
    (config.extension.newExtension.trim().length > 0 || config.extension.caseTransform !== 'preserve');

  return (
    hasFindReplace ||
    hasRemover ||
    hasCleanup ||
    hasCase ||
    hasPrefixSuffix ||
    hasNumbering ||
    hasTemplate ||
    hasExt
  );
}

export function hasAnyFeatureEnabled(config: PipelineConfig): boolean {
  if (hasAnyActiveRule(config)) return true;
  return (
    config.findReplaceRules.some((r) => r.enabled) ||
    config.wordRemover.enabled ||
    config.cleanup.enabled ||
    config.caseMode !== 'none' ||
    config.prefixSuffix.enabled ||
    config.numbering.enabled ||
    config.template.enabled ||
    (!config.extension.preserveOriginal && config.extension.changeConfirmed)
  );
}

export function validateRegexPattern(
  pattern: string
): { valid: boolean; error?: string } {
  if (!pattern) return { valid: true };
  try {
    // eslint-disable-next-line no-new
    new RegExp(pattern);
    return { valid: true };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid regular expression.',
    };
  }
}

function applyMatchWithScope(
  input: string,
  find: string,
  replace: string,
  options: {
    caseSensitive: boolean;
    wholeWord: boolean;
    replaceAll: boolean;
    position: RulePositionScope;
    useRegex?: boolean;
  }
): string {
  if (!find) return input;
  const isRegex = Boolean(options.useRegex);
  const corePattern = isRegex ? `(?:${find})` : escapeRegExp(find);

  const runReplace = (regex: RegExp): string => {
    if (isRegex) {
      return input.replace(regex, replace);
    }
    return input.replace(regex, () => replace);
  };

  try {
    if (options.position === 'start') {
      const flags = options.caseSensitive ? '' : 'i';
      const pattern = options.wholeWord ? `^${corePattern}(?=$|\\W)` : `^${corePattern}`;
      return runReplace(new RegExp(pattern, flags));
    }

    if (options.position === 'end') {
      const flags = options.caseSensitive ? '' : 'i';
      const pattern = options.wholeWord ? `(?:^|(?<=\\W))${corePattern}$` : `${corePattern}$`;
      return runReplace(new RegExp(pattern, flags));
    }

    if (options.position === 'middle') {
      const flags = (options.caseSensitive ? '' : 'i') + (options.replaceAll ? 'g' : '');
      const core = options.wholeWord ? `\\b${corePattern}\\b` : corePattern;
      const regex = new RegExp(core, flags);
      let replaced = false;
      return input.replace(regex, (match, ...args) => {
        const full = args[args.length - 1] as string;
        const offset = args[args.length - 2] as number;
        const atStart = offset === 0;
        const atEnd = offset + match.length === full.length;
        if (atStart || atEnd) return match;
        if (!options.replaceAll && replaced) return match;
        replaced = true;
        if (!isRegex) return replace;
        try {
          return match.replace(new RegExp(corePattern, options.caseSensitive ? '' : 'i'), replace);
        } catch {
          return replace;
        }
      });
    }

    // 'anywhere'
    const flags = (options.caseSensitive ? '' : 'i') + (options.replaceAll ? 'g' : '');
    const core = options.wholeWord ? `\\b${corePattern}\\b` : corePattern;
    return runReplace(new RegExp(core, flags));
  } catch {
    return input;
  }
}

export function applyFindReplaceRules(baseName: string, rules: FindReplaceRule[]): string {
  let result = baseName;
  for (const rule of rules) {
    if (!rule.enabled || !rule.find) continue;
    const replacement = rule.mode === 'remove' ? '' : rule.replace;
    result = applyMatchWithScope(result, rule.find, replacement, {
      caseSensitive: rule.caseSensitive,
      wholeWord: rule.wholeWord,
      replaceAll: rule.replaceAll,
      position: rule.position,
      useRegex: rule.useRegex,
    });
  }
  return result;
}

export function applyWordRemover(baseName: string, config: WordRemoverConfig): string {
  if (!config.enabled) return baseName;
  let result = baseName;
  for (const rawWord of config.words) {
    const word = rawWord.trim();
    if (!word) continue;
    result = applyMatchWithScope(result, word, '', {
      caseSensitive: config.caseSensitive,
      wholeWord: config.wholeWord,
      replaceAll: true,
      position: config.position,
    });
  }
  // Collapse double spaces left strictly when removing words created awkward gaps
  if (result !== baseName) {
    result = result.replace(/\s{2,}/g, ' ').trim();
  }
  return result;
}

export function applyLetterCase(baseName: string, mode: CaseMode): string {
  if (mode === 'none') return baseName;
  switch (mode) {
    case 'upper':
      return baseName.toUpperCase();
    case 'lower':
      return baseName.toLowerCase();
    case 'title': {
      const smallWords = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'for', 'nor', 'on', 'at', 'to', 'from', 'by', 'of', 'in', 'with']);
      return baseName
        .toLowerCase()
        .replace(/[\p{L}\p{N}]+/gu, (word, offset: number, full: string) => {
          const isLast = offset + word.length === full.trimEnd().length;
          if (offset === 0 || isLast || !smallWords.has(word)) {
            return word.charAt(0).toUpperCase() + word.slice(1);
          }
          return word;
        });
    }
    case 'sentence': {
      const lower = baseName.toLowerCase();
      return lower.replace(/\p{L}/u, (ch) => ch.toUpperCase());
    }
    case 'capitalize': {
      return baseName
        .toLowerCase()
        .replace(/[\p{L}\p{N}]+/gu, (word) => word.charAt(0).toUpperCase() + word.slice(1));
    }
    case 'toggle': {
      return Array.from(baseName)
        .map((ch) => {
          const upper = ch.toUpperCase();
          const lower = ch.toLowerCase();
          if (ch === upper && ch !== lower) return lower;
          if (ch === lower && ch !== upper) return upper;
          return ch;
        })
        .join('');
    }
  }
}

export function applyCleanup(baseName: string, config: CleanupConfig): string {
  if (!config.enabled) return baseName;
  let result = baseName;

  if (config.removeParentheses) {
    result = result.replace(/\([^)]*\)/g, '').replace(/[()]/g, '');
  }
  if (config.removeBrackets) {
    result = result.replace(/\[[^\]]*\]/g, '').replace(/[[\]]/g, '');
  }
  if (config.removeUnderscores) {
    result = result.replace(/_/g, ' ');
  }
  if (config.removeHyphens) {
    result = result.replace(/-/g, ' ');
  }
  if (config.removeNumbers) {
    result = result.replace(/\d+/g, '');
  } else if (config.specificNumbers.trim()) {
    const tokens = config.specificNumbers
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const num of tokens) {
      result = result.replace(new RegExp(escapeRegExp(num), 'g'), '');
    }
  }
  if (config.removePunctuation && config.selectedPunctuation) {
    const chars = Array.from(new Set(config.selectedPunctuation.split('')));
    const classStr = chars.map((ch) => escapeRegExp(ch).replace(/-/g, '\\-')).join('');
    if (classStr) {
      result = result.replace(new RegExp(`[${classStr}]`, 'g'), '');
    }
  }
  if (config.removeSpecialChars) {
    // Keep unicode letters, numbers, spaces, hyphens, underscores
    result = result.replace(/[^\p{L}\p{N}\s\-_]/gu, '');
  }
  if (config.customCharsToRemove) {
    const chars = Array.from(new Set(config.customCharsToRemove.split('')));
    const classStr = chars.map((ch) => escapeRegExp(ch).replace(/-/g, '\\-')).join('');
    if (classStr) {
      result = result.replace(new RegExp(`[${classStr}]`, 'g'), '');
    }
  }
  if (config.removeRepeatedChars) {
    result = result.replace(/(.)\1+/gu, '$1');
  }
  if (config.removeDuplicateSpaces || config.removeExtraSpaces) {
    result = result.replace(/\s{2,}/g, ' ');
  }
  if (config.removeLeadingSpaces || config.removeExtraSpaces) {
    result = result.replace(/^\s+/g, '');
  }
  if (config.removeTrailingSpaces || config.removeExtraSpaces) {
    result = result.replace(/\s+$/g, '');
  }

  return result;
}

export function applyPrefixSuffix(
  baseName: string,
  config: PrefixSuffixConfig,
  index: number,
  referenceDate: Date = new Date()
): string {
  if (!config.enabled) return baseName;
  let result = baseName;
  const sep = config.separator;

  // Remove existing prefix / suffix first
  if (config.removeExistingPrefix) {
    const target = config.removeExistingPrefix;
    if (result.startsWith(target + sep)) {
      result = result.slice(target.length + sep.length);
    } else if (result.startsWith(target)) {
      result = result.slice(target.length);
    }
  }
  if (config.removeExistingSuffix) {
    const target = config.removeExistingSuffix;
    if (result.endsWith(sep + target)) {
      result = result.slice(0, result.length - (sep.length + target.length));
    } else if (result.endsWith(target)) {
      result = result.slice(0, result.length - target.length);
    }
  }

  const prefixParts: string[] = [];
  const suffixParts: string[] = [];
  const numStr = String(config.numberStart + index).padStart(Math.max(1, config.numberDigits), '0');
  const dateStr = formatDateToken(referenceDate, config.dateFormat);

  if (config.addDatePrefix) prefixParts.push(dateStr);
  if (config.customCode && config.codePosition === 'prefix') prefixParts.push(config.customCode);
  if (config.addAutoNumber && config.numberPosition === 'prefix') prefixParts.push(numStr);
  if (config.prefix) prefixParts.push(config.prefix);

  if (config.suffix) suffixParts.push(config.suffix);
  if (config.customCode && config.codePosition === 'suffix') suffixParts.push(config.customCode);
  if (config.addAutoNumber && config.numberPosition === 'suffix') suffixParts.push(numStr);
  if (config.addDateSuffix) suffixParts.push(dateStr);

  // Build final name while preventing accidental duplicate prefix/suffix
  if (prefixParts.length > 0) {
    const fullPrefix = prefixParts.join(sep);
    const alreadyStarts =
      config.preventDuplicates &&
      (result.toLowerCase().startsWith((fullPrefix + sep).toLowerCase()) ||
        result.toLowerCase() === fullPrefix.toLowerCase());
    if (!alreadyStarts) {
      result = result ? `${fullPrefix}${sep}${result}` : fullPrefix;
    }
  }

  if (suffixParts.length > 0) {
    const fullSuffix = suffixParts.join(sep);
    const alreadyEnds =
      config.preventDuplicates &&
      (result.toLowerCase().endsWith((sep + fullSuffix).toLowerCase()) ||
        result.toLowerCase() === fullSuffix.toLowerCase());
    if (!alreadyEnds) {
      result = result ? `${result}${sep}${fullSuffix}` : fullSuffix;
    }
  }

  return result;
}

export function applyBulkNumbering(
  baseName: string,
  config: NumberingConfig,
  index: number
): string {
  if (!config.enabled) return baseName;
  const currentNum = config.startNumber + index * Math.max(1, config.increment);
  const numStr = String(currentNum).padStart(Math.max(1, config.digits), '0');
  const sep = config.separator;
  const pre = config.prefix;
  const suf = config.suffix;

  if (config.position === 'replace') {
    const stem = config.customBaseName.trim();
    const core = stem ? `${stem}${sep}${numStr}` : numStr;
    if (!pre && !suf) return core;
    return [pre, core, suf].filter(Boolean).join(sep === '' ? '' : ' ').trim();
  }

  if (config.position === 'before') {
    const left = [pre, numStr].filter(Boolean).join('');
    const core = baseName ? `${left}${sep}${baseName}` : left;
    return suf ? `${core}${sep}${suf}` : core;
  }

  // 'after'
  const right = [numStr, suf].filter(Boolean).join('');
  const core = pre ? `${pre}${sep}${baseName}` : baseName;
  return core ? `${core}${sep}${right}` : right;
}

export function applyTemplate(
  baseName: string,
  extWithDot: string,
  config: TemplateConfig,
  index: number,
  referenceDate: Date = new Date()
): string {
  if (!config.enabled || !config.template.trim()) return baseName;
  const num = config.startNumber + index * Math.max(1, config.increment);
  const numStr = String(num).padStart(Math.max(1, config.digits), '0');
  const year = String(referenceDate.getFullYear());
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const day = String(referenceDate.getDate()).padStart(2, '0');
  const dateStr = formatDateToken(referenceDate, config.dateFormat);
  const extClean = extWithDot.startsWith('.') ? extWithDot.slice(1) : extWithDot;

  const map: Record<string, string> = {
    '{number}': numStr,
    '{index}': String(index + 1),
    '{name}': baseName,
    '{extension}': extClean,
    '{date}': dateStr,
    '{year}': year,
    '{month}': month,
    '{day}': day,
    '{prefix}': config.prefix,
    '{suffix}': config.suffix,
  };

  return config.template.replace(
    /\{(number|index|name|extension|date|year|month|day|prefix|suffix)\}/gi,
    (match) => map[match.toLowerCase()] ?? match
  );
}

export function sortFiles(files: ManagedFile[], sortField: SortField): ManagedFile[] {
  const copy = [...files];
  copy.sort((a, b) => {
    switch (sortField) {
      case 'name-asc':
        return a.currentName.localeCompare(b.currentName, undefined, { numeric: true, sensitivity: 'base' });
      case 'name-desc':
        return b.currentName.localeCompare(a.currentName, undefined, { numeric: true, sensitivity: 'base' });
      case 'date-created-asc':
        return (a.createdAt ?? a.lastModified) - (b.createdAt ?? b.lastModified);
      case 'date-created-desc':
        return (b.createdAt ?? b.lastModified) - (a.createdAt ?? a.lastModified);
      case 'date-modified-asc':
        return a.lastModified - b.lastModified;
      case 'date-modified-desc':
        return b.lastModified - a.lastModified;
      case 'size-asc':
        return a.size - b.size;
      case 'size-desc':
        return b.size - a.size;
      case 'ext-asc': {
        const ea = getNormalizedExtension(a.currentName);
        const eb = getNormalizedExtension(b.currentName);
        const cmp = ea.localeCompare(eb);
        return cmp !== 0
          ? cmp
          : a.currentName.localeCompare(b.currentName, undefined, { numeric: true, sensitivity: 'base' });
      }
      case 'custom':
      default:
        return a.customOrder - b.customOrder;
    }
  });
  return copy;
}

export function validateFileName(
  newName: string,
  expectedExt?: string
): { status: 'ok' | 'empty' | 'invalid'; reason?: string } {
  if (!newName || newName.trim().length === 0) {
    return { status: 'empty', reason: 'File name cannot be empty.' };
  }
  if (expectedExt && newName.toLowerCase() === expectedExt.toLowerCase()) {
    return { status: 'empty', reason: 'Base file name cannot be empty.' };
  }
  const { base } = splitFileName(newName);
  if (base.trim().length === 0 && newName.startsWith('.') && newName.length > 1) {
    // e.g. ".gitignore" is valid
  } else if (base.length === 0) {
    return { status: 'empty', reason: 'Base file name cannot be empty.' };
  }
  if (newName.length > MAX_FILENAME_LENGTH) {
    return { status: 'invalid', reason: `Exceeds ${MAX_FILENAME_LENGTH} character limit.` };
  }
  if (INVALID_CHARS_REGEX.test(newName)) {
    return { status: 'invalid', reason: 'Contains invalid characters (< > : " / \\ | ? *).' };
  }
  if (newName.endsWith(' ') || newName.endsWith('.')) {
    return { status: 'invalid', reason: 'Cannot end with a space or period.' };
  }
  if (WINDOWS_RESERVED_REGEX.test(newName)) {
    return { status: 'invalid', reason: 'Uses a reserved system file name.' };
  }
  return { status: 'ok' };
}

export function buildPreviewRows(
  files: ManagedFile[],
  pipeline: PipelineConfig,
  settings: AdvancedSettings,
  referenceDate: Date = new Date()
): PreviewRow[] {
  const sorted = sortFiles(files, settings.sortField);
  const excludedSet = new Set(
    pipeline.extension.excludedExtensions.map((e) => e.toLowerCase().replace(/^\./, ''))
  );

  // Track processing index among selected & non-excluded files
  let sequenceIndex = 0;

  // Step 1: compute raw proposed names
  const rows: PreviewRow[] = sorted.map((file) => {
    const { base: oldBase, ext: oldExt } = splitFileName(file.currentName);
    const normExt = oldExt.replace(/^\./, '').toLowerCase();
    const isExcluded = excludedSet.has(normExt);

    if (!file.selected || isExcluded) {
      return {
        fileId: file.id,
        file,
        oldName: file.currentName,
        newName: file.currentName,
        oldBase,
        oldExt,
        newBase: oldBase,
        newExt: oldExt,
        status: 'unchanged',
        reason: isExcluded ? 'Extension excluded.' : 'Not selected.',
      };
    }

    if (file.permissionStatus === 'denied') {
      return {
        fileId: file.id,
        file,
        oldName: file.currentName,
        newName: file.currentName,
        oldBase,
        oldExt,
        newBase: oldBase,
        newExt: oldExt,
        status: 'permission-denied',
        reason: 'Write permission denied for this file.',
      };
    }

    // Manual override bypasses automated pipeline for this row
    if (file.manualOverride !== undefined) {
      const { base: ovBase, ext: ovExt } = splitFileName(file.manualOverride);
      return {
        fileId: file.id,
        file,
        oldName: file.currentName,
        newName: file.manualOverride,
        oldBase,
        oldExt,
        newBase: ovBase,
        newExt: ovExt,
        status: file.manualOverride === file.currentName ? 'unchanged' : 'ready',
      };
    }

    const idx = sequenceIndex++;
    let workingBase = oldBase;

    // Order of transformations: Find&Replace -> Word Remover -> Cleanup -> Case -> Prefix/Suffix -> Numbering -> Template
    if (pipeline.findReplaceRules.length > 0) {
      workingBase = applyFindReplaceRules(workingBase, pipeline.findReplaceRules);
    }
    if (pipeline.wordRemover.enabled) {
      workingBase = applyWordRemover(workingBase, pipeline.wordRemover);
    }
    if (pipeline.cleanup.enabled) {
      workingBase = applyCleanup(workingBase, pipeline.cleanup);
    }
    if (pipeline.caseMode !== 'none') {
      workingBase = applyLetterCase(workingBase, pipeline.caseMode);
    }
    if (pipeline.prefixSuffix.enabled) {
      workingBase = applyPrefixSuffix(workingBase, pipeline.prefixSuffix, idx, referenceDate);
    }
    if (pipeline.numbering.enabled) {
      workingBase = applyBulkNumbering(workingBase, pipeline.numbering, idx);
    }
    if (pipeline.template.enabled) {
      workingBase = applyTemplate(workingBase, oldExt, pipeline.template, idx, referenceDate);
    }

    // Extension handling (preserved by default unless explicitly confirmed)
    let workingExt = oldExt;
    if (
      !pipeline.extension.preserveOriginal &&
      pipeline.extension.allowExtensionChange &&
      pipeline.extension.changeConfirmed
    ) {
      const rawNew = pipeline.extension.newExtension.trim().replace(/^\.+/, '');
      if (rawNew) {
        workingExt = `.${rawNew}`;
      }
      if (pipeline.extension.caseTransform === 'lower') {
        workingExt = workingExt.toLowerCase();
      } else if (pipeline.extension.caseTransform === 'upper') {
        workingExt = workingExt.toUpperCase();
      }
    }

    const newName = `${workingBase}${workingExt}`;
    return {
      fileId: file.id,
      file,
      oldName: file.currentName,
      newName,
      oldBase,
      oldExt,
      newBase: workingBase,
      newExt: workingExt,
      status: 'ready',
    };
  });

  // Step 2: apply conflict resolution strategies if enabled (skip/block handled as validation statuses)
  const strategy: ConflictStrategy = settings.conflictStrategy;
  const unselectedNames = new Set(
    rows
      .filter((r) => !r.file.selected || excludedSet.has(r.oldExt.replace(/^\./, '').toLowerCase()))
      .map((r) => r.oldName.toLowerCase())
  );

  // If auto-resolve strategy is enabled, rewrite colliding target names cleanly
  if (strategy === 'auto-number' || strategy === 'auto-suffix' || strategy === 'sequential') {
    const usedLower = new Set<string>(unselectedNames);
    for (const row of rows) {
      if (!row.file.selected || row.status === 'permission-denied') continue;
      if (excludedSet.has(row.oldExt.replace(/^\./, '').toLowerCase())) continue;
      const check = validateFileName(row.newName, row.newExt);
      if (check.status !== 'ok') continue;

      let candidate = row.newName;
      let candidateLower = candidate.toLowerCase();
      if (usedLower.has(candidateLower)) {
        const { base, ext } = splitFileName(candidate);
        let counter = strategy === 'sequential' ? 1 : 2;
        const suffixWord = (settings.autoSuffixText || 'copy').trim();
        while (usedLower.has(candidateLower)) {
          if (strategy === 'auto-suffix') {
            candidate = `${base} - ${suffixWord}${counter > 2 ? ` ${counter - 1}` : ''}${ext}`;
          } else if (strategy === 'sequential') {
            candidate = `${base}_${String(counter).padStart(2, '0')}${ext}`;
          } else {
            candidate = `${base} (${counter})${ext}`;
          }
          candidateLower = candidate.toLowerCase();
          counter++;
          if (counter > 10000) break;
        }
        const resolvedSplit = splitFileName(candidate);
        row.newName = candidate;
        row.newBase = resolvedSplit.base;
        row.newExt = resolvedSplit.ext;
        row.resolvedByStrategy = strategy;
      }
      usedLower.add(candidateLower);
    }
  }

  // Step 3: validate names and detect duplicates / conflicts
  const targetCounts = new Map<string, number>();
  for (const row of rows) {
    if (!row.file.selected || row.status === 'permission-denied') continue;
    if (excludedSet.has(row.oldExt.replace(/^\./, '').toLowerCase())) continue;
    const key = row.newName.toLowerCase();
    targetCounts.set(key, (targetCounts.get(key) ?? 0) + 1);
  }

  for (const row of rows) {
    if (!row.file.selected || row.status === 'permission-denied') continue;
    if (excludedSet.has(row.oldExt.replace(/^\./, '').toLowerCase())) continue;

    const validity = validateFileName(row.newName, row.newExt);
    if (validity.status === 'empty') {
      row.status = 'empty';
      row.reason = validity.reason;
      continue;
    }
    if (validity.status === 'invalid') {
      row.status = 'invalid';
      row.reason = validity.reason;
      continue;
    }

    const lowerNew = row.newName.toLowerCase();
    const isUnchanged = row.newName === row.oldName;
    const collidesWithUnselected = unselectedNames.has(lowerNew);
    const dupCount = targetCounts.get(lowerNew) ?? 0;

    if (collidesWithUnselected) {
      row.status = 'conflict';
      row.reason = 'Matches an existing unselected file name.';
    } else if (dupCount > 1) {
      row.status = 'duplicate';
      row.reason = `Duplicate target name (${dupCount} files share this name).`;
    } else if (isUnchanged) {
      row.status = 'unchanged';
      row.reason = 'No changes applied.';
    } else {
      row.status = 'ready';
      row.reason = row.resolvedByStrategy
        ? `Resolved automatically (${row.resolvedByStrategy}).`
        : undefined;
    }
  }

  return rows;
}

export function getPreviewSummary(rows: PreviewRow[]) {
  const summary = {
    total: rows.length,
    selected: 0,
    ready: 0,
    duplicate: 0,
    conflict: 0,
    invalid: 0,
    empty: 0,
    unchanged: 0,
    permissionDenied: 0,
    error: 0,
    blockingCount: 0,
  };

  for (const row of rows) {
    if (row.file.selected) summary.selected++;
    const st: PreviewStatus = row.status;
    if (st === 'ready') summary.ready++;
    else if (st === 'duplicate') {
      summary.duplicate++;
      if (row.file.selected) summary.blockingCount++;
    } else if (st === 'conflict') {
      summary.conflict++;
      if (row.file.selected) summary.blockingCount++;
    } else if (st === 'invalid') {
      summary.invalid++;
      if (row.file.selected) summary.blockingCount++;
    } else if (st === 'empty') {
      summary.empty++;
      if (row.file.selected) summary.blockingCount++;
    } else if (st === 'unchanged') summary.unchanged++;
    else if (st === 'permission-denied') {
      summary.permissionDenied++;
      if (row.file.selected) summary.blockingCount++;
    } else if (st === 'error') {
      summary.error++;
      if (row.file.selected) summary.blockingCount++;
    }
  }
  return summary;
}
