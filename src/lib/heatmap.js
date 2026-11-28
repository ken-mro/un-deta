// ヒートマップのレイアウト（純粋関数）。週ごとの列（日曜始まり）に、直近1年または指定した年（1月〜12月）を並べる。
import { addDays, diffDays, isValidDateKey } from './date.js';
import { STATUS, getStatus, isRecorded } from './records.js';

export const HEATMAP_DAYS = 365;

/** 期間「直近1年」（年の表示は西暦の数値で表す） */
export const RECENT = 'recent';

/** 0=日曜 … 6=土曜（1970-01-01 は木曜） */
export const dayOfWeek = (key) => (((diffDays('1970-01-01', key) + 4) % 7) + 7) % 7;

const yearOf = (key) => Number(key.slice(0, 4));

/** 期間の最初と最後の日（今年は今日まで。未来は含めない） */
function periodRange(todayKey, period) {
  if (period === RECENT) return { start: addDays(todayKey, -(HEATMAP_DAYS - 1)), end: todayKey };
  const yearEnd = `${period}-12-31`;
  return { start: `${period}-01-01`, end: yearEnd < todayKey ? yearEnd : todayKey };
}

/**
 * @param {object} records 記録
 * @param {string} todayKey 今日
 * @param {typeof RECENT | number} [period] 直近1年、または西暦の年
 * @returns {{ weeks: Array<Array<{date: string, status: number} | null>>, monthLabels: Array<string|null>,
 *   start: string, end: string, doneCount: number, littleCount: number }}
 */
export function buildHeatmap(records, todayKey, period = RECENT) {
  if (!isValidDateKey(todayKey)) throw new RangeError(`不正な日付キーです: ${String(todayKey)}`);
  const { start, end } = periodRange(todayKey, period);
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
  return { weeks, monthLabels, start, end, doneCount, littleCount };
}

/** 選べる期間（古い順）: いちばん古い記録の年〜今年、最後に直近1年 */
export function heatmapPeriods(records, todayKey) {
  const thisYear = yearOf(todayKey);
  let first = thisYear;
  for (const [date, status] of Object.entries(records)) {
    if (isRecorded(status) && yearOf(date) < first) first = yearOf(date);
  }
  const years = Array.from({ length: thisYear - first + 1 }, (_, i) => first + i);
  return [...years, RECENT];
}

/** 前後の期間。端なら null。今の期間が選べなくなっていたら直近1年 */
export function stepPeriod(periods, current, delta) {
  const i = periods.indexOf(current);
  if (i === -1) return RECENT;
  return periods[i + delta] ?? null;
}

export const periodLabel = (period) => (period === RECENT ? '直近1年' : `${period}年`);
