import { expect, test } from '@playwright/test';
import fs from 'node:fs';

test.describe('운명의 사다리 E2E (PC & Mobile)', () => {
  test('PC 1280x800: CRUD, 출석/인원부족 검증, 잠금, 동시/순차 애니메이션, 재추첨 이력보존, CSV 다운로드, 콘솔 0에러', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err));
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // 1. Privacy & localStorage notice
    await expect(page.getByTestId('privacy-notice')).toContainText('localStorage');
    await expect(page.getByTestId('privacy-notice')).toContainText('동기화는 지원되지 않습니다');

    // 2. Worker Master CRUD + duplicate check + persistence across reload
    await page.getByTestId('open-worker-manager-btn').click();
    await expect(page.getByTestId('worker-manager-modal')).toBeVisible();

    // Duplicate name rejected
    await page.getByTestId('new-worker-input').fill('김도윤');
    await page.getByTestId('add-worker-btn').click();
    await expect(page.getByTestId('worker-add-error')).toContainText('이미 등록된 이름');

    // Add new virtual worker
    await page.getByTestId('new-worker-input').fill('강태오');
    await page.getByTestId('add-worker-btn').click();
    await expect(page.getByTestId('worker-row-강태오')).toBeVisible();

    // Edit newly added worker
    await page.getByTestId('edit-worker-강태오').click();
    await page.getByTestId('edit-worker-input').fill('강태오2');
    await page.getByTestId('save-worker-edit-btn').click();
    await expect(page.getByTestId('worker-row-강태오2')).toBeVisible();

    // Close modal and reload to verify localStorage persistence
    await page.getByTestId('worker-modal-close').click();
    await page.reload();
    await expect(page.getByTestId('attendance-toggle-강태오2')).toBeVisible();

    // Delete the added worker so we're back to 10 workers
    await page.getByTestId('open-worker-manager-btn').click();
    await page.getByTestId('delete-worker-강태오2').click();
    await page.getByTestId('worker-modal-close').click();

    // 3. Packing & subsidiary count selectors + subsidiary mode & shortage validation
    await expect(page.getByTestId('packing-select')).toHaveValue('5');
    await expect(page.getByTestId('subsidiary-select')).toHaveValue('1');

    await page.getByTestId('packing-preset-4').click();
    await page.getByTestId('subsidiary-select').selectOption('2');
    await expect(page.getByTestId('preview-packing-count')).toHaveText('4명');
    await expect(page.getByTestId('preview-subsidiary-count')).toHaveText('2명');
    await expect(page.getByTestId('preview-other-count')).toHaveText('4명');

    await page.getByTestId('subsidiary-preset-1').click();
    await page.getByTestId('subsidiary-mode-included').click();
    await expect(page.getByTestId('preview-packing-count')).toHaveText('3명');
    await expect(page.getByTestId('preview-subsidiary-count')).toHaveText('1명');
    await expect(page.getByTestId('preview-other-count')).toHaveText('6명');

    await page.getByTestId('subsidiary-mode-separate').click();
    await page.getByTestId('packing-select').selectOption('5');

    // Mark 5 workers absent -> 5 attending < 6 required -> shortage error
    for (const name of ['김도윤', '이서연', '박민준', '최지우', '정우진']) {
      await page.getByTestId(`attendance-toggle-${name}`).click();
    }
    await expect(page.getByTestId('shortage-alert')).toContainText('1명 부족');
    await expect(page.getByTestId('start-draw-btn')).toBeDisabled();

    // Restore all attending
    await page.getByTestId('attend-all-btn').click();
    await expect(page.getByTestId('shortage-alert')).toHaveCount(0);
    await expect(page.getByTestId('start-draw-btn')).toBeEnabled();

    // 4. Mute toggle & default 20s duration preset check
    await page.getByTestId('mute-toggle-btn').click();
    await expect(page.getByTestId('mute-toggle-btn')).toContainText('음소거 켜짐');
    await expect(page.getByTestId('duration-preset-20')).toHaveAttribute('aria-pressed', 'true');

    // Switch to 4s for natural end-to-end animation completion, then test 20s countdown in round 2
    await page.getByTestId('duration-preset-4').click();

    // 5. Simultaneous Draw + Lock verification + Rung integrity
    await page.getByTestId('anim-mode-simultaneous').click();
    await page.getByTestId('start-draw-btn').click();

    // Settings locked while drawing
    await expect(page.getByTestId('draw-lock-banner')).toBeVisible();
    await expect(page.getByTestId('open-worker-manager-btn')).toBeDisabled();
    await expect(page.getByTestId('packing-preset-4')).toBeDisabled();

    // Verify no same-height crossing rungs in rendered SVG
    const rungs = await page.getByTestId('ladder-rung').evaluateAll((els) =>
      els.map((el) => ({
        row: Number(el.getAttribute('data-row')),
        leftCol: Number(el.getAttribute('data-left-col')),
      })),
    );
    expect(rungs.length).toBeGreaterThan(0);
    const byRow = new Map<number, number[]>();
    for (const rg of rungs) {
      const arr = byRow.get(rg.row) ?? [];
      arr.push(rg.leftCol);
      byRow.set(rg.row, arr);
    }
    for (const cols of byRow.values()) {
      const sorted = [...cols].sort((a, b) => a - b);
      for (let i = 1; i < sorted.length; i++) {
        expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThan(1);
      }
    }

    // Wait for simultaneous draw to finish & reveal results
    await expect(page.getByTestId('result-summary')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('result-count-packing')).toHaveText('5명');
    await expect(page.getByTestId('result-count-subsidiary')).toHaveText('1명');
    await expect(page.getByTestId('result-count-other')).toHaveText('4명');
    await expect(page.getByTestId('history-record-1')).toBeVisible();

    // 6. Redraw confirmation modal (cancel keeps 1 round; confirm preserves 1st & adds 2nd in sequential 20s mode)
    await page.getByTestId('duration-preset-20').click();
    await page.getByTestId('anim-mode-sequential').click();
    await page.getByTestId('start-draw-btn').click();
    await expect(page.getByTestId('confirm-dialog')).toBeVisible();
    await page.getByTestId('confirm-cancel-btn').click();
    await expect(page.getByTestId('confirm-dialog')).toHaveCount(0);

    await page.getByTestId('result-redraw-btn').click();
    await expect(page.getByTestId('confirm-dialog')).toBeVisible();
    await page.getByTestId('confirm-accept-btn').click();

    // Verify 20s countdown timer & lock in sequential mode, then skip to verify completion
    await expect(page.getByTestId('draw-lock-banner')).toBeVisible();
    await expect(page.getByTestId('countdown-badge')).toContainText('남은 시간');
    await page.getByTestId('skip-animation-btn').click();
    await expect(page.getByTestId('result-summary')).toBeVisible({ timeout: 5_000 });
    await expect(page.getByTestId('history-record-1')).toBeVisible();
    await expect(page.getByTestId('history-record-2')).toBeVisible();

    // 7. CSV Export check
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('export-all-csv-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('destiny-ladder-history-all');
    const path = await download.path();
    expect(path).toBeTruthy();
    const csvContent = fs.readFileSync(path!, 'utf8');
    expect(csvContent.charCodeAt(0)).toBe(0xfeff);
    expect(csvContent).toContain('2회차');
    expect(csvContent).toContain('1회차');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Mobile 390x844: 반응형 레이아웃 및 사다리 가로 스크롤 확인', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // Verify mobile scroll container overflows horizontally for 10 lanes
    const scrollInfo = await page.getByTestId('ladder-scroll-container').evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(scrollInfo.scrollWidth).toBeGreaterThan(scrollInfo.clientWidth);

    // Run a quick draw on mobile
    await page.getByTestId('start-draw-btn').click();
    await page.getByTestId('skip-animation-btn').click();
    await expect(page.getByTestId('result-summary')).toBeVisible({ timeout: 5_000 });

    // No horizontal overflow at document level
    const docOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
    expect(docOverflow).toBe(true);
    expect(consoleErrors).toEqual([]);
  });
});
