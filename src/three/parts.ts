import { Path, Shape, type BufferGeometry } from 'three';
import { Kit, type V3 } from './kit';

// Every component is modelled here from basic solids. No scans, photos or third-party meshes.
const INK = '#2b2c26';
const BLACK = '#3a3b35';
const METAL = '#cfccbd';
const STEEL = '#9d9b8e';
const GOLD = '#dda83f';
const COPPER = '#cc7638';
const RED = '#c65336';
const GREEN = '#4f8d50';
const BLUE = '#3268ab';
const NAVY = '#26466f';
const SAND = '#e6cd92';
const CREAM = '#f1ead4';
const WHITE = '#fcf9ee';
const PURPLE = '#75559f';
const ORANGE = '#e2863a';
const YELLOW = '#ebca68';
const Q = Math.PI / 2;
type Draw = (k: Kit) => void;

const lead = (k: Kit, x: number, z: number, top: number, length: number, r = 0.045) =>
  k.cyl(r, r, length, METAL, { p: [x, top - length / 2, z], gloss: 0.7 }, 10);

/* Two-lead bodies lying on the bench */
const axial =
  (body: string, bands: [number, string][], fat = 0.3, waist = 0.24): Draw =>
  (k) => {
    k.cyl(0.05, 0.05, 3.4, METAL, { r: [0, 0, Q], gloss: 0.7 }, 10);
    const prof: [number, number][] = [
      [0.05, -0.78],
      [fat * 0.8, -0.76],
      [fat, -0.62],
      [fat, -0.44],
      [waist, -0.3],
      [waist, 0.3],
      [fat, 0.44],
      [fat, 0.62],
      [fat * 0.8, 0.76],
      [0.05, 0.78],
    ];
    k.lathe(prof, body, { r: [0, 0, Q] });
    for (const [x, c] of bands)
      k.cyl(
        Math.abs(x) > 0.4 ? fat + 0.012 : waist + 0.012,
        Math.abs(x) > 0.4 ? fat + 0.012 : waist + 0.012,
        0.1,
        c,
        { p: [x, 0, 0], r: [0, 0, Q] },
      );
  };
const smd2: Draw = (k) => {
  k.box(1.1, 0.42, 0.85, BLACK);
  k.box(0.32, 0.46, 0.89, METAL, { p: [-0.68, 0, 0], gloss: 0.7 });
  k.box(0.32, 0.46, 0.89, METAL, { p: [0.68, 0, 0], gloss: 0.7 });
};
const wirewound: Draw = (k) => {
  for (let i = 0; i < 15; i++)
    k.ring(0.36, 0.055, i % 2 ? GREEN : '#3f7743', { p: [-0.77 + i * 0.11, 0, 0], r: [0, Q, 0] });
  k.cyl(0.36, 0.36, 1.6, GREEN, { r: [0, 0, Q] });
  k.cyl(0.44, 0.44, 0.24, GREEN, { p: [-0.95, 0, 0], r: [0, 0, Q] });
  k.cyl(0.44, 0.44, 0.24, GREEN, { p: [0.95, 0, 0], r: [0, 0, Q] });
  k.wire(
    [
      [1.05, 0, 0],
      [1.5, 0, 0],
      [1.55, -0.7, 0],
    ],
    0.055,
    METAL,
  );
  k.wire(
    [
      [-1.05, 0, 0],
      [-1.5, 0, 0],
      [-1.55, -0.7, 0],
    ],
    0.055,
    METAL,
  );
};
const melf =
  (body: string, band: string): Draw =>
  (k) => {
    k.cyl(0.05, 0.05, 3.2, METAL, { r: [0, 0, Q], gloss: 0.7 }, 10);
    k.cyl(0.3, 0.3, 1.15, body, { r: [0, 0, Q] });
    k.cyl(0.312, 0.312, 0.18, band, { p: [0.36, 0, 0], r: [0, 0, Q] });
  };

/* Potentiometers and other shafts */
const rotary =
  (flange = METAL): Draw =>
  (k) => {
    k.round(1.5, 0.75, 1.5, 0.08, flange, { p: [0, 0.4, 0], gloss: 0.6 });
    k.cyl(0.62, 0.62, 0.12, STEEL, { p: [0, 0.83, 0] });
    k.cyl(0.4, 0.4, 0.3, METAL, { p: [0, 1, 0], gloss: 0.7 });
    k.cyl(0.3, 0.32, 1, BLACK, { p: [0, 1.62, 0] }, 18);
    k.box(0.09, 0.06, 0.6, CREAM, { p: [0, 2.13, 0] });
    for (const x of [-0.45, 0, 0.45]) {
      k.box(0.16, 0.07, 0.6, METAL, { p: [x, 0.2, 1], gloss: 0.7 });
      k.box(0.16, 0.5, 0.07, METAL, { p: [x, -0.05, 1.28], gloss: 0.7 });
    }
  };
const trimmer: Draw = (k) => {
  k.round(1.3, 0.8, 1.3, 0.06, BLUE, { p: [0, 0.4, 0] });
  k.cyl(0.5, 0.5, 0.14, WHITE, { p: [0, 0.85, 0] });
  k.box(0.7, 0.05, 0.14, INK, { p: [0, 0.93, 0], r: [0, 0.6, 0] });
  k.box(0.14, 0.05, 0.7, INK, { p: [0, 0.93, 0], r: [0, 0.6, 0] });
  for (const [x, z] of [
    [-0.4, 0.4],
    [0.4, 0.4],
    [0, -0.4],
  ])
    lead(k, x, z, 0, 0.5, 0.05);
};
const slider: Draw = (k) => {
  k.round(3, 0.5, 0.75, 0.05, METAL, { p: [0, 0.25, 0], gloss: 0.6 });
  k.box(2.3, 0.04, 0.18, INK, { p: [0, 0.51, 0] });
  k.box(0.42, 0.7, 0.3, BLACK, { p: [0.45, 0.85, 0] });
  k.box(0.06, 0.02, 0.31, CREAM, { p: [0.45, 1.21, 0] });
  for (const x of [-1.2, -0.95, 1, 1.25]) lead(k, x, 0.2, 0, 0.4, 0.05);
};
const encoderWheel: Draw = (k) => {
  const s = new Shape();
  s.absarc(0, 0, 1, 0, Math.PI * 2);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const h = new Path();
    h.moveTo(Math.cos(a) * 0.68, Math.sin(a) * 0.68);
    h.lineTo(Math.cos(a + 0.17) * 0.68, Math.sin(a + 0.17) * 0.68);
    h.lineTo(Math.cos(a + 0.17) * 0.9, Math.sin(a + 0.17) * 0.9);
    h.lineTo(Math.cos(a) * 0.9, Math.sin(a) * 0.9);
    s.holes.push(h);
  }
  k.plate(s, 0.08, BLACK, { p: [0, 1, 0] });
  k.cyl(0.22, 0.22, 0.4, METAL, { p: [0, 1, 0], r: [Q, 0, 0], gloss: 0.7 });
  k.round(0.7, 0.9, 0.6, 0.06, INK, { p: [1, 0.35, 0.05] });
  k.box(0.72, 0.5, 0.12, RED, { p: [1, 0.6, 0.05] });
};

/* Capacitors */
const electrolytic =
  (can: string, stripe: string, h = 1.7): Draw =>
  (k) => {
    k.lathe(
      [
        [0, 0],
        [0.5, 0],
        [0.55, 0.05],
        [0.55, 0.14],
        [0.49, 0.2],
        [0.55, 0.27],
        [0.55, h - 0.06],
        [0.48, h],
      ],
      can,
    );
    k.cyl(0.48, 0.48, 0.04, METAL, { p: [0, h, 0], gloss: 0.8 });
    k.box(0.7, 0.02, 0.05, STEEL, { p: [0, h + 0.03, 0] });
    k.box(0.05, 0.02, 0.7, STEEL, { p: [0, h + 0.03, 0] });
    k.box(0.36, h - 0.42, 0.1, stripe, { p: [0.12, h / 2 + 0.1, 0.51], r: [0, 0.2, 0] });
    lead(k, -0.2, 0, 0, 0.9);
    lead(k, 0.2, 0, 0, 0.75);
  };
const disc =
  (color: string, r = 0.62): Draw =>
  (k) => {
    k.ball(r, color, { p: [0, 1.5, 0], s: [1, 1, 0.3] });
    k.wire(
      [
        [-0.28, 1, 0],
        [-0.3, 0.8, 0],
        [-0.3, 0, 0],
      ],
      0.045,
      METAL,
    );
    k.wire(
      [
        [0.28, 1, 0],
        [0.3, 0.8, 0],
        [0.3, 0.1, 0],
      ],
      0.045,
      METAL,
    );
  };
const filmBox =
  (color: string): Draw =>
  (k) => {
    k.round(1.5, 1.05, 0.7, 0.04, color, { p: [0, 1.1, 0] });
    lead(k, -0.55, 0, 0.6, 0.7);
    lead(k, 0.55, 0, 0.6, 0.6);
  };

/* Coils */
const toroid =
  (core: string, wire = COPPER, turns = 26): Draw =>
  (k) => {
    k.ring(0.72, 0.24, core, { p: [0, 1.05, 0] });
    for (let i = 0; i < turns; i++) {
      const a = (i / turns) * Math.PI * 2 * 0.94 + 0.6 - Q;
      k.ring(0.29, 0.055, wire, {
        p: [Math.cos(a) * 0.72, 1.05 + Math.sin(a) * 0.72, 0],
        r: [0, Q, a] as V3,
        gloss: 0.7,
      });
    }
    lead(k, -0.2, 0, 0.25, 0.7);
    lead(k, 0.25, 0, 0.25, 0.7);
  };
const powerInductor: Draw = (k) => {
  k.round(1.5, 0.75, 1.5, 0.14, BLACK, { p: [0, 0.42, 0] });
  k.cyl(0.58, 0.58, 0.05, '#55564e', { p: [0, 0.81, 0] });
  k.box(0.34, 0.5, 1.56, METAL, { p: [-0.62, 0.3, 0], gloss: 0.7 });
  k.box(0.34, 0.5, 1.56, METAL, { p: [0.62, 0.3, 0], gloss: 0.7 });
};
const choke: Draw = (k) => {
  k.cyl(0.05, 0.05, 3.4, METAL, { r: [0, 0, Q] }, 10);
  k.cyl(0.34, 0.34, 0.35, BLACK, { p: [-0.72, 0, 0], r: [0, 0, Q] });
  k.cyl(0.34, 0.34, 0.35, BLACK, { p: [0.72, 0, 0], r: [0, 0, Q] });
  for (let i = 0; i < 12; i++)
    k.ring(0.3, 0.05, COPPER, { p: [-0.5 + i * 0.091, 0, 0], r: [0, Q, 0], gloss: 0.7 });
};
const transformer: Draw = (k) => {
  for (let i = 0; i < 9; i++)
    k.box(2, 1.7, 0.08, i % 2 ? METAL : STEEL, { p: [0, 0.95, -0.36 + i * 0.09] });
  k.round(1.15, 1.15, 1.5, 0.1, YELLOW, { p: [0, 0.95, 0] });
  k.box(1.17, 0.35, 1.52, RED, { p: [0, 0.95, 0] });
  k.box(1.5, 0.16, 1.7, INK, { p: [0, 0.18, 0] });
  for (const x of [-0.5, 0, 0.5]) for (const z of [-0.7, 0.7]) lead(k, x, z, 0.1, 0.45, 0.05);
};

/* Crystals */
const crystal: Draw = (k) => {
  const s = new Shape();
  s.absarc(-0.42, 0, 0.32, Q, -Q);
  s.absarc(0.42, 0, 0.32, -Q, Q);
  k.plate(s, 1.1, METAL, { p: [0, 0.75, 0], r: [-Q, 0, 0], gloss: 0.9 });
  const b = new Shape();
  b.absarc(-0.44, 0, 0.42, Q, -Q);
  b.absarc(0.44, 0, 0.42, -Q, Q);
  k.plate(b, 0.09, STEEL, { p: [0, 0.68, 0], r: [-Q, 0, 0] });
  lead(k, -0.35, 0, 0.68, 0.85);
  lead(k, 0.35, 0, 0.68, 0.85);
};
const canOscillator: Draw = (k) => {
  k.round(1.4, 0.55, 1.4, 0.16, METAL, { p: [0, 0.55, 0], gloss: 0.9 });
  k.box(1.6, 0.08, 1.6, STEEL, { p: [0, 0.27, 0] });
  k.cyl(0.08, 0.08, 0.03, INK, { p: [-0.42, 0.84, 0.42] });
  for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) lead(k, x, z, 0.25, 0.5);
};
const smdCrystal: Draw = (k) => {
  k.round(1.5, 0.3, 0.95, 0.05, SAND, { p: [0, 0.15, 0] });
  k.round(1.3, 0.12, 0.76, 0.05, METAL, { p: [0, 0.35, 0], gloss: 0.9 });
};

/* Transistor packages */
const to92 =
  (body = BLACK): Draw =>
  (k) => {
    const s = new Shape();
    s.absarc(0, 0, 0.55, -0.62, Math.PI + 0.62);
    s.closePath();
    k.plate(s, 1.05, body, { p: [0, 1.1, 0], r: [-Q, 0, 0] });
    for (const x of [-0.28, 0, 0.28]) lead(k, x, 0.05, 1.1, 1.1, 0.05);
  };
const to220 =
  (scale = 1, tab = METAL): Draw =>
  (k) => {
    const s = new Shape();
    s.moveTo(-0.7, 0);
    s.lineTo(0.7, 0);
    s.lineTo(0.7, 1.9);
    s.lineTo(-0.7, 1.9);
    s.closePath();
    const h = new Path();
    h.absarc(0, 1.55, 0.2, 0, Math.PI * 2);
    s.holes.push(h);
    k.at([0, 0, 0], [0, 0, 0], scale, () => {
      k.plate(s, 0.14, tab, { p: [0, 1.05, -0.24], gloss: 0.8 });
      k.round(1.42, 1.2, 0.46, 0.05, BLACK, { p: [0, 1.65, 0.05] });
      for (const x of [-0.45, 0, 0.45]) {
        k.box(0.2, 0.4, 0.09, METAL, { p: [x, 0.9, 0.05], gloss: 0.7 });
        k.box(0.12, 0.95, 0.09, METAL, { p: [x, 0.35, 0.05], gloss: 0.7 });
      }
    });
  };
const gull = (k: Kit, x: number, z: number, dir: number, w = 0.2) => {
  k.box(w, 0.08, 0.22, METAL, { p: [x, 0.3, z + dir * 0.1], gloss: 0.7 });
  k.box(w, 0.3, 0.08, METAL, { p: [x, 0.17, z + dir * 0.2], gloss: 0.7 });
  k.box(w, 0.07, 0.26, METAL, { p: [x, 0.04, z + dir * 0.3], gloss: 0.7 });
};
const sot23: Draw = (k) => {
  k.round(1.5, 0.55, 0.8, 0.06, BLACK, { p: [0, 0.4, 0] });
  gull(k, -0.45, 0.4, 1);
  gull(k, 0.45, 0.4, 1);
  gull(k, 0, -0.4, -1);
};
const dpak =
  (tab = 1.1): Draw =>
  (k) => {
    k.round(1.5, 0.55, 1.2, 0.06, BLACK, { p: [0, 0.38, 0] });
    k.box(tab, 0.12, 0.6, METAL, { p: [0, 0.1, -0.75], gloss: 0.8 });
    for (const x of [-0.5, 0, 0.5]) gull(k, x, 0.6, 1, 0.18);
  };
const bridge: Draw = (k) => {
  k.round(1.5, 1.2, 0.6, 0.08, BLACK, { p: [0, 1.3, 0] });
  k.cyl(0.14, 0.14, 0.04, CREAM, { p: [-0.5, 1.6, 0.31], r: [Q, 0, 0] });
  k.box(0.22, 0.05, 0.03, CREAM, { p: [0.5, 1.6, 0.31] });
  k.box(0.05, 0.22, 0.03, CREAM, { p: [0.5, 1.6, 0.31] });
  for (const x of [-0.54, -0.18, 0.18, 0.54]) lead(k, x, 0, 0.72, 0.8, 0.05);
};
const stud: Draw = (k) => {
  k.cyl(0.22, 0.22, 0.7, GOLD, { p: [0, 0.35, 0], gloss: 0.7 }, 24);
  for (let i = 0; i < 5; i++) k.ring(0.22, 0.03, GOLD, { p: [0, 0.1 + i * 0.12, 0], r: [Q, 0, 0] });
  k.cyl(0.62, 0.62, 0.32, GOLD, { p: [0, 0.86, 0], gloss: 0.7 }, 6);
  k.cyl(0.42, 0.46, 0.5, WHITE, { p: [0, 1.26, 0] });
  k.cyl(0.1, 0.1, 0.5, METAL, { p: [0, 1.7, 0], gloss: 0.7 }, 12);
  k.ring(0.13, 0.05, METAL, { p: [0, 2.02, 0] });
  k.cyl(0.05, 0.05, 0.5, METAL, { p: [0.27, 1.65, 0.1] }, 10);
};

/* Chips */
const dip =
  (pins: number, body = BLACK, wide = 1): Draw =>
  (k) => {
    const n = pins / 2;
    const w = n * 0.42 + 0.16;
    k.round(w, 0.5, wide, 0.05, body, { p: [0, 0.78, 0] });
    k.cyl(0.13, 0.13, 0.03, body === BLACK ? '#5c5d55' : INK, { p: [-w / 2 + 0.12, 1.03, 0] });
    for (let i = 0; i < n; i++)
      for (const d of [-1, 1]) {
        const x = (i - (n - 1) / 2) * 0.42;
        k.box(0.2, 0.09, 0.2, METAL, { p: [x, 0.76, d * (wide / 2 + 0.06)], gloss: 0.7 });
        k.box(0.2, 0.36, 0.08, METAL, { p: [x, 0.62, d * (wide / 2 + 0.15)], gloss: 0.7 });
        k.box(0.1, 0.45, 0.08, METAL, { p: [x, 0.23, d * (wide / 2 + 0.15)], gloss: 0.7 });
      }
  };
const soic =
  (pins: number, wide = 0.9): Draw =>
  (k) => {
    const n = pins / 2;
    const w = n * 0.34 + 0.12;
    k.round(w, 0.42, wide, 0.04, BLACK, { p: [0, 0.36, 0] });
    k.cyl(0.08, 0.08, 0.03, CREAM, { p: [-w / 2 + 0.2, 0.57, wide / 2 - 0.2] });
    for (let i = 0; i < n; i++)
      for (const d of [-1, 1]) gull(k, (i - (n - 1) / 2) * 0.34, (d * wide) / 2, d, 0.15);
  };
const quad =
  (n: number, legs: boolean): Draw =>
  (k) => {
    k.round(1.7, legs ? 0.34 : 0.3, 1.7, 0.04, BLACK, { p: [0, legs ? 0.32 : 0.15, 0] });
    k.cyl(0.1, 0.1, 0.03, CREAM, { p: [-0.6, legs ? 0.5 : 0.31, 0.6] });
    for (let i = 0; i < n; i++) {
      const t = (i - (n - 1) / 2) * (1.4 / (n - 1));
      if (legs)
        for (let s = 0; s < 4; s++)
          k.at([0, 0, 0], [0, s * Q, 0], 1, () => gull(k, t, 0.85, 1, 0.1));
      else
        for (let s = 0; s < 4; s++)
          k.at([0, 0, 0], [0, s * Q, 0], 1, () =>
            k.box(0.1, 0.12, 0.08, METAL, { p: [t, 0.06, 0.85], gloss: 0.7 }),
          );
    }
  };

/* Boards */
type BoardSpec = {
  w: number;
  d: number;
  color: string;
  pins?: number;
  both?: boolean;
  holes?: boolean;
};
const board =
  ({ w, d, color, pins = 0, both = false, holes = true }: BoardSpec, extra: Draw): Draw =>
  (k) => {
    const s = new Shape();
    const r = 0.1;
    s.moveTo(-w / 2 + r, -d / 2);
    s.lineTo(w / 2 - r, -d / 2);
    s.absarc(w / 2 - r, -d / 2 + r, r, -Q, 0);
    s.lineTo(w / 2, d / 2 - r);
    s.absarc(w / 2 - r, d / 2 - r, r, 0, Q);
    s.lineTo(-w / 2 + r, d / 2);
    s.absarc(-w / 2 + r, d / 2 - r, r, Q, Math.PI);
    s.lineTo(-w / 2, -d / 2 + r);
    s.absarc(-w / 2 + r, -d / 2 + r, r, Math.PI, Math.PI * 1.5);
    const corners: V3[] = holes
      ? [
          [-1, 0, -1],
          [1, 0, -1],
        ].map(([x, , z]) => [x * (w / 2 - 0.22), 0.12, z * (d / 2 - 0.22)] as V3)
      : [];
    for (const [x, , z] of corners) {
      const h = new Path();
      h.absarc(x, -z, 0.09, 0, Math.PI * 2);
      s.holes.push(h);
    }
    k.plate(s, 0.12, color, { r: [-Q, 0, 0] });
    for (const c of corners) k.ring(0.12, 0.03, GOLD, { p: c, r: [Q, 0, 0], gloss: 0.7 });
    for (let i = 0; i < pins; i++) {
      const x = (i - (pins - 1) / 2) * Math.min(0.3, (w - 0.3) / Math.max(1, pins - 1));
      for (const z of both ? [-1, 1] : [1]) {
        k.cyl(0.085, 0.085, 0.03, GOLD, { p: [x, 0.135, z * (d / 2 - 0.16)], gloss: 0.7 }, 14);
        k.cyl(0.04, 0.04, 0.04, INK, { p: [x, 0.14, z * (d / 2 - 0.16)] }, 10);
      }
    }
    k.at([0, 0.12, 0], [0, 0, 0], 1, extra);
  };
const chip = (k: Kit, x: number, z: number, s = 0.5, c = BLACK) => {
  k.box(s, 0.12, s, c, { p: [x, 0.06, z] });
  for (let i = -1; i <= 1; i++)
    for (const d of [-1, 1]) {
      k.box(s * 0.12, 0.05, 0.08, METAL, { p: [x + i * s * 0.28, 0.03, z + d * (s / 2 + 0.02)] });
      k.box(0.08, 0.05, s * 0.12, METAL, { p: [x + d * (s / 2 + 0.02), 0.03, z + i * s * 0.28] });
    }
};
const bit = (k: Kit, x: number, z: number, c = SAND, turn = 0) =>
  k.at([x, 0.05, z], [0, turn, 0], 1, () => {
    k.box(0.12, 0.1, 0.11, c);
    k.box(0.05, 0.11, 0.12, METAL, { p: [-0.08, 0, 0] });
    k.box(0.05, 0.11, 0.12, METAL, { p: [0.08, 0, 0] });
  });
const usb = (k: Kit, x: number, z: number, turn = 0) =>
  k.at([x, 0.13, z], [0, turn, 0], 1, () => {
    k.round(0.55, 0.26, 0.5, 0.08, METAL, { gloss: 0.9 });
    k.box(0.38, 0.1, 0.05, INK, { p: [0, 0, 0.25] });
  });
const screw = (k: Kit, x: number, z: number, n = 2, color = BLUE, turn = 0) =>
  k.at([x, 0, z], [0, turn, 0], 1, () => {
    for (let i = 0; i < n; i++) {
      const px = (i - (n - 1) / 2) * 0.46;
      k.box(0.46, 0.55, 0.5, color, { p: [px, 0.28, 0] });
      k.cyl(0.15, 0.15, 0.05, METAL, { p: [px, 0.57, -0.02], gloss: 0.7 }, 18);
      k.box(0.24, 0.03, 0.05, INK, { p: [px, 0.6, -0.02], r: [0, 0.7, 0] });
      k.box(0.24, 0.22, 0.03, INK, { p: [px, 0.18, 0.25] });
    }
  });
const miniCan = (k: Kit, x: number, z: number, h = 0.5) => {
  k.cyl(0.2, 0.2, h, METAL, { p: [x, h / 2, z], gloss: 0.8 });
  k.cyl(0.2, 0.2, 0.02, INK, { p: [x, h, z] });
};
const sensorBoard = (color: string, middle: Draw, pins = 5): Draw =>
  board({ w: 1.9, d: 1.6, color, pins }, (k) => {
    middle(k);
    bit(k, -0.62, 0.1);
    bit(k, 0.62, 0.1, INK);
    bit(k, 0.6, -0.15, SAND, Q);
  });

/* Heat sinks, power boards */
const heatsink: Draw = (k) => {
  k.box(1.8, 0.24, 1.6, STEEL, { p: [0, 0.12, 0] });
  for (let i = 0; i < 9; i++)
    k.box(0.09, 1, 1.6, METAL, { p: [-0.84 + i * 0.21, 0.7, 0], gloss: 0.6 });
};
const powerBoard = (w: number, color: string, coils: number, caps = 2): Draw =>
  board({ w, d: 1.4, color }, (k) => {
    for (let i = 0; i < coils; i++)
      k.at([-0.1 + i * 0.85 - (coils - 1) * 0.42, -0.04, -0.05], [0, 0, 0], 0.48, powerInductor);
    miniCan(k, -w / 2 + 0.36, 0.15);
    if (caps > 1) miniCan(k, w / 2 - 0.36, 0.15);
    k.box(0.3, 0.3, 0.32, BLUE, { p: [w / 2 - 0.72, 0.15, 0.42] });
    k.cyl(0.07, 0.07, 0.06, GOLD, { p: [w / 2 - 0.72, 0.32, 0.42], gloss: 0.8 });
    chip(k, -w / 2 + 0.8, 0.42, 0.3);
  });

/* Power sources */
const cell =
  (h: number, r: number, wrap: string, top: string): Draw =>
  (k) => {
    k.cyl(r, r, h, wrap, { p: [0, h / 2, 0] });
    k.cyl(r + 0.004, r + 0.004, h * 0.26, top, { p: [0, h * 0.87, 0] });
    k.cyl(r * 0.94, r * 0.94, 0.04, METAL, { p: [0, h + 0.01, 0], gloss: 0.8 });
    k.cyl(r * 0.36, r * 0.36, 0.14, METAL, { p: [0, h + 0.08, 0], gloss: 0.8 });
  };
const coin: Draw = (k) => {
  k.cyl(0.9, 0.9, 0.2, METAL, { p: [0, 0.14, 0], gloss: 0.9 }, 48);
  k.cyl(0.78, 0.78, 0.06, STEEL, { p: [0, 0.26, 0], gloss: 0.9 }, 48);
  k.box(0.4, 0.02, 0.09, INK, { p: [0, 0.3, 0] });
  k.box(0.09, 0.02, 0.4, INK, { p: [0, 0.3, 0] });
};
const holder: Draw = (k) => {
  k.box(2.6, 0.12, 1, INK, { p: [0, 0.06, 0] });
  k.box(2.6, 0.5, 0.1, INK, { p: [0, 0.3, -0.5] });
  k.box(2.6, 0.5, 0.1, INK, { p: [0, 0.3, 0.5] });
  k.box(0.1, 0.8, 1.1, INK, { p: [-1.28, 0.4, 0] });
  k.box(0.1, 0.8, 1.1, INK, { p: [1.28, 0.4, 0] });
  k.at([-1.12, 0.5, 0], [0, 0, -Q], 1, cell(2.1, 0.4, RED, INK));
};
const glassFuse: Draw = (k) => {
  k.cyl(0.26, 0.26, 1.5, '#dfe7dc', { r: [0, 0, Q], gloss: 0.9 });
  k.cyl(0.3, 0.3, 0.48, METAL, { p: [-0.85, 0, 0], r: [0, 0, Q], gloss: 0.9 });
  k.cyl(0.3, 0.3, 0.48, METAL, { p: [0.85, 0, 0], r: [0, 0, Q], gloss: 0.9 });
  k.wire(
    [
      [-0.6, 0, 0.27],
      [0, 0.04, 0.27],
      [0.6, 0, 0.27],
    ],
    0.025,
    INK,
  );
};
const bladeFuse: Draw = (k) => {
  k.round(1.5, 0.7, 0.4, 0.06, ORANGE, { p: [0, 1.3, 0] });
  k.round(1.2, 0.34, 0.36, 0.05, ORANGE, { p: [0, 0.85, 0] });
  k.box(0.36, 0.9, 0.09, METAL, { p: [-0.48, 0.42, 0], gloss: 0.8 });
  k.box(0.36, 0.9, 0.09, METAL, { p: [0.48, 0.42, 0], gloss: 0.8 });
};
const gasTube: Draw = (k) => {
  k.cyl(0.05, 0.05, 3, METAL, { r: [0, 0, Q] }, 10);
  k.cyl(0.42, 0.42, 0.7, WHITE, { r: [0, 0, Q] });
  k.cyl(0.46, 0.46, 0.14, METAL, { p: [-0.42, 0, 0], r: [0, 0, Q], gloss: 0.8 });
  k.cyl(0.46, 0.46, 0.14, METAL, { p: [0.42, 0, 0], r: [0, 0, Q], gloss: 0.8 });
};

/* Sensors */
const dht: Draw = (k) => {
  k.round(1.4, 1.9, 0.6, 0.08, WHITE, { p: [0, 1.5, 0] });
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 4; x++)
      k.box(0.2, 0.17, 0.03, BLACK, { p: [-0.42 + x * 0.28, 0.85 + y * 0.29, 0.3] });
  for (const x of [-0.4, -0.13, 0.13, 0.4]) lead(k, x, 0, 0.6, 0.7);
};
const probe: Draw = (k) => {
  k.cyl(0.16, 0.16, 1.1, METAL, { p: [-0.9, 0.16, 0], r: [0, 0, Q], gloss: 0.9 });
  k.ball(0.16, METAL, { p: [-1.45, 0.16, 0], gloss: 0.9 });
  k.cyl(0.13, 0.13, 0.4, BLACK, { p: [-0.2, 0.16, 0], r: [0, 0, Q] });
  k.wire(
    [
      [0, 0.16, 0],
      [0.7, 0.12, 0.1],
      [1.1, 0.12, 0.6],
      [0.4, 0.12, 0.95],
      [-0.5, 0.12, 0.8],
    ],
    0.1,
    BLACK,
    {},
    0.5,
  );
};
const pressurePort: Draw = (k) => {
  k.round(1.3, 0.5, 1.3, 0.06, WHITE, { p: [0, 0.6, 0] });
  k.cyl(0.42, 0.42, 0.3, WHITE, { p: [0, 1, 0] });
  k.cyl(0.2, 0.24, 0.7, WHITE, { p: [0, 1.4, 0] });
  k.cyl(0.09, 0.09, 0.02, INK, { p: [0, 1.76, 0] });
  for (const x of [-0.42, 0, 0.42]) for (const z of [-0.6, 0.6]) lead(k, x, z, 0.4, 0.45, 0.05);
};
const sonar: Draw = board({ w: 3, d: 1.35, color: BLUE, pins: 4 }, (k) => {
  for (const x of [-0.85, 0.85]) {
    k.cyl(0.56, 0.56, 0.75, METAL, { p: [x, 0.38, -0.05], gloss: 0.8 }, 40);
    k.cyl(0.46, 0.46, 0.03, INK, { p: [x, 0.76, -0.05] }, 40);
    k.cyl(0.2, 0.2, 0.04, STEEL, { p: [x, 0.78, -0.05] });
  }
  k.round(0.4, 0.18, 0.2, 0.08, METAL, { p: [0, 0.09, -0.45], gloss: 0.9 });
});
const irPair: Draw = (k) => {
  k.round(2.2, 0.75, 0.6, 0.08, BLACK, { p: [0, 0.8, 0] });
  for (const x of [-0.62, 0.62]) {
    k.cyl(0.3, 0.3, 0.14, INK, { p: [x, 0.8, 0.32], r: [Q, 0, 0], gloss: 0.8 });
    k.ball(0.22, '#5a4d57', { p: [x, 0.8, 0.36], s: [1, 1, 0.5], gloss: 1 });
  }
  for (const x of [-0.3, 0, 0.3]) lead(k, x, 0, 0.45, 0.45);
};
const ldr: Draw = (k) => {
  k.cyl(0.75, 0.75, 0.28, SAND, { p: [0, 1.4, 0], r: [Q, 0, 0] }, 40);
  k.wire(
    [
      [-0.5, 1.75, 0.15],
      [0.5, 1.75, 0.15],
      [0.5, 1.52, 0.15],
      [-0.55, 1.52, 0.15],
      [-0.55, 1.29, 0.15],
      [0.55, 1.29, 0.15],
      [0.5, 1.06, 0.15],
      [-0.5, 1.06, 0.15],
    ],
    0.05,
    RED,
  );
  lead(k, -0.3, 0, 0.8, 0.9);
  lead(k, 0.3, 0, 0.8, 0.8);
};
const led =
  (color: string, legs = 2): Draw =>
  (k) => {
    k.lathe(
      [
        [0, 0],
        [0.62, 0],
        [0.62, 0.16],
        [0.5, 0.18],
        [0.5, 0.75],
        [0.44, 0.98],
        [0.28, 1.17],
        [0, 1.25],
      ],
      color,
      {
        p: [0, 1.1, 0],
        gloss: 1,
      },
    );
    for (let i = 0; i < legs; i++)
      lead(k, (i - (legs - 1) / 2) * (legs > 2 ? 0.24 : 0.4), 0, 1.1, i === 0 ? 0.9 : 1.15, 0.05);
  };
const smdLed: Draw = (k) => {
  k.round(1.4, 0.45, 1.4, 0.04, WHITE, { p: [0, 0.23, 0] });
  k.cyl(0.55, 0.55, 0.03, YELLOW, { p: [0, 0.46, 0], gloss: 0.9 }, 40);
  k.box(0.14, 0.03, 0.14, INK, { p: [0.1, 0.48, 0] });
  for (const x of [-0.72, 0.72])
    for (const z of [-0.4, 0.4]) k.box(0.12, 0.2, 0.3, METAL, { p: [x, 0.1, z] });
};
const currentRing: Draw = (k) => {
  k.ring(0.75, 0.3, BLUE, { p: [0, 1.05, 0] });
  k.box(1.3, 0.5, 0.7, BLUE, { p: [0, 0.25, 0] });
  k.wire(
    [
      [-0.1, 1.05, -1.1],
      [0, 1.05, 0],
      [0.1, 1.05, 1.1],
    ],
    0.2,
    RED,
  );
};
const reed: Draw = (k) => {
  k.cyl(0.045, 0.045, 3.2, METAL, { r: [0, 0, Q] }, 10);
  k.cyl(0.24, 0.24, 1.5, '#cfe0cb', { r: [0, 0, Q], gloss: 1 });
  k.ball(0.24, '#cfe0cb', { p: [-0.75, 0, 0], gloss: 1 });
  k.ball(0.24, '#cfe0cb', { p: [0.75, 0, 0], gloss: 1 });
  k.box(0.9, 0.05, 0.12, INK, { p: [-0.2, 0.04, 0.22] });
};
const loadCell: Draw = (k) => {
  const s = new Shape();
  s.moveTo(-1.5, 0);
  s.lineTo(1.5, 0);
  s.lineTo(1.5, 0.6);
  s.lineTo(-1.5, 0.6);
  s.closePath();
  for (const x of [-0.24, 0.24]) {
    const h = new Path();
    h.absarc(x, 0.3, 0.21, 0, Math.PI * 2);
    s.holes.push(h);
  }
  k.plate(s, 0.6, METAL, { p: [0, 0, -0.3], gloss: 0.7 });
  k.box(1, 0.05, 0.4, WHITE, { p: [0, 0.62, 0] });
  k.box(0.7, 0.03, 0.24, GOLD, { p: [0, 0.65, 0] });
  for (const x of [-1.25, -0.95, 0.95, 1.25]) k.cyl(0.1, 0.1, 0.02, INK, { p: [x, 0.61, 0] });
  k.wire(
    [
      [0.4, 0.64, 0.15],
      [0.7, 0.5, 0.5],
      [1.3, 0.1, 0.8],
    ],
    0.045,
    RED,
    {},
    0.5,
  );
  k.wire(
    [
      [0.35, 0.64, 0.18],
      [0.55, 0.4, 0.6],
      [1, 0.1, 0.95],
    ],
    0.045,
    INK,
    {},
    0.5,
  );
};
const fsr: Draw = (k) => {
  k.cyl(0.75, 0.75, 0.06, SAND, { p: [0, 0.06, -0.5] }, 40);
  k.cyl(0.58, 0.58, 0.05, INK, { p: [0, 0.08, -0.5] }, 40);
  k.box(0.36, 0.06, 1.5, SAND, { p: [0, 0.055, 0.85] });
  k.box(0.07, 0.03, 1.5, METAL, { p: [-0.08, 0.1, 0.85] });
  k.box(0.07, 0.03, 1.5, METAL, { p: [0.08, 0.1, 0.85] });
};
const gasCan: Draw = (k) => {
  k.cyl(0.8, 0.8, 0.3, BLACK, { p: [0, 0.45, 0] }, 40);
  k.cyl(0.68, 0.68, 0.75, METAL, { p: [0, 0.95, 0], gloss: 0.8 }, 40);
  k.cyl(0.52, 0.52, 0.04, ORANGE, { p: [0, 1.34, 0] }, 40);
  for (let i = -2; i <= 2; i++) {
    k.box(0.95 - Math.abs(i) * 0.12, 0.02, 0.035, INK, { p: [0, 1.37, i * 0.18] });
    k.box(0.035, 0.02, 0.95 - Math.abs(i) * 0.12, INK, { p: [i * 0.18, 1.37, 0] });
  }
  for (const x of [-0.4, 0, 0.4]) for (const z of [-0.4, 0.4]) lead(k, x, z, 0.3, 0.45);
};

/* Dev boards and modules */
const nano: Draw = board(
  { w: 3.2, d: 1.3, color: BLUE, pins: 10, both: true, holes: false },
  (k) => {
    k.at([0.25, 0, 0], [0, Q / 2, 0], 1, () => chip(k, 0, 0, 0.55));
    usb(k, -1.45, 0, -Q);
    k.round(0.24, 0.12, 0.24, 0.03, METAL, { p: [-0.62, 0.07, 0] });
    k.cyl(0.07, 0.07, 0.08, RED, { p: [-0.62, 0.15, 0] });
    bit(k, 0.95, 0.12, RED);
    bit(k, 0.95, -0.14, YELLOW);
  },
);
const zigzag = (k: Kit, x: number, z: number, s = 1) => {
  const pts: V3[] = [];
  for (let i = 0; i < 5; i++) {
    pts.push([x + i * 0.15 * s, 0.02, z + (i % 2 ? 0.45 : 0) * s]);
    pts.push([x + (i + 1) * 0.15 * s, 0.02, z + (i % 2 ? 0.45 : 0) * s]);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    k.box(Math.abs(b[0] - a[0]) + 0.05, 0.03, Math.abs(b[2] - a[2]) + 0.05, GOLD, {
      p: [(a[0] + b[0]) / 2, 0.02, (a[2] + b[2]) / 2],
    });
  }
};
const esp: Draw = board({ w: 3.2, d: 1.6, color: INK, pins: 10, both: true, holes: false }, (k) => {
  k.box(1.45, 0.05, 1.05, '#44505a', { p: [-0.75, 0.03, 0] });
  k.round(0.95, 0.2, 0.9, 0.03, METAL, { p: [-0.45, 0.13, 0], gloss: 0.8 });
  k.at([-1.4, 0.05, -0.22], [0, Q, 0], 0.9, () => zigzag(k, -0.55, 0));
  chip(k, 0.6, 0, 0.3);
  usb(k, 1.45, 0, Q);
  k.cyl(0.07, 0.07, 0.12, METAL, { p: [1.1, 0.06, 0.42] });
  k.cyl(0.07, 0.07, 0.12, METAL, { p: [1.1, 0.06, -0.42] });
});
const pico: Draw = board(
  { w: 3.2, d: 1.35, color: GREEN, pins: 10, both: true, holes: false },
  (k) => {
    chip(k, 0.15, 0, 0.5);
    usb(k, -1.45, 0, -Q);
    k.round(0.28, 0.12, 0.2, 0.03, WHITE, { p: [-0.75, 0.07, 0.1] });
    bit(k, -0.35, 0.18);
    bit(k, 0.7, -0.1, INK);
    bit(k, 0.95, 0.12);
  },
);
const radio = (color: string): Draw =>
  board({ w: 2, d: 1.5, color, pins: 6, holes: false }, (k) => {
    zigzag(k, 0.05, -0.55, 0.95);
    k.at([-0.45, 0, -0.05], [0, 0, 0], 1, () => chip(k, 0, 0, 0.45));
    k.round(0.34, 0.14, 0.2, 0.05, METAL, { p: [0.45, 0.08, 0.15], gloss: 0.9 });
  });
const shielded: Draw = board(
  { w: 1.7, d: 1.7, color: BLUE, pins: 7, both: true, holes: false },
  (k) => k.round(1.1, 0.24, 0.95, 0.04, METAL, { p: [0, 0.13, 0], gloss: 0.9 }),
);

/* Switches and movement */
const tactile: Draw = (k) => {
  k.round(1.5, 0.6, 1.5, 0.05, BLACK, { p: [0, 0.55, 0] });
  k.box(1.44, 0.06, 1.44, METAL, { p: [0, 0.87, 0], gloss: 0.7 });
  k.cyl(0.42, 0.42, 0.5, RED, { p: [0, 1.12, 0] });
  for (const x of [-0.78, 0.78])
    for (const z of [-0.45, 0.45]) k.box(0.08, 0.7, 0.18, METAL, { p: [x, 0.35, z] });
};
const toggle: Draw = (k) => {
  k.round(1.3, 0.9, 0.8, 0.05, BLUE, { p: [0, 0.75, 0] });
  k.box(1.34, 0.1, 0.84, METAL, { p: [0, 1.22, 0], gloss: 0.7 });
  k.cyl(0.26, 0.26, 0.5, METAL, { p: [0, 1.5, 0], gloss: 0.8 }, 20);
  k.cyl(0.4, 0.4, 0.14, METAL, { p: [0, 1.42, 0], gloss: 0.8 }, 6);
  k.at([0, 1.7, 0], [0, 0, -0.38], 1, () => {
    k.cyl(0.13, 0.09, 0.85, METAL, { p: [0, 0.42, 0], gloss: 0.9 });
    k.ball(0.14, METAL, { p: [0, 0.86, 0], gloss: 0.9 });
  });
  for (const x of [-0.4, 0, 0.4]) k.box(0.18, 0.5, 0.07, METAL, { p: [x, 0.15, 0], gloss: 0.7 });
};
const slideSwitch: Draw = (k) => {
  k.round(1.7, 0.6, 0.8, 0.05, METAL, { p: [0, 0.6, 0], gloss: 0.7 });
  k.box(0.9, 0.03, 0.36, INK, { p: [0, 0.91, 0] });
  k.box(0.34, 0.42, 0.32, BLACK, { p: [-0.22, 1.1, 0] });
  for (const x of [-0.5, 0, 0.5]) lead(k, x, 0, 0.3, 0.45, 0.05);
};
const relay: Draw = (k) => {
  k.round(1.9, 1.5, 1.5, 0.06, BLUE, { p: [0, 1.1, 0] });
  k.box(1.5, 0.03, 0.12, WHITE, { p: [0, 1.87, -0.35] });
  k.box(1.1, 0.03, 0.12, WHITE, { p: [-0.2, 1.87, -0.05] });
  k.box(1.3, 0.03, 0.12, WHITE, { p: [-0.1, 1.87, 0.25] });
  for (const [x, z] of [
    [-0.7, 0.4],
    [-0.7, -0.4],
    [0.7, 0.4],
    [0.7, -0.4],
    [0, 0.5],
  ])
    lead(k, x, z, 0.36, 0.4, 0.06);
};
const ssr: Draw = (k) => {
  k.box(2.3, 0.16, 1.7, METAL, { p: [0, 0.08, 0], gloss: 0.7 });
  k.round(1.8, 0.7, 1.6, 0.05, WHITE, { p: [0, 0.5, 0] });
  for (const x of [-0.6, 0.6])
    for (const z of [-0.5, 0.5]) {
      k.cyl(0.2, 0.2, 0.16, GOLD, { p: [x, 0.92, z], gloss: 0.7 });
      k.box(0.28, 0.03, 0.06, INK, { p: [x, 1.01, z], r: [0, 0.6, 0] });
    }
  k.cyl(0.08, 0.08, 0.05, RED, { p: [0, 0.87, 0.55] });
};
const dcMotor: Draw = (k) => {
  k.cyl(0.62, 0.62, 1.5, METAL, { p: [0, 0.62, 0], r: [0, 0, Q], gloss: 0.8 }, 40);
  k.box(1.5, 1, 1.26, METAL, { p: [0, 0.62, 0], s: [0.98, 0.94, 1], gloss: 0.8 });
  k.cyl(0.6, 0.6, 0.2, CREAM, { p: [-0.84, 0.62, 0], r: [0, 0, Q] }, 40);
  k.cyl(0.24, 0.24, 0.18, METAL, { p: [0.83, 0.62, 0], r: [0, 0, Q] });
  k.cyl(0.08, 0.08, 0.9, STEEL, { p: [1.2, 0.62, 0], r: [0, 0, Q], gloss: 0.9 }, 14);
  k.cyl(0.3, 0.3, 0.3, YELLOW, { p: [1.42, 0.62, 0], r: [0, 0, Q] }, 10);
  k.wire(
    [
      [-0.92, 0.85, 0.3],
      [-1.3, 0.8, 0.4],
      [-1.5, 0.1, 0.7],
    ],
    0.06,
    RED,
    {},
    0.5,
  );
  k.wire(
    [
      [-0.92, 0.4, 0.3],
      [-1.2, 0.35, 0.5],
      [-1.2, 0.08, 1],
    ],
    0.06,
    INK,
    {},
    0.5,
  );
};
const stepper: Draw = (k) => {
  k.round(1.6, 0.4, 1.6, 0.14, METAL, { p: [0, 0.2, 0], gloss: 0.7 });
  k.round(1.56, 0.75, 1.56, 0.1, BLACK, { p: [0, 0.75, 0] });
  k.round(1.6, 0.36, 1.6, 0.14, METAL, { p: [0, 1.28, 0], gloss: 0.7 });
  k.cyl(0.44, 0.44, 0.1, METAL, { p: [0, 1.5, 0], gloss: 0.8 });
  k.cyl(0.12, 0.12, 0.8, STEEL, { p: [0, 1.9, 0], gloss: 0.9 }, 16);
  for (const x of [-0.6, 0.6])
    for (const z of [-0.6, 0.6]) k.cyl(0.09, 0.09, 0.03, INK, { p: [x, 1.47, z] });
  k.box(0.5, 0.26, 0.2, WHITE, { p: [0, 0.3, 0.86] });
};
const solenoid: Draw = (k) => {
  k.box(1.6, 0.1, 1, METAL, { p: [0, 0.05, 0], gloss: 0.7 });
  k.box(0.1, 1, 1, METAL, { p: [-0.75, 0.5, 0], gloss: 0.7 });
  k.box(0.1, 1, 1, METAL, { p: [0.75, 0.5, 0], gloss: 0.7 });
  k.cyl(0.44, 0.44, 1.38, YELLOW, { p: [0, 0.55, 0], r: [0, 0, Q] });
  k.cyl(0.18, 0.18, 1.3, METAL, { p: [1.1, 0.55, 0], r: [0, 0, Q], gloss: 0.9 });
  k.cyl(0.28, 0.28, 0.1, METAL, { p: [1.72, 0.55, 0], r: [0, 0, Q] });
};
const servo =
  (body: string, horn: string): Draw =>
  (k) => {
    k.round(1.7, 1.5, 0.85, 0.05, body, { p: [0, 0.75, 0] });
    k.box(2.5, 0.14, 0.85, body, { p: [0, 1.12, 0] });
    for (const x of [-1.08, 1.08]) k.cyl(0.1, 0.1, 0.03, INK, { p: [x, 1.2, 0] });
    k.cyl(0.42, 0.42, 0.26, body, { p: [0.42, 1.62, 0] });
    k.cyl(0.14, 0.14, 0.2, horn, { p: [0.42, 1.82, 0] });
    k.at([0.42, 1.95, 0], [0, 0.5, 0], 1, () => {
      const s = new Shape();
      s.absarc(0, 0, 0.22, -Q, Q, true);
      s.lineTo(0, 0.22);
      s.lineTo(1, 0.11);
      s.absarc(1, 0, 0.11, Q, -Q, true);
      s.lineTo(0, -0.22);
      k.plate(s, 0.12, horn, { r: [-Q, 0, 0] });
      k.cyl(0.08, 0.08, 0.03, INK, { p: [0, 0.13, 0] });
    });
    k.wire(
      [
        [-0.85, 0.3, 0],
        [-1.3, 0.3, 0.1],
        [-1.5, 0.1, 0.7],
      ],
      0.05,
      ORANGE,
      {},
      0.5,
    );
    k.wire(
      [
        [-0.85, 0.3, 0.1],
        [-1.22, 0.3, 0.2],
        [-1.4, 0.1, 0.75],
      ],
      0.05,
      RED,
      {},
      0.5,
    );
    k.wire(
      [
        [-0.85, 0.3, 0.2],
        [-1.14, 0.3, 0.3],
        [-1.3, 0.1, 0.8],
      ],
      0.05,
      INK,
      {},
      0.5,
    );
  };
const driverBoard: Draw = board({ w: 2.2, d: 2, color: RED, pins: 0 }, (k) => {
  k.at([0, 0, -0.35], [0, 0, 0], 0.62, heatsink);
  screw(k, -0.55, 0.72, 2, BLUE);
  screw(k, 0.55, 0.72, 2, BLUE);
  miniCan(k, -0.82, -0.3, 0.45);
});
const stepstick: Draw = board(
  { w: 2.1, d: 1.5, color: PURPLE, pins: 7, both: true, holes: false },
  (k) => {
    k.at([0, 0, 0], [0, 0, 0], 0.4, heatsink);
    k.cyl(0.12, 0.12, 0.08, METAL, { p: [0.75, 0.04, 0] });
    bit(k, -0.7, 0.1);
  },
);
const fan: Draw = (k) => {
  const s = new Shape();
  s.moveTo(-1, -1);
  s.lineTo(1, -1);
  s.lineTo(1, 1);
  s.lineTo(-1, 1);
  s.closePath();
  const h = new Path();
  h.absarc(0, 0, 0.9, 0, Math.PI * 2);
  s.holes.push(h);
  for (const x of [-0.84, 0.84])
    for (const y of [-0.84, 0.84]) {
      const c = new Path();
      c.absarc(x, y, 0.09, 0, Math.PI * 2);
      s.holes.push(c);
    }
  k.plate(s, 0.5, BLACK, { p: [0, 1, -0.25] });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    k.at([0, 1, 0], [0, 0, a], 1, () =>
      k.box(0.55, 0.42, 0.05, YELLOW, { p: [0.58, 0, 0], r: [0.6, 0, 0] }),
    );
  }
  k.cyl(0.36, 0.36, 0.42, RED, { p: [0, 1, 0], r: [Q, 0, 0] });
};
const peltier: Draw = (k) => {
  k.box(1.9, 0.09, 1.9, WHITE, { p: [0, 0.05, 0] });
  k.box(1.75, 0.18, 1.75, STEEL, { p: [0, 0.18, 0] });
  k.box(1.9, 0.09, 1.9, WHITE, { p: [0, 0.31, 0] });
  k.wire(
    [
      [-0.6, 0.18, 0.9],
      [-0.6, 0.14, 1.4],
      [-0.2, 0.08, 1.9],
    ],
    0.06,
    RED,
    {},
    0.5,
  );
  k.wire(
    [
      [0.6, 0.18, 0.9],
      [0.6, 0.14, 1.4],
      [0.9, 0.08, 1.8],
    ],
    0.06,
    INK,
    {},
    0.5,
  );
};

/* Light and sound */
const sevenSeg: Draw = (k) => {
  k.round(1.5, 2.1, 0.6, 0.04, INK, { p: [0, 1.35, 0] });
  const seg = (x: number, y: number, up: boolean) =>
    k.box(up ? 0.15 : 0.6, up ? 0.6 : 0.15, 0.03, RED, {
      p: [x + (y - 1.35) * 0.09, y, 0.31],
      gloss: 0.8,
    });
  seg(0, 2.05, false);
  seg(0, 1.35, false);
  seg(0, 0.65, false);
  seg(-0.4, 1.7, true);
  seg(0.4, 1.7, true);
  seg(0.4, 1, true);
  k.cyl(0.08, 0.08, 0.03, RED, { p: [0.6, 0.62, 0.31], r: [Q, 0, 0] });
  for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) lead(k, x, 0, 0.3, 0.45);
};
const oled: Draw = board({ w: 2.1, d: 2, color: BLUE, pins: 0 }, (k) => {
  k.box(1.9, 0.12, 1.15, INK, { p: [0, 0.07, 0.15], gloss: 0.9 });
  k.box(0.9, 0.02, 0.1, '#bfe0ea', { p: [-0.3, 0.14, -0.15] });
  k.box(1.3, 0.02, 0.1, '#bfe0ea', { p: [-0.1, 0.14, 0.12] });
  k.cyl(0.16, 0.16, 0.02, YELLOW, { p: [0.55, 0.14, 0.42] });
  for (const x of [-0.45, -0.15, 0.15, 0.45])
    k.cyl(0.05, 0.05, 0.4, GOLD, { p: [x, 0.1, -0.8] }, 10);
});
const lcd: Draw = board({ w: 3.4, d: 1.7, color: GREEN, pins: 0 }, (k) => {
  k.box(3, 0.3, 1, INK, { p: [0, 0.15, 0.1] });
  k.box(2.6, 0.03, 0.62, '#b9cf6d', { p: [0, 0.31, 0.1] });
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < 12; c++)
      k.box(0.12, 0.02, 0.18, '#7d9a3f', { p: [-1.1 + c * 0.2, 0.33, -0.05 + r * 0.28] });
});
const buzzer: Draw = (k) => {
  k.cyl(0.8, 0.8, 0.95, BLACK, { p: [0, 0.85, 0] }, 40);
  k.cyl(0.18, 0.18, 0.03, '#0f0f0d', { p: [0, 1.33, 0] });
  k.ring(0.2, 0.035, STEEL, { p: [0, 1.33, 0], r: [Q, 0, 0] });
  k.box(0.24, 0.03, 0.06, WHITE, { p: [-0.48, 1.34, 0] });
  k.box(0.06, 0.03, 0.24, WHITE, { p: [-0.48, 1.34, 0] });
  lead(k, -0.35, 0, 0.4, 0.5);
  lead(k, 0.35, 0, 0.4, 0.4);
};
const piezo: Draw = (k) => {
  k.cyl(1, 1, 0.07, GOLD, { p: [0, 0.05, 0], gloss: 0.8 }, 48);
  k.cyl(0.7, 0.7, 0.05, WHITE, { p: [0, 0.1, 0] }, 48);
  k.ball(0.09, METAL, { p: [0.3, 0.13, 0.2] });
  k.ball(0.09, METAL, { p: [0.84, 0.1, 0.2] });
  k.wire(
    [
      [0.3, 0.15, 0.2],
      [0.7, 0.3, 0.7],
      [1.2, 0.06, 1.2],
    ],
    0.05,
    RED,
    {},
    0.5,
  );
  k.wire(
    [
      [0.84, 0.12, 0.2],
      [1.2, 0.2, 0.5],
      [1.6, 0.06, 0.9],
    ],
    0.05,
    INK,
    {},
    0.5,
  );
};
const speaker: Draw = (k) => {
  k.cyl(0.55, 0.7, 0.3, STEEL, { p: [0, 0.15, 0] }, 40);
  k.lathe(
    [
      [0.55, 0],
      [1.1, 0.35],
      [1.15, 0.35],
      [1.15, 0.45],
      [1.02, 0.45],
      [0.35, 0.2],
      [0, 0.2],
    ],
    METAL,
    { p: [0, 0.3, 0] },
  );
  k.ring(0.95, 0.09, BLACK, { p: [0, 0.75, 0], r: [Q, 0, 0] });
  k.lathe(
    [
      [0.9, 0.42],
      [0.35, 0.16],
      [0, 0.16],
    ],
    SAND,
    { p: [0, 0.32, 0] },
  );
  k.ball(0.36, BLACK, { p: [0, 0.46, 0], s: [1, 0.55, 1] }, true);
};
const electret: Draw = (k) => {
  k.cyl(0.65, 0.65, 0.7, METAL, { p: [0, 0.8, 0], gloss: 0.8 }, 40);
  k.cyl(0.55, 0.55, 0.05, BLACK, { p: [0, 1.17, 0] }, 40);
  lead(k, -0.2, 0, 0.45, 0.5);
  lead(k, 0.2, 0, 0.45, 0.5);
};

/* Wiring */
const spool =
  (wire: string): Draw =>
  (k) => {
    k.cyl(0.95, 0.95, 0.12, INK, { p: [-0.62, 0.95, 0], r: [0, 0, Q] }, 40);
    k.cyl(0.95, 0.95, 0.12, INK, { p: [0.62, 0.95, 0], r: [0, 0, Q] }, 40);
    for (let i = 0; i < 9; i++)
      k.ring(0.66, 0.075, wire, { p: [-0.5 + i * 0.125, 0.95, 0], r: [0, Q, 0] });
    k.cyl(0.66, 0.66, 1.1, wire, { p: [0, 0.95, 0], r: [0, 0, Q] });
    k.cyl(0.24, 0.24, 1.4, SAND, { p: [0, 0.95, 0], r: [0, 0, Q] });
    k.wire(
      [
        [0.2, 0.3, 0.45],
        [0.5, 0.08, 1],
        [1.3, 0.08, 1.1],
      ],
      0.07,
      wire,
      {},
      0.5,
    );
  };
const jumper: Draw = (k) => {
  [RED, YELLOW, BLUE, GREEN].forEach((c, i) => {
    const z = -0.6 + i * 0.4;
    k.wire(
      [
        [-1.2, 0.1, z],
        [-0.6, 0.35 + i * 0.06, z + 0.1],
        [0.5, 0.12, z - 0.15],
        [1.2, 0.1, z],
      ],
      0.075,
      c,
      {},
      0.5,
    );
    for (const d of [-1, 1]) {
      k.box(0.5, 0.18, 0.18, INK, { p: [d * 1.4, 0.1, z] });
      k.box(0.4, 0.05, 0.05, METAL, { p: [d * 1.82, 0.1, z], gloss: 0.8 });
    }
  });
};
const ribbon: Draw = (k) => {
  for (let i = 0; i < 9; i++)
    k.wire(
      [
        [-1.3, 0.2, -0.56 + i * 0.14],
        [-0.5, 0.7, -0.56 + i * 0.14],
        [0.4, 0.15, -0.56 + i * 0.14],
        [1.3, 0.2, -0.56 + i * 0.14],
      ],
      0.075,
      i ? METAL : RED,
      {},
      0.5,
    );
  for (const d of [-1, 1]) {
    k.box(0.42, 0.36, 1.6, BLACK, { p: [d * 1.42, 0.2, 0] });
    k.box(0.12, 0.08, 0.5, '#5c5d55', { p: [d * 1.42, 0.41, 0] });
  }
};
const usbPlug: Draw = (k) => {
  k.round(1.1, 0.5, 0.9, 0.08, BLACK, { p: [0, 0.3, 0] });
  k.box(0.85, 0.3, 0.72, METAL, { p: [0.95, 0.3, 0], gloss: 0.9 });
  k.box(0.14, 0.02, 0.14, INK, { p: [1.05, 0.46, 0.17] });
  k.box(0.14, 0.02, 0.14, INK, { p: [1.05, 0.46, -0.17] });
  k.cyl(0.16, 0.2, 0.4, BLACK, { p: [-0.7, 0.3, 0], r: [0, 0, Q] });
  k.wire(
    [
      [-0.85, 0.3, 0],
      [-1.5, 0.2, 0.1],
      [-1.6, 0.14, 1],
      [-0.6, 0.14, 1.25],
      [0.6, 0.14, 1.1],
    ],
    0.13,
    BLACK,
    {},
    0.5,
  );
};
const jst: Draw = (k) => {
  k.box(1.4, 0.9, 0.12, WHITE, { p: [0, 0.75, -0.4] });
  k.box(1.4, 0.7, 0.12, WHITE, { p: [0, 0.65, 0.4] });
  k.box(0.12, 0.9, 0.9, WHITE, { p: [-0.7, 0.75, 0] });
  k.box(0.12, 0.9, 0.9, WHITE, { p: [0.7, 0.75, 0] });
  k.box(1.4, 0.14, 0.9, WHITE, { p: [0, 0.35, 0] });
  for (const x of [-0.36, 0, 0.36]) k.box(0.1, 1.25, 0.1, GOLD, { p: [x, 0.5, 0], gloss: 0.8 });
};
const barrel: Draw = (k) => {
  k.round(0.9, 1, 0.9, 0.05, BLACK, { p: [-0.75, 0.55, 0] });
  k.cyl(0.42, 0.42, 1.3, BLACK, { p: [0.2, 0.62, 0], r: [0, 0, Q] });
  k.cyl(0.3, 0.3, 0.03, '#0f0f0d', { p: [0.86, 0.62, 0], r: [0, 0, Q] });
  k.cyl(0.07, 0.07, 0.2, GOLD, { p: [0.84, 0.62, 0], r: [0, 0, Q], gloss: 0.8 });
  for (const x of [-1, -0.3]) k.box(0.1, 0.4, 0.3, METAL, { p: [x, -0.05, 0.2] });
};
const terminal: Draw = (k) => screw(k, 0, 0, 3, GREEN);
const pins =
  (n: number, kind: 'male' | 'female' | 'angle'): Draw =>
  (k) => {
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.34;
      if (kind === 'female') {
        k.box(0.34, 0.95, 0.36, BLACK, { p: [x, 0.8, 0] });
        k.box(0.14, 0.03, 0.14, '#0f0f0d', { p: [x, 1.29, 0] });
        k.box(0.08, 0.5, 0.08, GOLD, { p: [x, 0.2, 0], gloss: 0.8 });
      } else {
        k.box(0.32, 0.32, 0.32, BLACK, { p: [x, 0.55, 0] });
        k.box(0.09, 0.55, 0.09, GOLD, { p: [x, 0.18, 0], gloss: 0.8 });
        if (kind === 'male') k.box(0.09, 0.95, 0.09, GOLD, { p: [x, 1.15, 0], gloss: 0.8 });
        else {
          k.box(0.09, 0.3, 0.09, GOLD, { p: [x, 0.83, 0], gloss: 0.8 });
          k.box(0.09, 0.09, 0.95, GOLD, { p: [x, 0.95, 0.43], gloss: 0.8 });
        }
      }
    }
  };
const breadboard =
  (cols: number, rails: boolean): Draw =>
  (k) => {
    const w = cols * 0.16 + 0.2;
    k.round(w, 0.3, rails ? 1.9 : 1.4, 0.04, WHITE, { p: [0, 0.15, 0] });
    k.box(w - 0.1, 0.03, 0.09, '#d8d2bd', { p: [0, 0.3, 0] });
    for (let c = 0; c < cols; c++)
      for (const z of [-0.5, -0.36, -0.22, 0.22, 0.36, 0.5])
        k.box(0.07, 0.02, 0.07, BLACK, { p: [(c - (cols - 1) / 2) * 0.16, 0.305, z] });
    if (rails)
      for (const d of [-1, 1]) {
        k.box(w - 0.2, 0.02, 0.03, RED, { p: [0, 0.305, d * 0.86] });
        k.box(w - 0.2, 0.02, 0.03, BLUE, { p: [0, 0.305, d * 0.66] });
      }
  };
const perfboard =
  (w: number, d: number, color: string): Draw =>
  (k) => {
    k.box(w * 0.2 + 0.2, 0.1, d * 0.2 + 0.2, color, { p: [0, 0.05, 0] });
    for (let x = 0; x < w; x++)
      for (let z = 0; z < d; z++) {
        k.cyl(
          0.07,
          0.07,
          0.02,
          COPPER,
          { p: [(x - (w - 1) / 2) * 0.2, 0.11, (z - (d - 1) / 2) * 0.2], gloss: 0.6 },
          10,
        );
        k.cyl(
          0.03,
          0.03,
          0.02,
          INK,
          { p: [(x - (w - 1) / 2) * 0.2, 0.12, (z - (d - 1) / 2) * 0.2] },
          8,
        );
      }
  };
const adapter: Draw = board(
  { w: 1.9, d: 1.7, color: GREEN, pins: 6, both: true, holes: false },
  (k) => {
    for (let i = 0; i < 6; i++)
      for (const s of [-1, 1])
        k.box(0.1, 0.02, 0.4, GOLD, { p: [(i - 2.5) * 0.17, 0.01, s * 0.25], gloss: 0.8 });
  },
);
const whip: Draw = (k) => {
  k.cyl(0.24, 0.24, 0.4, GOLD, { p: [0, 0.2, 0], gloss: 0.8 }, 6);
  k.cyl(0.2, 0.2, 0.4, BLACK, { p: [0, 0.6, 0] });
  k.at([0, 0.85, 0], [0, 0, 0.3], 1, () => {
    k.round(0.36, 0.36, 0.3, 0.08, BLACK);
    k.cyl(0.13, 0.19, 2.2, BLACK, { p: [0, 1.25, 0] });
    k.ball(0.13, BLACK, { p: [0, 2.35, 0] });
  });
};
const spring: Draw = (k) => {
  const pts: V3[] = [];
  for (let i = 0; i <= 72; i++) {
    const a = (i / 12) * Math.PI * 2;
    pts.push([Math.cos(a) * 0.4, 0.5 + i * 0.022, Math.sin(a) * 0.4]);
  }
  k.wire(pts, 0.065, COPPER, {}, 0.5);
  k.wire(
    [
      [0.4, 0.5, 0],
      [0.1, 0.4, 0],
      [0, 0, 0],
    ],
    0.065,
    COPPER,
  );
};
const patch: Draw = (k) => {
  k.box(1.7, 0.3, 1.7, SAND, { p: [0, 0.15, 0] });
  k.box(1.25, 0.03, 1.25, METAL, { p: [0, 0.31, 0], gloss: 0.9 });
  k.ball(0.1, METAL, { p: [0.2, 0.34, 0.15] });
};
const canChip: Draw = (k) => {
  k.cyl(0.8, 0.8, 0.1, METAL, { p: [0, 1, 0], gloss: 0.8 }, 40);
  k.cyl(0.68, 0.68, 0.55, METAL, { p: [0, 1.32, 0], gloss: 0.8 }, 40);
  k.box(0.2, 0.08, 0.2, METAL, { p: [0.78, 1, 0.3] });
  for (let i = 0; i < 8; i++)
    lead(k, Math.cos((i / 8) * 6.283) * 0.45, Math.sin((i / 8) * 6.283) * 0.45, 1, 1);
};
const dsub: Draw = (k) => {
  const s = new Shape();
  s.moveTo(-0.95, 0.35);
  s.lineTo(0.95, 0.35);
  s.lineTo(0.78, -0.35);
  s.lineTo(-0.78, -0.35);
  s.closePath();
  k.box(2.6, 0.95, 0.12, METAL, { p: [0, 0.6, 0], gloss: 0.8 });
  k.plate(s, 0.45, METAL, { p: [0, 0.6, 0.05], gloss: 0.8 });
  k.plate(s, 0.02, INK, { p: [0, 0.6, 0.5], s: 0.92 });
  for (let i = 0; i < 5; i++)
    k.cyl(0.055, 0.055, 0.1, GOLD, { p: [-0.56 + i * 0.28, 0.74, 0.55], r: [Q, 0, 0] }, 10);
  for (let i = 0; i < 4; i++)
    k.cyl(0.055, 0.055, 0.1, GOLD, { p: [-0.42 + i * 0.28, 0.46, 0.55], r: [Q, 0, 0] }, 10);
  for (const x of [-1.12, 1.12])
    k.cyl(0.13, 0.13, 0.2, METAL, { p: [x, 0.6, 0.12], r: [Q, 0, 0] }, 6);
};

const resistor = axial(SAND, [
  [-0.53, '#8a5a33'],
  [-0.18, INK],
  [0.05, RED],
  [0.53, GOLD],
]);
const imuChip: Draw = (k) => chip(k, 0, -0.1, 0.5);
const metalSensor: Draw = (k) => {
  k.round(0.55, 0.22, 0.55, 0.05, METAL, { p: [0, 0.11, -0.1], gloss: 0.9 });
  k.cyl(0.06, 0.06, 0.03, INK, { p: [0.12, 0.23, -0.2] });
};

/** Up to three objects per drawer. The first one stands for the whole drawer. */
export const OBJECTS: Record<string, Draw[]> = {
  resistors: [resistor, smd2, wirewound],
  potentiometers: [rotary(), trimmer, slider],
  capacitors: [electrolytic(NAVY, METAL), disc(ORANGE), filmBox(RED)],
  inductors: [toroid('#5a5b52'), powerInductor, choke],
  crystals: [crystal, canOscillator, smdCrystal],
  transformers: [transformer, toroid(YELLOW, RED, 22), filmBox(YELLOW)],
  transistors: [to92(), to220(), sot23],
  mosfets: [to220(), dpak(), to220(1.2, STEEL)],
  diodes: [melf(BLACK, METAL), melf(ORANGE, INK), bridge],
  thyristors: [stud, to220(), to92()],
  optocouplers: [dip(4, WHITE), dip(6, WHITE), dip(8)],
  references: [to92(), soic(8), sot23],
  buck: [powerBoard(2.8, BLUE, 1), powerInductor, electrolytic(BLACK, METAL, 1.4)],
  boost: [powerBoard(2.4, NAVY, 1, 1), toroid(YELLOW), dpak()],
  'buck-boost': [powerBoard(3.4, PURPLE, 2), powerInductor, soic(14)],
  'linear-regulators': [to220(), dpak(0.8), electrolytic(NAVY, METAL, 1.3)],
  chargers: [
    board({ w: 2.4, d: 1.5, color: BLUE, pins: 4 }, (k) => {
      usb(k, -1, -0.05, -Q);
      chip(k, 0.2, 0, 0.42);
      k.box(0.14, 0.09, 0.1, RED, { p: [0.75, 0.05, -0.2] });
      k.box(0.14, 0.09, 0.1, GREEN, { p: [0.75, 0.05, 0.05] });
    }),
    cell(2, 0.5, BLUE, BLUE),
    soic(8),
  ],
  batteries: [cell(2.1, 0.45, INK, ORANGE), coin, holder],
  fuses: [glassFuse, bladeFuse, disc(YELLOW)],
  protection: [disc(BLUE, 0.75), gasTube, melf(BLACK, CREAM)],
  imu: [sensorBoard(PURPLE, imuChip), sensorBoard(BLUE, imuChip, 6), quad(6, false)],
  temperature: [dht, probe, sensorBoard(GREEN, metalSensor, 4)],
  pressure: [sensorBoard(PURPLE, metalSensor), pressurePort, sensorBoard(BLUE, metalSensor, 6)],
  distance: [
    sonar,
    irPair,
    sensorBoard(NAVY, (k) => k.round(0.7, 0.2, 0.34, 0.03, INK, { p: [0, 0.1, -0.1], gloss: 1 })),
  ],
  'light-sensors': [ldr, led('#e9e4cf'), sensorBoard(BLUE, imuChip, 5)],
  'current-sensors': [
    board({ w: 2.2, d: 1.5, color: GREEN, pins: 3 }, (k) => {
      screw(k, 0, -0.42, 2, BLUE, Math.PI);
      k.at([0, 0, 0.2], [0, 0, 0], 0.32, soic(8));
    }),
    currentRing,
    soic(8),
  ],
  magnetic: [reed, to92(), sensorBoard(GREEN, imuChip)],
  force: [loadCell, fsr, sensorBoard(RED, (k) => k.at([0, 0, -0.1], [0, 0, 0], 0.3, soic(16)))],
  gas: [
    gasCan,
    board({ w: 2, d: 1.7, color: BLUE, pins: 4 }, (k) =>
      k.at([0, 0, -0.1], [0, 0, 0], 0.55, gasCan),
    ),
    sensorBoard(PURPLE, metalSensor),
  ],
  encoders: [rotary(GREEN), encoderWheel, sensorBoard(NAVY, imuChip)],
  microcontrollers: [quad(10, true), dip(20, BLACK, 0.9), quad(7, false)],
  'development-boards': [esp, nano, pico],
  logic: [dip(14), soic(16), dip(16)],
  memory: [dip(8), soic(8), soic(20, 1.6)],
  amplifiers: [dip(8), canChip, soic(8)],
  converters: [sensorBoard(BLUE, imuChip, 6), dip(16), soic(10)],
  interfaces: [
    dsub,
    board({ w: 2.2, d: 1.3, color: BLUE, pins: 4 }, (k) => {
      screw(k, 0.5, -0.25, 2, GREEN, Math.PI);
      k.at([-0.55, 0, 0], [0, 0, 0], 0.3, soic(8));
    }),
    dip(8),
  ],
  wireless: [radio(INK), shielded, whip],
  switches: [tactile, toggle, slideSwitch],
  relays: [relay, ssr, reed],
  motors: [dcMotor, stepper, solenoid],
  servos: [servo(BLUE, WHITE), servo(BLACK, YELLOW), jumper],
  drivers: [driverBoard, stepstick, dip(16)],
  fans: [fan, heatsink, peltier],
  leds: [led(RED), led(GREEN), smdLed],
  displays: [sevenSeg, oled, lcd],
  buzzers: [
    buzzer,
    piezo,
    sensorBoard(BLUE, (k) => k.at([0, 0, -0.1], [0, 0, 0], 0.45, buzzer), 3),
  ],
  audio: [speaker, electret, sensorBoard(PURPLE, metalSensor)],
  wires: [spool(RED), jumper, spool(YELLOW)],
  cables: [usbPlug, ribbon, spool(BLACK)],
  connectors: [terminal, jst, barrel],
  headers: [pins(7, 'male'), pins(6, 'female'), pins(5, 'angle')],
  breadboards: [breadboard(20, true), breadboard(11, false), jumper],
  pcbs: [perfboard(12, 9, GREEN), adapter, perfboard(7, 7, SAND)],
  antennas: [whip, spring, patch],
  uncategorized: [led(YELLOW), dip(8), resistor],
};

const cache = new Map<string, BufferGeometry>();
/** `key` is a drawer slug with an optional object number, for example "leds" or "leds:1". */
export function partGeometry(key: string) {
  const [slug, n = '0'] = key.split(':');
  key = `${slug}:${n}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const list = OBJECTS[slug] ?? OBJECTS.uncategorized;
  const kit = new Kit();
  (list[Number(n) || 0] ?? list[0])(kit);
  const geometry = kit.build(2);
  cache.set(key, geometry);
  return geometry;
}
