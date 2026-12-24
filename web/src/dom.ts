export const $ = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T => {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`missing element: ${selector}`);
  return found;
};

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<Omit<HTMLElementTagNameMap[K], 'style'>> & { data?: Record<string, string>; aria?: Record<string, string> } = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const { data, aria, ...rest } = props;
  const node = document.createElement(tag);
  Object.assign(node, rest);
  for (const [k, v] of Object.entries(data ?? {})) node.dataset[k] = v;
  for (const [k, v] of Object.entries(aria ?? {})) node.setAttribute(`aria-${k}`, v);
  node.append(...children);
  return node;
}

const NS = 'http://www.w3.org/2000/svg';
export function svg(tag: string, attrs: Record<string, string | number> = {}, ...children: (Node | string)[]): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  node.append(...children);
  return node;
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 화면 배율에 맞춘 캔버스. 크기가 바뀌면 다시 그린다. */
export function fitCanvas(canvas: HTMLCanvasElement, height: (width: number) => number, draw: () => void) {
  const context = canvas.getContext('2d')!;
  const size = { width: 0, height: 0, context };
  const fit = () => {
    const width = canvas.clientWidth;
    if (!width) return;
    const h = height(width);
    const scale = Math.min(devicePixelRatio || 1, 3);
    size.width = width;
    size.height = h;
    canvas.style.height = `${h}px`;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(h * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    draw();
  };
  let last = 0;
  new ResizeObserver(() => {
    if (canvas.clientWidth !== last) {
      last = canvas.clientWidth;
      fit();
    }
  }).observe(canvas);
  void document.fonts?.ready.then(fit);
  return { size, fit };
}
