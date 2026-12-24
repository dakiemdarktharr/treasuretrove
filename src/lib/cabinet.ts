import { CATEGORIES, FAMILIES } from './categories';

// Pure geometry of the cabinet, shared by the 3D scene, the clickable outlines and the still picture.
export type Family = (typeof FAMILIES)[number];
export const FAMILY_STYLE: Record<
  Family,
  { front: string; shapes: string[]; block: [number, number, number, number] }
> = {
  // block: first column, first row, columns, rows
  'Passive components': {
    front: '#ebca68',
    shapes: ['#292a24', '#c65336', '#fcfaf3'],
    block: [0, 0, 3, 2],
  },
  Sensors: { front: '#cdbedf', shapes: ['#292a24', '#fcfaf3', '#c65336'], block: [3, 0, 5, 2] },
  'Power & protection': {
    front: '#33342d',
    shapes: ['#ebca68', '#fcfaf3', '#c4d6b0'],
    block: [0, 2, 4, 2],
  },
  'ICs & boards': {
    front: '#c4d6b0',
    shapes: ['#292a24', '#c65336', '#fcfaf3'],
    block: [4, 2, 4, 2],
  },
  'Discrete semiconductors': {
    front: '#cdbedf',
    shapes: ['#c65336', '#292a24', '#ebca68'],
    block: [0, 4, 3, 2],
  },
  'Switching & motion': {
    front: '#ebca68',
    shapes: ['#c65336', '#292a24', '#fcfaf3'],
    block: [3, 4, 3, 2],
  },
  'Light & sound': {
    front: '#fcfaf3',
    shapes: ['#292a24', '#c65336', '#ebca68'],
    block: [6, 4, 2, 2],
  },
  'Wiring & prototyping': {
    front: '#33342d',
    shapes: ['#c4d6b0', '#ebca68', '#fcfaf3'],
    block: [0, 6, 8, 1],
  },
};
export const CELL_W = 1.3;
export const CELL_H = 1;
export const FRAME = 0.16;
export const LEGS = 0.5;
const BASE_H = 1.22;
export const DEPTH = 3.4;
export const WIDTH = CELL_W * 8 + FRAME;
export const HEIGHT = LEGS + CELL_H * 6 + BASE_H + FRAME;
export const YAW = -0.52;
export const PITCH = 0.34;
export const REACH = 2.5;

export type Drawer = {
  slug: string;
  name: string;
  family: Family;
  index: number;
  /** centre of the front */
  x: number;
  y: number;
  w: number;
  h: number;
};
const seen = new Map<string, number>();
export const DRAWERS: Drawer[] = CATEGORIES.map((c, index) => {
  const n = seen.get(c.family) ?? 0;
  seen.set(c.family, n + 1);
  const [c0, r0, cols] = FAMILY_STYLE[c.family].block;
  const col = c0 + (n % cols);
  const row = r0 + Math.floor(n / cols);
  const last = row === 6;
  return {
    slug: c.slug,
    name: c.name,
    family: c.family,
    index,
    x: -WIDTH / 2 + FRAME / 2 + CELL_W * (col + 0.5),
    y: last ? LEGS + FRAME / 2 + BASE_H / 2 : HEIGHT - FRAME / 2 - CELL_H * (row + 0.5),
    w: CELL_W - 0.12,
    h: (last ? BASE_H : CELL_H) - 0.12,
  };
});
export const drawerBySlug = new Map(DRAWERS.map((d) => [d.slug, d]));
export const slugByName = new Map<string, string>(CATEGORIES.map((c) => [c.name, c.slug]));

const cy = Math.cos(YAW),
  sy = Math.sin(YAW),
  cp = Math.cos(PITCH),
  sp = Math.sin(PITCH);
/** Cabinet space (front face at z = 0) to flat picture units, y up. */
export function project(x: number, y: number, z: number): [number, number] {
  const depth = -x * sy + z * cy;
  return [x * cy + z * sy, y * cp - depth * sp];
}
export type View = { cx: number; cy: number; w: number; h: number };
function bounds(points: [number, number][], pad: number): View {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
}
const corners: [number, number][] = [];
for (const x of [-WIDTH / 2, WIDTH / 2])
  for (const y of [0, HEIGHT]) for (const z of [0, -DEPTH]) corners.push(project(x, y, z));
export const CABINET_VIEW = bounds(corners, 0.25);
/** Close view of one drawer with room above it for the lifted part. */
export function drawerView(slug: string): View {
  const d = drawerBySlug.get(slug)!;
  const [x, y] = project(d.x, d.y, REACH * 0.6);
  return { cx: x - 0.1, cy: y + 1.25, w: 6.4, h: 6.4 };
}
/** Outline of a drawer front as "x,y x,y ..." in picture units with y down, for SVG. */
export function drawerOutline(d: Drawer, z = 0, pad = 0) {
  return [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ]
    .map(([a, b]) => {
      const [px, py] = project(d.x + (a * (d.w + pad)) / 2, d.y + (b * (d.h + pad)) / 2, z);
      return `${px.toFixed(3)},${(-py).toFixed(3)}`;
    })
    .join(' ');
}
