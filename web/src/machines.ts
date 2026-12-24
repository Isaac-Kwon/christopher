// 세 기계의 속도 비교와 거짓 정지 통계.
import csv from '../../report/data/stop_statistics.csv?raw';
import { $, el, svg } from './dom';
import { run } from './engine';
import { MENUS, number, ORDER, POSITIONS } from './example';

/** 위치/초. 보고서 표 tab:hw-three와 같은 값(실물 셋은 설계값, 아직 실측이 아니다). */
const RACERS = [
  { id: 'gear', rate: 22.5 },
  { id: 'relay', rate: 15.9 },
  { id: 'british', rate: 28.2 },
  { id: 'fpga', rate: 3_300_000 },
] as const;

export function race(): void {
  const button = $<HTMLButtonElement>('#race-start');
  const rows = RACERS.map((r) => ({ ...r, row: $(`#race-${r.id}`) }));
  const browser = $('#race-browser');
  const put = (row: Element, done: number) => {
    $('.race-fill', row).style.width = `${(done / POSITIONS) * 100}%`;
    $('.race-count', row).textContent = done >= POSITIONS ? '끝' : number(done);
  };
  let frame = 0;
  let going = false;
  const stop = () => {
    going = false;
    cancelAnimationFrame(frame);
    button.textContent = '다시 출발';
  };
  button.addEventListener('click', () => {
    if (going) return stop();
    going = true;
    button.textContent = '멈춤';
    const before = performance.now();
    run(MENUS[1].spec, ORDER);
    $('.race-time', browser).textContent = `${Math.max(1, Math.round(performance.now() - before))} ms`;
    put(browser, POSITIONS);
    const t0 = performance.now();
    const tick = (t: number) => {
      const s = Math.max(0, t - t0) / 1000;
      for (const r of rows) put(r.row, Math.min(POSITIONS, Math.floor(s * r.rate)));
      $('#race-clock').textContent = `${s.toFixed(1)}초`;
      if (going) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });
}

/** 글자 12개 메뉴에서 대각선 보드의 효과. 값의 폭이 커서 로그 눈금의 점 그림으로 그린다. */
export function statistics(): void {
  const lines = csv.split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
  const head = lines[0].split(',');
  const data = lines.slice(1).map((l) => Object.fromEntries(l.split(',').map((v, i) => [head[i], Number(v)])))
    .filter((d) => d.letters === 12);
  const [W, H, left, right, top] = [640, 232, 74, 40, 34];
  const x = (v: number) => left + ((Math.log10(v) + 2) / 7) * (W - left - right);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '루프 수에 따른 로터 순서당 거짓 정지 수. 같은 값이 아래 표에 있습니다.' });
  for (let p = -2; p <= 4; p += 2) {
    root.append(svg('line', { x1: x(10 ** p), x2: x(10 ** p), y1: top - 8, y2: H - 26, class: 'grid' }));
    root.append(svg('text', { x: x(10 ** p), y: H - 8, class: 'axis mid' }, number(10 ** p)));
  }
  const tip = $('#stats-tip');
  const show = (v: number) => (v >= 100 ? number(Math.round(v)) : String(Number(v.toFixed(2))));
  data.forEach((d, i) => {
    const y = top + 18 + i * 44;
    root.append(svg('text', { x: 0, y: y + 5, class: 'axis' }, `루프 ${d.loops}개`));
    root.append(svg('line', { x1: x(d.stops_db), x2: x(d.stops_nodb), y1: y, y2: y, class: 'span' }));
    for (const [name, v, cls] of [['대각선 보드 있음', d.stops_db, 'with'], ['대각선 보드 없음', d.stops_nodb, 'without']] as const) {
      const g = svg('g', { class: `dot ${cls}`, tabindex: 0 },
        svg('circle', { cx: x(v), cy: y, r: 20, class: 'hit' }),
        svg('circle', { cx: x(v), cy: y, r: 7 }),
        svg('text', { x: x(v), y: y - 13, class: 'value' }, show(v)));
      const say = () => (tip.textContent = `루프 ${d.loops}개, ${name}: 로터 순서당 거짓 정지 평균 ${show(v)}번`);
      g.addEventListener('pointerenter', say);
      g.addEventListener('focus', say);
      root.append(g);
    }
  });
  $('#stats-chart').append(root);
  $('#stats-table').append(...data.map((d) =>
    el('tr', {}, el('th', { scope: 'row', textContent: `${d.loops}개` }), el('td', { textContent: show(d.stops_db) }), el('td', { textContent: show(d.stops_nodb) }))));
}
