// Runs in a browser page opened by render-art.mjs. Draws the posters, part pictures and cabinet still from the 3D models.
import {
  Color,
  DirectionalLight,
  Group,
  Mesh,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three';
import { CABINET_VIEW, DRAWERS } from '../src/lib/cabinet';
import { CabinetScene } from '../src/three/cabinet-scene';
import { OBJECTS, partGeometry } from '../src/three/parts';
import { PrintPass, printMaterial } from '../src/three/print';

const SIZE = 900;
const canvas = document.createElement('canvas');
const renderer = new WebGLRenderer({ canvas, alpha: true, preserveDrawingBuffer: true });
renderer.setClearColor(new Color(0, 0, 0), 0);
renderer.autoClear = false;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFShadowMap;
renderer.setSize(SIZE, SIZE, false);
const pass = new PrintPass();
pass.resize(SIZE, SIZE, 1);
pass.line = 3;
pass.cell = 6.5;
const scene = new Scene();
const light = new DirectionalLight('#fff', Math.PI);
light.position.set(-6, 14, 7);
light.castShadow = true;
light.shadow.mapSize.set(2048, 2048);
Object.assign(light.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 30 });
light.shadow.bias = -0.0015;
light.shadow.normalBias = 0.02;
scene.add(light);
const floor = new Mesh(new PlaneGeometry(40, 40), printMaterial('floor'));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const group = new Group();
scene.add(group);
const solid = printMaterial();
const camera = new OrthographicCamera(-2.6, 2.6, 2.6, -2.6, 0.1, 60);
const pitch = 0.72;
camera.position.set(0, Math.sin(pitch) * 20, Math.cos(pitch) * 20);
camera.lookAt(0, 0, 0);

/** Places a part so that its drawn outline, not its base, is centred on x, y and `size` across. */
function put(key: string, x: number, y: number, yaw: number, size: number) {
  const geometry = partGeometry(key);
  const mesh = new Mesh(geometry, solid);
  const { min, max } = geometry.boundingBox!;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const px of [min.x, max.x])
    for (const py of [min.y, max.y])
      for (const pz of [min.z, max.z]) {
        const depth = -px * Math.sin(yaw) + pz * Math.cos(yaw);
        xs.push(px * Math.cos(yaw) + pz * Math.sin(yaw));
        ys.push(py * Math.cos(pitch) - depth * Math.sin(pitch));
      }
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // Long thin parts may run a little wider than blocks.
  const thin = Math.min(x1 - x0, y1 - y0) / Math.max(x1 - x0, y1 - y0) < 0.55 ? 1.22 : 1;
  const k = (size * thin) / Math.max(x1 - x0, y1 - y0);
  mesh.scale.setScalar(k);
  mesh.position.set(x - ((x0 + x1) / 2) * k, 0, -(y - ((y0 + y1) / 2) * k) / Math.sin(pitch));
  mesh.rotation.y = yaw;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}
const FAMILY_TINT = ['#ebca68', '#cdbedf', '#c4d6b0'];
function backdrop(ctx: CanvasRenderingContext2D, i: number) {
  ctx.fillStyle = '#f5f2e8';
  ctx.fillRect(0, 0, SIZE, SIZE);
  const [a, b, c] = [0, 1, 2].map((n) => FAMILY_TINT[(i + n) % 3]);
  const left = i % 2 === 0;
  ctx.fillStyle = b;
  const bx = left ? 60 : SIZE - 60 - 34;
  ctx.fillRect(bx, 40, 34, 420);
  ctx.fillRect(left ? bx + 52 : bx - 52, 90, 34, 300);
  ctx.fillStyle = a;
  ctx.beginPath();
  ctx.arc(SIZE / 2, SIZE / 2 + 10, 368, 0, 7);
  ctx.fill();
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(left ? SIZE - 120 : 120, i % 4 < 2 ? 130 : SIZE - 130, 60, 0, 7);
  ctx.fill();
}
function shoot(paint: (ctx: CanvasRenderingContext2D) => void) {
  pass.render(renderer, scene, camera);
  const out = document.createElement('canvas');
  out.width = out.height = SIZE;
  const ctx = out.getContext('2d')!;
  paint(ctx);
  ctx.drawImage(canvas, 0, 0);
  group.clear();
  return out.toDataURL('image/png');
}
function poster(slug: string) {
  const i = DRAWERS.find((d) => d.slug === slug)!.index;
  const flip = i % 2 ? -1 : 1;
  put(`${slug}:0`, -0.62 * flip, 0.82, 0.42 * flip, 2.5);
  put(`${slug}:1`, 1.34 * flip, -0.3, -0.55 * flip, 1.75);
  put(`${slug}:2`, -0.5 * flip, -1.45, 0.3 * flip, 1.75);
  return shoot((ctx) => backdrop(ctx, i));
}
function object(key: string, i: number) {
  put(key, 0, 0, 0.5, 3);
  return shoot((ctx) => {
    ctx.fillStyle = '#f5f2e8';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = FAMILY_TINT[i % 3];
    ctx.beginPath();
    ctx.arc(SIZE / 2, SIZE / 2, 330, 0, 7);
    ctx.fill();
  });
}
async function cabinet(
  w: number,
  h: number,
  opts: {
    painted?: string[];
    open?: [string, number][];
    focus?: string;
    held?: string;
    pad?: number;
  } = {},
) {
  const c = document.createElement('canvas');
  document.body.append(c);
  c.style.cssText = `width:${w}px;height:${h}px;position:fixed;left:0;top:0`;
  const s = new CabinetScene(c);
  for (const _ of s.build());
  s.setReduced(true);
  s.resize(w, h);
  s.update({
    slot: ((k) => ({ x: (w - w / k) / 2, y: (h - h / k) / 2, w: w / k, h: h / k }))(opts.pad ?? 1),
    painted: new Set(opts.painted ?? DRAWERS.map((d) => d.slug)),
    open: new Map(opts.open ?? []),
    focus: opts.focus ?? null,
    held: opts.held ? { drawer: opts.focus!, key: opts.held, lift: 1 } : null,
  });
  await new Promise((r) => setTimeout(r, 400));
}
Object.assign(window, {
  studio: {
    poster,
    object,
    cabinet,
    slugs: DRAWERS.map((d) => d.slug),
    objects: OBJECTS,
    view: CABINET_VIEW,
  },
});
