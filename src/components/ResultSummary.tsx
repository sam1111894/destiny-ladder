import { Download, RotateCw, Trophy } from 'lucide-react';
import type { DrawRecord, LadderDrawResult, RoleType } from '../types/ladder';
import { downloadCsv, generateHistoryCsv } from '../utils/csvExport';

interface ResultSummaryProps {
  drawResult: LadderDrawResult;
  latestRecord: DrawRecord | null;
  onRequestRedraw: () => void;
}

const GROUP_CONFIG: Array<{
  role: RoleType;
  title: string;
  accent: string;
}> = [
  { role: 'packing', title: '패킹', accent: 'var(--neon-blue)' },
  { role: 'subsidiary', title: '부자재', accent: 'var(--neon-gold)' },
  { role: 'other', title: '기타 공정', accent: '#d8b4fe' },
];

export function ResultSummary({ drawResult, latestRecord, onRequestRedraw }: ResultSummaryProps) {
  const handleExportCurrent = () => {
    if (!latestRecord) return;
    const csv = generateHistoryCsv([latestRecord]);
    downloadCsv(`destiny-ladder-${latestRecord.dateKey}-round-${latestRecord.round}.csv`, csv);
  };

  return (
    <section
      className="panel-card"
      aria-label="이번 추첨 결과"
      aria-live="polite"
      data-testid="result-summary"
    >
      <div className="panel-title-row">
        <h2 className="panel-title">
          <Trophy size={18} style={{ color: 'var(--neon-gold)' }} />
          최종 공정 배정 결과
          {latestRecord ? ` (${latestRecord.round}회차)` : ''}
        </h2>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-sm btn-secondary-neon"
            disabled={!latestRecord}
            onClick={handleExportCurrent}
            data-testid="export-current-csv-btn"
          >
            <Download size={14} />
            CSV 내보내기
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onRequestRedraw}
            data-testid="result-redraw-btn"
          >
            <RotateCw size={14} />
            재추첨
          </button>
        </div>
      </div>

      <div className="result-groups">
        {GROUP_CONFIG.map((group) => {
          const members = drawResult.assignments.filter((a) => a.role === group.role);
          return (
            <div
              key={group.role}
              className={`result-group-card ${group.role}`}
              data-testid={`result-group-${group.role}`}
            >
              <div className="group-header">
                <span style={{ color: group.accent }}>{group.title}</span>
                <span className="pill-badge" data-testid={`result-count-${group.role}`}>
                  {members.length}명
                </span>
              </div>

              {members.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>배정 인원 없음</div>
              ) : (
                <div className="result-chip-list">
                  {members.map((member) => (
                    <div
                      key={member.workerId}
                      className="result-person-row"
                      data-testid={`result-person-${member.displayName}`}
                    >
                      <span className="person-ident">
                        <span
                          className="top-dot"
                          style={{
                            backgroundColor: member.color,
                            boxShadow: `0 0 6px ${member.color}`,
                          }}
                        />
                        <span>{member.displayName}</span>
                      </span>
                      <span className="lane-tag">
                        {member.startCol + 1}번 → {member.endCol + 1}번
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
