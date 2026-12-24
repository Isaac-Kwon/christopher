// 메뉴 그래프: 글자 = 점, 크립의 글자 쌍 = 선. 루프에 드는 선을 굵게 그린다.
import { $, el, svg } from './dom';
import { menu as buildMenu, type Edge, type Menu } from './engine';
import { chooseMenu, currentMenu, letter, MENUS, onMenu } from './example';

/** 빼도 양 끝이 이어져 있으면 루프에 드는 선이다. */
function inLoop(edges: Edge[], skip: number): boolean {
  const seen = new Set([edges[skip].plain]);
  for (let grown = true; grown; ) {
    grown = false;
    edges.forEach((e, i) => {
      if (i !== skip && seen.has(e.plain) !== seen.has(e.cipher)) {
        seen.add(e.plain).add(e.cipher);
        grown = true;
      }
    });
  }
  return seen.has(edges[skip].cipher);
}

/** 용수철 배치. 시작 위치가 정해져 있어 언제나 같은 그림이 나온다. 가로세로 비율은 바꾸지 않는다. */
function layout(edges: Edge[], width: number, maxHeight: number): { at: Map<number, [number, number]>; height: number } {
  const nodes = [...new Set(edges.flatMap((e) => [e.plain, e.cipher]))];
  const at = new Map(nodes.map((n, i) => {
    const angle = (i / nodes.length) * 2 * Math.PI;
    return [n, [Math.cos(angle), Math.sin(angle)] as [number, number]];
  }));
  const ideal = 0.75;
  for (let round = 0; round < 600; round++) {
    const heat = 0.08 * (1 - round / 600);
    const push = new Map(nodes.map((n) => [n, [0, 0]]));
    const force = (a: number, b: number, f: (d: number) => number) => {
      const [p, q] = [at.get(a)!, at.get(b)!];
      const [dx, dy] = [p[0] - q[0], p[1] - q[1]];
      const d = Math.hypot(dx, dy) || 0.01;
      const s = f(d) / d;
      push.get(a)![0] += dx * s;
      push.get(a)![1] += dy * s;
      push.get(b)![0] -= dx * s;
      push.get(b)![1] -= dy * s;
    };
    nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => force(a, b, (d) => (ideal * ideal) / d)));
    for (const e of edges) force(e.plain, e.cipher, (d) => -(d * d) / ideal);
    for (const n of nodes) {
      const [fx, fy] = push.get(n)!;
      const f = Math.hypot(fx, fy) || 1;
      const step = Math.min(f, heat);
      at.get(n)![0] += (fx / f) * step;
      at.get(n)![1] += (fy / f) * step;
    }
  }
  const xs = nodes.map((n) => at.get(n)![0]);
  const ys = nodes.map((n) => at.get(n)![1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = 30;
  const scale = Math.min((width - 2 * pad) / (x1 - x0), (maxHeight - 2 * pad) / (y1 - y0));
  const height = (y1 - y0) * scale + 2 * pad;
  const left = (width - (x1 - x0) * scale) / 2;
  const placed = nodes.map((n): [number, [number, number]] => {
    const [x, y] = at.get(n)!;
    return [n, [left + (x - x0) * scale, pad + (y - y0) * scale]];
  });
  return { at: new Map(placed), height };
}

export function menuPicker(root: HTMLElement): void {
  const name = `${root.id}-choice`;
  root.append(
    ...MENUS.map((m) =>
      el('label', {}, el('input', { type: 'radio', name, value: m.id, onchange: () => chooseMenu(m.id) }), el('span', { textContent: m.label })),
    ),
  );
  const sync = () => root.querySelectorAll('input').forEach((i) => (i.checked = i.value === currentMenu().id));
  onMenu(sync);
  sync();
}

export function menu(): void {
  menuPicker($('#menu-picker'));
  const graph = $('#menu-graph');
  const list = $('#menu-links');
  const says = $('#menu-says');

  const draw = () => {
    const m: Menu = buildMenu(currentMenu().spec);
    const width = 520;
    const { at, height } = layout(m.edges, width, 520);
    const loops = m.edges.map((_, i) => inLoop(m.edges, i));
    const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `글자 ${m.letters}개를 선 ${m.edges.length}개로 이은 메뉴` });
    const marks: SVGElement[] = [];
    const buttons: HTMLButtonElement[] = [];

    const select = (i: number) => {
      const e = m.edges[i];
      marks.forEach((g, j) => g.classList.toggle('current', i === j));
      buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
      const [p, c] = [letter(e.plain), letter(e.cipher)];
      says.replaceChildren(
        `크립의 ${e.pos + 1}번째 글자는 평문이 `, el('b', { textContent: p }), ', 암호문이 ', el('b', { textContent: c }),
        `입니다. 그러니 ${p}의 짝을 ${e.pos + 1}번 스크램블러에 넣으면 ${c}의 짝이 나와야 합니다.`,
      );
    };

    m.edges.forEach((e, i) => {
      const [[x1, y1], [x2, y2]] = [at.get(e.plain)!, at.get(e.cipher)!];
      const twins = m.edges.filter((o) => (o.plain === e.plain && o.cipher === e.cipher) || (o.plain === e.cipher && o.cipher === e.plain));
      const flip = e.plain < e.cipher ? 1 : -1;
      const bow = twins.length > 1 ? (twins.indexOf(e) - (twins.length - 1) / 2) * 56 * flip : 0;
      const d = Math.hypot(x2 - x1, y2 - y1) || 1;
      const [cx, cy] = [(x1 + x2) / 2 - ((y2 - y1) / d) * bow, (y1 + y2) / 2 + ((x2 - x1) / d) * bow];
      const [lx, ly] = [(x1 + x2) / 4 + cx / 2, (y1 + y2) / 4 + cy / 2];
      const line = `M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`;
      const g = svg('g', { class: `link${loops[i] ? ' loop' : ''}` },
        svg('path', { d: line, class: 'hit' }),
        svg('path', { d: line }),
        svg('circle', { cx: lx, cy: ly, r: 11 }),
        svg('text', { x: lx, y: ly + 4 }, String(e.pos + 1)),
      );
      g.addEventListener('pointerenter', () => select(i));
      g.addEventListener('click', () => select(i));
      marks.push(g);
      root.append(g);
      buttons.push(el('button', { type: 'button', onclick: () => select(i), className: loops[i] ? 'loop' : '' },
        el('small', { textContent: String(e.pos + 1) }), `${letter(e.plain)}–${letter(e.cipher)}`));
    });
    for (const [n, [x, y]] of at) {
      root.append(svg('g', { class: `node${n === m.test_letter ? ' test' : ''}` },
        svg('circle', { cx: x, cy: y, r: 17 }), svg('text', { x, y: y + 6 }, letter(n))));
    }
    graph.replaceChildren(root);
    list.replaceChildren(...buttons);
    $('#menu-facts').textContent = `글자 ${m.letters}개, 선 ${m.edges.length}개, 루프 ${m.loops}개. 시험 글자는 선이 가장 많이 모인 ${letter(m.test_letter)}입니다.`;
    select(loops.indexOf(true));
  };
  onMenu(draw);
  draw();
}
