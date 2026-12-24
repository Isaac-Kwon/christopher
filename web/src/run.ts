// 봄베 한 대: 드럼을 돌려 17,576 위치를 훑고, 멈추면 체킹한다.
import { $, el, fitCanvas } from './dom';
import { check, menu as buildMenu, orders, run as runOrder, state, type Menu, type Order, type Stop } from './engine';
import { currentMenu, FULL, indexOf, letter, letters, number, onMenu, ORDER, PLAIN, POSITIONS, positionAt } from './example';
import { menuPicker } from './menu';

/** 드럼 색은 전시 봄베의 색 구분을 따른다(6812 보고서 9쪽). */
const DRUM: Record<string, string> = { I: '#c23b2e', II: '#7d2f2b', III: '#2f7d4f', IV: '#dcae2a', V: '#c3a077' };
const BRITISH = 28.2;

type Found = Stop & { index: number };

export function run(): void {
  menuPicker($('#run-picker'));
  const startButton = $<HTMLButtonElement>('#run-start');
  const skip = $<HTMLButtonElement>('#run-skip');
  const lamps = $('#run-lamps');
  const list = $('#run-stops');
  const track = $('#run-track');
  const bar = $('#run-bar');
  const message = $('#run-message');
  const speeds = document.querySelectorAll<HTMLInputElement>('input[name="run-speed"]');
  lamps.append(...Array.from({ length: 26 }, (_, i) => el('span', { textContent: letter(i) })));

  let m: Menu;
  let stops: Found[] = [];
  let met = 0;
  let position = 0;
  let running = false;
  let frame = 0;

  const drums = drumBank($('#run-drums'), () => ({ m, position }));

  const show = () => {
    const at = positionAt(Math.min(position, POSITIONS - 1));
    const row = state(currentMenu().spec, ORDER, at, m.input_wire)[m.test_letter];
    [...lamps.children].forEach((s, i) => s.classList.toggle('on', Boolean((row >> i) & 1)));
    lamps.classList.toggle('stopped', row !== FULL);
    $('#run-position').textContent = letters(at);
    $('#run-count').textContent = `${number(Math.min(position + 1, POSITIONS))} / ${number(POSITIONS)}`;
    bar.style.width = `${((position + 1) / POSITIONS) * 100}%`;
    drums();
  };

  const labels = () => {
    startButton.textContent = running ? '멈춤' : position === 0 ? '돌리기' : position >= POSITIONS - 1 ? '처음부터 다시' : '계속 돌리기';
    skip.disabled = position >= POSITIONS - 1;
  };

  const halt = (text: string) => {
    running = false;
    cancelAnimationFrame(frame);
    message.textContent = text;
    labels();
  };

  const arrive = (to: number) => {
    const next = stops[met];
    if (next && to >= next.index) {
      position = next.index;
      met++;
      show();
      list.append(stopCard(next, met));
      const tick = el('i');
      tick.style.left = `${(next.index / POSITIONS) * 100}%`;
      track.append(tick);
      const test = letter(m.test_letter);
      halt(`${letters(next.position)}에서 멈췄습니다. ${test}의 짝 후보는 ${darkLetters(next.register)}입니다.`);
      return;
    }
    position = Math.min(to, POSITIONS - 1);
    show();
    if (position === POSITIONS - 1) halt(`로터 순서 하나를 다 돌았습니다. 정지는 ${stops.length}번이었습니다.`);
  };

  const go = () => {
    running = true;
    message.textContent = '돌고 있습니다.';
    labels();
    let last = performance.now();
    let exact = position;
    const tick = (t: number) => {
      const speed = Number([...speeds].find((s) => s.checked)!.value) || BRITISH;
      exact += (Math.min(t - last, 100) / 1000) * speed;
      last = t;
      if (Math.floor(exact) > position) arrive(Math.floor(exact));
      if (running) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  };

  const reset = () => {
    cancelAnimationFrame(frame);
    running = false;
    m = buildMenu(currentMenu().spec);
    stops = runOrder(currentMenu().spec, ORDER)
      .stops.map((s) => ({ ...s, index: indexOf(s.position) }))
      .sort((a, b) => a.index - b.index);
    position = met = 0;
    list.replaceChildren();
    track.querySelectorAll('i').forEach((i) => i.remove());
    message.textContent = `로터 순서 ${ORDER.rotors.join('-')}, 반사판 ${ORDER.reflector}. 스크램블러 ${m.edges.length}벌을 메뉴대로 이었습니다.`;
    show();
    labels();
  };

  startButton.addEventListener('click', () => {
    if (running) return halt('잠시 멈췄습니다.');
    if (position >= POSITIONS - 1) reset();
    go();
  });
  skip.addEventListener('click', () => {
    cancelAnimationFrame(frame);
    running = false;
    arrive(POSITIONS);
  });
  onMenu(reset);
  reset();
}

const darkLetters = (register: number) => {
  const dark = Array.from({ length: 26 }, (_, i) => i).filter((i) => !((register >> i) & 1));
  return dark.length === 25 ? letter(Math.log2(register)) : dark.map(letter).join(', ');
};

function stopCard(stop: Found, n: number): HTMLElement {
  const spec = currentMenu().spec;
  const result = el('div', { className: 'result' });
  const button = el('button', {
    type: 'button',
    textContent: '체킹',
    onclick: () => {
      button.remove();
      result.replaceChildren(...verdict(spec, ORDER, stop));
      item.dataset.state = result.querySelector('.plaintext') ? 'good' : 'bad';
    },
  });
  const item = el('li', {},
    el('div', { className: 'stop-head' },
      el('span', { textContent: `정지 ${n}` }), el('b', { textContent: letters(stop.position) }),
      el('span', { textContent: `짝 후보 ${darkLetters(stop.register)}` }), button),
    result);
  return item;
}

function verdict(spec: ReturnType<typeof currentMenu>['spec'], order: Order, stop: Stop): (Node | string)[] {
  const checked = check(spec, order, stop);
  const [found] = checked.solutions;
  if (!found) {
    return [el('p', {
      textContent: checked.hypotheses === 0
        ? '거짓 정지입니다. 후보를 따라가 보면 서로 다른 글자가 같은 짝을 갖게 됩니다.'
        : '거짓 정지입니다. 메뉴에 넣지 않은 크립 글자까지 맞춰 보면 어긋납니다.',
    })];
  }
  const start = spec.offset;
  const end = start + spec.crib.length;
  return [
    el('p', { textContent: `모순이 없습니다. 플러그보드 ${found.pairs.length}쌍이 나왔고, 그 열쇠로 전문이 읽힙니다.` }),
    el('p', { className: 'pairs' }, ...found.pairs.map((p) => el('span', { textContent: p }))),
    el('p', { className: 'plaintext' }, found.plaintext.slice(0, start), el('mark', { textContent: found.plaintext.slice(start, end) }), found.plaintext.slice(end)),
    ...(found.plaintext === PLAIN
      ? [el('p', { className: 'gloss', textContent: 'AN X OBERKOMMANDO DER WEHRMACHT X WETTERVORHERSAGE FUER DIE NORDSEE X HEUTE KLAR: “국방군 총사령부 앞. 북해 일기예보. 오늘 맑음.”' })]
      : []),
  ];
}

/** 드럼 뱅크. 메뉴의 선마다 세로로 세 개: 위가 가장 빠르다. */
function drumBank(canvas: HTMLCanvasElement, get: () => { m: Menu; position: number }) {
  const columns = (w: number) => (w < 560 ? 7 : 14);
  const unit = (w: number) => {
    const size = w / columns(w);
    return { size, height: size * 3 + 24 };
  };
  const height = (w: number) => {
    const { m } = get();
    return m ? Math.ceil(m.edges.length / columns(w)) * unit(w).height : 10;
  };
  let sprites = new Map<string, HTMLCanvasElement>();
  let spriteSize = 0;
  const draw = () => {
    const { m, position } = get();
    const { context: c, width: w, height: h } = fitted.size;
    if (!m || !w) return;
    if (Math.abs(h - height(w)) > 0.5) return fitted.fit();
    const { size, height: block } = unit(w);
    if (size !== spriteSize) {
      spriteSize = size;
      sprites = new Map(ORDER.rotors.map((r) => [r, sprite(DRUM[r], size)]));
    }
    c.clearRect(0, 0, w, h);
    const [l, mid, r] = positionAt(Math.min(position, POSITIONS - 1));
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    m.edges.forEach((e, i) => {
      const x = (i % columns(w)) * size;
      const y = Math.floor(i / columns(w)) * block;
      [l, mid, (r + e.pos) % 26].forEach((v, row) => {
        const [cx, cy] = [x + size / 2, y + (row + 0.5) * size];
        c.save();
        c.translate(cx, cy);
        c.rotate((-v / 26) * 2 * Math.PI);
        c.drawImage(sprites.get(ORDER.rotors[row])!, -size / 2, -size / 2, size, size);
        c.restore();
        c.fillStyle = '#f2f3ec';
        c.font = `600 ${size * 0.27}px "IBM Plex Mono", monospace`;
        c.fillText(letter(v), cx, cy + size * 0.015);
      });
      c.fillStyle = '#c4ccc2';
      c.font = `500 ${Math.min(13, size * 0.24)}px "IBM Plex Mono", monospace`;
      c.fillText(`${letter(e.plain)}–${letter(e.cipher)}`, x + size / 2, y + size * 3 + 10);
    });
  };
  const fitted = fitCanvas(canvas, height, draw);
  return draw;
}

function sprite(color: string, size: number): HTMLCanvasElement {
  const scale = Math.min(devicePixelRatio || 1, 3);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(size * scale);
  const c = canvas.getContext('2d')!;
  c.scale(scale, scale);
  c.translate(size / 2, size / 2);
  const disc = (r: number, fill: string) => {
    c.beginPath();
    c.arc(0, 0, r, 0, 2 * Math.PI);
    c.fillStyle = fill;
    c.fill();
  };
  const R = size * 0.47;
  disc(R, color);
  disc(R * 0.62, 'rgba(0,0,0,.28)');
  disc(R * 0.44, '#1b1e1b');
  c.fillStyle = '#fff';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `500 ${R * 0.24}px "IBM Plex Mono", monospace`;
  for (let i = 0; i < 26; i++) {
    c.save();
    c.rotate((i / 26) * 2 * Math.PI);
    if (size > 52) c.fillText(letter(i), 0, -R * 0.82);
    else if (i % 2 === 0) c.fillRect(-0.5, -R * 0.94, 1, R * 0.2);
    c.restore();
  }
  c.fillStyle = '#f5d823';
  c.beginPath();
  c.moveTo(0, -R * 0.62);
  c.lineTo(R * 0.09, -R * 0.47);
  c.lineTo(-R * 0.09, -R * 0.47);
  c.fill();
  return canvas;
}

/** 로터 순서 120가지 전부. */
export function fullSearch(): void {
  const all = orders();
  const button = $<HTMLButtonElement>('#all-start');
  const board = $('#all-orders');
  const result = $('#all-result');
  const status = $('#all-status');
  let generation = 0;
  const cells = all.map((o) => el('span', { title: `${o.rotors.join('-')}, 반사판 ${o.reflector}` }));
  board.append(...cells);

  const clear = () => {
    generation++;
    button.disabled = false;
    cells.forEach((c) => {
      c.textContent = '';
      c.className = '';
    });
    result.replaceChildren();
    status.textContent = '아직 돌리지 않았습니다.';
  };
  onMenu(clear);
  clear();

  button.addEventListener('click', async () => {
    clear();
    button.disabled = true;
    const mine = generation;
    const { spec } = currentMenu();
    let [busy, stops, passed] = [0, 0, 0];
    for (const [i, order] of all.entries()) {
      await new Promise((r) => setTimeout(r));
      if (mine !== generation) return;
      const t0 = performance.now();
      const found = runOrder(spec, order).stops;
      const solved = found.filter((s) => check(spec, order, s).solutions.length > 0);
      busy += performance.now() - t0;
      stops += found.length;
      passed += solved.length;
      cells[i].textContent = String(found.length);
      cells[i].className = solved.length ? 'solved' : found.length ? 'some' : 'none';
      status.textContent = `${i + 1} / ${all.length}가지, ${number((i + 1) * POSITIONS)} 위치, 정지 ${number(stops)}번, 체킹 통과 ${passed}번, 계산 ${(busy / 1000).toFixed(1)}초`;
      for (const s of solved) {
        result.append(el('h4', { textContent: `로터 ${order.rotors.join('-')}, 반사판 ${order.reflector}, 위치 ${letters(s.position)}` }), ...verdict(spec, order, s));
      }
    }
    button.disabled = false;
  });
}
