// 크립을 암호문 밑에서 밀어 본다. 같은 글자가 겹치면 그 자리는 불가능하다.
import { $, el } from './dom';
import { offsets } from './engine';
import { CIPHER, CRIB, OFFSET } from './example';

export function crib(): void {
  const possible = new Set(offsets(CIPHER, CRIB));
  const total = CIPHER.length - CRIB.length + 1;
  const tape = $('#crib-tape');
  const slider = $<HTMLInputElement>('#crib-offset');
  const verdict = $('#crib-verdict');
  const map = $('#crib-map');
  slider.max = String(total - 1);

  const cipherCells = [...CIPHER].map((l) => el('span', { textContent: l }));
  const cribCells = [...CIPHER].map(() => el('span'));
  tape.append(el('div', { className: 'tape-row cipher' }, ...cipherCells), el('div', { className: 'tape-row crib' }, ...cribCells));

  const marks = Array.from({ length: total }, (_, i) =>
    el('button', {
      type: 'button',
      className: possible.has(i) ? 'possible' : 'impossible',
      tabIndex: -1,
      title: `${i + 1}번째 자리: ${possible.has(i) ? '가능' : '불가능'}`,
      onclick: () => show(i),
    }),
  );
  map.append(...marks);
  $('#crib-count').textContent = `${total}자리 가운데 ${possible.size}자리가 남습니다.`;

  const show = (offset: number) => {
    slider.value = String(offset);
    let clashes = 0;
    cipherCells.forEach((cell, i) => {
      const k = i - offset;
      const l = k >= 0 && k < CRIB.length ? CRIB[k] : '';
      const clash = l !== '' && l === CIPHER[i];
      if (clash) clashes++;
      cribCells[i].textContent = l;
      for (const c of [cell, cribCells[i]]) {
        c.classList.toggle('covered', l !== '');
        c.classList.toggle('clash', clash);
      }
    });
    marks.forEach((m, i) => m.classList.toggle('current', i === offset));
    verdict.textContent = clashes
      ? `${offset + 1}번째 자리: 같은 글자가 ${clashes}곳에서 겹칩니다. 여기일 수 없습니다.`
      : `${offset + 1}번째 자리: 겹치는 글자가 없습니다. 여기일 수 있습니다.${offset === OFFSET ? ' 실제로 크립이 있던 자리입니다.' : ''}`;
    verdict.dataset.state = clashes ? 'bad' : 'good';
    const first = cipherCells[offset];
    tape.scrollTo({ left: first.offsetLeft - (tape.clientWidth - first.offsetWidth * CRIB.length) / 2 });
  };
  slider.addEventListener('input', () => show(Number(slider.value)));
  $('#crib-true').addEventListener('click', () => show(OFFSET));
  show(25);
}
