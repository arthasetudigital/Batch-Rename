export type Language = 'id' | 'en';

const LANG_KEY = 'rename_file_lang_v1';

export function loadLanguage(): Language {
  try {
    const raw = localStorage.getItem(LANG_KEY);
    if (raw === 'en' || raw === 'id') return raw;
    return 'id';
  } catch {
    return 'id';
  }
}

export function saveLanguage(lang: Language): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getOperationLabel(op: string, lang: Language): string {
  if (lang === 'en') return op;
  const map: Record<string, string> = {
    'Find & Replace': 'Cari & Ganti',
    'Word Remover': 'Hapus Kata',
    Cleanup: 'Pembersihan',
    'Case Converter': 'Format Huruf',
    'Prefix & Suffix': 'Awalan & Akhiran',
    'Bulk Numbering': 'Penomoran Massal',
    Template: 'Template',
    'Extension Change': 'Ubah Ekstensi',
    'Manual Rename': 'Ubah Nama Manual',
    'Inline Rename': 'Ubah Nama Langsung',
    Review: 'Tinjauan',
  };
  return op
    .split(' + ')
    .map((part) => map[part] ?? part)
    .join(' + ');
}

export function getTemplatePresetName(id: string, fallbackName: string, lang: Language): string {
  if (lang === 'en') return fallbackName;
  const presetMap: Record<string, string> = {
    preset_number_only: 'Hanya Angka (001, 002…)',
    preset_number_name: 'Angka - Nama',
    preset_date_name: 'Tanggal - Nama',
    preset_prefix_name_num: 'Awalan + Nama + Angka',
    preset_name_year: 'Nama - Tahun',
    preset_num_prefix_name: 'Angka + Awalan + Nama',
  };
  return presetMap[id] ?? fallbackName;
}

export function getReasonLabel(reason: string | undefined, lang: Language): string | undefined {
  if (!reason) return undefined;
  if (lang === 'en') return reason;
  if (reason === 'Extension excluded.') return 'Ekstensi dikecualikan.';
  if (reason === 'Not selected.') return 'Tidak dipilih.';
  if (reason === 'Write permission denied for this file.') return 'Izin tulis ditolak.';
  if (reason === 'No changes applied.') return 'Tidak ada perubahan.';
  if (reason === 'Matches an existing unselected file name.') {
    return 'Sama dengan nama file lain yang tidak dipilih.';
  }
  if (reason === 'File name cannot be empty.') return 'Nama file tidak boleh kosong.';
  if (reason === 'Base file name cannot be empty.') return 'Nama dasar file tidak boleh kosong.';
  if (reason === 'Contains invalid characters (< > : " / \\ | ? *).') {
    return 'Mengandung karakter tidak valid (< > : " / \\ | ? *).';
  }
  if (reason === 'Cannot end with a space or period.') {
    return 'Tidak boleh diakhiri spasi atau titik.';
  }
  if (reason === 'Uses a reserved system file name.') {
    return 'Menggunakan nama khusus sistem.';
  }
  if (reason === 'Skipped due to conflict strategy.') {
    return 'Dilewati karena strategi konflik.';
  }
  if (reason === 'Validation failed.') {
    return 'Validasi nama gagal.';
  }
  if (reason === 'Invalid file name.') {
    return 'Nama file tidak valid.';
  }
  const dupMatch = reason.match(/^Duplicate target name \((\d+) files share this name\)\.$/);
  if (dupMatch) return `Nama duplikat (${dupMatch[1]} file memakai nama ini).`;
  const lenMatch = reason.match(/^Exceeds (\d+) character limit\.$/);
  if (lenMatch) return `Melebihi batas ${lenMatch[1]} karakter.`;
  const autoMatch = reason.match(/^Resolved automatically \((.+)\)\.$/);
  if (autoMatch) {
    const stratMap: Record<string, string> = {
      'auto-number': 'penomoran otomatis',
      'auto-suffix': 'akhiran otomatis',
      sequential: 'berurutan',
    };
    return `Diperbaiki otomatis (${stratMap[autoMatch[1]] ?? autoMatch[1]}).`;
  }
  return reason;
}
