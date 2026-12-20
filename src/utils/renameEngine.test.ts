import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBulkNumbering,
  applyCleanup,
  applyFindReplaceRules,
  applyLetterCase,
  applyPrefixSuffix,
  applyTemplate,
  applyWordRemover,
  buildPreviewRows,
  createDefaultAdvancedSettings,
  createDefaultPipelineConfig,
  getPreviewSummary,
  hasAnyFeatureEnabled,
  validateFileName,
  validateRegexPattern,
} from './renameEngine';
import { getOperationLabel, getReasonLabel, getTemplatePresetName } from './i18n';
import {
  getBlockedProtectionReason,
  getProtectionWarningCopy,
  isBlockedProtectionShortcut,
  isEditableElement,
} from './contentProtection';
import {
  createManagedFileFromFile,
  splitFileName,
  formatFileSize,
  getNormalizedExtension,
  isImageFile,
  reorderFileOrderMap,
  resolveFileTypeLabel,
  stripDuplicateExtension,
} from './fileHelpers';
import { buildReportCsv, buildReportJson } from './exportHelpers';
import type { ManagedFile, ProcessingReport } from './types';

function makeFile(id: string, name: string, overrides: Partial<ManagedFile> = {}): ManagedFile {
  const mimeType = overrides.mimeType ?? 'application/pdf';
  return {
    id,
    originalName: name,
    currentName: name,
    extension: getNormalizedExtension(name),
    type: resolveFileTypeLabel(name, mimeType),
    size: 1024,
    mimeType,
    lastModified: Date.UTC(2026, 2, 15, 10, 0, 0),
    selected: true,
    permissionStatus: 'ok',
    customOrder: Number(id.replace(/\D/g, '')) || 0,
    ...overrides,
  };
}

test('splitFileName handles standard, missing, dotfile, compound, and Unicode extensions', () => {
  assert.deepEqual(splitFileName('Report.pdf'), { base: 'Report', ext: '.pdf' });
  assert.deepEqual(splitFileName('README'), { base: 'README', ext: '' });
  assert.deepEqual(splitFileName('.gitignore'), { base: '.gitignore', ext: '' });
  assert.deepEqual(splitFileName('backup.tar.gz'), { base: 'backup', ext: '.tar.gz' });
  assert.deepEqual(splitFileName('Laporan Keuangan 2026.final.xlsx'), {
    base: 'Laporan Keuangan 2026.final',
    ext: '.xlsx',
  });
  assert.deepEqual(splitFileName('résumé_日本語.docx'), { base: 'résumé_日本語', ext: '.docx' });
});

test('formatFileSize formats bytes, KB, MB, GB, and handles invalid inputs safely', () => {
  assert.equal(formatFileSize(0), '0 Bytes');
  assert.equal(formatFileSize(1), '1 Byte');
  assert.equal(formatFileSize(512), '512 Bytes');
  assert.equal(formatFileSize(870400), '850 KB');
  assert.equal(formatFileSize(2048), '2 KB');
  assert.equal(formatFileSize(2.45 * 1024 * 1024), '2.45 MB');
  assert.equal(formatFileSize(2500000), '2.38 MB');
  assert.equal(formatFileSize(1.5 * 1024 * 1024 * 1024), '1.50 GB');
  assert.equal(formatFileSize(Number.NaN), '0 Bytes');
  assert.equal(formatFileSize(undefined), '0 Bytes');
  assert.equal(formatFileSize(null), '0 Bytes');
});

test('stripDuplicateExtension prevents double extensions during inline rename', () => {
  assert.equal(stripDuplicateExtension('Laporan Final.pdf', '.pdf'), 'Laporan Final');
  assert.equal(stripDuplicateExtension('Laporan Final.PDF', '.pdf'), 'Laporan Final');
  assert.equal(stripDuplicateExtension('Laporan Final', '.pdf'), 'Laporan Final');
  assert.equal(stripDuplicateExtension('.pdf', '.pdf'), '.pdf');
});

test('resolveFileTypeLabel prioritizes extension, falls back to MIME, or UNKNOWN', () => {
  assert.equal(resolveFileTypeLabel('Laporan Keuangan 2026.pdf', ''), 'PDF');
  assert.equal(resolveFileTypeLabel('IMG_20261219.jpg', 'image/jpeg'), 'JPG');
  assert.equal(resolveFileTypeLabel('Project-001.xlsx', ''), 'XLSX');
  assert.equal(resolveFileTypeLabel('clip.mp4', ''), 'MP4');
  assert.equal(resolveFileTypeLabel('archive.zip', ''), 'ZIP');
  assert.equal(resolveFileTypeLabel('backup.tar.gz', ''), 'TAR.GZ');
  assert.equal(resolveFileTypeLabel('noext_file', 'image/webp'), 'WEBP');
  assert.equal(resolveFileTypeLabel('mystery', ''), 'UNKNOWN');
  assert.equal(resolveFileTypeLabel('mystery', 'application/octet-stream'), 'UNKNOWN');
});

test('createManagedFileFromFile preserves exact original filename and metadata', () => {
  const names = [
    'Laporan Keuangan 2026.pdf',
    'IMG_20261219.jpg',
    'Dokumen_Final (Revisi).docx',
    'Project-001.xlsx',
  ];
  const rawFiles = names.map((name) => new File(['hello'], name, { type: '' }));
  const created = rawFiles.map((f, i) => createManagedFileFromFile(f, i, i));
  assert.deepEqual(
    created.map((c) => c.originalName),
    names
  );
  assert.deepEqual(
    created.map((c) => c.currentName),
    names
  );
  assert.deepEqual(
    created.map((c) => c.type),
    ['PDF', 'JPG', 'DOCX', 'XLSX']
  );
  assert.equal(new Set(created.map((c) => c.id)).size, names.length);
  assert.equal(created[0].size, 5);
  assert.equal(created[0].file, rawFiles[0]);
  assert.equal(created[0].processingStatus, 'ready');
  // Raster images start without raw blob URLs so large photos never decode full-res RGBA bitmaps before thumbnail compression
  assert.equal(created[1].previewUrl, undefined);
});

test('applyBulkNumbering supports before, after, replace, padding, increment', () => {
  const baseCfg = {
    enabled: true,
    startNumber: 1,
    digits: 3,
    increment: 1,
    separator: ' - ',
    position: 'before' as const,
    prefix: '',
    suffix: '',
    customBaseName: 'File',
  };
  assert.equal(applyBulkNumbering('Document', baseCfg, 0), '001 - Document');
  assert.equal(applyBulkNumbering('Report', baseCfg, 1), '002 - Report');
  assert.equal(
    applyBulkNumbering('Report', { ...baseCfg, position: 'after' }, 2),
    'Report - 003'
  );
  assert.equal(
    applyBulkNumbering('Report', { ...baseCfg, position: 'replace', separator: ' ', increment: 2 }, 1),
    'File 003'
  );
  // Pure numbers only when customBaseName is empty (no 'File', no '-', no spaces, no date)
  assert.equal(
    applyBulkNumbering('Laporan Keuangan 2026', { ...baseCfg, position: 'replace', customBaseName: '', separator: '', digits: 3 }, 0),
    '001'
  );
  assert.equal(
    applyBulkNumbering('Foto Produk', { ...baseCfg, position: 'replace', customBaseName: '', separator: ' - ', digits: 1 }, 1),
    '2'
  );
  assert.equal(
    applyBulkNumbering('Dokumen', { ...baseCfg, position: 'before', separator: '', digits: 2 }, 0),
    '01Dokumen'
  );
});

test('applyWordRemover removes words with case sensitivity and position scopes', () => {
  assert.equal(
    applyWordRemover('Lascramall Human Resources', {
      enabled: true,
      words: ['Lascramall'],
      caseSensitive: false,
      position: 'start',
      wholeWord: false,
    }),
    'Human Resources'
  );
  assert.equal(
    applyWordRemover('Human Resources Draft', {
      enabled: true,
      words: ['draft'],
      caseSensitive: true,
      position: 'end',
      wholeWord: false,
    }),
    'Human Resources Draft'
  );
  assert.equal(
    applyWordRemover('Alpha Beta Gamma', {
      enabled: true,
      words: ['Beta'],
      caseSensitive: false,
      position: 'middle',
      wholeWord: true,
    }),
    'Alpha Gamma'
  );
});

test('applyFindReplaceRules executes prioritized multi-rule chains accurately', () => {
  const output = applyFindReplaceRules('Lascramall Old Department Report Old', [
    {
      id: 'r1',
      enabled: true,
      mode: 'replace',
      find: 'Lascramall',
      replace: 'Deswartha',
      caseSensitive: false,
      wholeWord: false,
      replaceAll: true,
      position: 'anywhere',
    },
    {
      id: 'r2',
      enabled: true,
      mode: 'replace',
      find: 'Department',
      replace: 'Division',
      caseSensitive: false,
      wholeWord: true,
      replaceAll: true,
      position: 'anywhere',
    },
    {
      id: 'r3',
      enabled: true,
      mode: 'replace',
      find: 'Old',
      replace: 'New',
      caseSensitive: true,
      wholeWord: true,
      replaceAll: false,
      position: 'anywhere',
    },
  ]);
  assert.equal(output, 'Deswartha New Division Report Old');
});

test('applyLetterCase supports all 6 modes on base names', () => {
  assert.equal(applyLetterCase('human resources report', 'upper'), 'HUMAN RESOURCES REPORT');
  assert.equal(applyLetterCase('HUMAN RESOURCES', 'lower'), 'human resources');
  assert.equal(applyLetterCase('report of the year', 'title'), 'Report of the Year');
  assert.equal(applyLetterCase('HUMAN RESOURCES REPORT', 'sentence'), 'Human resources report');
  assert.equal(applyLetterCase('human resources', 'capitalize'), 'Human Resources');
  assert.equal(applyLetterCase('Human Resources', 'toggle'), 'hUMAN rESOURCES');
});

test('applyPrefixSuffix prevents duplicate stacking and formats dates', () => {
  const refDate = new Date(2026, 11, 18); // 2026-12-18
  const cfg = {
    enabled: true,
    prefix: 'HR',
    suffix: '2026',
    separator: ' - ',
    addDatePrefix: false,
    addDateSuffix: false,
    dateFormat: 'YYYY-MM-DD' as const,
    addAutoNumber: false,
    numberStart: 1,
    numberDigits: 3,
    numberPosition: 'suffix' as const,
    customCode: '',
    codePosition: 'prefix' as const,
    removeExistingPrefix: '',
    removeExistingSuffix: '',
    preventDuplicates: true,
  };
  assert.equal(applyPrefixSuffix('Human Resources', cfg, 0, refDate), 'HR - Human Resources - 2026');
  // Re-applying should not duplicate prefix or suffix
  assert.equal(
    applyPrefixSuffix('HR - Human Resources - 2026', cfg, 0, refDate),
    'HR - Human Resources - 2026'
  );
  // Date prefix test
  assert.equal(
    applyPrefixSuffix('Invoice', { ...cfg, prefix: '', suffix: '', addDatePrefix: true }, 0, refDate),
    '2026-12-18 - Invoice'
  );
});

test('applyCleanup cleans unwanted characters without destroying valid text', () => {
  const cleaned = applyCleanup('  Report__final---(draft) [v2]   !!!  ', {
    enabled: true,
    removeExtraSpaces: true,
    removeLeadingSpaces: true,
    removeTrailingSpaces: true,
    removeDuplicateSpaces: true,
    removeSpecialChars: true,
    removePunctuation: false,
    selectedPunctuation: '',
    removeParentheses: true,
    removeBrackets: true,
    removeNumbers: false,
    specificNumbers: '',
    removeUnderscores: true,
    removeHyphens: true,
    removeRepeatedChars: false,
    customCharsToRemove: '',
  });
  assert.equal(cleaned, 'Report final');
});

test('applyTemplate resolves all placeholders cleanly', () => {
  const refDate = new Date(2026, 0, 5); // 2026-01-05
  const out = applyTemplate(
    'Invoice',
    '.pdf',
    {
      enabled: true,
      template: '{number}_{prefix}{name}_{date}_{year}{month}{day}_{index}_{extension}{suffix}',
      dateFormat: 'YYYY-MM-DD',
      prefix: 'FIN-',
      suffix: '-END',
      startNumber: 1,
      digits: 3,
      increment: 1,
    },
    0,
    refDate
  );
  assert.equal(out, '001_FIN-Invoice_2026-01-05_20260105_1_pdf-END');
});

test('validateFileName catches empty, invalid chars, reserved names, trailing dots, and length', () => {
  assert.equal(validateFileName('', '.pdf').status, 'empty');
  assert.equal(validateFileName('.pdf', '.pdf').status, 'empty');
  assert.equal(validateFileName('.gitignore').status, 'ok');
  assert.equal(validateFileName('bad:name.pdf').status, 'invalid');
  assert.equal(validateFileName('CON.txt').status, 'invalid');
  assert.equal(validateFileName('trailing.').status, 'invalid');
  assert.equal(validateFileName(`${'a'.repeat(252)}.pdf`).status, 'invalid');
  assert.equal(validateFileName('Valid Report 2026.pdf').status, 'ok');
});

test('buildPreviewRows detects duplicates, conflicts, and resolves via auto-number', () => {
  const files = [
    makeFile('1', 'a.pdf'),
    makeFile('2', 'b.pdf'),
    makeFile('3', 'Report.pdf', { selected: false }),
  ];

  // Force both selected files to rename to Report.pdf -> collides with unselected Report.pdf and each other
  const pipeline = createDefaultPipelineConfig();
  pipeline.numbering = {
    enabled: true,
    startNumber: 1,
    digits: 1,
    increment: 1,
    separator: '',
    position: 'replace',
    prefix: '',
    suffix: '',
    customBaseName: 'Report',
  };
  const settings = createDefaultAdvancedSettings();
  pipeline.template = {
    enabled: true,
    template: 'Report',
    dateFormat: 'YYYY-MM-DD',
    prefix: '',
    suffix: '',
    startNumber: 1,
    digits: 3,
    increment: 1,
  };
  pipeline.numbering.enabled = false;

  const blockedRows = buildPreviewRows(files, pipeline, settings);
  assert.equal(blockedRows[0].status, 'conflict');
  assert.equal(blockedRows[1].status, 'conflict');
  assert.equal(getPreviewSummary(blockedRows).blockingCount, 2);

  // Auto-number strategy resolves cleanly
  const autoRows = buildPreviewRows(files, pipeline, {
    ...settings,
    conflictStrategy: 'auto-number',
  });
  assert.equal(autoRows[0].newName, 'Report (2).pdf');
  assert.equal(autoRows[1].newName, 'Report (3).pdf');
  assert.equal(autoRows[0].status, 'ready');
  assert.equal(autoRows[1].status, 'ready');
  assert.equal(getPreviewSummary(autoRows).blockingCount, 0);
});

test('buildPreviewRows preserves extensions by default and handles hundreds of files', () => {
  const manyFiles = Array.from({ length: 500 }, (_, i) =>
    makeFile(`f${i}`, `Lascramall Doc ${i}.pdf`, { customOrder: i })
  );
  const pipeline = createDefaultPipelineConfig();
  pipeline.findReplaceRules = [
    {
      id: 'r1',
      enabled: true,
      mode: 'replace',
      find: 'Lascramall',
      replace: 'Deswartha',
      caseSensitive: false,
      wholeWord: true,
      replaceAll: true,
      position: 'anywhere',
    },
  ];
  const rows = buildPreviewRows(manyFiles, pipeline, createDefaultAdvancedSettings());
  assert.equal(rows.length, 500);
  assert.equal(rows[0].newName, 'Deswartha Doc 0.pdf');
  assert.equal(rows[499].newName, 'Deswartha Doc 499.pdf');
  assert.equal(getPreviewSummary(rows).ready, 500);
});

test('buildPreviewRows blocks extension change without confirmation', () => {
  const files = [makeFile('1', 'Photo.JPG')];
  const pipeline = createDefaultPipelineConfig();
  pipeline.extension = {
    preserveOriginal: false,
    allowExtensionChange: true,
    changeConfirmed: false,
    newExtension: 'png',
    caseTransform: 'lower',
    excludedExtensions: [],
  };
  const unconfirmed = buildPreviewRows(files, pipeline, createDefaultAdvancedSettings());
  assert.equal(unconfirmed[0].newName, 'Photo.JPG');
  assert.equal(unconfirmed[0].status, 'unchanged');

  pipeline.extension.changeConfirmed = true;
  const confirmed = buildPreviewRows(files, pipeline, createDefaultAdvancedSettings());
  assert.equal(confirmed[0].newName, 'Photo.png');
  assert.equal(confirmed[0].status, 'ready');
});

test('buildReportCsv and buildReportJson produce valid structured reports', () => {
  const report: ProcessingReport = {
    id: 'rep_1',
    timestamp: Date.UTC(2026, 11, 18, 8, 0, 0),
    operationType: 'Find & Replace',
    totalSelected: 2,
    totalSuccess: 1,
    totalFailed: 1,
    totalSkipped: 0,
    totalUnchanged: 0,
    durationMs: 42,
    outputMethod: 'zip',
    items: [
      {
        fileId: '1',
        originalName: 'Old, HR.pdf',
        newName: 'Human Resources.pdf',
        originalExt: '.pdf',
        result: 'success',
      },
      {
        fileId: '2',
        originalName: 'Bad.pdf',
        newName: 'Bad:File.pdf',
        originalExt: '.pdf',
        result: 'failed',
        message: 'Invalid characters',
      },
    ],
  };
  const csv = buildReportCsv(report);
  assert.ok(csv.includes('"Old, HR.pdf",Human Resources.pdf,.pdf,success,'));
  const json = JSON.parse(buildReportJson(report));
  assert.equal(json.summary.totalSuccess, 1);
  assert.equal(json.items.length, 2);
});

test('isImageFile detects images by MIME type or extension', () => {
  assert.equal(isImageFile('photo.jpg'), true);
  assert.equal(isImageFile('banner.WEBP'), true);
  assert.equal(isImageFile('noext', 'image/png'), true);
  assert.equal(isImageFile('report.pdf', 'application/pdf'), false);
});

test('reorderFileOrderMap moves dragged item to target index cleanly', () => {
  const map = reorderFileOrderMap(['a', 'b', 'c', 'd'], 'a', 'c');
  assert.ok(map);
  assert.equal(map.get('b'), 0);
  assert.equal(map.get('c'), 1);
  assert.equal(map.get('a'), 2);
  assert.equal(map.get('d'), 3);
  assert.equal(reorderFileOrderMap(['a', 'b'], 'a', 'a'), null);
});

test('buildPreviewRows processes 1,000 mixed-extension files accurately with unique IDs', () => {
  const exts = ['pdf', 'jpg', 'docx', 'xlsx', 'png', 'mp4', 'zip'];
  const batch = Array.from({ length: 1000 }, (_, i) => {
    const ext = exts[i % exts.length];
    return makeFile(`batch_${i}`, `Berkas (${i + 1}) - Final.${ext}`, {
      customOrder: i,
      size: (i + 1) * 1024,
      mimeType: '',
    });
  });
  const pipeline = createDefaultPipelineConfig();
  pipeline.prefixSuffix = {
    ...pipeline.prefixSuffix,
    enabled: true,
    prefix: '2026',
    separator: '_',
  };
  const rows = buildPreviewRows(batch, pipeline, createDefaultAdvancedSettings());
  assert.equal(rows.length, 1000);
  assert.equal(new Set(rows.map((r) => r.fileId)).size, 1000);
  assert.equal(rows[0].file.originalName, 'Berkas (1) - Final.pdf');
  assert.equal(rows[0].file.type, 'PDF');
  assert.equal(rows[0].newName, '2026_Berkas (1) - Final.pdf');
  assert.equal(rows[999].file.originalName, 'Berkas (1000) - Final.mp4');
  assert.equal(rows[999].file.type, 'MP4');
  assert.equal(getPreviewSummary(rows).ready, 1000);
});

test('hasAnyFeatureEnabled turns true when any feature toggle or rule is active', () => {
  const base = createDefaultPipelineConfig();
  assert.equal(hasAnyFeatureEnabled(base), false);

  assert.equal(hasAnyFeatureEnabled({ ...base, caseMode: 'upper' }), true);
  assert.equal(
    hasAnyFeatureEnabled({ ...base, cleanup: { ...base.cleanup, enabled: true } }),
    true
  );
  assert.equal(
    hasAnyFeatureEnabled({ ...base, numbering: { ...base.numbering, enabled: true } }),
    true
  );
  assert.equal(
    hasAnyFeatureEnabled({ ...base, prefixSuffix: { ...base.prefixSuffix, enabled: true } }),
    true
  );
  assert.equal(
    hasAnyFeatureEnabled({ ...base, wordRemover: { ...base.wordRemover, enabled: true } }),
    true
  );
  assert.equal(
    hasAnyFeatureEnabled({ ...base, template: { ...base.template, enabled: true } }),
    true
  );
  assert.equal(
    hasAnyFeatureEnabled({
      ...base,
      extension: { ...base.extension, preserveOriginal: false, changeConfirmed: true },
    }),
    true
  );
});

test('i18n helpers localize template presets, review operation, and reasons into Indonesian', () => {
  assert.equal(getTemplatePresetName('preset_number_only', 'Numbers Only', 'id'), 'Hanya Angka (001, 002…)');
  assert.equal(getTemplatePresetName('preset_number_only', 'Numbers Only', 'en'), 'Numbers Only');
  assert.equal(getOperationLabel('Review', 'id'), 'Tinjauan');
  assert.equal(getReasonLabel('Skipped due to conflict strategy.', 'id'), 'Dilewati karena strategi konflik.');
  assert.equal(getReasonLabel('Validation failed.', 'id'), 'Validasi nama gagal.');
  assert.equal(getReasonLabel('Resolved automatically (auto-number).', 'id'), 'Diperbaiki otomatis (penomoran otomatis).');
});

test('buildPreviewRows applies Format Huruf correctly across modes without touching extensions', () => {
  const sample = [
    makeFile('c1', 'laporan_keuangan 2026.pdf'),
    makeFile('c2', 'FOTO-LIBURAN.JPG'),
  ];
  const base = createDefaultPipelineConfig();
  const settings = createDefaultAdvancedSettings();

  const upperRows = buildPreviewRows(sample, { ...base, caseMode: 'upper' }, settings);
  assert.equal(upperRows[0].newName, 'LAPORAN_KEUANGAN 2026.pdf');
  assert.equal(upperRows[0].status, 'ready');
  assert.equal(upperRows[1].newName, 'FOTO-LIBURAN.JPG');
  assert.equal(upperRows[1].status, 'unchanged');

  const lowerRows = buildPreviewRows(sample, { ...base, caseMode: 'lower' }, settings);
  assert.equal(lowerRows[1].newName, 'foto-liburan.JPG');
  assert.equal(lowerRows[1].status, 'ready');

  const titleRows = buildPreviewRows(sample, { ...base, caseMode: 'title' }, settings);
  assert.equal(titleRows[0].newName, 'Laporan_Keuangan 2026.pdf');
  assert.equal(titleRows[1].newName, 'Foto-Liburan.JPG');

  const sentenceRows = buildPreviewRows(sample, { ...base, caseMode: 'sentence' }, settings);
  assert.equal(sentenceRows[1].newName, 'Foto-liburan.JPG');

  const capRows = buildPreviewRows(sample, { ...base, caseMode: 'capitalize' }, settings);
  assert.equal(capRows[0].newName, 'Laporan_Keuangan 2026.pdf');

  const toggleRows = buildPreviewRows(
    [makeFile('c3', 'AbCd Ef.png')],
    { ...base, caseMode: 'toggle' },
    settings
  );
  assert.equal(toggleRows[0].newName, 'aBcD eF.png');
});

test('isBlockedProtectionShortcut blocks copy/view-source outside inputs while allowing editing inside inputs', () => {
  assert.equal(
    isBlockedProtectionShortcut({ key: 'c', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }, false),
    true
  );
  assert.equal(
    isBlockedProtectionShortcut({ key: 'c', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }, true),
    false
  );
  assert.equal(
    isBlockedProtectionShortcut({ key: 'u', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }, true),
    true
  );
  assert.equal(
    isBlockedProtectionShortcut({ key: 'F12', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }, false),
    true
  );
  assert.equal(
    isBlockedProtectionShortcut({ key: 'I', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }, true),
    true
  );
  assert.equal(
    isBlockedProtectionShortcut({ key: 's', ctrlKey: false, metaKey: true, shiftKey: false, altKey: false }, false),
    true
  );
  assert.equal(
    isBlockedProtectionShortcut({ key: 'Enter', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }, true),
    false
  );
  assert.equal(
    getBlockedProtectionReason({ key: 'c', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }, false),
    'copy'
  );
  assert.equal(
    getBlockedProtectionReason({ key: 'Copy', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }, false),
    'copy'
  );
  assert.equal(
    getBlockedProtectionReason({ key: 'u', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false }, false),
    'shortcut'
  );
  assert.equal(isEditableElement({ nodeType: 3, parentElement: { tagName: 'INPUT' } } as unknown as EventTarget), true);
  assert.equal(isEditableElement({ nodeType: 3, parentElement: { tagName: 'P' } } as unknown as EventTarget), false);

  const copyId = getProtectionWarningCopy('copy', 'id');
  assert.equal(copyId.title, 'Tidak Bisa Menyalin Teks');
  assert.equal(/undang|2014/i.test(`${copyId.title} ${copyId.message}`), false);
  const ctxId = getProtectionWarningCopy('contextmenu', 'id');
  assert.equal(ctxId.title, 'Tidak Bisa Menyalin Teks');
  const copyEn = getProtectionWarningCopy('copy', 'en');
  assert.equal(copyEn.title, 'Cannot Copy Text');
  assert.equal(/law|2014/i.test(`${copyEn.title} ${copyEn.message}`), false);
});

test('applyCleanup escapes hyphens inside customCharsToRemove and applyFindReplaceRules preserves literal $', () => {
  const cleaned = applyCleanup('abc-xyz', {
    enabled: true,
    removeExtraSpaces: false,
    removeLeadingSpaces: false,
    removeTrailingSpaces: false,
    removeDuplicateSpaces: false,
    removeSpecialChars: false,
    removePunctuation: false,
    selectedPunctuation: '',
    removeParentheses: false,
    removeBrackets: false,
    removeNumbers: false,
    specificNumbers: '',
    removeUnderscores: false,
    removeHyphens: false,
    removeRepeatedChars: false,
    customCharsToRemove: 'a-z',
  });
  // Must remove only literal 'a', '-', 'z' rather than acting as regex range a..z
  assert.equal(cleaned, 'bcxy');

  const replaced = applyFindReplaceRules('Invoice PRICE Report', [
    {
      id: 'd1',
      enabled: true,
      mode: 'replace',
      find: 'PRICE',
      replace: '$100 $&',
      caseSensitive: true,
      wholeWord: true,
      replaceAll: true,
      position: 'anywhere',
    },
  ]);
  assert.equal(replaced, 'Invoice $100 $& Report');
});

test('validateRegexPattern and applyFindReplaceRules support Regex capture groups and safe invalid fallback', () => {
  assert.equal(validateRegexPattern('IMG_(\\d+)').valid, true);
  assert.equal(validateRegexPattern('[unclosed').valid, false);
  assert.equal(validateRegexPattern('').valid, true);

  const grouped = applyFindReplaceRules('IMG_2026_001', [
    {
      id: 'rx1',
      enabled: true,
      mode: 'replace',
      find: 'IMG_(\\d{4})_(\\d+)',
      replace: 'Foto-$2-$1',
      caseSensitive: false,
      wholeWord: false,
      replaceAll: true,
      position: 'anywhere',
      useRegex: true,
    },
  ]);
  assert.equal(grouped, 'Foto-001-2026');

  const safeInvalid = applyFindReplaceRules('Report 2026', [
    {
      id: 'rx2',
      enabled: true,
      mode: 'replace',
      find: '[invalid(',
      replace: 'X',
      caseSensitive: false,
      wholeWord: false,
      replaceAll: true,
      position: 'anywhere',
      useRegex: true,
    },
  ]);
  assert.equal(safeInvalid, 'Report 2026');

  const removedDigits = applyFindReplaceRules('Draft 123 File 456', [
    {
      id: 'rx3',
      enabled: true,
      mode: 'remove',
      find: '\\s*\\d+',
      replace: '',
      caseSensitive: false,
      wholeWord: false,
      replaceAll: true,
      position: 'anywhere',
      useRegex: true,
    },
  ]);
  assert.equal(removedDigits, 'Draft File');
});




