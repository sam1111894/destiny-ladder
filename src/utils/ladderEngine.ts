import type {
  DrawSettings,
  DrawValidation,
  DrawWorker,
  LadderDrawResult,
  LadderRung,
  RoleCounts,
  RoleSlot,
  RoleType,
  SubsidiaryMode,
  Waypoint,
  Worker,
  WorkerAssignment,
} from '../types/ladder';
import { cryptoId, cryptoRandomFloat, cryptoShuffle } from './cryptoRandom';

export const NEON_PALETTE = [
  '#00F5D4', // neon mint
  '#FF2E93', // hot magenta
  '#00BBF9', // electric cyan
  '#FEE440', // game-show gold
  '#9B5DE5', // neon violet
  '#FF6B35', // laser orange
  '#38FF62', // toxic lime
  '#FF4D6D', // neon coral
  '#4CC9F0', // sky laser
  '#F15BB5', // bubblegum neon
  '#AACC00', // volt green
  '#72EFDD', // aqua glow
] as const;

export const ROLE_LABELS: Record<RoleType, string> = {
  packing: '패킹',
  subsidiary: '부자재',
  other: '기타 공정',
};

export function normalizeWorkerName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function validateWorkerName(
  rawName: string,
  existingWorkers: readonly Worker[],
  editingId?: string,
): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeWorkerName(rawName);
  if (!normalized) {
    return { valid: false, normalized, error: '작업자 이름을 입력해 주세요.' };
  }
  if (normalized.length > 20) {
    return { valid: false, normalized, error: '이름은 20자 이내로 입력해 주세요.' };
  }
  const duplicate = existingWorkers.some(
    (w) => w.id !== editingId && w.name.toLowerCase() === normalized.toLowerCase(),
  );
  if (duplicate) {
    return { valid: false, normalized, error: `'${normalized}'은(는) 이미 등록된 이름입니다.` };
  }
  return { valid: true, normalized };
}

/**
 * Ensures unique display names even if duplicate names were ever introduced externally.
 */
export function disambiguateWorkers(workers: readonly Worker[]): Array<Worker & { displayName: string }> {
  const counts = new Map<string, number>();
  for (const w of workers) {
    const key = normalizeWorkerName(w.name).toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const seen = new Map<string, number>();
  return workers.map((w) => {
    const clean = normalizeWorkerName(w.name) || '무명';
    const key = clean.toLowerCase();
    const total = counts.get(key) ?? 1;
    if (total <= 1) {
      return { ...w, displayName: clean };
    }
    const idx = (seen.get(key) ?? 0) + 1;
    seen.set(key, idx);
    return { ...w, displayName: `${clean} (${idx})` };
  });
}

export function calculateRoleCounts(
  attendingCount: number,
  packingCountSetting: number,
  subsidiaryMode: SubsidiaryMode,
  subsidiaryCountSetting = 1,
): RoleCounts {
  const safePacking = Math.max(1, Math.floor(packingCountSetting));
  const safeSubsidiary = Math.max(0, Math.floor(subsidiaryCountSetting));
  const safeAttending = Math.max(0, Math.floor(attendingCount));

  if (subsidiaryMode === 'separate') {
    const packingSlots = safePacking;
    const subsidiarySlots = safeSubsidiary;
    const requiredMin = Math.max(2, packingSlots + subsidiarySlots);
    const otherSlots = Math.max(0, safeAttending - (packingSlots + subsidiarySlots));
    return {
      attendingCount: safeAttending,
      packingCountSetting: safePacking,
      subsidiaryCountSetting: safeSubsidiary,
      subsidiaryMode,
      packingSlots,
      subsidiarySlots,
      otherSlots,
      requiredMin,
    };
  }

  // 'included': total packing quota includes subsidiaryCountSetting people
  const subsidiarySlots = Math.min(safeSubsidiary, safePacking);
  const packingSlots = Math.max(0, safePacking - subsidiarySlots);
  const requiredMin = Math.max(2, safePacking);
  const otherSlots = Math.max(0, safeAttending - (packingSlots + subsidiarySlots));
  return {
    attendingCount: safeAttending,
    packingCountSetting: safePacking,
    subsidiaryCountSetting: safeSubsidiary,
    subsidiaryMode,
    packingSlots,
    subsidiarySlots,
    otherSlots,
    requiredMin,
  };
}

export function validateDrawReadiness(
  attendingWorkers: readonly Worker[],
  settings: Pick<DrawSettings, 'packingCount' | 'subsidiaryMode'> & { subsidiaryCount?: number },
): DrawValidation {
  const subsidiaryCount = settings.subsidiaryCount ?? 1;
  const counts = calculateRoleCounts(
    attendingWorkers.length,
    settings.packingCount,
    settings.subsidiaryMode,
    subsidiaryCount,
  );

  if (attendingWorkers.length < 2) {
    return {
      valid: false,
      reason: `사다리 추첨을 시작하려면 최소 2명 이상의 참석자가 필요합니다. (현재 ${attendingWorkers.length}명)`,
      shortage: 2 - attendingWorkers.length,
      counts,
    };
  }

  if (settings.subsidiaryMode === 'included' && subsidiaryCount > settings.packingCount) {
    return {
      valid: false,
      reason: `포함 모드에서는 부자재 인원(${subsidiaryCount}명)이 총 패커 인원(${settings.packingCount}명)을 넘을 수 없습니다.`,
      shortage: 0,
      counts,
    };
  }

  const neededCore = counts.packingSlots + counts.subsidiarySlots;
  if (attendingWorkers.length < neededCore) {
    const shortage = neededCore - attendingWorkers.length;
    const breakdown =
      settings.subsidiaryMode === 'separate'
        ? `패커 ${counts.packingSlots}명 + 부자재 ${counts.subsidiarySlots}명 = 총 ${neededCore}명`
        : `패커(부자재 포함) 총 ${neededCore}명`;
    return {
      valid: false,
      reason: `인원이 ${shortage}명 부족합니다. 필요 인원(${breakdown})보다 참석 인원(${attendingWorkers.length}명)이 적습니다.`,
      shortage,
      counts,
    };
  }

  return {
    valid: true,
    shortage: 0,
    counts,
  };
}

/**
 * Generates horizontal rungs across `rows` levels for `cols` vertical rails.
 * Invariant: At any given `row`, no two rungs share a vertical column (no same-height crossings).
 */
export function generateValidLadder(cols: number, rows?: number): { rows: number; rungs: LadderRung[] } {
  if (cols < 2) {
    throw new Error(`Ladder requires at least 2 columns, got ${cols}`);
  }

  const targetRows = rows ?? Math.max(12, Math.min(20, cols * 2 + 2));
  const rungs: LadderRung[] = [];
  const gapUsage = new Array<number>(cols - 1).fill(0);

  for (let r = 0; r < targetRows; r++) {
    let lastPlacedCol = -2;
    for (let c = 0; c < cols - 1; c++) {
      // Prevent touching/crossing rungs on the same row
      if (c === lastPlacedCol + 1) {
        continue;
      }
      // ~42% probability per eligible adjacent pair
      if (cryptoRandomFloat() < 0.42) {
        rungs.push({ row: r, leftCol: c });
        gapUsage[c]! += 1;
        lastPlacedCol = c;
      }
    }
  }

  // Ensure every adjacent rail pair has at least one rung across the ladder when rows allow
  for (let c = 0; c < cols - 1; c++) {
    if (gapUsage[c] === 0) {
      const candidateRows: number[] = [];
      for (let r = 0; r < targetRows; r++) {
        const conflict = rungs.some(
          (rg) => rg.row === r && Math.abs(rg.leftCol - c) <= 1,
        );
        if (!conflict) {
          candidateRows.push(r);
        }
      }
      if (candidateRows.length > 0) {
        const chosenRow = candidateRows[Math.floor(cryptoRandomFloat() * candidateRows.length)]!;
        rungs.push({ row: chosenRow, leftCol: c });
        gapUsage[c]! += 1;
      }
    }
  }

  rungs.sort((a, b) => a.row - b.row || a.leftCol - b.leftCol);
  return { rows: targetRows, rungs };
}

/**
 * Traces a single column from top (y = 0) to bottom (y = rows) through the rungs.
 * Rungs at level `r` are positioned at `y = r + 0.5`.
 */
export function tracePath(
  cols: number,
  rows: number,
  rungs: readonly LadderRung[],
  startCol: number,
): { endCol: number; waypoints: Waypoint[] } {
  if (startCol < 0 || startCol >= cols) {
    throw new Error(`startCol ${startCol} out of bounds for ${cols} columns`);
  }

  const rungsByRow = new Map<number, LadderRung[]>();
  for (const rung of rungs) {
    const list = rungsByRow.get(rung.row);
    if (list) {
      list.push(rung);
    } else {
      rungsByRow.set(rung.row, [rung]);
    }
  }

  let currentCol = startCol;
  const waypoints: Waypoint[] = [{ col: currentCol, y: 0 }];

  for (let r = 0; r < rows; r++) {
    const rowRungs = rungsByRow.get(r);
    if (rowRungs) {
      const rightRung = rowRungs.find((rg) => rg.leftCol === currentCol);
      const leftRung = rowRungs.find((rg) => rg.leftCol === currentCol - 1);

      if (rightRung) {
        waypoints.push({ col: currentCol, y: r + 0.5 });
        currentCol += 1;
        waypoints.push({ col: currentCol, y: r + 0.5 });
      } else if (leftRung) {
        waypoints.push({ col: currentCol, y: r + 0.5 });
        currentCol -= 1;
        waypoints.push({ col: currentCol, y: r + 0.5 });
      }
    }
  }

  waypoints.push({ col: currentCol, y: rows });
  return { endCol: currentCol, waypoints };
}

/**
 * Executes a full draw:
 * 1. Validates headcount & settings
 * 2. Builds exact role pool and performs unbiased crypto Fisher-Yates shuffle
 * 3. Generates a fresh valid ladder with no same-height crossings
 * 4. Traces every participant's path to ensure 100% path-to-result consistency
 */
export function executeLadderDraw(
  attendingWorkers: readonly Worker[],
  settings: Pick<DrawSettings, 'packingCount' | 'subsidiaryMode'> & { subsidiaryCount?: number },
): LadderDrawResult {
  const validation = validateDrawReadiness(attendingWorkers, settings);
  if (!validation.valid) {
    throw new Error(validation.reason ?? '추첨 조건을 충족하지 못했습니다.');
  }

  const cleanWorkers = disambiguateWorkers(attendingWorkers);
  const cols = cleanWorkers.length;
  const { counts } = validation;

  const topWorkers: DrawWorker[] = cleanWorkers.map((w, idx) => ({
    id: w.id,
    name: w.name,
    displayName: w.displayName,
    color: NEON_PALETTE[idx % NEON_PALETTE.length]!,
    startCol: idx,
  }));

  const rawRolePool: RoleType[] = [
    ...Array<RoleType>(counts.packingSlots).fill('packing'),
    ...Array<RoleType>(counts.subsidiarySlots).fill('subsidiary'),
    ...Array<RoleType>(counts.otherSlots).fill('other'),
  ];
  const shuffledRoles = cryptoShuffle(rawRolePool);

  const bottomRoles: RoleSlot[] = shuffledRoles.map((role, col) => ({
    col,
    role,
    label: ROLE_LABELS[role],
  }));

  const { rows, rungs } = generateValidLadder(cols);
  const pathMap: number[] = [];
  const assignments: WorkerAssignment[] = topWorkers.map((worker) => {
    const traced = tracePath(cols, rows, rungs, worker.startCol);
    pathMap[worker.startCol] = traced.endCol;
    const targetRole = bottomRoles[traced.endCol]!;
    return {
      workerId: worker.id,
      workerName: worker.name,
      displayName: worker.displayName,
      color: worker.color,
      startCol: worker.startCol,
      endCol: traced.endCol,
      role: targetRole.role,
      roleLabel: targetRole.label,
      waypoints: traced.waypoints,
    };
  });

  return {
    id: cryptoId('draw'),
    cols,
    rows,
    rungs,
    topWorkers,
    bottomRoles,
    pathMap,
    assignments,
    counts,
  };
}
