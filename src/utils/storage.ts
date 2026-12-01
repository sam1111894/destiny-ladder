import type { DrawRecord, DrawSettings, Worker } from '../types/ladder';
import { cryptoId } from './cryptoRandom';

const STORAGE_KEYS = {
  workers: 'destiny-ladder:workers:v1',
  absent: 'destiny-ladder:absent:v1',
  settings: 'destiny-ladder:settings:v1',
  history: 'destiny-ladder:history:v1',
} as const;

export const DEFAULT_VIRTUAL_NAMES = [
  '김도윤',
  '이서연',
  '박민준',
  '최지우',
  '정우진',
  '한수빈',
  '오태현',
  '윤채원',
  '장현우',
  '임하은',
] as const;

export const DEFAULT_SETTINGS: DrawSettings = {
  packingCount: 5,
  subsidiaryCount: 1,
  subsidiaryMode: 'separate',
  animationMode: 'simultaneous',
  durationSec: 20,
  suspenseEnabled: true,
  muted: false,
};

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createDefaultWorkers(): Worker[] {
  const now = new Date().toISOString();
  return DEFAULT_VIRTUAL_NAMES.map((name, idx) => ({
    id: `virtual_${idx + 1}_${cryptoId('w').slice(-4)}`,
    name,
    createdAt: now,
    updatedAt: now,
  }));
}

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadWorkers(): Worker[] {
  const storage = safeGetStorage();
  if (!storage) return createDefaultWorkers();

  try {
    const raw = storage.getItem(STORAGE_KEYS.workers);
    if (!raw) {
      const defaults = createDefaultWorkers();
      saveWorkers(defaults);
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      const defaults = createDefaultWorkers();
      saveWorkers(defaults);
      return defaults;
    }
    return parsed.filter(
      (item): item is Worker =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        item.name.trim().length > 0,
    );
  } catch {
    return createDefaultWorkers();
  }
}

export function saveWorkers(workers: readonly Worker[]): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEYS.workers, JSON.stringify(workers));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadAbsentIdsForToday(): string[] {
  const storage = safeGetStorage();
  if (!storage) return [];
  const today = getLocalDateKey();
  try {
    const raw = storage.getItem(STORAGE_KEYS.absent);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { dateKey?: string; absentIds?: unknown };
    // New day -> default everyone attending
    if (parsed.dateKey !== today || !Array.isArray(parsed.absentIds)) {
      return [];
    }
    return parsed.absentIds.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function saveAbsentIdsForToday(absentIds: readonly string[]): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(
      STORAGE_KEYS.absent,
      JSON.stringify({
        dateKey: getLocalDateKey(),
        absentIds,
      }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSettings(): DrawSettings {
  const storage = safeGetStorage();
  if (!storage) return { ...DEFAULT_SETTINGS };
  try {
    const raw = storage.getItem(STORAGE_KEYS.settings);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<DrawSettings>;
    return {
      packingCount:
        typeof parsed.packingCount === 'number' && parsed.packingCount >= 1
          ? Math.floor(parsed.packingCount)
          : DEFAULT_SETTINGS.packingCount,
      subsidiaryCount:
        typeof parsed.subsidiaryCount === 'number' && parsed.subsidiaryCount >= 0
          ? Math.floor(parsed.subsidiaryCount)
          : DEFAULT_SETTINGS.subsidiaryCount,
      subsidiaryMode:
        parsed.subsidiaryMode === 'included' ? 'included' : 'separate',
      animationMode:
        parsed.animationMode === 'sequential' ? 'sequential' : 'simultaneous',
      durationSec:
        parsed.durationSec === 4 || parsed.durationSec === 10 || parsed.durationSec === 20
          ? parsed.durationSec
          : DEFAULT_SETTINGS.durationSec,
      suspenseEnabled:
        typeof parsed.suspenseEnabled === 'boolean'
          ? parsed.suspenseEnabled
          : DEFAULT_SETTINGS.suspenseEnabled,
      muted:
        typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SETTINGS.muted,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: DrawSettings): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadHistory(): DrawRecord[] {
  const storage = safeGetStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is DrawRecord =>
        Boolean(r) &&
        typeof r.id === 'string' &&
        typeof r.dateKey === 'string' &&
        Array.isArray(r.assignments),
    );
  } catch {
    return [];
  }
}

export function saveHistory(records: readonly DrawRecord[]): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEYS.history, JSON.stringify(records));
  } catch {
    // Ignore
  }
}
