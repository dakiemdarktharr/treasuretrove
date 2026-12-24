import {
  BufferAttribute,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Scene,
  Shape,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from 'three';
import {
  CABINET_VIEW,
  DEPTH,
  DRAWERS,
  FAMILY_STYLE,
  FRAME,
  HEIGHT,
  LEGS,
  PITCH,
  REACH,
  WIDTH,
  YAW,
  drawerBySlug,
  drawerView,
  type Drawer,
  type View,
} from '@/lib/cabinet';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit } from './kit';
import { partGeometry } from './parts';
import { PrintPass, drawerShadow, printMaterial } from './print';

const RED = '#c65336';
const INK = '#292a24';
const CREAM = '#fcfaf3';
const QUARTER = Math.PI / 2;

export type Slot = { x: number; y: number; w: number; h: number };
export type SceneState = {
  slot: Slot;
  /** Drawers holding at least one part are painted, empty ones stay bare. */
  painted: Set<string>;
  /** slug to how far out, 0 to 1 */
  open: Map<string, number>;
  focus: string | null;
  /** A part lifted out of a drawer. `lift` runs from 0 (inside) to 1 (held up). */
  held: { drawer: string; key: string; lift: number } | null;
};
/** From best looking to fastest. The scene steps down until this device draws it smoothly. */
const TIERS = [
  { dpr: 2, samples: 4, shadow: 2048 },
  { dpr: 1.35, samples: 4, shadow: 1024 },
  { dpr: 1, samples: 2, shadow: 1024 },
  { dpr: 0.75, samples: 0, shadow: 512 },
];
type Spring = { x: number; v: number; to: number };
const spring = (x: number): Spring => ({ x, v: 0, to: x });

function caseGeometry() {
  const k = new Kit();
  const h = HEIGHT - LEGS;
  const mid = LEGS + h / 2;
  k.box(WIDTH, h, 0.1, RED, { p: [0, mid, -DEPTH + 0.05] });
  k.box(FRAME, h, DEPTH, RED, { p: [-WIDTH / 2 + FRAME / 2, mid, -DEPTH / 2] });
  k.box(FRAME, h, DEPTH, RED, { p: [WIDTH / 2 - FRAME / 2, mid, -DEPTH / 2] });
  k.box(WIDTH, FRAME, DEPTH, RED, { p: [0, HEIGHT - FRAME / 2, -DEPTH / 2] });
  k.box(WIDTH, FRAME, DEPTH, RED, { p: [0, LEGS + FRAME / 2, -DEPTH / 2] });
  const xs = [...new Set(DRAWERS.map((d) => +(d.x + d.w / 2 + 0.06).toFixed(3)))].sort(
    (a, b) => a - b,
  );
  for (const x of xs.slice(0, -1))
    k.box(0.08, h - 0.1, DEPTH - 0.1, RED, { p: [x, mid, -DEPTH / 2 - 0.06] });
  const ys = [...new Set(DRAWERS.map((d) => +(d.y - d.h / 2 - 0.06).toFixed(3)))].sort(
    (a, b) => a - b,
  );
  for (const y of ys.slice(1))
    k.box(WIDTH - 0.1, 0.08, DEPTH - 0.1, RED, { p: [0, y, -DEPTH / 2 - 0.06] });
  for (const x of [-WIDTH / 2 + 0.7, WIDTH / 2 - 0.7])
    for (const z of [-0.6, -DEPTH + 0.6]) k.cyl(0.24, 0.16, LEGS, INK, { p: [x, LEGS / 2, z] }, 24);
  return k.merge();
}

/** One relief shape per drawer, so a drawer can be recognised by its mark. */
function mark(k: Kit, d: Drawer, colors: string[], bare: boolean) {
  const c = (i: number) => (bare ? '#a94429' : colors[(d.index + i) % colors.length]);
  const s = 0.62;
  const x = -d.w / 2 + 0.12 + s / 2;
  const z = 0.06;
  const t = 0.05;
  const disc = (r: number, px: number, py: number, color: string, depth = t) =>
    k.cyl(r, r, depth, color, { p: [px, py, z + depth / 2], r: [QUARTER, 0, 0] }, 40);
  const shape = (draw: (q: Shape) => void, color: string) => {
    const q = new Shape();
    draw(q);
    k.plate(q, t, color, { p: [x, 0, z] });
  };
  const half = s / 2;
  switch (d.index % 8) {
    case 0:
      disc(half, x, 0, c(0));
      disc(half * 0.42, x, 0, c(1), t * 1.8);
      break;
    case 1:
      shape((q) => {
        q.moveTo(-half, -half);
        q.lineTo(half, -half);
        q.absarc(-half, -half, s, 0, QUARTER, false);
      }, c(0));
      break;
    case 2:
      for (let i = 0; i < 3; i++)
        k.box(s * 0.22, s * (1 - i * 0.24), t, c(i), {
          p: [x - half + s * 0.12 + i * s * 0.36, (-i * s * 0.24) / 2, z + t / 2],
        });
      break;
    case 3:
      shape((q) => {
        q.moveTo(-half, -half);
        q.lineTo(half, -half);
        q.lineTo(-half, half);
      }, c(0));
      disc(half * 0.34, x + half * 0.52, half * 0.52, c(1));
      break;
    case 4:
      shape((q) => q.absarc(0, -half * 0.5, half, 0, Math.PI, false), c(0));
      k.box(s, s * 0.14, t, c(1), { p: [x, -half * 0.86, z + t / 2] });
      break;
    case 5:
      k.box(half, half, t, c(0), { p: [x - half / 2, half / 2, z + t / 2] });
      k.box(half, half, t, c(1), { p: [x + half / 2, -half / 2, z + t / 2] });
      break;
    case 6:
      k.ring(half * 0.74, half * 0.24, c(0), { p: [x, 0, z], s: [1, 1, 0.35] });
      break;
    default:
      shape((q) => q.absarc(-half * 0.02, 0, half, QUARTER, QUARTER * 3, false), c(0));
      shape((q) => q.absarc(half * 0.02, 0, half, -QUARTER, QUARTER, false), c(1));
  }
}
function drawerGeometry(d: Drawer) {
  const style = FAMILY_STYLE[d.family];
  const make = (bare: boolean) => {
    const k = new Kit();
    const front = bare ? '#d2694b' : style.front;
    const inside = bare ? '#b84c31' : CREAM;
    k.box(d.w, d.h, 0.12, front);
    mark(k, d, style.shapes, bare);
    k.cyl(
      0.13,
      0.13,
      0.2,
      bare ? '#a94429' : RED,
      { p: [d.w / 2 - 0.24, 0, 0.14], r: [QUARTER, 0, 0], gloss: 0.6 },
      28,
    );
    const len = DEPTH - 0.4;
    const wall = d.h * 0.66;
    const y = -d.h / 2 + 0.06 + wall / 2;
    k.box(d.w - 0.12, 0.05, len, inside, { p: [0, -d.h / 2 + 0.08, -len / 2 - 0.06] });
    k.box(0.05, wall, len, inside, { p: [-d.w / 2 + 0.09, y, -len / 2 - 0.06] });
    k.box(0.05, wall, len, inside, { p: [d.w / 2 - 0.09, y, -len / 2 - 0.06] });
    k.box(d.w - 0.12, wall, 0.05, inside, { p: [0, y, -len - 0.06] });
    return k.merge();
  };
  const painted = make(false);
  const bare = make(true);
  painted.setAttribute('color2', bare.getAttribute('color') as BufferAttribute);
  const spot = painted.getAttribute('position');
  const front = new Float32Array(spot.count * 2);
  for (let i = 0; i < spot.count; i++) {
    front[i * 2] = spot.getX(i);
    front[i * 2 + 1] = spot.getY(i);
  }
  painted.setAttribute('aFront', new BufferAttribute(front, 2));
  const which = new Float32Array(spot.count).fill(d.index);
  painted.setAttribute('aDrawer', new BufferAttribute(which, 1));
  painted.translate(d.x, d.y, 0);
  return painted;
}

export class CabinetScene {
  private renderer: WebGLRenderer;
  private pass = new PrintPass();
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
  private cabinet = new Group();
  private drawers = new Map<string, { def: Drawer; pull: Spring; paint: Spring; filling?: Mesh }>();
  private fronts = { value: DRAWERS.map(() => new Vector2()) };
  private solid = printMaterial();
  private held: Mesh | null = null;
  /** The posters' coloured circle, standing behind whatever is held up. */
  private disc = new Mesh();
  private heldKey = '';
  private heldDrawer = '';
  private heldMiddle = 0;
  private lift = spring(0);
  private turn = spring(0);
  private frame = { x: spring(0), y: spring(0), scale: spring(40), cx: spring(0), cy: spring(0) };
  private light = new DirectionalLight('#ffffff', Math.PI);
  private raf = 0;
  private last = 0;
  private placed = false;
  private slow = 0;
  private tier = 0;
  private dpr = 1;
  private size = { w: 1, h: 1 };
  private state: SceneState | null = null;
  private reduced = false;

  /** `strict` refuses devices that would have to draw 3D without a graphics chip. */
  constructor(canvas: HTMLCanvasElement, strict = false) {
    this.renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: strict,
    });
    this.renderer.setClearColor(new Color(0, 0, 0), 0);
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    // Shadows are redrawn only when something that casts one has moved.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.scene.add(this.cabinet);
    this.cabinet.rotation.y = YAW;
    for (const def of DRAWERS)
      this.drawers.set(def.slug, { def, pull: spring(0), paint: spring(0) });
    this.disc.material = this.solid;
    this.disc.visible = false;
    this.scene.add(this.disc);
    const floor = new Mesh(new PlaneGeometry(60, 60), printMaterial('floor'));
    floor.rotation.x = -QUARTER;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.camera.position.set(0, Math.sin(PITCH) * 30, Math.cos(PITCH) * 30);
    this.camera.lookAt(0, 0, 0);
    this.light.position.set(-7.5, 15, 13);
    this.light.castShadow = true;
    const box = this.light.shadow.camera;
    [box.left, box.right, box.top, box.bottom, box.near, box.far] = [-11, 11, 11, -9, 1, 45];
    this.light.shadow.bias = -0.0012;
    this.light.shadow.normalBias = 0.03;
    this.light.target.position.set(0, 2.5, 0);
    this.scene.add(this.light, this.light.target);
    document.addEventListener('visibilitychange', this.wake);
  }
  /** Models the cabinet in small steps, so the page stays responsive between them. */
  *build() {
    const shell = new Mesh(caseGeometry(), this.solid);
    shell.castShadow = shell.receiveShadow = true;
    this.cabinet.add(shell);
    yield;
    const pieces: BufferGeometry[] = [];
    for (const def of DRAWERS) {
      pieces.push(drawerGeometry(def));
      yield;
    }
    const all = new Mesh(mergeGeometries(pieces)!, printMaterial('drawer', this.fronts));
    pieces.forEach((g) => g.dispose());
    all.customDepthMaterial = drawerShadow(this.fronts);
    all.castShadow = all.receiveShadow = true;
    all.frustumCulled = false;
    this.cabinet.add(all);
  }
  /** Compiles the shaders, then picks the best quality this device can draw smoothly. */
  async prepare() {
    this.renderer.setRenderTarget(this.pass.target);
    const compiled = this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    await compiled;
    const time = () => {
      const from = performance.now();
      this.draw();
      const gl = this.renderer.getContext();
      // Reading a pixel back waits until the graphics chip has really finished.
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return performance.now() - from;
    };
    for (;;) {
      // The first draw at each quality also sets it up, so it is not counted.
      time();
      let best = Infinity;
      for (let i = 0; i < 4 && best > 14; i++) {
        await new Promise((r) => setTimeout(r));
        best = Math.min(best, time());
        if (best > 400) throw new Error('Too slow for 3D');
      }
      const last = this.tier === TIERS.length - 1;
      if (last && best > 50) throw new Error('Too slow for 3D');
      if (last || best <= 14) return;
      this.tier = best > 60 ? TIERS.length - 1 : this.tier + 1;
      this.resize(this.size.w, this.size.h);
    }
  }
  resize(w: number, h: number) {
    this.size = { w, h };
    // Ink lines need more than one sample per pixel on ordinary screens.
    const tier = TIERS[this.tier];
    const full = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), w < 700 ? 2 : 1.75);
    this.dpr = Math.min(full, tier.dpr);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    const [pw, ph] = [Math.round(w * this.dpr), Math.round(h * this.dpr)];
    this.pass.resize(pw, ph, this.dpr, tier.samples);
    const { shadow } = this.light;
    if (shadow.mapSize.x !== tier.shadow) {
      shadow.mapSize.set(tier.shadow, tier.shadow);
      shadow.map?.dispose();
      shadow.map = null;
      this.renderer.shadowMap.needsUpdate = true;
    }
    // Resizing empties the canvas, so fill it again before the browser shows it.
    if (this.placed) this.draw();
    this.wake();
  }
  setReduced(value: boolean) {
    this.reduced = value;
  }
  update(state: SceneState) {
    this.state = state;
    const view: View = state.focus ? drawerView(state.focus) : CABINET_VIEW;
    const { slot } = state;
    const f = this.frame;
    f.scale.to = Math.min(slot.w / view.w, slot.h / view.h);
    f.x.to = slot.x + slot.w / 2;
    f.y.to = slot.y + slot.h / 2;
    f.cx.to = view.cx;
    f.cy.to = view.cy;
    for (const [slug, d] of this.drawers) {
      d.pull.to = state.open.get(slug) ?? 0;
      d.paint.to = state.painted.has(slug) ? 1 : 0;
    }
    const held = state.held;
    if (held && (held.key !== this.heldKey || held.drawer !== this.heldDrawer)) {
      if (this.held) this.scene.remove(this.held);
      this.held = new Mesh(partGeometry(held.key), this.solid);
      const box = this.held.geometry.boundingBox!;
      this.heldMiddle = (box.min.y + box.max.y) / 2;
      this.held.castShadow = this.held.receiveShadow = true;
      this.scene.add(this.held);
      this.disc.geometry.dispose();
      const front = FAMILY_STYLE[drawerBySlug.get(held.drawer)!.family].front;
      const tint = front === '#33342d' ? '#c4d6b0' : front === CREAM ? '#ebca68' : front;
      this.disc.geometry = new Kit().cyl(1, 1, 0.06, tint, { r: [QUARTER, 0, 0] }, 72).merge();
      this.heldKey = held.key;
      this.heldDrawer = held.drawer;
      this.lift.x = this.lift.v = 0;
      this.turn.x = -2.6;
      this.turn.v = this.turn.to = 0;
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.lift.to = held ? held.lift : 0;
    if (!this.placed || this.reduced) this.settle();
    this.placed = true;
    this.wake();
  }
  /** Models what is inside a drawer ahead of time, so opening it never waits. */
  warm(slug: string) {
    partGeometry(slug);
  }
  /** Turns the held part. Used by dragging and by the turn button. */
  spin(by: number, now = false) {
    this.turn.to += by;
    if (now) this.turn.x += by;
    this.wake();
  }
  private all: [spring: Spring, k: number, c: number, castsShadow: boolean][] = [];
  private springs() {
    if (this.all.length) return this.all;
    const f = this.frame;
    const out: typeof this.all = [
      [f.x, 90, 19, false],
      [f.y, 90, 19, false],
      [f.scale, 90, 19, false],
      [f.cx, 90, 19, false],
      [f.cy, 90, 19, false],
      [this.lift, 70, 14, true],
      [this.turn, 46, 11, true],
    ];
    // Drawers run on rails: quick, with one small knock at the stop.
    for (const d of this.drawers.values())
      out.push([d.pull, 210, 21, true], [d.paint, 34, 12, false]);
    return (this.all = out);
  }
  private settle() {
    for (const [s] of this.springs()) {
      s.x = s.to;
      s.v = 0;
    }
    this.renderer.shadowMap.needsUpdate = true;
  }
  private wake = () => {
    if (!this.raf && !document.hidden) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.tick);
    }
  };
  private tick = (now: number) => {
    this.raf = 0;
    if (!this.state) return;
    const elapsed = now - this.last;
    this.last = now;
    if (elapsed > 26 && elapsed < 200) this.slow++;
    else if (this.slow > 0) this.slow -= 0.5;
    if (this.slow > 20 && this.tier < TIERS.length - 1) {
      this.slow = 0;
      this.tier++;
      this.resize(this.size.w, this.size.h);
    }
    let moving = false;
    const steps = Math.max(1, Math.min(8, Math.round(elapsed / 5)));
    const dt = Math.min(0.04, elapsed / 1000) / steps;
    for (const [s, k, c, casts] of this.springs()) {
      if (s.x === s.to && s.v === 0) continue;
      if (casts) this.renderer.shadowMap.needsUpdate = true;
      for (let i = 0; i < steps; i++) {
        s.v += (k * (s.to - s.x) - c * s.v) * dt;
        s.x += s.v * dt;
      }
      const size = Math.max(1, Math.abs(s.to));
      if (Math.abs(s.to - s.x) > 0.0006 * size || Math.abs(s.v) > 0.004 * size) moving = true;
      else {
        s.x = s.to;
        s.v = 0;
      }
    }
    this.draw();
    if (moving && !document.hidden) this.raf = requestAnimationFrame(this.tick);
  };
  private draw() {
    const { w, h } = this.size;
    const f = this.frame;
    const scale = Math.max(1, f.scale.x);
    this.camera.left = f.cx.x - f.x.x / scale;
    this.camera.right = f.cx.x + (w - f.x.x) / scale;
    this.camera.top = f.cy.x + f.y.x / scale;
    this.camera.bottom = f.cy.x - (h - f.y.x) / scale;
    this.camera.updateProjectionMatrix();
    this.pass.line = Math.min(2.4, Math.max(1.1, scale / 34));
    this.pass.cell = Math.min(5, Math.max(3, scale / 15));
    for (const d of this.drawers.values()) {
      const out = Math.max(0, d.pull.x) * REACH;
      this.fronts.value[d.def.index].set(out, d.paint.x);
      const showing = d.pull.x > 0.3 && d.paint.x > 0.2;
      if (showing && !d.filling) {
        d.filling = new Mesh(partGeometry(d.def.slug), this.solid);
        d.filling.scale.setScalar(0.4);
        d.filling.position.set(d.def.x, d.def.y - d.def.h / 2 + 0.12, 0);
        d.filling.castShadow = d.filling.receiveShadow = true;
        this.cabinet.add(d.filling);
      }
      if (d.filling) {
        d.filling.position.z = out - 0.75;
        d.filling.visible = showing && !(this.heldDrawer === d.def.slug && this.held);
      }
    }
    if (this.held) this.placeHeld();
    this.pass.render(this.renderer, this.scene, this.camera);
  }
  private placeHeld() {
    const def = drawerBySlug.get(this.heldDrawer)!;
    const drawer = this.drawers.get(this.heldDrawer)!;
    const t = this.lift.x;
    const from = new Vector3(
      def.x,
      def.y - def.h / 2 + 0.12,
      Math.max(0, drawer.pull.x) * REACH - 0.75,
    );
    from.applyAxisAngle(new Vector3(0, 1, 0), YAW);
    const view = drawerView(this.heldDrawer);
    const near = 6.5;
    const to = new Vector3(
      view.cx - 0.15,
      (view.cy + 0.1 + near * Math.sin(PITCH)) / Math.cos(PITCH),
      near,
    );
    const mesh = this.held!;
    const ease = Math.min(1.06, Math.max(0, t));
    mesh.position.lerpVectors(from, to, ease);
    // Rise out of the drawer before moving forward.
    mesh.position.y += Math.sin(Math.min(1, ease) * Math.PI) * 1.1;
    mesh.scale.setScalar(0.4 + 0.85 * ease);
    mesh.rotation.set(0.2 * ease, YAW * (1 - ease) + this.turn.x + 0.55 * ease, -0.08 * ease);
    mesh.visible = this.state?.held !== null || t > 0.02;
    // Flat boards and tall cans both end up in the middle of the circle.
    const middle = this.heldMiddle * mesh.scale.x * ease;
    mesh.position.y += 0.75 * ease - middle;
    const back = 2.6;
    this.disc.visible = ease > 0.03 && mesh.visible;
    this.disc.position.copy(mesh.position);
    this.disc.position.y += middle - back * Math.sin(PITCH);
    this.disc.position.z -= back * Math.cos(PITCH);
    this.disc.rotation.x = -PITCH;
    this.disc.scale.setScalar(Math.max(0.01, 1.95 * ease));
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.wake);
    this.cabinet.children.forEach((c) => (c as Mesh).geometry.dispose());
    this.pass.dispose();
    this.renderer.dispose();
  }
}
