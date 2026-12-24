// 676가닥 격자: 가로줄 = 글자의 케이블, 칸 = 그 케이블의 선.
import { fitCanvas } from './dom';
import { letter } from './example';

const COLORS = { board: '#141614', off: '#313531', on: '#c9ad12', fresh: '#fff3a3', dark: '#e8604c', label: '#a9b2a9', test: '#ffffff' };

export type GridView = {
  live: ArrayLike<number>;
  /** 이번 걸음에 새로 켜진 선. */
  fresh?: ArrayLike<number>;
  test: number;
  /** 시험 줄에서 꺼진 채 남은 칸을 강조한다. */
  markDark?: boolean;
};

export class Grid {
  private view: GridView = { live: new Array(26).fill(0), test: 0 };
  private hover: [number, number] | null = null;
  private readonly fitted;

  constructor(
    canvas: HTMLCanvasElement,
    events: { hover?: (cell: [number, number] | null) => void; pick?: (cell: [number, number]) => void } = {},
  ) {
    this.fitted = fitCanvas(canvas, (w) => w, () => this.draw());
    const at = (e: PointerEvent | MouseEvent): [number, number] | null => {
      const box = canvas.getBoundingClientRect();
      const { pad, cell } = this.metrics();
      const wire = Math.floor((e.clientX - box.left - pad) / cell);
      const cable = Math.floor((e.clientY - box.top - pad) / cell);
      return wire >= 0 && wire < 26 && cable >= 0 && cable < 26 ? [cable, wire] : null;
    };
    if (events.hover) {
      canvas.addEventListener('pointermove', (e) => {
        const next = at(e);
        if (next?.join() === this.hover?.join()) return;
        this.hover = next;
        events.hover!(next);
        this.draw();
      });
      canvas.addEventListener('pointerleave', () => {
        this.hover = null;
        events.hover!(null);
        this.draw();
      });
    }
    if (events.pick) {
      canvas.addEventListener('click', (e) => {
        const cell = at(e);
        if (cell) events.pick!(cell);
      });
    }
  }

  show(view: GridView): void {
    this.view = view;
    this.draw();
  }

  private metrics() {
    const w = this.fitted.size.width;
    const pad = w / 27.5;
    return { pad, cell: (w - pad * 1.3) / 26 };
  }

  private draw(): void {
    if (!this.fitted) return;
    const { context: c, width: w, height: h } = this.fitted.size;
    if (!w) return;
    const { pad, cell } = this.metrics();
    const { live, fresh, test, markDark } = this.view;
    c.fillStyle = COLORS.board;
    c.fillRect(0, 0, w, h);
    c.font = `500 ${Math.max(7, cell * 0.62)}px "IBM Plex Mono", monospace`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 26; i++) {
      const mid = pad + (i + 0.5) * cell;
      c.fillStyle = this.hover?.[1] === i ? COLORS.test : COLORS.label;
      c.fillText(letter(i).toLowerCase(), mid, pad * 0.55);
      c.fillStyle = i === test || this.hover?.[0] === i ? COLORS.test : COLORS.label;
      c.fillText(letter(i), pad * 0.5, mid);
    }
    const gap = Math.max(1, cell * 0.12);
    for (let a = 0; a < 26; a++) {
      for (let v = 0; v < 26; v++) {
        const on = (live[a] >> v) & 1;
        const isNew = fresh ? (fresh[a] >> v) & 1 : 0;
        const x = pad + v * cell + gap / 2;
        const y = pad + a * cell + gap / 2;
        c.fillStyle = isNew ? COLORS.fresh : on ? COLORS.on : COLORS.off;
        c.fillRect(x, y, cell - gap, cell - gap);
        if (markDark && a === test && !on) {
          c.strokeStyle = COLORS.dark;
          c.lineWidth = Math.max(2, cell * 0.16);
          c.strokeRect(x, y, cell - gap, cell - gap);
        }
      }
    }
    c.strokeStyle = COLORS.test;
    c.lineWidth = 1.5;
    c.strokeRect(pad - 1, pad + test * cell - 1, 26 * cell + 2, cell + 2);
    if (this.hover) {
      const [a, v] = this.hover;
      c.strokeRect(pad + v * cell, pad + a * cell, cell, cell);
      if (a !== v) c.strokeRect(pad + a * cell, pad + v * cell, cell, cell);
    }
  }
}
