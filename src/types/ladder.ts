export type SubsidiaryMode = 'separate' | 'included';

export type AnimationMode = 'simultaneous' | 'sequential';

export type DurationSec = 4 | 10 | 20;

export type RoleType = 'packing' | 'subsidiary' | 'other';

export interface Worker {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface DrawWorker {
  id: string;
  name: string;
  displayName: string;
  color: string;
  startCol: number;
}

export interface RoleSlot {
  col: number;
  role: RoleType;
  label: string;
}

export interface LadderRung {
  row: number;
  leftCol: number;
}

export interface Waypoint {
  col: number;
  y: number; // 0 to rows (rungs sit at row + 0.5)
}

export interface WorkerAssignment {
  workerId: string;
  workerName: string;
  displayName: string;
  color: string;
  startCol: number;
  endCol: number;
  role: RoleType;
  roleLabel: string;
  waypoints: Waypoint[];
}

export interface LadderDrawResult {
  id: string;
  cols: number;
  rows: number;
  rungs: LadderRung[];
  topWorkers: DrawWorker[];
  bottomRoles: RoleSlot[];
  pathMap: number[];
  assignments: WorkerAssignment[];
  counts: RoleCounts;
}

export interface RoleCounts {
  attendingCount: number;
  packingCountSetting: number;
  subsidiaryCountSetting: number;
  subsidiaryMode: SubsidiaryMode;
  packingSlots: number;
  subsidiarySlots: number;
  otherSlots: number;
  requiredMin: number;
}

export interface DrawValidation {
  valid: boolean;
  reason?: string;
  shortage: number;
  counts: RoleCounts;
}

export interface DrawSettings {
  packingCount: number;
  subsidiaryCount: number;
  subsidiaryMode: SubsidiaryMode;
  animationMode: AnimationMode;
  durationSec: DurationSec;
  suspenseEnabled: boolean;
  muted: boolean;
}

export interface DrawRecord {
  id: string;
  dateKey: string; // YYYY-MM-DD (local)
  timestamp: string; // ISO string
  round: number;
  settingsSnapshot: {
    packingCount: number;
    subsidiaryCount?: number;
    subsidiaryMode: SubsidiaryMode;
    animationMode: AnimationMode;
    totalAttending: number;
    packingAssigned: number;
    subsidiaryAssigned: number;
    otherAssigned: number;
  };
  assignments: Array<{
    workerId: string;
    displayName: string;
    color: string;
    startCol: number;
    endCol: number;
    role: RoleType;
    roleLabel: string;
  }>;
  ladderMeta: {
    rows: number;
    rungCount: number;
  };
}
