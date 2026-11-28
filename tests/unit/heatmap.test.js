// ヒートマップのレイアウト（年ごと＝1月〜12月、週ごとの列・日曜始まり）と年の切り替え
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHeatmap, dayOfWeek, heatmapYears, stepYear } from '../../src/lib/heatmap.js';
import { STATUS } from '../../src/lib/records.js';

test('dayOfWeek: 0=日曜（タイムゾーン非依存）', () => {
  assert.equal(dayOfWeek('2024-03-10'), 0); // 日曜
  assert.equal(dayOfWeek('2024-03-16'), 6);
  assert.equal(dayOfWeek('2000-01-01'), 6);
});

test('年を省くと今年: 1月1日〜今日を週ごとの列に並べる（未来は含めない）', () => {
  const { weeks, start, end, year } = buildHeatmap({}, '2024-03-10');
  assert.equal(year, 2024);
  assert.equal(start, '2024-01-01');
  assert.equal(end, '2024-03-10');
  for (const w of weeks) assert.equal(w.length, 7);
  const cells = weeks.flat().filter(Boolean);
  assert.equal(cells.length, 31 + 29 + 10);
  assert.equal(cells[0].date, start);
  assert.equal(cells.at(-1).date, end);
  // 各列は日曜始まり
  for (const w of weeks) w.forEach((c, i) => c && assert.equal(dayOfWeek(c.date), i));
});

test('範囲外（前の年・未来）は null で埋める', () => {
  const { weeks } = buildHeatmap({}, '2024-03-13'); // 水曜
  const last = weeks.at(-1);
  assert.equal(last[3].date, '2024-03-13');
  assert.deepEqual(last.slice(4), [null, null, null]);
  const first = weeks[0]; // 2024-01-01 は月曜
  assert.equal(first[0], null);
  assert.equal(first[1].date, '2024-01-01');
});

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

test('うるう年は366日', () => {
  assert.equal(buildHeatmap({}, '2025-03-10', 2024).weeks.flat().filter(Boolean).length, 366);
});

test('各セルに状態を持つ（ちょっと出た はそのまま、旧データの「出てない」は未記録、範囲外は含めない）', () => {
  const records = { '2024-03-09': STATUS.DONE, '2024-03-07': STATUS.LITTLE, '2024-03-08': STATUS.NOT_YET, '2023-12-31': STATUS.DONE };
  const { weeks } = buildHeatmap(records, '2024-03-10');
  const byDate = Object.fromEntries(weeks.flat().filter(Boolean).map((c) => [c.date, c.status]));
  assert.equal(byDate['2024-03-09'], STATUS.DONE);
  assert.equal(byDate['2024-03-07'], STATUS.LITTLE);
  assert.equal(byDate['2024-03-08'], STATUS.NONE, '旧データの「出てない」は未記録として扱う');
  assert.equal(byDate['2024-03-06'], STATUS.NONE);
  assert.equal(byDate['2023-12-31'], undefined, '前の年は含めない');
});

test('月ラベル: その月の1日を含む列に付け、1月の列から始まる', () => {
  const { monthLabels, weeks } = buildHeatmap({}, '2024-03-10', 2023);
  assert.equal(monthLabels.length, weeks.length);
  assert.equal(monthLabels[0], '1月');
  assert.equal(monthLabels.filter(Boolean).length, 12);
  assert.ok(weeks[monthLabels.indexOf('12月')].some((c) => c?.date === '2023-12-01'));
});

test('その年の「出た」「ちょっと出た」の日数を数える', () => {
  const records = { '2023-01-01': STATUS.DONE, '2023-12-31': STATUS.LITTLE, '2023-05-05': STATUS.NOT_YET, '2024-01-01': STATUS.DONE };
  const y2023 = buildHeatmap(records, '2024-03-10', 2023);
  assert.deepEqual([y2023.doneCount, y2023.littleCount], [1, 1]);
  const y2024 = buildHeatmap(records, '2024-03-10');
  assert.deepEqual([y2024.doneCount, y2024.littleCount], [1, 0]);
});

test('選べる年: いちばん古い記録の年〜今年', () => {
  const records = { '2022-07-01': STATUS.DONE, '2024-01-05': STATUS.LITTLE };
  assert.deepEqual(heatmapYears(records, '2024-03-10'), [2022, 2023, 2024]);
  // 旧データの「出てない」だけの年は数えない
  assert.deepEqual(heatmapYears({ '2020-01-01': STATUS.NOT_YET, '2024-01-05': STATUS.DONE }, '2024-03-10'), [2024]);
  // 記録がなければ今年だけ
  assert.deepEqual(heatmapYears({}, '2024-03-10'), [2024]);
  // 未来の日付の記録があっても今年より先は出さない
  assert.deepEqual(heatmapYears({ '2030-01-01': STATUS.DONE }, '2024-03-10'), [2024]);
});

test('前後の年へ移動する（端では移動しない）', () => {
  const years = [2022, 2023, 2024];
  assert.equal(stepYear(years, 2024, -1), 2023);
  assert.equal(stepYear(years, 2023, 1), 2024);
  assert.equal(stepYear(years, 2022, -1), null);
  assert.equal(stepYear(years, 2024, 1), null);
  // 今の年が選べなくなっていたら（記録を消したなど）今年に戻る
  assert.equal(stepYear(years, 2019, 1), 2024);
});
