import { useCallback, useEffect, useMemo, useState } from 'react';
import { HardDrive, Lock, Play, RotateCw, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HistoryPanel } from './components/HistoryPanel';
import { LadderStage } from './components/LadderStage';
import { ResultSummary } from './components/ResultSummary';
import { SetupPanel } from './components/SetupPanel';
import { WorkerManagerModal } from './components/WorkerManagerModal';
import type { DrawRecord, DrawSettings, LadderDrawResult, Worker } from './types/ladder';
import { cryptoId } from './utils/cryptoRandom';
import { executeLadderDraw, validateDrawReadiness } from './utils/ladderEngine';
import { soundEngine } from './utils/soundEffects';
import {
  createDefaultWorkers,
  getLocalDateKey,
  loadAbsentIdsForToday,
  loadHistory,
  loadSettings,
  loadWorkers,
  saveAbsentIdsForToday,
  saveHistory,
  saveSettings,
  saveWorkers,
} from './utils/storage';

export function App() {
  const [workers, setWorkers] = useState<Worker[]>(() => loadWorkers());
  const [absentIds, setAbsentIds] = useState<string[]>(() => loadAbsentIdsForToday());
  const [settings, setSettings] = useState<DrawSettings>(() => loadSettings());
  const [history, setHistory] = useState<DrawRecord[]>(() => loadHistory());

  const [drawResult, setDrawResult] = useState<LadderDrawResult | null>(null);
  const [latestRecord, setLatestRecord] = useState<DrawRecord | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawCompleted, setDrawCompleted] = useState(false);

  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [confirmRedrawOpen, setConfirmRedrawOpen] = useState(false);
  const [confirmClearHistoryOpen, setConfirmClearHistoryOpen] = useState(false);
  const [confirmResetWorkersOpen, setConfirmResetWorkersOpen] = useState(false);

  useEffect(() => {
    soundEngine.setMuted(settings.muted);
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveWorkers(workers);
  }, [workers]);

  useEffect(() => {
    saveAbsentIdsForToday(absentIds);
  }, [absentIds]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  const attendingWorkers = useMemo(() => {
    const absentSet = new Set(absentIds);
    return workers.filter((w) => !absentSet.has(w.id));
  }, [workers, absentIds]);

  const validation = useMemo(
    () => validateDrawReadiness(attendingWorkers, settings),
    [attendingWorkers, settings],
  );

  const handleToggleAbsent = (workerId: string) => {
    if (isDrawing) return;
    setAbsentIds((prev) =>
      prev.includes(workerId) ? prev.filter((id) => id !== workerId) : [...prev, workerId],
    );
  };

  const handleAttendAll = () => {
    if (isDrawing) return;
    setAbsentIds([]);
  };

  const handleUpdateSettings = (patch: Partial<DrawSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleAddWorker = (name: string) => {
    const now = new Date().toISOString();
    const newWorker: Worker = {
      id: cryptoId('w'),
      name,
      createdAt: now,
      updatedAt: now,
    };
    setWorkers((prev) => [...prev, newWorker]);
  };

  const handleUpdateWorker = (id: string, name: string) => {
    const now = new Date().toISOString();
    setWorkers((prev) =>
      prev.map((w) => (w.id === id ? { ...w, name, updatedAt: now } : w)),
    );
  };

  const handleDeleteWorker = (id: string) => {
    setWorkers((prev) => prev.filter((w) => w.id !== id));
    setAbsentIds((prev) => prev.filter((aid) => aid !== id));
  };

  const handleResetWorkersConfirmed = () => {
    setWorkers(createDefaultWorkers());
    setAbsentIds([]);
    setConfirmResetWorkersOpen(false);
  };

  const launchDraw = useCallback(() => {
    if (isDrawing) return;
    const result = executeLadderDraw(attendingWorkers, settings);
    setDrawResult(result);
    setDrawCompleted(false);
    setIsDrawing(true);
    soundEngine.playStartFanfare();
  }, [isDrawing, attendingWorkers, settings]);

  const handleRequestStartOrRedraw = () => {
    if (isDrawing || !validation.valid) return;
    if (drawResult) {
      setConfirmRedrawOpen(true);
    } else {
      launchDraw();
    }
  };

  const handleAnimationComplete = useCallback(
    (completedDraw: LadderDrawResult) => {
      setIsDrawing(false);
      setDrawCompleted(true);

      const dateKey = getLocalDateKey();
      setHistory((prev) => {
        const sameDayRounds = prev.filter((r) => r.dateKey === dateKey).length;
        const record: DrawRecord = {
          id: completedDraw.id,
          dateKey,
          timestamp: new Date().toISOString(),
          round: sameDayRounds + 1,
          settingsSnapshot: {
            packingCount: completedDraw.counts.packingCountSetting,
            subsidiaryCount: completedDraw.counts.subsidiaryCountSetting,
            subsidiaryMode: completedDraw.counts.subsidiaryMode,
            animationMode: settings.animationMode,
            totalAttending: completedDraw.counts.attendingCount,
            packingAssigned: completedDraw.counts.packingSlots,
            subsidiaryAssigned: completedDraw.counts.subsidiarySlots,
            otherAssigned: completedDraw.counts.otherSlots,
          },
          assignments: completedDraw.assignments.map((a) => ({
            workerId: a.workerId,
            displayName: a.displayName,
            color: a.color,
            startCol: a.startCol,
            endCol: a.endCol,
            role: a.role,
            roleLabel: a.roleLabel,
          })),
          ladderMeta: {
            rows: completedDraw.rows,
            rungCount: completedDraw.rungs.length,
          },
        };
        setLatestRecord(record);
        return [record, ...prev];
      });
    },
    [settings.animationMode],
  );

  return (
    <div className="app-shell">
      <header className="show-header">
        <div className="header-lead">
          <div className="brand-wrap">
            <div className="brand-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M6 3v18M18 3v18M6 8h12M6 16h12" />
              </svg>
            </div>
            <div>
              <div className="brand-title-row">
                <h1 className="brand-title">운명의 사다리</h1>
                <span className="brand-code">DESTINY LADDER</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={isDrawing || !validation.valid}
            onClick={handleRequestStartOrRedraw}
            data-testid="start-draw-btn"
          >
            {drawResult ? <RotateCw size={16} strokeWidth={2.2} /> : <Play size={16} strokeWidth={2.2} />}
            {isDrawing
              ? '추첨 진행 중'
              : drawResult
                ? '재추첨하기'
                : '게임 시작'}
          </button>
        </div>

        <div className="header-actions">
          {isDrawing && (
            <span className="pill-badge lock-active" data-testid="header-lock-pill">
              <Lock size={13} strokeWidth={1.75} />
              설정 잠금
            </span>
          )}
          <span className="pill-badge">
            <HardDrive size={13} strokeWidth={1.75} />
            로컬 저장
          </span>
          <button
            type="button"
            className="btn btn-sm"
            aria-pressed={settings.muted}
            onClick={() => handleUpdateSettings({ muted: !settings.muted })}
            data-testid="mute-toggle-btn"
          >
            {settings.muted ? <VolumeX size={15} strokeWidth={1.75} /> : <Volume2 size={15} strokeWidth={1.75} />}
            {settings.muted ? '음소거 켜짐' : '효과음 켜짐'}
          </button>
        </div>
      </header>

      <main className="main-grid">
        <SetupPanel
          workers={workers}
          absentIds={absentIds}
          settings={settings}
          validation={validation}
          isDrawing={isDrawing}
          onToggleAbsent={handleToggleAbsent}
          onAttendAll={handleAttendAll}
          onOpenWorkerManager={() => setWorkerModalOpen(true)}
          onUpdateSettings={handleUpdateSettings}
        />

        <div className="stage-column">
          <LadderStage
            attendingWorkers={attendingWorkers}
            previewCounts={validation.counts}
            drawResult={drawResult}
            animationMode={settings.animationMode}
            durationSec={settings.durationSec}
            suspenseEnabled={settings.suspenseEnabled}
            isDrawing={isDrawing}
            drawCompleted={drawCompleted}
            onAnimationComplete={handleAnimationComplete}
          />

          {drawCompleted && drawResult && (
            <ResultSummary
              drawResult={drawResult}
              latestRecord={latestRecord}
            />
          )}

          <HistoryPanel
            history={history}
            isDrawing={isDrawing}
            onRequestClearHistory={() => setConfirmClearHistoryOpen(true)}
          />
        </div>
      </main>

      <footer className="privacy-footer" data-testid="privacy-notice">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <ShieldCheck size={15} strokeWidth={1.75} style={{ color: 'var(--status-ok)' }} />
          개인정보 보호 안내: 기본 명단은 가상 예시 명단이며, 실제 개인정보를 서버로 전송하거나 저장하지 않습니다.
        </span>
        <span>
          모든 명단·설정·추첨 이력은 현재 브라우저 <code>localStorage</code>에 저장되며 기기 간 동기화는 지원되지 않습니다.
        </span>
      </footer>

      <WorkerManagerModal
        open={workerModalOpen}
        workers={workers}
        onClose={() => setWorkerModalOpen(false)}
        onAdd={handleAddWorker}
        onUpdate={handleUpdateWorker}
        onDelete={handleDeleteWorker}
        onResetDefaults={() => setConfirmResetWorkersOpen(true)}
      />

      <ConfirmDialog
        open={confirmRedrawOpen}
        title="재추첨 확인"
        description="새로운 사다리와 crypto 균등 셔플로 재추첨을 진행할까요? 이전 추첨 이력은 삭제되지 않고 날짜별 이력에 그대로 보존됩니다."
        confirmLabel="재추첨 시작"
        cancelLabel="취소"
        onCancel={() => setConfirmRedrawOpen(false)}
        onConfirm={() => {
          setConfirmRedrawOpen(false);
          launchDraw();
        }}
      />

      <ConfirmDialog
        open={confirmClearHistoryOpen}
        title="추첨 이력 전체 삭제"
        description="저장된 모든 날짜의 추첨 이력을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다."
        confirmLabel="전체 삭제"
        cancelLabel="취소"
        danger
        onCancel={() => setConfirmClearHistoryOpen(false)}
        onConfirm={() => {
          setHistory([]);
          setConfirmClearHistoryOpen(false);
        }}
      />

      <ConfirmDialog
        open={confirmResetWorkersOpen}
        title="기본 가상 명단 복원"
        description="현재 작업자 목록을 초기 가상 명단(10명)으로 되돌리시겠습니까? 기존 추첨 이력은 유지됩니다."
        confirmLabel="복원하기"
        cancelLabel="취소"
        danger
        onCancel={() => setConfirmResetWorkersOpen(false)}
        onConfirm={handleResetWorkersConfirmed}
      />
    </div>
  );
}

export default App;
