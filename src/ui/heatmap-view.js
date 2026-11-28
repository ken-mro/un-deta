// ヒートマップの描画。最初は直近1年、‹ › で過去の年（1月〜12月）に切り替える。
// 見るだけの表示で、押しても反応しない（修正は月のカレンダーから）。
import { parseDateKey } from '../lib/date.js';
import { RECENT, buildHeatmap, heatmapPeriods, periodLabel, stepPeriod } from '../lib/heatmap.js';
import { STATUS_LABEL } from '../lib/records.js';

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

export function formatDateJa(key) {
  const d = parseDateKey(key);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${WEEKDAYS[d.getDay()]}）`;
}

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
}

/** @param {HTMLElement} section 「これまでの記録」の節（期間の切り替えと、横にスクロールする描画先を含む） */
export function createHeatmapView(section) {
  const root = section.querySelector('.heatmap-scroll');
  const title = section.querySelector('[data-testid="heatmap-period"]');
  const summary = section.querySelector('[data-testid="heatmap-summary"]');
  const prev = section.querySelector('[data-heatmap-nav="prev"]');
  const next = section.querySelector('[data-heatmap-nav="next"]');
  let period = RECENT;
  let last = null; // 直近に描画した { records, todayKey }

  function go(delta) {
    const to = stepPeriod(heatmapPeriods(last.records, last.todayKey), period, delta);
    if (to === null) return;
    period = to;
    render(last.records, last.todayKey);
    scrollToLatest();
  }
  prev.addEventListener('click', () => go(-1));
  next.addEventListener('click', () => go(1));

  /** 直近1年と今年は最新の週（右端）、過去の年は1月（左端）が見える位置へ */
  function scrollToLatest() {
    const pastYear = period !== RECENT && last && `${period}-12-31` < last.todayKey;
    root.scrollLeft = pastYear ? 0 : root.scrollWidth;
  }

  function setNav(periods, button, delta) {
    const to = stepPeriod(periods, period, delta);
    button.disabled = to === null;
    button.setAttribute('aria-label', to === null ? (delta < 0 ? '前の年' : '次の年') : `${periodLabel(to)}を表示`);
  }

  function render(records, todayKey) {
    last = { records, todayKey };
    const periods = heatmapPeriods(records, todayKey);
    if (!periods.includes(period)) period = RECENT;
    const { weeks, monthLabels, doneCount, littleCount } = buildHeatmap(records, todayKey, period);
    const counts = `${doneCount}日${littleCount ? `（ちょっと ${littleCount}日）` : ''}`;
    const label = period === RECENT ? `直近1年で「出た」日: ${counts}` : `${period}年に「出た」日: ${counts}`;
    title.textContent = periodLabel(period);
    summary.textContent = `出た ${counts}`;
    setNav(periods, prev, -1);
    setNav(periods, next, 1);

    // マスを1つずつ読み上げず、まとめて伝える（role="img" の子は読み上げ対象外になる）
    const grid = el('div', { class: 'heatmap-grid', role: 'img', 'aria-label': label });
    grid.style.setProperty('--weeks', String(weeks.length));
    grid.append(el('span', { class: 'heatmap-corner' }));
    monthLabels.forEach((label) => grid.append(el('span', { class: 'heatmap-month' }, label ?? '')));
    WEEKDAYS.forEach((w, i) => {
      const wd = el('span', { class: 'heatmap-weekday' }, i % 2 === 1 ? w : '');
      wd.style.gridRow = String(i + 2);
      grid.append(wd);
    });
    weeks.forEach((week, wi) => {
      week.forEach((c, di) => {
        const node = c
          ? el('span', { class: 'heatmap-cell', 'data-date': c.date, 'data-status': String(c.status), title: `${formatDateJa(c.date)} ${STATUS_LABEL[c.status]}` })
          : el('span', { class: 'heatmap-empty' });
        if (c?.date === todayKey) node.classList.add('is-today');
        node.style.gridColumn = String(wi + 2);
        node.style.gridRow = String(di + 2);
        grid.append(node);
      });
    });
    root.replaceChildren(grid);
  }

  return { render, scrollToLatest };
}
