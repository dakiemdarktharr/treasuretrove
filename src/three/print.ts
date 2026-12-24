import {
  DoubleSide,
  FrontSide,
  GLSL3,
  HalfFloatType,
  Mesh,
  MeshDepthMaterial,
  MeshLambertMaterial,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type WebGLRenderer,
} from 'three';

/**
 * Two-step comic print. The scene is drawn once into two buffers (flat colour, and normal + depth + tone),
 * then a single full-screen pass adds ink outlines and halftone dots.
 */
/** All drawers are one mesh. For each: x is how far it is pulled out, y how much of its front is painted. */
export type DrawerState = { value: Vector2[] };
const SLIDE = `transformed.z += uDrawer[int(aDrawer + .5)].x;`;
const drawerHead = (n: number) => `attribute float aDrawer; uniform vec2 uDrawer[${n}];`;

/** Casts the drawers' shadows from where they have been pulled to. */
export function drawerShadow(state: DrawerState) {
  const material = new MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDrawer = state;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${drawerHead(state.value.length)}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${SLIDE}`);
  };
  return material;
}
export function printMaterial(
  kind: 'solid' | 'drawer' | 'floor' = 'solid',
  drawers: DrawerState = { value: [] },
) {
  const material = new MeshLambertMaterial({
    vertexColors: kind !== 'floor',
    side: kind === 'solid' ? DoubleSide : FrontSide,
    blending: NoBlending,
  });
  material.customProgramCacheKey = () => `print-${kind}`;
  material.onBeforeCompile = (shader) => {
    if (kind === 'drawer') shader.uniforms.uDrawer = drawers;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n${kind === 'drawer' ? SLIDE : ''}`,
      )
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vNorm; varying float vViewZ; varying vec2 vInfo;
        ${kind === 'floor' ? '' : 'attribute vec2 aInfo;'}
        ${kind === 'drawer' ? 'attribute vec3 color2; attribute vec2 aFront; varying vec3 vColor2; varying vec3 vFront;' : ''}
        ${kind === 'drawer' ? drawerHead(drawers.value.length) : ''}`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vNorm = normalize(transformedNormal); vViewZ = mvPosition.z;
        vInfo = ${kind === 'floor' ? 'vec2(0.)' : 'aInfo'};
        ${kind === 'drawer' ? 'vColor2 = color2; vFront = vec3(aFront, uDrawer[int(aDrawer + .5)].y);' : ''}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        layout(location = 1) out highp vec4 gInfo;
        varying vec3 vNorm; varying float vViewZ; varying vec2 vInfo;
        ${kind === 'drawer' ? 'varying vec3 vColor2; varying vec3 vFront;' : ''}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${kind === 'drawer' ? 'diffuseColor.rgb = mix(vColor2, diffuseColor.rgb, step(length(vFront.xy - vec2(.36, 0.)), vFront.z * 1.6));' : ''}
        vec3 flatColor = diffuseColor.rgb;
        diffuseColor.rgb = vec3(1.);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float lit = reflectedLight.directDiffuse.g;
        vec3 n = normalize(vNorm) * (gl_FrontFacing ? 1. : -1.);
        ${
          kind === 'floor'
            ? 'gl_FragColor = vec4(0.); gInfo = vec4(0., 0., 0., 1. - smoothstep(.0, .42, lit));'
            : `vec3 halfway = normalize(vec3(-.25, .55, .8) + vec3(0., 0., 1.));
        float shine = smoothstep(.955, .975, dot(n, halfway)) * step(.55, vInfo.x);
        gl_FragColor = vec4(flatColor, .5 + vInfo.y / 128.);
        gInfo = vec4(n.xy, vViewZ, shine > .5 && lit > .3 ? -vInfo.x : 1. - clamp(lit, 0., 1.));`
        }`,
      )
      .replace('#include <tonemapping_fragment>', '')
      .replace('#include <colorspace_fragment>', '')
      .replace('#include <dithering_fragment>', '');
  };
  return material;
}

export class PrintPass {
  target = new WebGLRenderTarget(4, 4, { count: 2, type: HalfFloatType, samples: 4 });
  private quad: Mesh<PlaneGeometry, ShaderMaterial>;
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  constructor() {
    const material = new ShaderMaterial({
      glslVersion: GLSL3,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      uniforms: {
        tColor: { value: this.target.textures[0] },
        tInfo: { value: this.target.textures[1] },
        uSize: { value: new Vector2(4, 4) },
        uDpr: { value: 1 },
        uLine: { value: 1.25 },
        uCell: { value: 3.6 },
      },
      vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `
        precision highp float;
        uniform sampler2D tColor, tInfo; uniform vec2 uSize; uniform float uDpr, uLine, uCell;
        in vec2 vUv; out vec4 outColor;
        const vec3 INK = vec3(.161, .165, .141);
        vec3 toScreen(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
        float dots(float tone){
          vec2 p = gl_FragCoord.xy / (uDpr * uCell);
          p = mat2(.7071, -.7071, .7071, .7071) * p;
          float r = length(fract(p) - .5), size = .74 * sqrt(clamp(tone, 0., 1.)), aa = .8 / (uDpr * uCell);
          return tone <= .015 ? 0. : 1. - smoothstep(size - aa, size + aa, r);
        }
        void main(){
          vec4 c = texture(tColor, vUv), g = texture(tInfo, vUv);
          vec2 px = uLine * uDpr * .5 / uSize;
          float ink = 0.;
          float cover = smoothstep(0., .5, c.a);
          for (int i = 0; i < 4; i++) {
            vec2 o = i == 0 ? vec2(1., 0.) : i == 1 ? vec2(0., 1.) : i == 2 ? vec2(.707, .707) : vec2(.707, -.707);
            vec4 ca = texture(tColor, vUv + o * px), cb = texture(tColor, vUv - o * px);
            vec4 ga = texture(tInfo, vUv + o * px), gb = texture(tInfo, vUv - o * px);
            float solid = step(.25, max(ca.a, max(cb.a, c.a)));
            float rim = abs(step(.25, ca.a) - step(.25, cb.a));
            float bend = smoothstep(.35, .6, length(ga.xy - gb.xy));
            float step_ = smoothstep(.05, .12, abs(ga.z + gb.z - 2. * g.z));
            float part = step(.004, abs(ca.a - cb.a));
            ink = max(ink, solid * max(rim, max(step_, max(bend, part) * step(.25, min(ca.a, cb.a)))));
          }
          if (cover < .02 && ink < .02) {
            float a = dots(g.a * .5) * .62;
            outColor = vec4(INK * a, a);
            return;
          }
          vec3 base = toScreen(c.rgb / max(1e-3, 1.));
          float lum = dot(base, vec3(.3, .59, .11));
          float dark = g.a;
          vec3 color = base;
          if (dark < -.4) color = mix(base, vec3(1., .995, .97), .8);
          else if (lum < .3) {
            color = mix(base, mix(base, vec3(.96, .95, .91), .26), dots(clamp((.36 - dark) * .7, 0., .22)));
          } else {
            color = mix(base, base * vec3(.86, .85, .87), smoothstep(.44, .5, dark));
            color = mix(color, mix(base * .55, INK, .6), dots(clamp((dark - .4) * 1.05, 0., .6)));
          }
          color = mix(color, INK, ink);
          float alpha = max(cover, ink);
          outColor = vec4(color * alpha, alpha);
        }`,
    });
    this.quad = new Mesh(new PlaneGeometry(2, 2), material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }
  set line(value: number) {
    this.quad.material.uniforms.uLine.value = value;
  }
  set cell(value: number) {
    this.quad.material.uniforms.uCell.value = value;
  }
  resize(width: number, height: number, dpr: number, samples = 4) {
    if (this.target.samples !== samples) {
      this.target.dispose();
      this.target.samples = samples;
    }
    this.target.setSize(width, height);
    this.quad.material.uniforms.uSize.value.set(width, height);
    this.quad.material.uniforms.uDpr.value = dpr;
  }
  render(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }
  dispose() {
    this.target.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
