// 에니그마: 글자 하나가 지나는 길을 실제 배선 위에 그린다.
import { $, el, svg } from './dom';
import { encipher, type Enciphered } from './engine';
import { letter, letters, ORDER, PLUGBOARD } from './example';

const ROWS = ['QWERTZUIO', 'ASDFGHJK', 'PYXCVBNML'];
const PANELS = [
  { key: 'reflector', name: '반사판' },
  { key: 'left', name: '왼쪽 로터' },
  { key: 'middle', name: '가운데 로터' },
  { key: 'right', name: '오른쪽 로터' },
  { key: 'plugboard', name: '플러그보드' },
] as const;
const W = 130;
const GAP = 14;
const TOP = 34;
const PITCH = 15;
const LIMIT = 24;

export function enigma(): void {
  const start = [10, 3, 2];
  let typed = '';
  const diagram = $('#enigma-diagram');
  const keys = $('#enigma-keys');
  const windows = $('#enigma-windows');
  const plug = $<HTMLInputElement>('#enigma-plug');

  const y = (i: number) => TOP + (i + 0.5) * PITCH;
  const x = (panel: number) => 8 + panel * (W + GAP);

  const drawing = (e: Enciphered) => {
    const width = x(PANELS.length) + 26;
    const height = TOP + 26 * PITCH + 6;
    const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': '에니그마의 배선과 글자가 지나는 길' });
    const path = e.presses.at(-1)?.path;
    const bend = (i: number, j: number) => {
      const reach = 16 + (Math.abs(i - j) / 26) * (W - 26);
      return `M${x(0) + W} ${y(i)} C${x(0) + W - reach} ${y(i)} ${x(0) + W - reach} ${y(j)} ${x(0) + W} ${y(j)}`;
    };
    PANELS.forEach(({ key, name }, p) => {
      root.append(svg('rect', { x: x(p), y: TOP - 4, width: W, height: 26 * PITCH + 8, class: 'panel' }));
      root.append(svg('text', { x: x(p) + W / 2, y: 18, class: 'panel-name' }, name));
      e.wiring[key].forEach((to, from) => {
        if (key === 'reflector') {
          if (from < to) root.append(svg('path', { d: bend(from, to), class: 'wire' }));
        } else {
          root.append(svg('path', { d: `M${x(p) + W} ${y(from)} L${x(p)} ${y(to)}`, class: 'wire' }));
        }
      });
    });
    for (let i = 0; i < 26; i++) {
      root.append(svg('text', { x: x(PANELS.length) + 8, y: y(i) + 4, class: 'terminal' }, letter(i)));
    }
    if (path) {
      // path = 글자, 플러그보드 뒤, 오른쪽·가운데·왼쪽 로터 뒤, 반사판 뒤, 왼쪽·가운데·오른쪽 로터 뒤, 램프
      const go = [4, 3, 2, 1].map((p, i) => `L${x(p) + W} ${y(path[i])} L${x(p)} ${y(path[i + 1])}`).join(' ');
      const back = [1, 2, 3, 4].map((p, i) => `L${x(p)} ${y(path[i + 5])} L${x(p) + W} ${y(path[i + 6])}`).join(' ');
      const edge = x(PANELS.length) + 2;
      root.append(svg('path', { d: `M${edge} ${y(path[0])} ${go} L${x(0) + W} ${y(path[4])}`, class: 'path go' }));
      root.append(svg('path', { d: bend(path[4], path[5]), class: 'path go' }));
      root.append(svg('path', { d: `M${x(0) + W} ${y(path[5])} ${back} L${edge} ${y(path[9])}`, class: 'path back' }));
      root.append(svg('circle', { cx: edge + 11, cy: y(path[0]), r: 8, class: 'end go' }));
      root.append(svg('circle', { cx: edge + 11, cy: y(path[9]), r: 8, class: 'end back' }));
      for (const i of [path[0], path[9]]) root.append(svg('text', { x: edge + 6.5, y: y(i) + 4, class: 'terminal lit' }, letter(i)));
    }
    return root;
  };

  const update = () => {
    const e = encipher(ORDER, 'AAA', letters(start), plug.checked ? PLUGBOARD : '', typed);
    const output = letters(e.presses.map((p) => p.path[9]));
    diagram.replaceChildren(drawing(e));
    windows.querySelectorAll('output').forEach((o, i) => (o.textContent = e.window[i]));
    $('#enigma-in').textContent = typed || '아래 자판을 눌러 보세요';
    $('#enigma-out').textContent = output || ' ';
    const last = e.presses.at(-1)?.path;
    keys.querySelectorAll('button').forEach((b) => b.classList.toggle('lamp', last !== undefined && b.textContent === letter(last[9])));
    $<HTMLButtonElement>('#enigma-swap').disabled = !typed;
    return output;
  };

  const press = (l: string) => {
    typed = typed.length >= LIMIT ? l : typed + l;
    update();
  };

  for (const row of ROWS) {
    keys.append(el('div', {}, ...[...row].map((l) => el('button', { type: 'button', textContent: l, onclick: () => press(l) }))));
  }
  ['왼쪽', '가운데', '오른쪽'].forEach((name, i) => {
    const turn = (d: number) => () => {
      start[i] = (start[i] + d + 26) % 26;
      typed = '';
      update();
    };
    windows.append(
      el('div', { className: 'window' },
        el('button', { type: 'button', textContent: '+', onclick: turn(1), aria: { label: `${name} 로터를 한 칸 앞으로` } }),
        el('output', { aria: { label: `${name} 로터 창` } }),
        el('button', { type: 'button', textContent: '−', onclick: turn(-1), aria: { label: `${name} 로터를 한 칸 뒤로` } }),
      ),
    );
  });
  plug.addEventListener('change', update);
  $('#enigma-reset').addEventListener('click', () => {
    typed = '';
    update();
  });
  $('#enigma-swap').addEventListener('click', () => {
    typed = update();
    update();
  });
  $('#enigma').addEventListener('keydown', (e) => {
    const key = (e as KeyboardEvent).key.toUpperCase();
    const { ctrlKey, metaKey, altKey } = e as KeyboardEvent;
    if (/^[A-Z]$/.test(key) && !ctrlKey && !metaKey && !altKey) press(key);
  });
  typed = 'WETTER';
  update();
  // 좁은 화면에서는 전류가 들어오는 오른쪽 끝부터 보인다.
  const scroll = $('.enigma-scroll');
  scroll.scrollLeft = scroll.scrollWidth;
}
