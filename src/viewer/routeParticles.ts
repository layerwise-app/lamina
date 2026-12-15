/**
 * Particles that drift along polylines (CSF from the choroid plexus to the
 * arachnoid granulations). Each route is resampled into a texture of
 * positions, spreads and speeds; a TSL compute pass advances every particle
 * (WebGPU, or transform feedback on WebGL 2), and sections of a route can be
 * gated (a blocked aqueduct holds everything upstream of it).
 */
import * as THREE from 'three/webgpu';
import * as TSLTyped from 'three/tsl';
import { U } from './materials';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TSL = TSLTyped as any;
const { Fn, If, Discard, instancedArray, instanceIndex, uniform, uniformArray, textureLoad, ivec2, int, float, vec3, vec4, floor, fract, mix, sqrt, sin, cos, dot, cross, normalize, length, abs, select, step, positionLocal, positionWorld, varying, hash, max } = TSL;

export interface RouteSegment {
  points: [number, number, number][];
  /** lateral spread around the centreline, m */
  spread: number;
  /** drift speed, m/s */
  speed: number;
  /** gate index (speed is multiplied by gates[gate]), or -1 */
  gate?: number;
  /** invisible (a jump between disjoint paths) */
  hidden?: boolean;
}

const N = 512;

function resample(segs: RouteSegment[]) {
  type S = { p: THREE.Vector3; seg: RouteSegment };
  const pts: S[] = [];
  for (const seg of segs) for (const q of seg.points) pts.push({ p: new THREE.Vector3(...q), seg });
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].p.distanceTo(pts[i - 1].p));
  const total = cum[cum.length - 1] || 1;
  const spacing = total / N;
  const out: { p: THREE.Vector3; seg: RouteSegment }[] = [];
  let j = 1;
  for (let i = 0; i < N; i++) {
    const s = (i + 0.5) * spacing;
    while (j < pts.length - 1 && cum[j] < s) j++;
    const a = pts[j - 1];
    const b = pts[j];
    const d = cum[j] - cum[j - 1];
    const f = d > 0 ? Math.min(1, Math.max(0, (s - cum[j - 1]) / d)) : 0;
    out.push({ p: a.p.clone().lerp(b.p, f), seg: f < 0.5 ? a.seg : b.seg });
  }
  return { samples: out, spacing };
}

export class RouteParticles {
  readonly mesh: THREE.Mesh;
  readonly count: number;
  private compute: THREE.ComputeNode;
  private dt = uniform(0);
  private gates = uniformArray(new Array(8).fill(1), 'float');

  constructor(
    private renderer: THREE.WebGPURenderer,
    routes: RouteSegment[][],
    count: number,
    opts: { color: string; size: number; opacity?: number }
  ) {
    this.count = count;
    const R = routes.length;
    const data = new Float32Array(N * R * 2 * 4);
    routes.forEach((segs, r) => {
      const { samples, spacing } = resample(segs);
      samples.forEach(({ p, seg }, i) => {
        const o0 = (r * 2 * N + i) * 4;
        const o1 = ((r * 2 + 1) * N + i) * 4;
        data.set([p.x, p.y, p.z, seg.spread], o0);
        data.set([seg.speed / spacing, seg.gate ?? -1, seg.hidden ? 0 : 1, 0], o1);
      });
    });
    const tex = new THREE.DataTexture(data, N, R * 2, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.needsUpdate = true;

    const init = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      init[i * 4] = Math.random() * N;
      init[i * 4 + 1] = i % R;
      init[i * 4 + 2] = Math.random() * Math.PI * 2;
      init[i * 4 + 3] = Math.random();
    }
    const state = instancedArray(init, 'vec4');
    const gates = this.gates;
    const dt = this.dt;
    this.compute = Fn(() => {
      const p = state.element(instanceIndex);
      const info = textureLoad(tex, ivec2(int(floor(p.x)), int(p.y).mul(2).add(1)));
      const g = select(info.y.greaterThanEqual(0), gates.element(int(max(info.y, 0))), float(1));
      // a small per-particle variation keeps the stream from moving in lockstep
      const jitter = hash(float(instanceIndex)).mul(0.6).add(0.7);
      const nu = p.x.add(info.x.mul(g).mul(jitter).mul(dt)).toVar();
      If(nu.greaterThanEqual(float(N)), () => {
        nu.subAssign(float(N));
      });
      p.x.assign(nu);
    })().compute(count);

    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const col = new THREE.Color(opts.color);
    const visibleNode = Fn(() => {
      const p = state.element(instanceIndex);
      return textureLoad(tex, ivec2(int(floor(p.x)), int(p.y).mul(2).add(1))).z;
    })();
    const vVis = varying(visibleNode);
    mat.positionNode = Fn(() => {
      const p = state.element(instanceIndex);
      const i0 = int(floor(p.x));
      const i1 = i0.add(1).mod(N);
      const row = int(p.y).mul(2);
      const a = textureLoad(tex, ivec2(i0, row));
      const b = textureLoad(tex, ivec2(i1, row));
      const c = mix(a.xyz, b.xyz, fract(p.x));
      const dir = b.xyz.sub(a.xyz);
      const t = select(length(dir).greaterThan(1e-6), normalize(dir), vec3(0, 1, 0));
      const up = select(abs(t.y).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 1, 0));
      const n1 = normalize(cross(t, up));
      const n2 = cross(t, n1);
      const rad = sqrt(p.w).mul(a.w);
      const pos = c.add(n1.mul(cos(p.z).mul(rad))).add(n2.mul(sin(p.z).mul(rad)));
      return pos.add(positionLocal.mul(opts.size).mul(step(0.5, visibleNode)));
    })();
    mat.colorNode = Fn(() => {
      const side = dot(U.section.xyz, positionWorld).add(U.section.w);
      If(U.sectionOn.greaterThan(0.5).and(side.greaterThan(0)), () => {
        Discard();
      });
      If(vVis.lessThan(0.5), () => {
        Discard();
      });
      return vec4(col.r, col.g, col.b, opts.opacity ?? 0.9);
    })();
    const geo = new THREE.IcosahedronGeometry(1, 1);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.count = count;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  setGate(i: number, value: number) {
    (this.gates.array as number[])[i] = value;
  }

  update(dtSeconds: number) {
    this.dt.value = dtSeconds;
    if (dtSeconds > 0) this.renderer.compute(this.compute);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
