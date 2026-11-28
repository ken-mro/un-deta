// これまでの記録（ヒートマップ）: 最初は直近1年。‹ › で過去の年（1月〜12月）に切り替える
import { test, expect } from '@playwright/test';
import { seed, fixToday, showHistory } from './helpers.js';

test.beforeEach(async ({ page }) => fixToday(page)); // 今日 = 2024-03-10

const history = (page) => page.getByRole('region', { name: 'これまでの記録' });
const period = (page) => page.getByTestId('heatmap-period');
const summary = (page) => page.getByTestId('heatmap-summary');
const prev = (page) => page.locator('[data-heatmap-nav="prev"]');
const next = (page) => page.locator('[data-heatmap-nav="next"]');
const cells = (page) => history(page).locator('[data-date]');
const cell = (page, date) => page.locator(`[data-date="${date}"]`);

async function open(page, records) {
  await seed(page, { records });
  await page.goto('/');
  await showHistory(page);
}

test('最初は直近1年で、新しい方へは進めない', async ({ page }) => {
  await open(page, { '2024-03-09': 1, '2024-03-01': 3 });
  await expect(period(page)).toHaveText('直近1年');
  await expect(summary(page)).toHaveText('出た 1日（ちょっと 1日）');
  await expect(next(page)).toBeDisabled();
  await expect(prev(page)).toBeEnabled();
  await expect(prev(page)).toHaveAccessibleName('2024年を表示');
  await expect(cells(page)).toHaveCount(365);
});

test('‹ で今年、去年…といちばん古い記録の年までさかのぼり、› で戻る', async ({ page }) => {
  await open(page, { '2023-06-01': 1, '2022-12-31': 3, '2024-01-02': 1 });

  await prev(page).click();
  await expect(period(page)).toHaveText('2024年');
  await expect(cells(page)).toHaveCount(31 + 29 + 10); // 1月1日〜今日（未来は出さない）
  await expect(summary(page)).toHaveText('出た 1日');
  await expect(next(page)).toHaveAccessibleName('直近1年を表示');

  await prev(page).click();
  await expect(period(page)).toHaveText('2023年');
  await expect(cells(page)).toHaveCount(365);
  await expect(cells(page).first()).toHaveAttribute('data-date', '2023-01-01');
  await expect(cells(page).last()).toHaveAttribute('data-date', '2023-12-31');
  await expect(cell(page, '2023-06-01')).toHaveAttribute('data-status', '1');
  await expect(history(page).getByRole('img')).toHaveAccessibleName('2023年に「出た」日: 1日');

  await prev(page).click();
  await expect(period(page)).toHaveText('2022年');
  await expect(cell(page, '2022-12-31')).toHaveAttribute('data-status', '3');
  await expect(summary(page)).toHaveText('出た 0日（ちょっと 1日）');
  await expect(prev(page)).toBeDisabled();

  for (const label of ['2023年', '2024年', '直近1年']) {
    await next(page).click();
    await expect(period(page)).toHaveText(label);
  }
  await expect(next(page)).toBeDisabled();
});

test('記録がまだない年へは戻れない（記録がなければ今年まで）', async ({ page }) => {
  await open(page, {});
  await prev(page).click();
  await expect(period(page)).toHaveText('2024年');
  await expect(prev(page)).toBeDisabled();
});

test('切り替えた年はホームで記録しても保たれ、切り替えは読み上げで伝わる', async ({ page }) => {
  await open(page, { '2023-06-01': 1 });
  await expect(page.locator('.heatmap-nav [aria-live="polite"]')).toContainText('直近1年');
  await prev(page).click();
  await prev(page).click();
  await expect(period(page)).toHaveText('2023年');
  await page.getByRole('button', { name: '出た', exact: true }).click();
  await expect(period(page)).toHaveText('2023年');
  await next(page).click();
  await expect(cell(page, '2024-03-10')).toHaveAttribute('data-status', '1');
});

test('切り替えボタンはタップしやすい大きさ', async ({ page }) => {
  await open(page, { '2023-06-01': 1 });
  for (const b of [prev(page), next(page)]) {
    const box = await b.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
});
