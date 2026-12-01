import type { DrawRecord } from '../types/ladder';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  const safe = FORMULA_PREFIX_RE.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function generateHistoryCsv(records: readonly DrawRecord[]): string {
  const headers = [
    '날짜',
    '시간',
    '회차',
    '이름',
    '배정공정',
    '출발레인',
    '도착레인',
    '패킹설정',
    '부자재방식',
    '총참석인원',
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const record of records) {
    const timeStr = new Date(record.timestamp).toLocaleTimeString('ko-KR', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const modeLabel =
      record.settingsSnapshot.subsidiaryMode === 'separate'
        ? '별도 배정(패킹+1)'
        : '패킹 내 포함';

    for (const item of record.assignments) {
      rows.push(
        [
          record.dateKey,
          timeStr,
          `${record.round}회차`,
          item.displayName,
          item.roleLabel,
          item.startCol + 1,
          item.endCol + 1,
          `${record.settingsSnapshot.packingCount}명`,
          modeLabel,
          `${record.settingsSnapshot.totalAttending}명`,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
  }

  return `\uFEFF${rows.join('\r\n')}`;
}

export function downloadCsv(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
