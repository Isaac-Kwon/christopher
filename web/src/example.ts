// 페이지 전체가 함께 쓰는 예제 하나(README의 예와 같은 전문과 키).
import type { MenuSpec, Order, Position } from './engine';

export const PLAIN = 'ANXOBERKOMMANDODERWEHRMACHTXWETTERVORHERSAGEFUERDIENORDSEEXHEUTEKLAR';
export const CIPHER = 'HKFLOGGSLVIXBTVWVEHCVVOMBAHUILZLIIUFMWAJNWTUMXQIRTQVQPUUYQFUHYLMDYHY';
export const ORDER: Order = { reflector: 'B', rotors: ['III', 'V', 'II'] };
export const PLUGBOARD = 'AQ BZ CR DM EV FW GK HN IU JP';
export const CRIB = 'WETTERVORHERSAGE';
export const OFFSET = 28;
export const TRUE_POSITION: Position = [4, 19, 3];

export const POSITIONS = 26 ** 3;
export const FULL = 2 ** 26 - 1;

export type MenuChoice = { id: string; label: string; spec: MenuSpec };
const choice = (id: string, label: string, crib: string, max_edges: number): MenuChoice => ({
  id,
  label,
  spec: { cipher: CIPHER, crib, offset: OFFSET, max_edges },
});
export const MENUS: MenuChoice[] = [
  choice('short', '크립 16글자, 선 12개', CRIB, 12),
  choice('base', '크립 16글자, 선 14개', CRIB, 14),
  choice('long', '크립 23글자, 선 14개', `${CRIB}FUERDIE`, 14),
];

/** 고른 메뉴는 페이지의 세 장치가 함께 쓴다. */
let current = MENUS[1];
const listeners: (() => void)[] = [];
export const currentMenu = () => current;
export const onMenu = (f: () => void) => void listeners.push(f);
export function chooseMenu(id: string): void {
  const next = MENUS.find((m) => m.id === id);
  if (!next || next === current) return;
  current = next;
  for (const f of listeners) f();
}

export const letter = (i: number) => String.fromCharCode(65 + (((i % 26) + 26) % 26));
export const letters = (v: readonly number[]) => v.map(letter).join('');
export const number = (n: number) => n.toLocaleString('ko-KR');

/** 봄베가 도는 순서: 위 드럼(왼쪽 로터)이 가장 빠르다. */
export const positionAt = (i: number): Position => [i % 26, Math.floor(i / 26) % 26, Math.floor(i / 676) % 26];
export const indexOf = ([l, m, r]: Position) => l + 26 * m + 676 * r;
