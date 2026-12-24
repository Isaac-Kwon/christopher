// 첫 화면: 실제 봄베의 속도로 돌다가 정답 위치에서 멈춘다.
import { $, reducedMotion } from './dom';
import { state } from './engine';
import { FULL, indexOf, letters, MENUS, number, ORDER, positionAt, TRUE_POSITION } from './example';
import { Grid } from './grid';

export function hero(): void {
  const { spec } = MENUS[1];
  const test = 4;
  const target = indexOf(TRUE_POSITION);
  const lead = 110; // 약 4초
  const grid = new Grid($('#hero-grid'));
  const readout = $('#hero-position');
  const note = $('#hero-note');
  const again = $<HTMLButtonElement>('#hero-again');

  const show = (i: number) => {
    const position = positionAt(i);
    const live = state(spec, ORDER, position, 0);
    const stopped = live[test] !== FULL;
    grid.show({ live, test, markDark: stopped });
    readout.textContent = letters(position);
    note.textContent = stopped
      ? '정지. E 줄에서 v 하나만 꺼져 있습니다. E의 짝은 V입니다.'
      : `${number(i + 1)}번째 위치. E 줄의 26선이 모두 켜져 있으면 지나갑니다.`;
    return stopped;
  };

  let frame = 0;
  const start = () => {
    cancelAnimationFrame(frame);
    again.disabled = true;
    const t0 = performance.now();
    let last = -1;
    const tick = (t: number) => {
      const i = Math.min(target, target - lead + Math.floor(((t - t0) / 1000) * 28.2));
      if (i !== last && show((last = i))) {
        again.disabled = false;
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };
  again.addEventListener('click', start);
  if (reducedMotion()) show(target);
  else start();
}
