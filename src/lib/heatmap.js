// ヒートマップのレイアウト（純粋関数）。週ごとの列（日曜始まり）に、1年分（1月〜12月）を並べる。
import { addDays, diffDays, isValidDateKey } from './date.js';
import { STATUS, getStatus, isRecorded } from './records.js';

/** 0=日曜 … 6=土曜（1970-01-01 は木曜） */
export const dayOfWeek = (key) => (((diffDays('1970-01-01', key) + 4) % 7) + 7) % 7;

const yearOf = (key) => Number(key.slice(0, 4));

/**
 * @param {object} records 記録
 * @param {string} todayKey 今日
 * @param {number | null} [year] 西暦の年（省く・null なら今年）。今年は今日まで（未来は含めない）
 * @returns {{ year: number, weeks: Array<Array<{date: string, status: number} | null>>, monthLabels: Array<string|null>,
 *   start: string, end: string, doneCount: number, littleCount: number }}
 */
export function buildHeatmap(records, todayKey, year) {
  if (!isValidDateKey(todayKey)) throw new RangeError(`不正な日付キーです: ${String(todayKey)}`);
  year ??= yearOf(todayKey);
  const start = `${year}-01-01`;
  const end = `${year}-12-31` < todayKey ? `${year}-12-31` : todayKey;
  const gridStart = addDays(start, -dayOfWeek(start));
  const weeks = [];
  const monthLabels = [];
  let doneCount = 0;
  let littleCount = 0;
  for (let w = 0; ; w++) {
    const col = [];
    let label = null;
    for (let d = 0; d < 7; d++) {
      const date = addDays(gridStart, w * 7 + d);
      if (date < start || date > end) {
        col.push(null);
        continue;
      }
      const raw = getStatus(records, date);
      // 旧データの「出てない」は未記録として扱う
      const status = isRecorded(raw) ? raw : STATUS.NONE;
      if (status === STATUS.DONE) doneCount++;
      if (status === STATUS.LITTLE) littleCount++;
      col.push({ date, status });
      if (date.endsWith('-01')) label = `${Number(date.slice(5, 7))}月`;
    }
    weeks.push(col);
    monthLabels.push(label);
    if (addDays(gridStart, w * 7 + 6) >= end) break;
  }
  return { year, weeks, monthLabels, start, end, doneCount, littleCount };
}

/** 選べる年（古い順）: いちばん古い記録の年〜今年 */
export function heatmapYears(records, todayKey) {
  const thisYear = yearOf(todayKey);
  let first = thisYear;
  for (const [date, status] of Object.entries(records)) {
    if (isRecorded(status) && yearOf(date) < first) first = yearOf(date);
  }
  return Array.from({ length: thisYear - first + 1 }, (_, i) => first + i);
}

/** 前後の年。端なら null。今の年が選べなくなっていたら（記録を消したなど）今年 */
export function stepYear(years, current, delta) {
  const i = years.indexOf(current);
  if (i === -1) return years.at(-1);
  return years[i + delta] ?? null;
}
