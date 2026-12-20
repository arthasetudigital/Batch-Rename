import type { ProcessingReport } from './types';

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildReportCsv(report: ProcessingReport): string {
  const header = ['Original Name', 'New Name', 'Original Extension', 'Result', 'Notes'].join(',');
  const rows = report.items.map((item) =>
    [
      escapeCsvCell(item.originalName),
      escapeCsvCell(item.newName),
      escapeCsvCell(item.originalExt || ''),
      escapeCsvCell(item.result),
      escapeCsvCell(item.message || ''),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export function buildReportJson(report: ProcessingReport): string {
  return JSON.stringify(
    {
      id: report.id,
      timestamp: new Date(report.timestamp).toISOString(),
      operationType: report.operationType,
      outputMethod: report.outputMethod,
      summary: {
        totalSelected: report.totalSelected,
        totalSuccess: report.totalSuccess,
        totalFailed: report.totalFailed,
        totalSkipped: report.totalSkipped,
        totalUnchanged: report.totalUnchanged,
        durationMs: report.durationMs,
      },
      items: report.items.map((item) => ({
        originalName: item.originalName,
        newName: item.newName,
        originalExtension: item.originalExt,
        result: item.result,
        message: item.message ?? null,
      })),
    },
    null,
    2
  );
}

export function triggerTextDownload(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  triggerBlobDownload(blob, fileName);
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
