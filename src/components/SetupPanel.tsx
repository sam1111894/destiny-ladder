import { AlertTriangle, Lock, Play, RotateCw, Settings2, Users } from 'lucide-react';
import type { DrawSettings, DrawValidation, DurationSec, SubsidiaryMode, Worker } from '../types/ladder';

interface SetupPanelProps {
  workers: readonly Worker[];
  absentIds: readonly string[];
  settings: DrawSettings;
  validation: DrawValidation;
  isDrawing: boolean;
  hasExistingResult: boolean;
  onToggleAbsent: (workerId: string) => void;
  onAttendAll: () => void;
  onOpenWorkerManager: () => void;
  onUpdateSettings: (patch: Partial<DrawSettings>) => void;
  onStartDraw: () => void;
}

const PACKING_PRESETS = [4, 5, 6] as const;
const DURATION_PRESETS: Array<{ sec: DurationSec; label: string; hint: string }> = [
  { sec: 4, label: '4초', hint: '빠름' },
  { sec: 10, label: '10초', hint: '보통' },
  { sec: 20, label: '20초', hint: '쇼타임' },
];

export function SetupPanel({
  workers,
  absentIds,
  settings,
  validation,
  isDrawing,
  hasExistingResult,
  onToggleAbsent,
  onAttendAll,
  onOpenWorkerManager,
  onUpdateSettings,
  onStartDraw,
}: SetupPanelProps) {
  const absentSet = new Set(absentIds);
  const attendingCount = workers.filter((w) => !absentSet.has(w.id)).length;
  const { counts } = validation;

  return (
    <aside className="panel-card setup-stack setup-locked" aria-label="추첨 설정 패널">
      <div className="panel-title-row" style={{ marginBottom: 0 }}>
        <h2 className="panel-title">
          <Settings2 size={18} style={{ color: 'var(--neon-cyan)' }} />
          출석 · 공정 설정
        </h2>
        <button
          type="button"
          className="btn btn-sm btn-secondary-neon"
          disabled={isDrawing}
          onClick={onOpenWorkerManager}
          data-testid="open-worker-manager-btn"
        >
          <Users size={14} />
          명단 관리
        </button>
      </div>

      {isDrawing && (
        <div className="lock-banner" role="status" aria-live="polite" data-testid="draw-lock-banner">
          <Lock size={16} />
          추첨 진행 중 — 모든 설정이 잠겼습니다
        </div>
      )}

      {/* Attendance */}
      <section className="sub-section" aria-labelledby="attendance-heading">
        <div className="field-label">
          <span id="attendance-heading">
            당일 출석 ({attendingCount}/{workers.length}명 참석)
          </span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={isDrawing || absentIds.length === 0}
            onClick={onAttendAll}
            data-testid="attend-all-btn"
          >
            전원 참석
          </button>
        </div>
        <p style={{ margin: '0 0 8px', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          기본값은 전원 참석입니다. 결근자는 눌러서 제외하세요.
        </p>

        <div className="attendance-grid" role="group" aria-label="작업자 당일 출석 토글">
          {workers.map((worker) => {
            const isAbsent = absentSet.has(worker.id);
            return (
              <button
                key={worker.id}
                type="button"
                className={`worker-chip ${isAbsent ? 'absent' : ''}`}
                aria-pressed={!isAbsent}
                disabled={isDrawing}
                onClick={() => onToggleAbsent(worker.id)}
                data-testid={`attendance-toggle-${worker.name}`}
              >
                <span>{isAbsent ? '결근' : '참석'}</span>
                <span>{worker.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Packing & Subsidiary Counts */}
      <section className="sub-section" aria-labelledby="packing-heading">
        <div className="field-label">
          <span id="packing-heading">패커(패킹) 인원 선택</span>
          <span style={{ color: 'var(--neon-cyan)', fontSize: '0.8rem' }}>
            기본 5명 · 현재 {settings.packingCount}명
          </span>
        </div>

        <div className="preset-row">
          {PACKING_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={`preset-btn ${settings.packingCount === preset ? 'active' : ''}`}
              disabled={isDrawing}
              aria-pressed={settings.packingCount === preset}
              onClick={() => onUpdateSettings({ packingCount: preset })}
              data-testid={`packing-preset-${preset}`}
            >
              {preset}명
            </button>
          ))}

          <select
            className="select-input"
            aria-label="패커 인원 직접 선택"
            disabled={isDrawing}
            value={settings.packingCount}
            onChange={(e) => onUpdateSettings({ packingCount: Number(e.target.value) })}
            data-testid="packing-select"
          >
            {Array.from({ length: 20 }, (_, idx) => idx + 1).map((num) => (
              <option key={num} value={num}>
                패커 {num}명
              </option>
            ))}
          </select>
        </div>

        <div className="field-label" style={{ marginTop: '12px' }}>
          <span id="subsidiary-count-heading">부자재 인원 선택</span>
          <span style={{ color: 'var(--neon-gold)', fontSize: '0.8rem' }}>
            기본 1명 · 현재 {settings.subsidiaryCount}명
          </span>
        </div>

        <div className="preset-row" role="group" aria-labelledby="subsidiary-count-heading">
          {[0, 1, 2, 3].map((preset) => (
            <button
              key={preset}
              type="button"
              className={`preset-btn ${settings.subsidiaryCount === preset ? 'active' : ''}`}
              disabled={isDrawing}
              aria-pressed={settings.subsidiaryCount === preset}
              onClick={() => onUpdateSettings({ subsidiaryCount: preset })}
              data-testid={`subsidiary-preset-${preset}`}
            >
              {preset}명
            </button>
          ))}

          <select
            className="select-input"
            aria-label="부자재 인원 직접 선택"
            disabled={isDrawing}
            value={settings.subsidiaryCount}
            onChange={(e) => onUpdateSettings({ subsidiaryCount: Number(e.target.value) })}
            data-testid="subsidiary-select"
          >
            {Array.from({ length: 11 }, (_, idx) => idx).map((num) => (
              <option key={num} value={num}>
                부자재 {num}명
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Subsidiary Mode */}
      <section className="sub-section" aria-labelledby="subsidiary-mode-heading">
        <div className="field-label">
          <span id="subsidiary-mode-heading">부자재({settings.subsidiaryCount}명) 포함 방식</span>
        </div>

        <div className="mode-grid" role="group" aria-label="부자재 포함 방식 선택">
          {(
            [
              {
                value: 'separate',
                title: `별도 배정 (패커+${settings.subsidiaryCount})`,
                desc: `패킹 ${settings.packingCount} + 부자재 ${settings.subsidiaryCount}`,
              },
              {
                value: 'included',
                title: '패킹 인원 내 포함',
                desc: `일반 ${Math.max(0, settings.packingCount - settings.subsidiaryCount)} + 부자재 ${Math.min(settings.subsidiaryCount, settings.packingCount)}`,
              },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              className={`mode-btn ${settings.subsidiaryMode === option.value ? 'active' : ''}`}
              disabled={isDrawing}
              aria-pressed={settings.subsidiaryMode === option.value}
              onClick={() => onUpdateSettings({ subsidiaryMode: option.value as SubsidiaryMode })}
              data-testid={`subsidiary-mode-${option.value}`}
            >
              <span className="mode-btn-title">{option.title}</span>
              <span className="mode-btn-desc">{option.desc}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Live Role Breakdown */}
      <div className="breakdown-box" aria-label="배정 인원 미리보기">
        <div className="breakdown-item packing">
          <span className="breakdown-label">
            {settings.subsidiaryMode === 'included' ? '패킹(일반)' : '패킹'}
          </span>
          <span className="breakdown-value" style={{ color: 'var(--neon-blue)' }} data-testid="preview-packing-count">
            {counts.packingSlots}명
          </span>
        </div>
        <div className="breakdown-item subsidiary">
          <span className="breakdown-label">부자재</span>
          <span className="breakdown-value" style={{ color: 'var(--neon-gold)' }} data-testid="preview-subsidiary-count">
            {counts.subsidiarySlots}명
          </span>
        </div>
        <div className="breakdown-item other">
          <span className="breakdown-label">기타 공정 (자동)</span>
          <span className="breakdown-value" style={{ color: '#d8b4fe' }} data-testid="preview-other-count">
            {counts.otherSlots}명
          </span>
        </div>
      </div>

      {/* Animation & Suspense */}
      <section className="sub-section" aria-labelledby="animation-heading">
        <div className="field-label">
          <span id="animation-heading">사다리 연출 방식</span>
        </div>
        <div className="mode-grid" role="group" aria-label="경로 애니메이션 모드">
          <button
            type="button"
            className={`mode-btn ${settings.animationMode === 'simultaneous' ? 'active' : ''}`}
            disabled={isDrawing}
            aria-pressed={settings.animationMode === 'simultaneous'}
            onClick={() => onUpdateSettings({ animationMode: 'simultaneous' })}
            data-testid="anim-mode-simultaneous"
          >
            <span className="mode-btn-title">동시 진행</span>
            <span className="mode-btn-desc">전원 동시 출발 레이스</span>
          </button>
          <button
            type="button"
            className={`mode-btn ${settings.animationMode === 'sequential' ? 'active' : ''}`}
            disabled={isDrawing}
            aria-pressed={settings.animationMode === 'sequential'}
            onClick={() => onUpdateSettings({ animationMode: 'sequential' })}
            data-testid="anim-mode-sequential"
          >
            <span className="mode-btn-title">순차 진행</span>
            <span className="mode-btn-desc">한 명씩 스포트라이트</span>
          </button>
        </div>

        <div className="field-label" style={{ marginTop: '10px' }}>
          <span>연출 시간</span>
          <span style={{ color: 'var(--neon-cyan)', fontSize: '0.8rem' }}>
            약 {settings.durationSec}초
          </span>
        </div>
        <div className="preset-row" role="group" aria-label="사다리 연출 시간 선택">
          {DURATION_PRESETS.map((opt) => (
            <button
              key={opt.sec}
              type="button"
              className={`preset-btn ${settings.durationSec === opt.sec ? 'active' : ''}`}
              disabled={isDrawing}
              aria-pressed={settings.durationSec === opt.sec}
              onClick={() => onUpdateSettings({ durationSec: opt.sec })}
              data-testid={`duration-preset-${opt.sec}`}
            >
              {opt.label} ({opt.hint})
            </button>
          ))}
        </div>

        <label className="toggle-row" style={{ marginTop: '8px', cursor: isDrawing ? 'not-allowed' : 'pointer' }}>
          <span>마지막 긴장 연출 (슬로우 & 심장박동)</span>
          <input
            type="checkbox"
            checked={settings.suspenseEnabled}
            disabled={isDrawing}
            onChange={(e) => onUpdateSettings({ suspenseEnabled: e.target.checked })}
            data-testid="suspense-toggle"
          />
        </label>
      </section>

      {!validation.valid && (
        <div className="alert-error" role="alert" data-testid="shortage-alert">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
          <span>{validation.reason}</span>
        </div>
      )}

      <button
        type="button"
        className="btn btn-primary"
        disabled={isDrawing || !validation.valid}
        onClick={onStartDraw}
        data-testid="start-draw-btn"
      >
        {hasExistingResult ? <RotateCw size={18} /> : <Play size={18} />}
        {isDrawing
          ? '추첨 진행 중...'
          : hasExistingResult
            ? '재추첨하기 (이력 보존)'
            : '운명의 사다리 시작!'}
      </button>
    </aside>
  );
}
