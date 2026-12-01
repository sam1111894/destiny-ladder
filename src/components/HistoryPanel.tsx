import { CalendarDays, Download, History, Trash2 } from 'lucide-react';
import type { DrawRecord } from '../types/ladder';
import { downloadCsv, generateHistoryCsv } from '../utils/csvExport';
import { getLocalDateKey } from '../utils/storage';

interface HistoryPanelProps {
  history: readonly DrawRecord[];
  isDrawing: boolean;
  onRequestClearHistory: () => void;
}

export function HistoryPanel({ history, isDrawing, onRequestClearHistory }: HistoryPanelProps) {
  const todayKey = getLocalDateKey();

  const groupedByDate = history.reduce<Map<string, DrawRecord[]>>((acc, item) => {
    const existing = acc.get(item.dateKey);
    if (existing) {
      existing.push(item);
    } else {
      acc.set(item.dateKey, [item]);
    }
    return acc;
  }, new Map());

  const dateKeys = Array.from(groupedByDate.keys()).sort((a, b) => b.localeCompare(a));

  const handleExportAll = () => {
    if (history.length === 0) return;
    downloadCsv(`destiny-ladder-history-all-${todayKey}.csv`, generateHistoryCsv(history));
  };

  const handleExportDate = (dateKey: string, records: readonly DrawRecord[]) => {
    downloadCsv(`destiny-ladder-history-${dateKey}.csv`, generateHistoryCsv(records));
  };

  return (
    <section className="panel-card" aria-label="날짜별 추첨 이력" data-testid="history-panel">
      <div className="panel-title-row">
        <h2 className="panel-title">
          <History size={16} strokeWidth={1.75} style={{ color: 'var(--role-packing)' }} />
          날짜별 추첨 이력 ({history.length}건)
        </h2>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-sm btn-secondary-accent"
            disabled={history.length === 0}
            onClick={handleExportAll}
            data-testid="export-all-csv-btn"
          >
            <Download size={14} />
            전체 CSV
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            disabled={isDrawing || history.length === 0}
            onClick={onRequestClearHistory}
            data-testid="clear-history-btn"
          >
            <Trash2 size={14} />
            이력 비우기
          </button>
        </div>
      </div>

      {dateKeys.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '22px 12px',
            color: 'var(--text-muted)',
            fontSize: '0.86rem',
          }}
        >
          아직 저장된 추첨 이력이 없습니다. 사다리 추첨을 완료하면 날짜별로 자동 기록됩니다.
        </div>
      ) : (
        dateKeys.map((dateKey) => {
          const dayRecords = [...(groupedByDate.get(dateKey) ?? [])].sort((a, b) => b.round - a.round);
          return (
            <div key={dateKey} className="history-date-group" data-testid={`history-date-${dateKey}`}>
              <div className="history-date-header">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '0.9rem' }}>
                  <CalendarDays size={15} strokeWidth={1.75} style={{ color: 'var(--role-packing)' }} />
                  {dateKey === todayKey ? `${dateKey} (오늘)` : dateKey}
                  <span className="pill-badge">{dayRecords.length}회</span>
                </span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => handleExportDate(dateKey, dayRecords)}
                  data-testid={`export-date-csv-${dateKey}`}
                >
                  <Download size={13} />
                  날짜 CSV
                </button>
              </div>

              {dayRecords.map((rec) => {
                const packing = rec.assignments.filter((a) => a.role === 'packing').map((a) => a.displayName);
                const subsidiary = rec.assignments
                  .filter((a) => a.role === 'subsidiary')
                  .map((a) => a.displayName);
                const other = rec.assignments.filter((a) => a.role === 'other').map((a) => a.displayName);
                const timeStr = new Date(rec.timestamp).toLocaleTimeString('ko-KR', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                });

                return (
                  <div key={rec.id} className="history-round-card" data-testid={`history-record-${rec.round}`}>
                    <div className="history-round-meta">
                      <strong style={{ color: 'var(--text-primary)' }}>{rec.round}회차 · {timeStr}</strong>
                      <span>
                        참석 {rec.settingsSnapshot.totalAttending}명 · 패커 {rec.settingsSnapshot.packingCount}명 · 부자재{' '}
                        {rec.settingsSnapshot.subsidiaryCount ?? rec.settingsSnapshot.subsidiaryAssigned}명 (
                        {rec.settingsSnapshot.subsidiaryMode === 'separate' ? '별도' : '포함'})
                      </span>
                    </div>
                    <div className="history-role-line">
                      <strong style={{ color: 'var(--role-packing)' }}>패킹({packing.length}):</strong>{' '}
                      {packing.length > 0 ? packing.join(', ') : '-'}
                    </div>
                    <div className="history-role-line">
                      <strong style={{ color: 'var(--role-subsidiary)' }}>부자재({subsidiary.length}):</strong>{' '}
                      {subsidiary.length > 0 ? subsidiary.join(', ') : '-'}
                    </div>
                    <div className="history-role-line">
                      <strong style={{ color: 'var(--role-other)' }}>기타 공정({other.length}):</strong>{' '}
                      {other.length > 0 ? other.join(', ') : '-'}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })
      )}
    </section>
  );
}
