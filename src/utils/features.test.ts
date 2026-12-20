import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRangeSelectionIds,
  computeTextDiff,
  sanitizeZipFileName,
} from './nameDiff';
import {
  buildPresetExportJson,
  parseAndValidatePresetImport,
  PRESET_SCHEMA_VERSION,
} from './presetBackup';
import {
  createDefaultAdvancedSettings,
  createDefaultPipelineConfig,
} from './renameEngine';
import { isBlockedProtectionShortcut } from './contentProtection';
import type { SavedTemplate } from './types';

test('computeTextDiff handles equal, added, removed, replaced, and Unicode segments', () => {
  assert.deepEqual(computeTextDiff('Report', 'Report'), [{ kind: 'equal', text: 'Report' }]);
  assert.deepEqual(computeTextDiff('', 'New'), [{ kind: 'added', text: 'New' }]);
  assert.deepEqual(computeTextDiff('Old', ''), [{ kind: 'removed', text: 'Old' }]);

  const replaced = computeTextDiff('Laporan_Draft_2026', 'Laporan_Final_2026');
  assert.deepEqual(replaced, [
    { kind: 'equal', text: 'Laporan_' },
    { kind: 'removed', text: 'Draft' },
    { kind: 'added', text: 'Final' },
    { kind: 'equal', text: '_2026' },
  ]);

  const prefixAdded = computeTextDiff('foto.jpg', '001_foto.jpg');
  assert.deepEqual(prefixAdded, [
    { kind: 'added', text: '001_' },
    { kind: 'equal', text: 'foto.jpg' },
  ]);

  const suffixRemoved = computeTextDiff('invoice_copy', 'invoice');
  assert.deepEqual(suffixRemoved, [
    { kind: 'equal', text: 'invoice' },
    { kind: 'removed', text: '_copy' },
  ]);

  // Verify reconstructing old and new strings always matches exactly
  const pairs: Array<[string, string]> = [
    ['IMG_2026_résumé', 'Foto_2026_résumé_final'],
    ['hello world', 'HELLO WORLD'],
    ['a'.repeat(320), 'b'.repeat(320)],
  ];
  for (const [oldS, newS] of pairs) {
    const segs = computeTextDiff(oldS, newS);
    const rebuiltOld = segs
      .filter((s) => s.kind !== 'added')
      .map((s) => s.text)
      .join('');
    const rebuiltNew = segs
      .filter((s) => s.kind !== 'removed')
      .map((s) => s.text)
      .join('');
    assert.equal(rebuiltOld, oldS);
    assert.equal(rebuiltNew, newS);
  }
});

test('computeRangeSelectionIds selects inclusive range forward, backward, and guards missing IDs', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(computeRangeSelectionIds(ids, 'b', 'd'), ['b', 'c', 'd']);
  assert.deepEqual(computeRangeSelectionIds(ids, 'd', 'b'), ['b', 'c', 'd']);
  assert.deepEqual(computeRangeSelectionIds(ids, 'c', 'c'), ['c']);
  assert.equal(computeRangeSelectionIds(ids, null, 'c'), null);
  assert.equal(computeRangeSelectionIds(ids, 'missing', 'c'), null);
  assert.equal(computeRangeSelectionIds(ids, 'a', 'missing'), null);
});

test('sanitizeZipFileName produces safe .zip filenames across edge cases', () => {
  assert.equal(sanitizeZipFileName('', '2026-12-19'), 'renamed-files-2026-12-19.zip');
  assert.equal(sanitizeZipFileName('   ', '2026-12-19'), 'renamed-files-2026-12-19.zip');
  assert.equal(sanitizeZipFileName('Arsip Proyek 2026'), 'Arsip Proyek 2026.zip');
  assert.equal(sanitizeZipFileName('Arsip Proyek.ZIP'), 'Arsip Proyek.zip');
  assert.equal(sanitizeZipFileName('a/b:c*d?e"f<g>h|i'), 'a_b_c_d_e_f_g_h_i.zip');
  assert.equal(sanitizeZipFileName('...hidden...'), 'hidden.zip');
  assert.equal(sanitizeZipFileName('///', '2026-01-01'), '___' + '.zip');
  assert.equal(sanitizeZipFileName('...   ', '2026-01-01'), 'renamed-files-2026-01-01.zip');
  const veryLong = sanitizeZipFileName('x'.repeat(300));
  assert.ok(veryLong.endsWith('.zip'));
  assert.ok(veryLong.length <= 204);
});

test('presetBackup round-trips rules, settings, and custom templates safely', () => {
  const pipeline = createDefaultPipelineConfig();
  pipeline.findReplaceRules = [
    {
      id: 'r1',
      enabled: true,
      mode: 'replace',
      find: 'Draft',
      replace: 'Final',
      caseSensitive: false,
      wholeWord: true,
      replaceAll: true,
      position: 'anywhere',
      useRegex: false,
    },
    {
      id: 'r_bad_regex',
      enabled: true,
      mode: 'replace',
      find: '[unclosed',
      replace: '',
      caseSensitive: false,
      wholeWord: false,
      replaceAll: true,
      position: 'anywhere',
      useRegex: true,
    },
  ];
  pipeline.caseMode = 'title';
  pipeline.extension.preserveOriginal = false;
  pipeline.extension.allowExtensionChange = true;
  pipeline.extension.changeConfirmed = true;

  const settings = {
    ...createDefaultAdvancedSettings(),
    sortField: 'name-desc' as const,
    conflictStrategy: 'auto-number' as const,
    chunkSize: 250,
    zipFileName: 'Client Bundle',
  };

  const templates: SavedTemplate[] = [
    {
      id: 'preset_default',
      name: 'Built-in',
      template: '{number}',
      dateFormat: 'YYYY-MM-DD',
      prefix: '',
      suffix: '',
      isPreset: true,
    },
    {
      id: 'custom_1',
      name: 'Client Invoice',
      template: 'INV_{year}_{number}',
      dateFormat: 'YYYY-MM-DD',
      prefix: 'INV',
      suffix: '',
      isPreset: false,
    },
  ];

  const json = buildPresetExportJson(pipeline, settings, templates);
  const parsed = parseAndValidatePresetImport(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    // Invalid regex rule must be skipped safely
    assert.equal(parsed.pipeline.findReplaceRules.length, 1);
    assert.equal(parsed.pipeline.findReplaceRules[0].find, 'Draft');
    assert.equal(parsed.pipeline.caseMode, 'title');
    // Extension change confirmation must always reset to false on import
    assert.equal(parsed.pipeline.extension.changeConfirmed, false);
    assert.equal(parsed.settingsPatch.zipFileName, 'Client Bundle');
    assert.equal(parsed.settingsPatch.conflictStrategy, 'auto-number');
    assert.equal(parsed.settingsPatch.chunkSize, 250);
    // Built-in presets are excluded from export bundle
    assert.equal(parsed.templates.length, 1);
    assert.equal(parsed.templates[0].id, 'custom_1');
    assert.equal(parsed.ruleCount, 2);
  }
});

test('parseAndValidatePresetImport rejects malformed JSON, wrong format, and unsupported versions', () => {
  assert.deepEqual(parseAndValidatePresetImport('{not valid json'), {
    ok: false,
    errorKey: 'invalid-json',
  });
  assert.deepEqual(parseAndValidatePresetImport(JSON.stringify({ hello: 'world' })), {
    ok: false,
    errorKey: 'invalid-format',
  });
  assert.deepEqual(
    parseAndValidatePresetImport(
      JSON.stringify({ format: 'batch-rename-presets', version: PRESET_SCHEMA_VERSION + 9 })
    ),
    { ok: false, errorKey: 'unsupported-version' }
  );
  // Out-of-range numeric values get clamped safely
  const clamped = parseAndValidatePresetImport(
    JSON.stringify({
      format: 'batch-rename-presets',
      version: 1,
      pipeline: { numbering: { enabled: true, digits: 999, startNumber: -5, increment: 0 } },
      settings: { chunkSize: 999999, conflictStrategy: 'bogus-strategy' },
    })
  );
  assert.equal(clamped.ok, true);
  if (clamped.ok) {
    assert.equal(clamped.pipeline.numbering.digits, 10);
    assert.equal(clamped.pipeline.numbering.startNumber, 0);
    assert.equal(clamped.pipeline.numbering.increment, 1);
    assert.equal(clamped.settingsPatch.chunkSize, 1000);
    assert.equal(clamped.settingsPatch.conflictStrategy, undefined);
  }
});

test('Ctrl+A is allowed for app file selection shortcut while Ctrl+C/X/U remain protected', () => {
  assert.equal(
    isBlockedProtectionShortcut(
      { key: 'a', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false },
      false
    ),
    false
  );
  assert.equal(
    isBlockedProtectionShortcut(
      { key: 'c', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false },
      false
    ),
    true
  );
  assert.equal(
    isBlockedProtectionShortcut(
      { key: 'x', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false },
      false
    ),
    true
  );
  assert.equal(
    isBlockedProtectionShortcut(
      { key: 'u', ctrlKey: true, metaKey: false, shiftKey: false, altKey: false },
      false
    ),
    true
  );
});
