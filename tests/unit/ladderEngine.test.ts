import { describe, expect, it } from 'vitest';
import type { Worker } from '../../src/types/ladder';
import { generateHistoryCsv } from '../../src/utils/csvExport';
import {
  calculateRoleCounts,
  disambiguateWorkers,
  executeLadderDraw,
  tracePath,
  validateDrawReadiness,
  validateWorkerName,
} from '../../src/utils/ladderEngine';

function makeWorkers(count: number): Worker[] {
  const now = '2026-12-01T00:00:00.000Z';
  return Array.from({ length: count }, (_, i) => ({
    id: `w_${i + 1}`,
    name: `가상작업자${i + 1}`,
    createdAt: now,
    updatedAt: now,
  }));
}

describe('ladderEngine - thousands of draws invariants & fairness', () => {
  it('maintains 1-to-1 bijection, zero same-height crossings, exact headcount, and path-to-result consistency across 3,000 draws', () => {
    const configs = [
      { workers: 2, packing: 1, subsidiary: 1, mode: 'separate' as const },
      { workers: 6, packing: 5, subsidiary: 1, mode: 'separate' as const },
      { workers: 10, packing: 4, subsidiary: 2, mode: 'separate' as const },
      { workers: 10, packing: 5, subsidiary: 0, mode: 'separate' as const },
      { workers: 10, packing: 5, subsidiary: 1, mode: 'included' as const },
      { workers: 12, packing: 6, subsidiary: 2, mode: 'included' as const },
    ];

    for (const cfg of configs) {
      const workers = makeWorkers(cfg.workers);
      for (let t = 0; t < 500; t++) {
        const draw = executeLadderDraw(workers, {
          packingCount: cfg.packing,
          subsidiaryCount: cfg.subsidiary,
          subsidiaryMode: cfg.mode,
        });

        // 1. Zero same-height crossing or touching rungs
        const byRow = new Map<number, number[]>();
        for (const rung of draw.rungs) {
          expect(rung.row).toBeGreaterThanOrEqual(0);
          expect(rung.row).toBeLessThan(draw.rows);
          expect(rung.leftCol).toBeGreaterThanOrEqual(0);
          expect(rung.leftCol).toBeLessThan(draw.cols - 1);
          const list = byRow.get(rung.row) ?? [];
          list.push(rung.leftCol);
          byRow.set(rung.row, list);
        }
        for (const colsInRow of byRow.values()) {
          const sorted = [...colsInRow].sort((a, b) => a - b);
          for (let i = 1; i < sorted.length; i++) {
            expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThan(1);
          }
        }

        // 2. 1-to-1 bijection between top and bottom columns
        expect(draw.pathMap).toHaveLength(draw.cols);
        expect(new Set(draw.pathMap).size).toBe(draw.cols);

        // 3. Path-to-result consistency for every participant
        for (const assignment of draw.assignments) {
          const retraced = tracePath(draw.cols, draw.rows, draw.rungs, assignment.startCol);
          expect(retraced.endCol).toBe(assignment.endCol);
          expect(draw.bottomRoles[assignment.endCol]?.role).toBe(assignment.role);
        }

        // 4. Exact role headcounts
        const packingActual = draw.assignments.filter((a) => a.role === 'packing').length;
        const subActual = draw.assignments.filter((a) => a.role === 'subsidiary').length;
        const otherActual = draw.assignments.filter((a) => a.role === 'other').length;

        if (cfg.mode === 'separate') {
          expect(packingActual).toBe(cfg.packing);
          expect(subActual).toBe(cfg.subsidiary);
          expect(otherActual).toBe(cfg.workers - cfg.packing - cfg.subsidiary);
        } else {
          expect(packingActual).toBe(cfg.packing - cfg.subsidiary);
          expect(subActual).toBe(cfg.subsidiary);
          expect(otherActual).toBe(cfg.workers - cfg.packing);
        }
      }
    }
  }, 30_000);

  it('produces statistically uniform assignment rates over 4,000 crypto draws', () => {
    const workers = makeWorkers(10);
    const trials = 4000;
    const packingCounts = new Array<number>(10).fill(0);
    const subCounts = new Array<number>(10).fill(0);
    const otherCounts = new Array<number>(10).fill(0);

    for (let t = 0; t < trials; t++) {
      const draw = executeLadderDraw(workers, {
        packingCount: 5,
        subsidiaryMode: 'separate',
      });
      draw.assignments.forEach((a, idx) => {
        if (a.role === 'packing') packingCounts[idx]! += 1;
        else if (a.role === 'subsidiary') subCounts[idx]! += 1;
        else otherCounts[idx]! += 1;
      });
    }

    // Expected probabilities: packing=0.5, subsidiary=0.1, other=0.4
    for (let i = 0; i < 10; i++) {
      const pPack = packingCounts[i]! / trials;
      const pSub = subCounts[i]! / trials;
      const pOther = otherCounts[i]! / trials;
      expect(pPack).toBeGreaterThan(0.45);
      expect(pPack).toBeLessThan(0.55);
      expect(pSub).toBeGreaterThan(0.07);
      expect(pSub).toBeLessThan(0.13);
      expect(pOther).toBeGreaterThan(0.35);
      expect(pOther).toBeLessThan(0.45);
    }
  }, 30_000);
});

describe('validation, duplicate handling, role calculation, and CSV export', () => {
  it('calculates counts accurately for separate and included subsidiary modes', () => {
    const sep = calculateRoleCounts(10, 5, 'separate', 2);
    expect(sep.packingSlots).toBe(5);
    expect(sep.subsidiarySlots).toBe(2);
    expect(sep.otherSlots).toBe(3);
    expect(sep.requiredMin).toBe(7);

    const inc = calculateRoleCounts(10, 5, 'included', 1);
    expect(inc.packingSlots).toBe(4);
    expect(inc.subsidiarySlots).toBe(1);
    expect(inc.otherSlots).toBe(5);
    expect(inc.requiredMin).toBe(5);
  });

  it('rejects insufficient attending workers clearly', () => {
    const fiveWorkers = makeWorkers(5);
    const res = validateDrawReadiness(fiveWorkers, {
      packingCount: 5,
      subsidiaryMode: 'separate',
    });
    expect(res.valid).toBe(false);
    expect(res.shortage).toBe(1);
    expect(res.reason).toContain('1명 부족');

    const oneWorker = makeWorkers(1);
    const tooFew = validateDrawReadiness(oneWorker, {
      packingCount: 1,
      subsidiaryMode: 'included',
    });
    expect(tooFew.valid).toBe(false);
    expect(tooFew.reason).toContain('최소 2명');
  });

  it('validates and disambiguates duplicate names safely', () => {
    const workers = makeWorkers(2);
    const dupCheck = validateWorkerName('  가상작업자1 ', workers);
    expect(dupCheck.valid).toBe(false);
    expect(dupCheck.error).toContain('이미 등록된 이름');

    const editSelf = validateWorkerName('가상작업자1', workers, 'w_1');
    expect(editSelf.valid).toBe(true);

    const externalDup = [
      { id: '1', name: '홍길동', createdAt: '', updatedAt: '' },
      { id: '2', name: '홍길동', createdAt: '', updatedAt: '' },
    ];
    const disambiguated = disambiguateWorkers(externalDup);
    expect(disambiguated.map((w) => w.displayName)).toEqual(['홍길동 (1)', '홍길동 (2)']);
  });

  it('exports UTF-8 BOM CSV with formula-injection protection', () => {
    const csv = generateHistoryCsv([
      {
        id: 'draw_1',
        dateKey: '2026-12-01',
        timestamp: '2026-12-01T08:15:00.000Z',
        round: 1,
        settingsSnapshot: {
          packingCount: 5,
          subsidiaryMode: 'separate',
          animationMode: 'simultaneous',
          totalAttending: 10,
          packingAssigned: 5,
          subsidiaryAssigned: 1,
          otherAssigned: 4,
        },
        assignments: [
          {
            workerId: 'w_1',
            displayName: '=CMD()',
            color: '#00F5D4',
            startCol: 0,
            endCol: 2,
            role: 'packing',
            roleLabel: '패킹',
          },
        ],
        ladderMeta: { rows: 14, rungCount: 22 },
      },
    ]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=CMD()");
    expect(csv).toContain('1회차');
    expect(csv).toContain('패킹');
  });
});
