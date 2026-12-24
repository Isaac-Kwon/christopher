// 가설 하나에 전류를 넣고 한 걸음씩 번지는 모습을 본다.
import { $, el } from './dom';
import { menu as buildMenu, spread as buildSpread, type Lit, type Menu, type Position } from './engine';
import { currentMenu, FULL, indexOf, letter, letters, onMenu, ORDER, positionAt, TRUE_POSITION } from './example';
import { Grid } from './grid';

const WRONG: Position = positionAt(indexOf(TRUE_POSITION) - 1);

export function spread(): void {
  const wireSelect = $<HTMLSelectElement>('#spread-wire');
  const diagonal = $<HTMLInputElement>('#spread-diagonal');
  const next = $<HTMLButtonElement>('#spread-step');
  const finish = $<HTMLButtonElement>('#spread-finish');
  const log = $('#spread-log');
  const verdict = $('#spread-verdict');
  const cell = $('#spread-cell');
  const places = document.querySelectorAll<HTMLInputElement>('input[name="spread-place"]');
  $('#spread-wrong').textContent = `틀린 위치 ${letters(WRONG)}`;
  $('#spread-right').textContent = `맞는 위치 ${letters(TRUE_POSITION)}`;

  let m: Menu;
  let lits: Lit[] = [];
  let wire = 0;
  let step = 0;
  let last = 0;
  let live: number[] = [];

  const grid = new Grid($('#spread-grid'), {
    hover: (at) => {
      cell.textContent = at
        ? `${letter(at[0])} 케이블의 ${letter(at[1]).toLowerCase()}선: “${letter(at[0])}의 짝은 ${letter(at[1])}” (${(live[at[0]] >> at[1]) & 1 ? '전류 있음' : '전류 없음'})`
        : '칸을 가리키면 어떤 가설인지 보여 줍니다.';
    },
    pick: ([a, v]) => {
      if (a !== m.test_letter) return;
      wire = v;
      restart();
    },
  });

  const describe = (l: Lit) => {
    const [a, v] = l.from!;
    const via = l.edge === null ? '대각선 보드' : `${m.edges[l.edge].pos + 1}번 스크램블러`;
    return el('li', {},
      el('span', { textContent: `${letter(a)}의 짝이 ${letter(v)}` }),
      el('small', { textContent: via }),
      el('span', { textContent: `${letter(l.cable)}의 짝이 ${letter(l.wire)}` }));
  };

  const draw = () => {
    live = new Array(26).fill(0);
    const fresh: number[] = new Array(26).fill(0);
    for (const l of lits) {
      if (l.step > step) break;
      live[l.cable] |= 1 << l.wire;
      if (l.step === step) fresh[l.cable] |= 1 << l.wire;
    }
    const done = step >= last;
    const row = live[m.test_letter];
    grid.show({ live, fresh: done ? undefined : fresh, test: m.test_letter, markDark: done && row !== FULL });
    const lit = live.reduce((n, x) => n + popcount(x), 0);
    const inRow = popcount(row);
    $('#spread-count').textContent = `${step}걸음, 676선 가운데 ${lit}선에 전류`;
    const news = lits.filter((l) => l.step === step && l.from);
    log.replaceChildren(
      ...(news.length
        ? [...news.slice(0, 6).map(describe), ...(news.length > 6 ? [el('li', { className: 'more', textContent: `외 ${news.length - 6}선` })] : [])]
        : [el('li', { className: 'more', textContent: `가설: ${letter(m.test_letter)}의 짝이 ${letter(wire)}` })]),
    );
    next.disabled = finish.disabled = done;
    const T = letter(m.test_letter);
    const dark = Array.from({ length: 26 }, (_, i) => i).filter((i) => !((row >> i) & 1));
    verdict.dataset.state = done ? (row === FULL ? 'bad' : 'good') : '';
    verdict.textContent = !done
      ? `시험 글자 ${T}의 26선 가운데 ${inRow}선에 전류가 있습니다.`
      : row === FULL
        ? `${T}의 26선이 모두 켜졌습니다. ${T}의 짝이 될 글자가 없으니 이 위치는 틀렸습니다. 봄베는 다음 위치로 갑니다.`
        : dark.length === 1
          ? `${T}의 선이 ${letter(dark[0]).toLowerCase()} 하나만 꺼진 채 남았습니다. 봄베는 멈춥니다. ${T}의 짝 후보는 ${letter(dark[0])}입니다.`
          : inRow === 1
            ? `${T}에서는 처음 전류를 넣은 ${letter(wire).toLowerCase()} 하나만 켜져 있습니다. 봄베는 멈춥니다. ${T}의 짝 후보는 ${letter(wire)}입니다.`
            : `${T}의 선이 ${dark.length}개나 꺼진 채 남았습니다. 봄베는 멈추지만, 위치를 걸러 내지 못한 정지입니다.`;
  };

  const restart = (toEnd = false) => {
    const place = [...places].find((p) => p.checked)!.value === 'right' ? TRUE_POSITION : WRONG;
    m = buildMenu(currentMenu().spec);
    lits = buildSpread(currentMenu().spec, ORDER, place, wire, diagonal.checked);
    last = lits.at(-1)!.step;
    step = toEnd ? last : 0;
    wireSelect.value = String(wire);
    $('#spread-test').textContent = `${letter(m.test_letter)}의 짝`;
    draw();
  };

  for (let i = 0; i < 26; i++) wireSelect.append(new Option(letter(i), String(i)));
  wireSelect.addEventListener('change', () => {
    wire = Number(wireSelect.value);
    restart();
  });
  diagonal.addEventListener('change', () => restart(true));
  places.forEach((p) => p.addEventListener('change', () => restart(true)));
  next.addEventListener('click', () => {
    step++;
    draw();
  });
  finish.addEventListener('click', () => {
    step = last;
    draw();
  });
  $('#spread-restart').addEventListener('click', () => restart());
  onMenu(() => restart(true));
  restart();
  step = Math.min(2, last);
  draw();
}

function popcount(x: number): number {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
}
