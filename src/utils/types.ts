export type NavCategory =
  | 'quick'
  | 'numbering'
  | 'find-replace'
  | 'case'
  | 'prefix-suffix'
  | 'cleanup'
  | 'templates'
  | 'extensions'
  | 'history'
  | 'settings'
  | 'guide';

export type CaseMode =
  | 'none'
  | 'upper'
  | 'lower'
  | 'title'
  | 'sentence'
  | 'capitalize'
  | 'toggle';

export type SortField =
  | 'custom'
  | 'name-asc'
  | 'name-desc'
  | 'date-created-asc'
  | 'date-created-desc'
  | 'date-modified-asc'
  | 'date-modified-desc'
  | 'size-asc'
  | 'size-desc'
  | 'ext-asc';

export type ConflictStrategy =
  | 'block'
  | 'skip'
  | 'auto-number'
  | 'auto-suffix'
  | 'sequential';

export type DateFormatPattern =
  | 'YYYY-MM-DD'
  | 'YYYYMMDD'
  | 'DD-MM-YYYY'
  | 'MM-DD-YYYY'
  | 'YYYY_MM_DD'
  | 'YYYY';

export type PreviewStatus =
  | 'ready'
  | 'duplicate'
  | 'conflict'
  | 'invalid'
  | 'empty'
  | 'unchanged'
  | 'permission-denied'
  | 'error';

export type NumberPosition = 'before' | 'after' | 'replace';

export interface NumberingConfig {
  enabled: boolean;
  startNumber: number;
  digits: number;
  increment: number;
  separator: string;
  position: NumberPosition;
  prefix: string;
  suffix: string;
  customBaseName: string;
}

export type RulePositionScope = 'anywhere' | 'start' | 'middle' | 'end';

export interface FindReplaceRule {
  id: string;
  enabled: boolean;
  mode: 'replace' | 'remove';
  find: string;
  replace: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  replaceAll: boolean;
  position: RulePositionScope;
  useRegex?: boolean;
}

export interface WordRemoverConfig {
  enabled: boolean;
  words: string[];
  caseSensitive: boolean;
  position: RulePositionScope;
  wholeWord: boolean;
}

export interface PrefixSuffixConfig {
  enabled: boolean;
  prefix: string;
  suffix: string;
  separator: string;
  addDatePrefix: boolean;
  addDateSuffix: boolean;
  dateFormat: DateFormatPattern;
  addAutoNumber: boolean;
  numberStart: number;
  numberDigits: number;
  numberPosition: 'prefix' | 'suffix';
  customCode: string;
  codePosition: 'prefix' | 'suffix';
  removeExistingPrefix: string;
  removeExistingSuffix: string;
  preventDuplicates: boolean;
}

export interface CleanupConfig {
  enabled: boolean;
  removeExtraSpaces: boolean;
  removeLeadingSpaces: boolean;
  removeTrailingSpaces: boolean;
  removeDuplicateSpaces: boolean;
  removeSpecialChars: boolean;
  removePunctuation: boolean;
  selectedPunctuation: string;
  removeParentheses: boolean;
  removeBrackets: boolean;
  removeNumbers: boolean;
  specificNumbers: string;
  removeUnderscores: boolean;
  removeHyphens: boolean;
  removeRepeatedChars: boolean;
  customCharsToRemove: string;
}

export interface TemplateConfig {
  enabled: boolean;
  template: string;
  dateFormat: DateFormatPattern;
  prefix: string;
  suffix: string;
  startNumber: number;
  digits: number;
  increment: number;
}

export interface SavedTemplate {
  id: string;
  name: string;
  template: string;
  dateFormat: DateFormatPattern;
  prefix: string;
  suffix: string;
  isPreset?: boolean;
}

export interface ExtensionConfig {
  preserveOriginal: boolean;
  allowExtensionChange: boolean;
  changeConfirmed: boolean;
  newExtension: string;
  caseTransform: 'preserve' | 'lower' | 'upper';
  excludedExtensions: string[];
}

export interface AdvancedSettings {
  sortField: SortField;
  conflictStrategy: ConflictStrategy;
  autoSuffixText: string;
  chunkSize: number;
  minSizeKB: string;
  maxSizeKB: string;
  dateFrom: string;
  dateTo: string;
  zipFileName: string;
}

export interface PipelineConfig {
  findReplaceRules: FindReplaceRule[];
  wordRemover: WordRemoverConfig;
  cleanup: CleanupConfig;
  caseMode: CaseMode;
  prefixSuffix: PrefixSuffixConfig;
  numbering: NumberingConfig;
  template: TemplateConfig;
  extension: ExtensionConfig;
}

export interface ManagedFile {
  id: string;
  file?: File;
  handle?: FileSystemFileHandle;
  originalName: string;
  currentName: string;
  extension: string;
  type: string;
  size: number;
  mimeType: string;
  lastModified: number;
  selected: boolean;
  manualOverride?: string;
  permissionStatus: 'ok' | 'denied';
  customOrder: number;
  createdAt?: number;
  previewUrl?: string;
  processingStatus?: 'pending' | 'ready' | 'error';
  errorMessage?: string;
}

export interface PreviewRow {
  fileId: string;
  file: ManagedFile;
  oldName: string;
  newName: string;
  oldBase: string;
  oldExt: string;
  newBase: string;
  newExt: string;
  status: PreviewStatus;
  reason?: string;
  resolvedByStrategy?: string;
}

export type ExecutionResultType = 'success' | 'failed' | 'skipped' | 'unchanged';

export interface ExecutionItemResult {
  fileId: string;
  originalName: string;
  newName: string;
  originalExt: string;
  result: ExecutionResultType;
  message?: string;
}

export interface ProcessingReport {
  id: string;
  timestamp: number;
  operationType: string;
  totalSelected: number;
  totalSuccess: number;
  totalFailed: number;
  totalSkipped: number;
  totalUnchanged: number;
  durationMs: number;
  items: ExecutionItemResult[];
  outputMethod: 'zip' | 'session';
}

export interface HistoryEntry {
  id: string;
  timestamp: number;
  operationType: string;
  totalProcessed: number;
  totalSuccess: number;
  totalFailed: number;
  totalSkipped: number;
  status: 'Completed' | 'Partial' | 'Cancelled' | 'Failed' | 'Undone';
  items: Array<{
    fileId: string;
    originalName: string;
    newName: string;
    originalExt: string;
    result: ExecutionResultType;
    message?: string;
  }>;
  undone?: boolean;
}

export interface UndoStackEntry {
  id: string;
  historyId: string;
  label: string;
  timestamp: number;
  changes: Array<{
    fileId: string;
    beforeName: string;
    afterName: string;
  }>;
}
