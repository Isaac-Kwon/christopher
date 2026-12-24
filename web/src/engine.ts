// 저장소의 Rust 봄베(crates/christopher-web)를 부르는 얇은 층. 계산은 모두 Rust가 한다.
import wasmUrl from './generated/christopher.wasm?url';

export type Order = { reflector: string; rotors: [string, string, string] };
export type MenuSpec = { cipher: string; crib: string; offset: number; max_edges: number };
/** 코어 위치: 왼쪽, 가운데, 오른쪽 로터. */
export type Position = [number, number, number];
export type Edge = { plain: number; cipher: number; pos: number };
export type Menu = { edges: Edge[]; test_letter: number; input_wire: number; letters: number; loops: number };
export type Lit = {
  cable: number;
  wire: number;
  step: number;
  from: [number, number] | null;
  edge: number | null;
};
export type Stop = { position: Position; register: number };
export type Checked = {
  candidates: number[];
  hypotheses: number;
  solutions: { plaintext: string; rings: string; positions: string; pairs: string[]; guessed: number }[];
};
export type Enciphered = {
  presses: { path: number[]; window: string }[];
  window: string;
  wiring: Record<'plugboard' | 'right' | 'middle' | 'left' | 'reflector', number[]>;
};

type Exports = {
  memory: WebAssembly.Memory;
  alloc(len: number): number;
  release(ptr: number, len: number): void;
  call(ptr: number, len: number): bigint;
};

let wasm: Exports;

export async function load(): Promise<void> {
  const bytes = await (await fetch(wasmUrl)).arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  wasm = instance.exports as unknown as Exports;
}

function ask<T>(request: object): T {
  const input = new TextEncoder().encode(JSON.stringify(request));
  const ptr = wasm.alloc(input.length);
  new Uint8Array(wasm.memory.buffer, ptr, input.length).set(input);
  const packed = BigInt.asUintN(64, wasm.call(ptr, input.length));
  const outPtr = Number(packed >> 32n);
  const outLen = Number(packed & 0xffffffffn);
  const text = new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, outPtr, outLen));
  wasm.release(outPtr, outLen);
  const response = JSON.parse(text) as { ok: T } | { error: string };
  if ('error' in response) throw new Error(response.error);
  return response.ok;
}

export const encipher = (order: Order, rings: string, positions: string, plugboard: string, text: string) =>
  ask<Enciphered>({ op: 'encipher', order, rings, positions, plugboard, text });
export const offsets = (cipher: string, crib: string) => ask<number[]>({ op: 'offsets', cipher, crib });
export const menu = (spec: MenuSpec) => ask<Menu>({ op: 'menu', menu: spec });
export const state = (spec: MenuSpec, order: Order, position: Position, wire: number, diagonal = true) =>
  ask<number[]>({ op: 'state', menu: spec, order, position, wire, diagonal });
export const spread = (spec: MenuSpec, order: Order, position: Position, wire: number, diagonal = true) =>
  ask<Lit[]>({ op: 'spread', menu: spec, order, position, wire, diagonal });
export const run = (spec: MenuSpec, order: Order, diagonal = true) =>
  ask<{ positions: number; stops: Stop[] }>({ op: 'run', menu: spec, order, diagonal });
export const check = (spec: MenuSpec, order: Order, stop: Stop) =>
  ask<Checked>({ op: 'check', menu: spec, order, position: stop.position, register: stop.register });
export const orders = () => ask<Order[]>({ op: 'orders' });
