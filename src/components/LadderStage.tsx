import { useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, MoveHorizontal, Sparkles, Zap } from 'lucide-react';
import type { AnimationMode, DurationSec, LadderDrawResult, RoleCounts, Waypoint, Worker } from '../types/ladder';
import { NEON_PALETTE } from '../utils/ladderEngine';
import { soundEngine } from '../utils/soundEffects';
import { FireworksCanvas } from './FireworksCanvas';

interface LadderStageProps {
  attendingWorkers: readonly Worker[];
  previewCounts: RoleCounts;
  drawResult: LadderDrawResult | null;
  animationMode: AnimationMode;
  durationSec: DurationSec;
  suspenseEnabled: boolean;
  isDrawing: boolean;
  drawCompleted: boolean;
  onAnimationComplete: (result: LadderDrawResult) => void;
}

const COL_WIDTH = 68;
const ROW_HEIGHT = 24;
const TOP_PAD = 14;
const BOTTOM_PAD = 14;

function colToX(col: number): number {
  return col * COL_WIDTH + COL_WIDTH / 2;
}

function yToPx(y: number): number {
  return TOP_PAD + y * ROW_HEIGHT;
}

interface InterpolatedRunner {
  x: number;
  y: number;
  trailPoints: string;
}

function interpolateWaypoints(waypoints: readonly Waypoint[], progress: number): InterpolatedRunner {
  const clamped = Math.max(0, Math.min(1, progress));
  if (waypoints.length === 0) {
    return { x: 0, y: 0, trailPoints: '' };
  }
  const coords = waypoints.map((wp) => ({ x: colToX(wp.col), y: yToPx(wp.y) }));
  if (clamped <= 0) {
    const first = coords[0]!;
    return { x: first.x, y: first.y, trailPoints: `${first.x},${first.y}` };
  }
  if (clamped >= 1) {
    const last = coords[coords.length - 1]!;
    return {
      x: last.x,
      y: last.y,
      trailPoints: coords.map((p) => `${p.x},${p.y}`).join(' '),
    };
  }

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i]!;
    const b = coords[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segLengths.push(len);
    totalLen += len;
  }

  const targetDist = clamped * totalLen;
  let acc = 0;
  const trail: Array<{ x: number; y: number }> = [coords[0]!];

  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i]!;
    const a = coords[i]!;
    const b = coords[i + 1]!;
    if (acc + segLen >= targetDist || i === segLengths.length - 1) {
      const localT = segLen > 0 ? (targetDist - acc) / segLen : 1;
      const cx = a.x + (b.x - a.x) * localT;
      const cy = a.y + (b.y - a.y) * localT;
      trail.push({ x: cx, y: cy });
      return {
        x: cx,
        y: cy,
        trailPoints: trail.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
      };
    }
    acc += segLen;
    trail.push(b);
  }

  const last = coords[coords.length - 1]!;
  return {
    x: last.x,
    y: last.y,
    trailPoints: coords.map((p) => `${p.x},${p.y}`).join(' '),
  };
}

export function LadderStage({
  attendingWorkers,
  previewCounts,
  drawResult,
  animationMode,
  durationSec,
  suspenseEnabled,
  isDrawing,
  drawCompleted,
  onAnimationComplete,
}: LadderStageProps) {
  const [runnerProgress, setRunnerProgress] = useState<number[]>([]);
  const [revealedCols, setRevealedCols] = useState<Set<number>>(new Set());
  const [activeRunnerIdx, setActiveRunnerIdx] = useState<number | null>(null);
  const [suspenseActive, setSuspenseActive] = useState(false);
  const [remainingSec, setRemainingSec] = useState<number>(durationSec);
  const [showFireworks, setShowFireworks] = useState(false);
  const [focusedWorkerIdx, setFocusedWorkerIdx] = useState<number | null>(null);

  const onCompleteRef = useRef(onAnimationComplete);
  onCompleteRef.current = onAnimationComplete;

  const skippedRef = useRef(false);

  // Trigger animation whenever a new draw starts
  useEffect(() => {
    if (!drawResult || !isDrawing) return;

    skippedRef.current = false;
    setFocusedWorkerIdx(null);
    setShowFireworks(false);
    setSuspenseActive(false);

    const n = drawResult.cols;
    setRunnerProgress(new Array<number>(n).fill(0));
    setRevealedCols(new Set());

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setRunnerProgress(new Array<number>(n).fill(1));
      setRevealedCols(new Set(drawResult.assignments.map((a) => a.endCol)));
      setActiveRunnerIdx(null);
      setShowFireworks(false);
      onCompleteRef.current(drawResult);
      return;
    }

    let rafId = 0;
    let lastHeartbeatAt = 0;
    let finished = false;
    const revealedLocal = new Set<number>();

    const finishAll = () => {
      if (finished) return;
      finished = true;
      setRunnerProgress(new Array<number>(n).fill(1));
      setRevealedCols(new Set(drawResult.assignments.map((a) => a.endCol)));
      setActiveRunnerIdx(null);
      setSuspenseActive(false);
      setRemainingSec(0);
      setShowFireworks(true);
      soundEngine.playCelebration();
      onCompleteRef.current(drawResult);
    };

    const baseTargetMs = durationSec * 1000;

    if (animationMode === 'simultaneous') {
      const totalDuration = suspenseEnabled ? baseTargetMs : Math.round(baseTargetMs * 0.8);
      setRemainingSec(totalDuration / 1000);
      const startTime = performance.now();

      const tick = (now: number) => {
        if (skippedRef.current) {
          finishAll();
          return;
        }
        const elapsed = now - startTime;
        const rawT = Math.min(1, elapsed / totalDuration);
        setRemainingSec(Math.max(0, (totalDuration - elapsed) / 1000));

        // Suspense slow-motion stretch in final 20% of ladder
        let pathProgress = rawT;
        if (suspenseEnabled) {
          if (rawT < 0.62) {
            pathProgress = (rawT / 0.62) * 0.8;
          } else {
            const sub = (rawT - 0.62) / 0.38;
            const easedSub = 1 - Math.pow(1 - sub, 2.2);
            pathProgress = 0.8 + easedSub * 0.2;
          }
        }

        const inSuspense = suspenseEnabled && rawT >= 0.62 && rawT < 1;
        setSuspenseActive(inSuspense);
        if (inSuspense && now - lastHeartbeatAt > 480) {
          lastHeartbeatAt = now;
          soundEngine.playSuspensePulse();
        }

        setRunnerProgress(new Array<number>(n).fill(pathProgress));

        if (rawT >= 1) {
          finishAll();
          return;
        }
        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
    } else {
      // Sequential mode scaled to target durationSec (e.g. ~20s across all runners)
      const totalTarget = suspenseEnabled ? baseTargetMs : Math.round(baseTargetMs * 0.8);
      const lastDur = suspenseEnabled
        ? Math.max(1200, Math.round(totalTarget * 0.22))
        : Math.round(totalTarget / n);
      const normalDur =
        n > 1 ? Math.max(300, Math.round((totalTarget - lastDur) / (n - 1))) : lastDur;
      const durations = Array.from({ length: n }, (_, idx) =>
        idx === n - 1 ? lastDur : normalDur,
      );
      const startTimes: number[] = [];
      let acc = 0;
      for (const d of durations) {
        startTimes.push(acc);
        acc += d;
      }
      const totalDuration = acc;
      setRemainingSec(totalDuration / 1000);
      const startTime = performance.now();

      const tick = (now: number) => {
        if (skippedRef.current) {
          finishAll();
          return;
        }
        const elapsed = now - startTime;
        setRemainingSec(Math.max(0, (totalDuration - elapsed) / 1000));
        const nextProgress = new Array<number>(n).fill(0);
        let currentIdx = n - 1;
        let inSuspense = false;

        for (let i = 0; i < n; i++) {
          const segStart = startTimes[i]!;
          const segDur = durations[i]!;
          if (elapsed <= segStart) {
            nextProgress[i] = 0;
          } else if (elapsed >= segStart + segDur) {
            nextProgress[i] = 1;
            const assignment = drawResult.assignments[i]!;
            if (!revealedLocal.has(assignment.endCol)) {
              revealedLocal.add(assignment.endCol);
              setRevealedCols(new Set(revealedLocal));
              soundEngine.playRevealSlot(assignment.role !== 'other');
            }
          } else {
            currentIdx = i;
            const localRaw = (elapsed - segStart) / segDur;
            if (i === n - 1 && suspenseEnabled) {
              // Dramatic slowdown for the very last runner!
              if (localRaw < 0.52) {
                nextProgress[i] = (localRaw / 0.52) * 0.78;
              } else {
                const tail = (localRaw - 0.52) / 0.48;
                nextProgress[i] = 0.78 + (1 - Math.pow(1 - tail, 2.4)) * 0.22;
                inSuspense = true;
              }
            } else {
              nextProgress[i] = localRaw;
            }
          }
        }

        setActiveRunnerIdx(elapsed >= totalDuration ? null : currentIdx);
        setSuspenseActive(inSuspense);
        if (inSuspense && now - lastHeartbeatAt > 460) {
          lastHeartbeatAt = now;
          soundEngine.playSuspensePulse();
        }
        setRunnerProgress(nextProgress);

        if (elapsed >= totalDuration) {
          finishAll();
          return;
        }
        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [drawResult, isDrawing, animationMode, durationSec, suspenseEnabled]);

  useEffect(() => {
    if (!showFireworks) return;
    const timer = window.setTimeout(() => setShowFireworks(false), 3800);
    return () => window.clearTimeout(timer);
  }, [showFireworks]);

  const cols = drawResult ? drawResult.cols : Math.max(2, attendingWorkers.length);
  const rows = drawResult ? drawResult.rows : 12;
  const svgWidth = cols * COL_WIDTH;
  const svgHeight = TOP_PAD + BOTTOM_PAD + rows * ROW_HEIGHT;

  const interpolated = useMemo(() => {
    if (!drawResult) return [];
    return drawResult.assignments.map((assignment, idx) =>
      interpolateWaypoints(assignment.waypoints, runnerProgress[idx] ?? (drawCompleted ? 1 : 0)),
    );
  }, [drawResult, runnerProgress, drawCompleted]);

  const handleSkipAnimation = () => {
    skippedRef.current = true;
  };

  return (
    <section className="panel-card stage-card" aria-label="사다리 무대">
      <FireworksCanvas active={showFireworks} />

      <div className="stage-header">
        <div>
          <h2 className="panel-title">
            <Zap size={16} strokeWidth={1.75} style={{ color: 'var(--accent-amber)' }} />
            사다리 보드
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            {isDrawing
              ? animationMode === 'sequential'
                ? '순차 추적 진행 중입니다.'
                : '전원 동시 진행 중입니다.'
              : drawCompleted && drawResult
                ? '완료: 이름이나 도착 슬롯을 누르면 해당 경로만 강조됩니다.'
                : '상단 게임 시작 버튼을 누르면 새 사다리가 생성됩니다.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {isDrawing && (
            <span className="pill-badge lock-active" data-testid="countdown-badge">
              남은 시간 {remainingSec.toFixed(1)}초
            </span>
          )}
          {drawResult && (
            <span className="pill-badge" data-testid="ladder-rung-badge">
              가로줄 {drawResult.rungs.length}개 / {drawResult.cols}레인
            </span>
          )}
          {isDrawing && (
            <button
              type="button"
              className="btn btn-sm btn-secondary-accent"
              onClick={handleSkipAnimation}
              data-testid="skip-animation-btn"
            >
              <FastForward size={14} strokeWidth={1.75} />
              즉시 결과 보기
            </button>
          )}
        </div>
      </div>

      {suspenseActive && (
        <div className="suspense-banner" role="status" aria-live="assertive" data-testid="suspense-banner">
          <Sparkles size={16} />
          마지막 긴장 연출! 운명의 도착지가 곧 공개됩니다...
        </div>
      )}

      {cols > 4 && (
        <div className="mobile-scroll-hint" aria-hidden="true">
          <MoveHorizontal size={14} />
          좌우로 스크롤하여 전체 {cols}개 레인을 확인하세요
        </div>
      )}

      <div className="ladder-scroll-wrap" data-testid="ladder-scroll-container">
        <div
          className="ladder-inner"
          style={{
            width: `${svgWidth}px`,
            margin: '0 auto',
          }}
        >
          {/* Top Participants */}
          <div
            className="ladder-top-row"
            style={{
              gridTemplateColumns: `repeat(${cols}, ${COL_WIDTH}px)`,
              gap: 0,
            }}
          >
            {drawResult
              ? drawResult.topWorkers.map((worker, idx) => {
                  const isActive = activeRunnerIdx === idx || focusedWorkerIdx === idx;
                  return (
                    <div key={worker.id} style={{ padding: '0 4px' }}>
                      <button
                        type="button"
                        className={`top-node ${isActive ? 'active-runner' : ''}`}
                        style={{
                          width: '100%',
                          borderColor: isActive ? worker.color : `${worker.color}55`,
                          boxShadow: isActive ? `0 0 16px ${worker.color}66` : undefined,
                        }}
                        disabled={isDrawing}
                        onClick={() =>
                          setFocusedWorkerIdx((prev) => (prev === idx ? null : idx))
                        }
                        aria-pressed={focusedWorkerIdx === idx}
                        data-testid={`top-worker-${worker.displayName}`}
                      >
                        <span
                          className="top-dot"
                          style={{
                            backgroundColor: worker.color,
                            boxShadow: `0 0 8px ${worker.color}`,
                          }}
                        />
                        <span className="top-name">{worker.displayName}</span>
                      </button>
                    </div>
                  );
                })
              : attendingWorkers.map((worker, idx) => {
                  const color = NEON_PALETTE[idx % NEON_PALETTE.length]!;
                  return (
                    <div key={worker.id} style={{ padding: '0 4px' }}>
                      <div className="top-node" style={{ borderColor: `${color}55`, cursor: 'default' }}>
                        <span className="top-dot" style={{ backgroundColor: color }} />
                        <span className="top-name">{worker.name}</span>
                      </div>
                    </div>
                  );
                })}
          </div>

          {/* SVG Ladder Canvas */}
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            width={svgWidth}
            height={svgHeight}
            className="ladder-svg"
            role="img"
            aria-label="운명의 사다리 경로 그래프"
            data-testid="ladder-svg"
          >
            {/* Vertical Rails */}
            {Array.from({ length: cols }, (_, c) => {
              const x = colToX(c);
              return (
                <line
                  key={`rail-${c}`}
                  x1={x}
                  y1={TOP_PAD}
                  x2={x}
                  y2={svgHeight - BOTTOM_PAD}
                  stroke="rgba(148, 163, 184, 0.28)"
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              );
            })}

            {/* Horizontal Rungs */}
            {drawResult?.rungs.map((rung, idx) => {
              const x1 = colToX(rung.leftCol);
              const x2 = colToX(rung.leftCol + 1);
              const y = yToPx(rung.row + 0.5);
              return (
                <line
                  key={`rung-${idx}`}
                  x1={x1}
                  y1={y}
                  x2={x2}
                  y2={y}
                  stroke="rgba(56, 189, 248, 0.5)"
                  strokeWidth={3}
                  strokeLinecap="round"
                  data-testid="ladder-rung"
                  data-row={rung.row}
                  data-left-col={rung.leftCol}
                />
              );
            })}

            {/* Animated Trails & Orbs */}
            {drawResult &&
              drawResult.assignments.map((assignment, idx) => {
                const prog = runnerProgress[idx] ?? (drawCompleted ? 1 : 0);
                if (prog <= 0) return null;
                const runner = interpolated[idx];
                if (!runner) return null;

                const isDimmed =
                  focusedWorkerIdx !== null
                    ? focusedWorkerIdx !== idx
                    : activeRunnerIdx !== null && activeRunnerIdx !== idx && prog < 1;

                const strokeOpacity = isDimmed ? 0.22 : 0.92;
                const strokeWidth = focusedWorkerIdx === idx || activeRunnerIdx === idx ? 5 : 3.5;

                return (
                  <g key={`path-${assignment.workerId}`}>
                    <polyline
                      points={runner.trailPoints}
                      fill="none"
                      stroke={assignment.color}
                      strokeWidth={strokeWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity={strokeOpacity}
                    />
                    {prog < 1 && (
                      <circle
                        cx={runner.x}
                        cy={runner.y}
                        r={7}
                        fill={assignment.color}
                        stroke="#ffffff"
                        strokeWidth={2}
                      />
                    )}
                  </g>
                );
              })}
          </svg>

          {/* Bottom Role Slots */}
          <div
            className="ladder-bottom-row"
            style={{
              gridTemplateColumns: `repeat(${cols}, ${COL_WIDTH}px)`,
              gap: 0,
            }}
          >
            {drawResult
              ? drawResult.bottomRoles.map((slot) => {
                  const isRevealed = drawCompleted || revealedCols.has(slot.col);
                  const landedAssignment = drawResult.assignments.find((a) => a.endCol === slot.col);
                  const isFocused =
                    focusedWorkerIdx !== null &&
                    landedAssignment?.startCol === focusedWorkerIdx;

                  return (
                    <div key={`slot-${slot.col}`} style={{ padding: '0 4px' }}>
                      <div
                        className={`bottom-slot ${
                          isRevealed ? `revealed role-${slot.role}` : ''
                        }`}
                        style={{
                          outline: isFocused && landedAssignment ? `2px solid ${landedAssignment.color}` : undefined,
                        }}
                        data-testid={`bottom-slot-${slot.col}`}
                      >
                        <span
                          className="slot-role-label"
                          style={{
                            color: isRevealed
                              ? slot.role === 'packing'
                                ? 'var(--role-packing)'
                                : slot.role === 'subsidiary'
                                  ? 'var(--role-subsidiary)'
                                  : 'var(--role-other)'
                              : 'var(--text-muted)',
                          }}
                        >
                          {isRevealed ? slot.label : '?'}
                        </span>
                        <span className="slot-worker-label">
                          {isRevealed && landedAssignment ? landedAssignment.displayName : '대기 중'}
                        </span>
                      </div>
                    </div>
                  );
                })
              : Array.from({ length: cols }, (_, idx) => (
                  <div key={`idle-slot-${idx}`} style={{ padding: '0 4px' }}>
                    <div className="bottom-slot">
                      <span className="slot-role-label" style={{ color: 'var(--text-muted)' }}>
                        ?
                      </span>
                      <span className="slot-worker-label">
                        {idx === 0
                          ? `패킹 ${previewCounts.packingSlots}`
                          : idx === 1
                            ? `부자재 ${previewCounts.subsidiarySlots}`
                            : '미정'}
                      </span>
                    </div>
                  </div>
                ))}
          </div>
        </div>
      </div>
    </section>
  );
}
