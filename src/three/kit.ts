import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type V3 = [number, number, number];
type Place = { p?: V3; r?: V3; s?: number | V3; gloss?: number };
const O: V3 = [0, 0, 0];

/** Collects simple solids into one geometry. Every solid keeps its own ink outline through `aInfo.y`. */
export class Kit {
  private pieces: BufferGeometry[] = [];
  private stack: Matrix4[] = [new Matrix4()];
  private id = 0;

  add(geometry: BufferGeometry, color: string, { p = O, r = O, s = 1, gloss = 0.35 }: Place = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const scale = typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s);
    const local = new Matrix4().compose(
      new Vector3(...p),
      new Quaternion().setFromEuler(new Euler(...r)),
      scale,
    );
    g.applyMatrix4(this.stack[this.stack.length - 1].clone().multiply(local));
    const n = g.getAttribute('position').count;
    const c = new Color(color);
    const colors = new Float32Array(n * 3);
    const info = new Float32Array(n * 2);
    this.id = (this.id % 60) + 1;
    for (let i = 0; i < n; i++) {
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      info[i * 2] = gloss;
      info[i * 2 + 1] = this.id;
    }
    const clean = new BufferGeometry();
    clean.setAttribute('position', g.getAttribute('position'));
    clean.setAttribute('normal', g.getAttribute('normal'));
    clean.setAttribute('color', new BufferAttribute(colors, 3));
    clean.setAttribute('aInfo', new BufferAttribute(info, 2));
    this.pieces.push(clean);
    return this;
  }
  /** Runs `draw` inside a moved, turned or scaled frame. */
  at(p: V3, r: V3, s: number, draw: (k: Kit) => void) {
    const m = new Matrix4().compose(
      new Vector3(...p),
      new Quaternion().setFromEuler(new Euler(...r)),
      new Vector3(s, s, s),
    );
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    draw(this);
    this.stack.pop();
    return this;
  }
  box(w: number, h: number, d: number, color: string, place?: Place) {
    return this.add(new BoxGeometry(w, h, d), color, place);
  }
  round(w: number, h: number, d: number, radius: number, color: string, place?: Place) {
    return this.add(new RoundedBoxGeometry(w, h, d, 3, radius), color, place);
  }
  cyl(top: number, bottom: number, h: number, color: string, place?: Place, sides = 32) {
    return this.add(new CylinderGeometry(top, bottom, h, sides), color, place);
  }
  ball(radius: number, color: string, place?: Place, half = false) {
    return this.add(
      new SphereGeometry(radius, 32, 16, 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI),
      color,
      place,
    );
  }
  ring(radius: number, tube: number, color: string, place?: Place) {
    return this.add(new TorusGeometry(radius, tube, 12, 40), color, place);
  }
  lathe(points: [number, number][], color: string, place?: Place) {
    return this.add(
      new LatheGeometry(
        points.map((q) => new Vector2(...q)),
        36,
      ),
      color,
      place,
    );
  }
  wire(points: V3[], radius: number, color: string, place?: Place, bend = 0.05) {
    const curve = new CatmullRomCurve3(
      points.map((q) => new Vector3(...q)),
      false,
      'catmullrom',
      bend,
    );
    return this.add(new TubeGeometry(curve, points.length * 10, radius, 8), color, {
      gloss: 0.6,
      ...place,
    });
  }
  plate(shape: Shape, depth: number, color: string, place?: Place) {
    return this.add(
      new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 }),
      color,
      place,
    );
  }
  merge() {
    const merged = mergeGeometries(this.pieces)!;
    this.pieces.forEach((g) => g.dispose());
    return merged;
  }
  /** Scales the longest side to `size`, centres it, and stands it on y = 0. */
  build(size = 2) {
    const g = this.merge();
    g.computeBoundingBox();
    const b = g.boundingBox!;
    const span = b.getSize(new Vector3());
    const k = size / Math.max(span.x, span.y, span.z);
    const mid = b.getCenter(new Vector3());
    g.translate(-mid.x, -b.min.y, -mid.z);
    g.scale(k, k, k);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}
