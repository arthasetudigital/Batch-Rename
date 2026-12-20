import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Lock,
  ArrowRight,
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
  ShieldCheck,
  Archive,
  WifiOff,
  CheckCircle2,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { NavCategory } from '../utils/types';
import { getFormatIconComponent, getFormatToneClass } from './FileThumbnail';

interface GuideViewProps {
  onNavigate: (category: NavCategory) => void;
}

interface SampleFileItem {
  id: string;
  name: string;
  extLabel: string;
  sizeLabel: string;
  mimeType: string;
}

interface GuideExample {
  before: string;
  after: string;
  settingId: string;
  settingEn: string;
}

interface FeatureGuide {
  id: Exclude<NavCategory, 'guide'>;
  icon: React.FC<{ className?: string }>;
  titleId: string;
  titleEn: string;
  summaryId: string;
  summaryEn: string;
  stepsId: string[];
  stepsEn: string[];
  examples: GuideExample[];
}

const SAMPLE_FILES: SampleFileItem[] = [
  {
    id: 'sample-img',
    name: 'IMG_2026_001.jpg',
    extLabel: 'JPG',
    sizeLabel: '1.8 MB',
    mimeType: 'image/jpeg',
  },
  {
    id: 'sample-pdf',
    name: 'laporan final v2.pdf',
    extLabel: 'PDF',
    sizeLabel: '420 KB',
    mimeType: 'application/pdf',
  },
  {
    id: 'sample-png',
    name: 'Foto  Liburan!! (1).png',
    extLabel: 'PNG',
    sizeLabel: '2.4 MB',
    mimeType: 'image/png',
  },
  {
    id: 'sample-docx',
    name: 'dokumen_proyek_lama.docx',
    extLabel: 'DOCX',
    sizeLabel: '310 KB',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
  {
    id: 'sample-mp3',
    name: 'musik_demo_2025.mp3',
    extLabel: 'MP3',
    sizeLabel: '4.6 MB',
    mimeType: 'audio/mpeg',
  },
];

const FEATURE_GUIDES: FeatureGuide[] = [
  {
    id: 'quick',
    icon: Zap,
    titleId: 'Ubah Cepat',
    titleEn: 'Quick Rename',
    summaryId:
      'Mempercepat perubahan nama dengan cari & ganti instan dan preset sekali klik tanpa perlu membuka banyak menu.',
    summaryEn:
      'Speed up common renames with instant find & replace and one-click presets in one place.',
    stepsId: [
      'Pilih file Anda di area unggah (halaman Guide ini hanya menampilkan file contoh terkunci).',
      'Ketik teks yang ingin dicari dan penggantinya, atau klik salah satu preset cepat seperti "Ubah ke Huruf Judul".',
      'Periksa hasil pada kolom "Hasil Rename", lalu klik tombol "Terapkan" di pojok kanan atas.',
    ],
    stepsEn: [
      'Select your files in the upload area (this Guide page only shows locked sample files).',
      'Enter text to find and replace, or click a quick preset such as "Title Case".',
      'Review the output in the "Rename Result" column, then click "Apply" in the top-right bar.',
    ],
    examples: [
      {
        before: 'laporan final v2.pdf',
        after: 'Laporan Final V2.pdf',
        settingId: 'Preset: Ubah ke Huruf Judul',
        settingEn: 'Preset: Title Case',
      },
      {
        before: 'dokumen_proyek_lama.docx',
        after: 'dokumen_proyek_baru.docx',
        settingId: 'Cari "lama" → Ganti "baru"',
        settingEn: 'Find "lama" → Replace "baru"',
      },
    ],
  },
  {
    id: 'numbering',
    icon: Hash,
    titleId: 'Alat Penomoran',
    titleEn: 'Numbering Tools',
    summaryId:
      'Menambahkan nomor urut otomatis secara massal di awal, akhir, atau mengganti seluruh nama file dengan format angka rapi.',
    summaryEn:
      'Add sequential numbering in bulk before, after, or replacing file names with consistent zero padding.',
    stepsId: [
      'Aktifkan sakelar Alat Penomoran.',
      'Pilih posisi nomor (Awalan, Akhiran, atau Ganti Nama), angka mulai, kelipatan, dan jumlah digit (mis. 3 digit = 001).',
      'Atur pemisah seperti garis bawah (_) atau tanda hubung (-), lalu cek pratinjau sebelum klik "Terapkan".',
    ],
    stepsEn: [
      'Toggle Numbering Tools on.',
      'Choose number position (Prefix, Suffix, or Replace Name), start number, increment, and digit padding (e.g. 3 digits = 001).',
      'Pick a separator such as underscore (_) or dash (-), review the preview, then click "Apply".',
    ],
    examples: [
      {
        before: 'IMG_2026_001.jpg',
        after: '001_IMG_2026_001.jpg',
        settingId: 'Posisi: Sebelum · 3 digit · Pemisah "_"',
        settingEn: 'Position: Before · 3 digits · Separator "_"',
      },
      {
        before: 'Foto  Liburan!! (1).png',
        after: '002_Foto  Liburan!! (1).png',
        settingId: 'File ke-2 mengikuti urutan daftar',
        settingEn: '2nd file follows list order',
      },
    ],
  },
  {
    id: 'find-replace',
    icon: SearchCode,
    titleId: 'Cari & Ganti (+ Regex)',
    titleEn: 'Find & Replace (+ Regex)',
    summaryId:
      'Menjalankan satu atau banyak aturan cari & ganti berurutan, hapus kata massal, serta dukungan pola lanjutan (Regex) dengan grup tangkapan.',
    summaryEn:
      'Run prioritized multi-rule find & replace chains, bulk word removal, and advanced Regex patterns with capture groups.',
    stepsId: [
      'Pilih aksi "Ganti" atau "Hapus", lalu isi teks pencarian dan teks pengganti.',
      'Centang "Gunakan Pola Lanjutan (Regex)" bila ingin mencocokkan pola seperti angka (\\d+) atau menyusun ulang dengan $1, $2, dan $&.',
      'Klik "Tambah" untuk memasukkan aturan; atur prioritas dengan panah atas/bawah bila ada lebih dari satu aturan.',
    ],
    stepsEn: [
      'Choose "Replace" or "Remove", then enter your search text and replacement.',
      'Check "Use Regex Pattern" to match patterns such as digits (\\d+) or reorder segments using $1, $2, and $&.',
      'Click "Add Rule"; reorder multiple rules using the up/down arrows.',
    ],
    examples: [
      {
        before: 'dokumen_proyek_lama.docx',
        after: 'dokumen_proyek_final.docx',
        settingId: 'Mode biasa: "lama" → "final"',
        settingEn: 'Standard mode: "lama" → "final"',
      },
      {
        before: 'IMG_2026_001.jpg',
        after: 'Foto-001-2026.jpg',
        settingId: 'Regex: IMG_(\\d{4})_(\\d+) → Foto-$2-$1',
        settingEn: 'Regex: IMG_(\\d{4})_(\\d+) → Foto-$2-$1',
      },
    ],
  },
  {
    id: 'case',
    icon: CaseSensitive,
    titleId: 'Format Huruf',
    titleEn: 'Text Formatting',
    summaryId:
      'Menyeragamkan kapitalisasi nama file tanpa mengubah ekstensi aslinya (.pdf, .jpg, .docx, dll.).',
    summaryEn:
      'Standardize file name capitalization without changing original file extensions (.pdf, .jpg, .docx, etc.).',
    stepsId: [
      'Buka menu Format Huruf.',
      'Klik pilihan gaya huruf dari menu dropdown (HURUF BESAR, huruf kecil, Huruf Judul, Huruf Kalimat, Kapital Tiap Kata, atau Balik Kapitalisasi).',
      'Lihat perubahan langsung pada "Hasil Rename" lalu tekan "Terapkan".',
    ],
    stepsEn: [
      'Open Text Formatting.',
      'Choose a letter case from the selector (UPPERCASE, lowercase, Title Case, Sentence case, Capitalize Words, or Toggle Case).',
      'Check the live update in "Rename Result", then click "Apply".',
    ],
    examples: [
      {
        before: 'laporan final v2.pdf',
        after: 'LAPORAN FINAL V2.pdf',
        settingId: 'Mode: HURUF BESAR',
        settingEn: 'Mode: UPPERCASE',
      },
      {
        before: 'musik_demo_2025.mp3',
        after: 'Musik_Demo_2025.mp3',
        settingId: 'Mode: Huruf Judul',
        settingEn: 'Mode: Title Case',
      },
    ],
  },
  {
    id: 'prefix-suffix',
    icon: BookType,
    titleId: 'Awalan & Akhiran',
    titleEn: 'Prefix & Suffix',
    summaryId:
      'Menambahkan label proyek, nama divisi, atau tanggal otomatis di depan maupun belakang nama file tanpa duplikasi ganda.',
    summaryEn:
      'Add project tags, team names, or automatic dates to the start or end of file names without duplicate stacking.',
    stepsId: [
      'Aktifkan sakelar Awalan & Akhiran.',
      'Isi kolom Awalan (Prefix) dan/atau Akhiran (Suffix), serta centang opsi tambah tanggal bila diperlukan.',
      'Pilih format tanggal (mis. YYYY-MM-DD) dan pemisah yang diinginkan, lalu klik "Terapkan".',
    ],
    stepsEn: [
      'Toggle Prefix & Suffix on.',
      'Fill in Prefix and/or Suffix, and enable automatic date stamping if needed.',
      'Choose your preferred date format (e.g. YYYY-MM-DD) and separator, then click "Apply".',
    ],
    examples: [
      {
        before: 'laporan final v2.pdf',
        after: 'ARTHA_laporan final v2_2026-12-20.pdf',
        settingId: 'Awalan "ARTHA" + Tanggal (YYYY-MM-DD)',
        settingEn: 'Prefix "ARTHA" + Date (YYYY-MM-DD)',
      },
      {
        before: 'musik_demo_2025.mp3',
        after: 'ARTHA_musik_demo_2025_2026-12-20.mp3',
        settingId: 'Pemisah "_"',
        settingEn: 'Separator "_"',
      },
    ],
  },
  {
    id: 'cleanup',
    icon: Sparkles,
    titleId: 'Bersihkan Nama',
    titleEn: 'Cleanup Tools',
    summaryId:
      'Merapikan nama file berantakan dengan menghapus spasi ganda, tanda baca, simbol khusus, angka, atau karakter kustom dalam satu klik.',
    summaryEn:
      'Tidy messy file names by removing extra spaces, punctuation, special symbols, digits, or custom characters.',
    stepsId: [
      'Aktifkan sakelar Bersihkan Nama.',
      'Buka dropdown "Hapus Karakter Berlebih" lalu centang jenis karakter yang ingin dibersihkan (mis. spasi ganda, simbol khusus, tanda kurung).',
      'Periksa hasil bersih di pratinjau sebelum menerapkan perubahan.',
    ],
    stepsEn: [
      'Toggle Cleanup Tools on.',
      'Open "Remove Excess Characters" and check the character types to clean (e.g. double spaces, special symbols, brackets).',
      'Verify the cleaned names in preview before applying.',
    ],
    examples: [
      {
        before: 'Foto  Liburan!! (1).png',
        after: 'Foto Liburan 1.png',
        settingId: 'Hapus spasi ganda + simbol khusus + tanda kurung',
        settingEn: 'Trim extra spaces + remove symbols + brackets',
      },
      {
        before: 'musik_demo_2025.mp3',
        after: 'musik_demo_.mp3',
        settingId: 'Hapus angka saja',
        settingEn: 'Remove numbers only',
      },
    ],
  },
  {
    id: 'templates',
    icon: FileCode2,
    titleId: 'Template Kustom',
    titleEn: 'Custom Templates',
    summaryId:
      'Menyusun pola nama file fleksibel memakai placeholder dinamis dan menyimpannya agar bisa dipakai ulang kapan saja.',
    summaryEn:
      'Build flexible naming patterns using dynamic placeholders and save them for reuse anytime.',
    stepsId: [
      'Aktifkan sakelar Template Kustom.',
      'Klik chip placeholder seperti {name}, {num}, {date}, atau ketik pola kustom Anda sendiri.',
      'Simpan sebagai template baru jika sering dipakai, lalu klik "Terapkan".',
    ],
    stepsEn: [
      'Toggle Custom Templates on.',
      'Click placeholder chips like {name}, {num}, {date}, or type your own pattern.',
      'Save it as a reusable preset if needed, then click "Apply".',
    ],
    examples: [
      {
        before: 'IMG_2026_001.jpg',
        after: 'Arsip_001_2026-12-20.jpg',
        settingId: 'Pola: Arsip_{num}_{date}',
        settingEn: 'Pattern: Arsip_{num}_{date}',
      },
      {
        before: 'dokumen_proyek_lama.docx',
        after: 'Arsip_002_2026-12-20.docx',
        settingId: 'Ekstensi asli tetap aman',
        settingEn: 'Original extension stays intact',
      },
    ],
  },
  {
    id: 'extensions',
    icon: FileType,
    titleId: 'Kelola Ekstensi',
    titleEn: 'Extension Management',
    summaryId:
      'Mengubah ekstensi atau kapitalisasi ekstensi file secara terkontrol dengan proteksi konfirmasi agar file tidak rusak.',
    summaryEn:
      'Safely change file extensions or extension casing with an explicit confirmation guard.',
    stepsId: [
      'Matikan opsi "Pertahankan ekstensi asli" hanya jika Anda benar-benar ingin mengubah ekstensi.',
      'Masukkan ekstensi baru (tanpa titik) atau pilih ubah ke huruf kecil/besar.',
      'Centang konfirmasi keamanan agar tombol "Terapkan" bisa dijalankan.',
    ],
    stepsEn: [
      'Turn off "Preserve original extension" only when you intend to change extensions.',
      'Enter the new extension (without a leading dot) or pick lowercase/uppercase conversion.',
      'Check the safety confirmation box to allow applying changes.',
    ],
    examples: [
      {
        before: 'IMG_2026_001.jpg',
        after: 'IMG_2026_001.webp',
        settingId: 'Ekstensi baru: webp (dikonfirmasi)',
        settingEn: 'New extension: webp (confirmed)',
      },
      {
        before: 'laporan final v2.pdf',
        after: 'laporan final v2.PDF',
        settingId: 'Kapitalisasi ekstensi: HURUF BESAR',
        settingEn: 'Extension case: UPPERCASE',
      },
    ],
  },
  {
    id: 'history',
    icon: History,
    titleId: 'Riwayat Rename',
    titleEn: 'Rename History',
    summaryId:
      'Mencatat seluruh sesi rename lengkap dengan waktu, filter pencarian/tanggal, opsi Urungkan/Ulangi, dan ekspor laporan CSV atau JSON.',
    summaryEn:
      'Tracks every rename session with timestamps, search/date filters, Undo/Redo controls, and CSV/JSON report exports.',
    stepsId: [
      'Setiap selesai menekan "Terapkan", satu catatan baru otomatis tersimpan di halaman Riwayat.',
      'Gunakan kotak pencarian atau filter tanggal untuk menemukan sesi lama.',
      'Klik "Pulihkan" untuk mengembalikan nama sebelumnya atau unduh laporan CSV/JSON.',
    ],
    stepsEn: [
      'Every time you click "Apply", a session record is automatically saved in History.',
      'Use search or date filters to locate previous batches.',
      'Click "Restore" to revert previous names or export CSV/JSON reports.',
    ],
    examples: [
      {
        before: 'laporan final v2.pdf',
        after: 'Laporan Final V2.pdf',
        settingId: 'Tercatat lengkap dengan waktu & operasi',
        settingEn: 'Logged with timestamp & operation type',
      },
    ],
  },
  {
    id: 'settings',
    icon: SlidersHorizontal,
    titleId: 'Pengaturan Lanjutan & Perbaiki Otomatis',
    titleEn: 'Advanced Settings & Auto-Fix',
    summaryId:
      'Mengatur penanganan bentrok nama file duplikat (termasuk tombol satu klik "Perbaiki Otomatis"), urutan file default, dan format tanggal.',
    summaryEn:
      'Configure duplicate conflict handling (including one-click "Auto-Fix"), default sorting order, and date formats.',
    stepsId: [
      'Jika ada dua file yang menghasilkan nama sama, spanduk peringatan kuning akan muncul otomatis di atas pratinjau.',
      'Klik tombol "Perbaiki Otomatis" untuk langsung menambahkan nomor (2), (3), dan seterusnya agar bebas konflik.',
      'Atau ubah strategi bentrok, urutan default, dan format tanggal langsung di menu Pengaturan Lanjutan.',
    ],
    stepsEn: [
      'If two files resolve to the same name, an amber conflict banner appears automatically above the preview.',
      'Click "Auto-Fix" to append (2), (3), etc. automatically with one click.',
      'Or customize conflict strategy, default sort order, and date format inside Advanced Settings.',
    ],
    examples: [
      {
        before: 'laporan.pdf + laporan.pdf',
        after: 'laporan.pdf + laporan (2).pdf',
        settingId: 'Strategi: Penomoran otomatis',
        settingEn: 'Strategy: Auto-number conflicts',
      },
    ],
  },
];

export const GuideView: React.FC<GuideViewProps> = ({ onNavigate }) => {
  const { lang, t } = useLanguage();
  const [selectedFilter, setSelectedFilter] = useState<'all' | Exclude<NavCategory, 'guide'>>('all');

  const visibleGuides = useMemo(() => {
    if (selectedFilter === 'all') return FEATURE_GUIDES;
    return FEATURE_GUIDES.filter((item) => item.id === selectedFilter);
  }, [selectedFilter]);

  return (
    <div data-testid="guide-view" className="space-y-4 sm:space-y-5 animate-view-in">
      {/* Header Card */}
      <section className="bg-surface border border-hairline rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-2 text-accent">
              <BookOpen className="w-4 h-4 shrink-0" />
              <span className="text-xs font-semibold uppercase tracking-wider">
                {t('Guide Penggunaan', 'Usage Guide')}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-ink">
              {t(
                'Panduan Lengkap Fitur Batch Rename',
                'Complete Guide to Batch Rename Features'
              )}
            </h1>
            <p className="text-xs sm:text-sm text-ink-secondary max-w-2xl">
              {t(
                'Pelajari fungsi setiap fitur, langkah pemakaian, dan contoh hasil langsung menggunakan daftar file contoh bawaan yang terkunci.',
                'Learn what each feature does, how to use it, and see clear before-and-after results using locked built-in sample files.'
              )}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-subtle border border-hairline text-xs font-medium text-ink-secondary shrink-0">
            <Lock className="w-3.5 h-3.5 text-accent shrink-0" />
            {t('Mode Baca Saja', 'Read-Only Mode')}
          </span>
        </div>

        {/* Locked Filter Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-hairline">
          <button
            type="button"
            onClick={() => setSelectedFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              selectedFilter === 'all'
                ? 'bg-accent text-white border-accent shadow-xs'
                : 'bg-canvas text-ink-secondary border-hairline hover:text-ink hover:border-hairline-strong'
            }`}
          >
            {t('Semua Fitur', 'All Features')} ({FEATURE_GUIDES.length})
          </button>
          {FEATURE_GUIDES.map((guide) => (
            <button
              key={guide.id}
              type="button"
              onClick={() => setSelectedFilter(guide.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                selectedFilter === guide.id
                  ? 'bg-accent-soft text-accent border-orange-300'
                  : 'bg-surface text-ink-secondary border-hairline hover:bg-surface-subtle hover:text-ink'
              }`}
            >
              {lang === 'id' ? guide.titleId : guide.titleEn}
            </button>
          ))}
        </div>
      </section>

      {/* Locked Read-Only Sample Files Showcase */}
      <section
        aria-label={t('Daftar file contoh terkunci', 'Locked sample files list')}
        data-testid="guide-sample-files"
        className="bg-surface border border-hairline rounded-xl p-4 sm:p-5 shadow-sm space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Lock className="w-4 h-4 text-ink-muted shrink-0" />
              {t('File Contoh Bawaan (Terkunci)', 'Built-In Sample Files (Locked)')}
            </h2>
            <p className="text-xs text-ink-muted">
              {t(
                'File contoh ini hanya untuk ilustrasi panduan — tidak dapat diunggah, diubah, atau dihapus.',
                'These sample files are strictly for guide illustration — they cannot be uploaded, edited, or deleted.'
              )}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-canvas border border-hairline text-[11px] font-medium text-ink-muted">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            {t('5 file contoh', '5 sample files')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {SAMPLE_FILES.map((sample) => {
            const Icon = getFormatIconComponent(sample.name, sample.mimeType);
            const toneClass = getFormatToneClass(sample.name, sample.mimeType);
            return (
              <div
                key={sample.id}
                data-testid="guide-sample-card"
                className="flex flex-col gap-2 rounded-lg border border-hairline bg-canvas/70 p-2.5 select-none"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 ${toneClass}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-ink-muted">
                    <Lock className="w-3 h-3 shrink-0" />
                    {t('Terkunci', 'Locked')}
                  </span>
                </div>
                <div className="min-w-0">
                  <p
                    title={sample.name}
                    className="font-mono text-xs font-medium text-ink truncate"
                  >
                    {sample.name}
                  </p>
                  <p className="text-[11px] text-ink-muted tabular-nums mt-0.5">
                    {sample.extLabel} · {sample.sizeLabel}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Feature Guide Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visibleGuides.map((guide) => {
          const Icon = guide.icon;
          const title = lang === 'id' ? guide.titleId : guide.titleEn;
          const summary = lang === 'id' ? guide.summaryId : guide.summaryEn;
          const steps = lang === 'id' ? guide.stepsId : guide.stepsEn;

          return (
            <article
              key={guide.id}
              data-testid={`guide-card-${guide.id}`}
              className="bg-surface border border-hairline rounded-xl p-4 sm:p-5 shadow-sm flex flex-col gap-4 animate-card-in"
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-lg bg-accent-soft text-accent inline-flex items-center justify-center shrink-0 border border-orange-200/70">
                    <Icon className="w-4.5 h-4.5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-[15px] font-bold text-ink">{title}</h3>
                    <p className="text-xs text-ink-secondary leading-relaxed mt-0.5">
                      {summary}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(guide.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-accent bg-accent-soft border border-orange-200 rounded-lg hover:bg-orange-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t('Buka', 'Open')}
                  <ArrowRight className="w-3 h-3 shrink-0" />
                </button>
              </div>

              {/* Cara Pakai */}
              <div className="space-y-2">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {t('Cara Pakai', 'How to Use')}
                </h4>
                <ol className="space-y-1.5 text-xs text-ink-secondary leading-relaxed">
                  {steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-4.5 h-4.5 rounded-full bg-surface-subtle text-ink font-semibold text-[10px] inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Contoh Hasil */}
              <div className="mt-auto space-y-2 pt-3 border-t border-hairline">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {t('Contoh Hasil (File Contoh Terkunci)', 'Example Result (Locked Sample)')}
                </h4>
                <div className="space-y-2">
                  {guide.examples.map((ex, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-hairline bg-canvas/70 p-2.5 space-y-1.5"
                    >
                      <div className="text-[11px] font-medium text-ink-secondary">
                        {lang === 'id' ? ex.settingId : ex.settingEn}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] min-w-0">
                        <span className="px-2 py-0.5 rounded bg-surface border border-hairline text-ink-secondary break-all">
                          {ex.before}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-accent shrink-0" />
                        <span className="px-2 py-0.5 rounded bg-ok-soft border border-emerald-200 text-ok font-semibold break-all">
                          {ex.after}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Quick Safety & PWA Notes */}
      <section className="bg-surface border border-hairline rounded-xl p-4 sm:p-5 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-ok shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="text-xs font-semibold text-ink">
              {t('Hasil Rename Hanya-Baca', 'Read-Only Rename Result')}
            </h3>
            <p className="text-xs text-ink-secondary leading-relaxed">
              {t(
                'Kolom "Hasil Rename" tidak dapat diketik langsung — hanya menampilkan pratinjau dan hasil akhir setelah menekan "Terapkan".',
                'The "Rename Result" column cannot be typed into directly — it strictly previews and displays final applied names.'
              )}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <Archive className="w-4 h-4 text-accent shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="text-xs font-semibold text-ink">
              {t('File Asli Tetap Aman', 'Original Files Stay Safe')}
            </h3>
            <p className="text-xs text-ink-secondary leading-relaxed">
              {t(
                'Semua proses berjalan di browser dan file hasil rename dikemas rapi sebagai ZIP datar tanpa folder.',
                'Everything runs locally in your browser and renamed copies are exported inside a flat ZIP archive.'
              )}
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <WifiOff className="w-4 h-4 text-warn shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="text-xs font-semibold text-ink">
              {t('Dukungan Instal & Offline', 'Install & Offline Ready')}
            </h3>
            <p className="text-xs text-ink-secondary leading-relaxed">
              {t(
                'Batch Rename mendukung PWA sehingga dapat diinstal ke perangkat dan tetap dipakai saat offline.',
                'Batch Rename is a PWA that can be installed on your device and used without an internet connection.'
              )}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
