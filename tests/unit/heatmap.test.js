// ヒートマップのレイアウト（直近1年／年ごと、週ごとの列・日曜始まり）と期間の切り替え
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHeatmap, dayOfWeek, HEATMAP_DAYS, RECENT, heatmapPeriods, stepPeriod, periodLabel } from '../../src/lib/heatmap.js';
import { STATUS } from '../../src/lib/records.js';

test('dayOfWeek: 0=日曜（タイムゾーン非依存）', () => {
  assert.equal(dayOfWeek('2024-03-10'), 0); // 日曜
  assert.equal(dayOfWeek('2024-03-16'), 6);
  assert.equal(dayOfWeek('2000-01-01'), 6);
});

test('直近1年（今日を含む365日）を週ごとの列に並べる', () => {
  const { weeks, start, end } = buildHeatmap({}, '2024-03-10');
  assert.equal(HEATMAP_DAYS, 365);
  assert.equal(end, '2024-03-10');
  assert.equal(start, '2023-03-12');
  for (const w of weeks) assert.equal(w.length, 7);
  const cells = weeks.flat().filter(Boolean);
  assert.equal(cells.length, 365);
  assert.equal(cells[0].date, start);
  assert.equal(cells.at(-1).date, end);
  // 各列は日曜始まり
  for (const w of weeks) w.forEach((c, i) => c && assert.equal(dayOfWeek(c.date), i));
});

test('範囲外（1年より前・未来）は null で埋める', () => {
  const { weeks } = buildHeatmap({}, '2024-03-13'); // 水曜
  const last = weeks.at(-1);
  assert.equal(last[3].date, '2024-03-13');
  assert.deepEqual(last.slice(4), [null, null, null]);
  const first = weeks[0];
  const firstIdx = first.findIndex(Boolean);
  assert.equal(first[firstIdx].date, '2023-03-15');
  assert.ok(first.slice(0, firstIdx).every((c) => c === null));
});

test('各セルに状態を持つ', () => {
  const { weeks } = buildHeatmap({ '2024-03-09': STATUS.DONE, '2024-03-08': STATUS.NOT_YET, '2022-01-01': STATUS.DONE }, '2024-03-10');
  const byDate = Object.fromEntries(weeks.flat().filter(Boolean).map((c) => [c.date, c.status]));
  assert.equal(byDate['2024-03-09'], STATUS.DONE);
  assert.equal(byDate['2024-03-08'], STATUS.NONE, '旧データの「出てない」は未記録として扱う');
  assert.equal(byDate['2024-03-07'], STATUS.NONE);
  assert.equal(byDate['2022-01-01'], undefined, '範囲外は含めない');
});

test('月ラベル: その月の1日を含む列に付ける', () => {
  const { monthLabels, weeks } = buildHeatmap({}, '2024-03-10');
  const labels = monthLabels.filter(Boolean);
  assert.equal(monthLabels.length, weeks.length);
  assert.ok(labels.includes('4月') && labels.includes('1月') && labels.includes('3月'));
  const idx = monthLabels.indexOf('1月');
  assert.ok(weeks[idx].some((c) => c?.date === '2024-01-01'));
});

test('うるう年の年跨ぎでも 365日', () => {
  const { weeks } = buildHeatmap({}, '2024-12-31');
  assert.equal(weeks.flat().filter(Boolean).length, 365);
});

test('ちょっと出た はそのまま、旧データの「出てない」は未記録として扱う', () => {
  const { weeks } = buildHeatmap({ '2024-03-09': STATUS.LITTLE, '2024-03-08': STATUS.NOT_YET }, '2024-03-10');
  const byDate = Object.fromEntries(weeks.flat().filter(Boolean).map((c) => [c.date, c.status]));
  assert.equal(byDate['2024-03-09'], STATUS.LITTLE);
  assert.equal(byDate['2024-03-08'], STATUS.NONE);
});

// ---- 年ごとの表示（1月〜12月）と切り替え ----

test('年を指定すると、その年の1月1日〜12月31日を並べる', () => {
  const { weeks, start, end } = buildHeatmap({ '2023-06-01': STATUS.DONE }, '2024-03-10', 2023);
  assert.equal(start, '2023-01-01');
  assert.equal(end, '2023-12-31');
  const cells = weeks.flat().filter(Boolean);
  assert.equal(cells.length, 365);
  assert.equal(cells[0].date, '2023-01-01');
  assert.equal(cells.at(-1).date, '2023-12-31');
  for (const w of weeks) w.forEach((c, i) => c && assert.equal(dayOfWeek(c.date), i));
});

test('うるう年は366日、今年は今日まで（未来は含めない）', () => {
  assert.equal(buildHeatmap({}, '2025-03-10', 2024).weeks.flat().filter(Boolean).length, 366);
  const { end, weeks } = buildHeatmap({}, '2024-03-10', 2024);
  assert.equal(end, '2024-03-10');
  assert.equal(weeks.flat().filter(Boolean).length, 31 + 29 + 10);
});

test('年の表示では1月の列から月ラベルが付く', () => {
  const { monthLabels, weeks } = buildHeatmap({}, '2024-03-10', 2023);
  assert.equal(monthLabels[0], '1月');
  assert.equal(monthLabels.filter(Boolean).length, 12);
  assert.ok(weeks[monthLabels.indexOf('12月')].some((c) => c?.date === '2023-12-01'));
});

test('期間内の「出た」「ちょっと出た」の日数を数える', () => {
  const records = { '2023-01-01': STATUS.DONE, '2023-12-31': STATUS.LITTLE, '2023-05-05': STATUS.NOT_YET, '2024-01-01': STATUS.DONE };
  assert.deepEqual(
    (({ doneCount, littleCount }) => ({ doneCount, littleCount }))(buildHeatmap(records, '2024-03-10', 2023)),
    { doneCount: 1, littleCount: 1 },
  );
  const recent = buildHeatmap(records, '2024-03-10');
  assert.equal(recent.doneCount, 1); // 2024-01-01 だけ（2023-01-01 は直近1年の外）
  assert.equal(recent.littleCount, 1);
});

test('選べる期間: いちばん古い記録の年〜今年、最後に直近1年', () => {
  const records = { '2022-07-01': STATUS.DONE, '2024-01-05': STATUS.LITTLE };
  assert.deepEqual(heatmapPeriods(records, '2024-03-10'), [2022, 2023, 2024, RECENT]);
  // 旧データの「出てない」だけの年は数えない
  assert.deepEqual(heatmapPeriods({ '2020-01-01': STATUS.NOT_YET, '2024-01-05': STATUS.DONE }, '2024-03-10'), [2024, RECENT]);
  // 記録がなければ今年と直近1年だけ
  assert.deepEqual(heatmapPeriods({}, '2024-03-10'), [2024, RECENT]);
  // 未来の日付の記録があっても今年より先は出さない
  assert.deepEqual(heatmapPeriods({ '2030-01-01': STATUS.DONE }, '2024-03-10'), [2024, RECENT]);
});

test('前後の期間へ移動する（端では移動しない）', () => {
  const periods = [2022, 2023, 2024, RECENT];
  assert.equal(stepPeriod(periods, RECENT, -1), 2024);
  assert.equal(stepPeriod(periods, 2024, -1), 2023);
  assert.equal(stepPeriod(periods, 2023, 1), 2024);
  assert.equal(stepPeriod(periods, 2024, 1), RECENT);
  assert.equal(stepPeriod(periods, 2022, -1), null);
  assert.equal(stepPeriod(periods, RECENT, 1), null);
  // 今の期間が選べなくなっていたら（記録を消したなど）直近1年に戻る
  assert.equal(stepPeriod(periods, 2019, 1), RECENT);
});

test('期間の名前', () => {
  assert.equal(periodLabel(RECENT), '直近1年');
  assert.equal(periodLabel(2023), '2023年');
});
