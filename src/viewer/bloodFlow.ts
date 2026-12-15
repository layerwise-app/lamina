/**
 * Blood flow: thousands of instanced biconcave red cells moving along the
 * baked centrelines (venae cavae → right heart → pulmonary arteries, and
 * pulmonary veins → left heart → aorta). Each vessel segment is driven by one
 * flow of the circulation model, so cells rush through the aortic valve in
 * ejection, wait at the mitral valve in systole and fill the ventricle in
 * diastole. Positions are advanced by a TSL compute pass (WebGPU, or
 * transform feedback on WebGL 2); deoxygenated cells are blue-violet and
 * oxygenated cells red.
 */
import * as THREE from 'three/webgpu';
import * as TSLTyped from 'three/tsl';
import { config } from '~/config/lamina.config';
import { U } from './materials';

// TSL's generated types are stricter than its runtime; this module builds node graphs generically.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TSL = TSLTyped as any;
const {
  Fn,
  If,
  Discard,
  instancedArray,
  instanceIndex,
  uniform,
  uniformArray,
  textureLoad,
  ivec2,
  int,
  float,
  vec3,
  vec4,
  floor,
  fract,
  mix,
  sqrt,
  sin,
  cos,
  dot,
  cross,
  normalize,
  length,
  abs,
  select,
  hash,
  rotate,
  positionLocal,
  normalLocal,
  positionWorld,
  cameraViewMatrix,
  varying,
  smoothstep
} = TSL;

/** Model flows a vessel segment can follow. */
export const FLOW_CHANNELS = ['qSys', 'qTV', 'qPV', 'qPulm', 'qMV', 'qAV'] as const;
export type FlowChannel = (typeof FLOW_CHANNELS)[number];

type Chamber = 'lv' | 'rv' | 'la' | 'ra' | null;
interface Segment {
  path: string;
  channel: FlowChannel;
  /** share of the channel's flow through this vessel */
  share: number;
  /** effective lumen radius for the velocity, m */
  lumen: number;
  oxy: number;
  chamber: Chamber;
}

interface PathMeta {
  points: [number, number, number][];
  radii: number[];
}

const N = 512;
const CELL = 0.0008; // drawn cell radius, m (schematic: real red cells are ~4 µm)
const CHAMBER_ID: Record<Exclude<Chamber, null>, number> = { lv: 2, rv: 3, la: 4, ra: 5 };

/**
 * Each vessel segment carries its own population of cells that all move at the
 * segment's mean velocity (flow ÷ lumen area), leaving at the far end and
 * re-entering at the near end. Moving a segment's cells together keeps their
 * density even, so cells do not bunch up behind a closed valve the way
 * independent particles crossing segments of different speed would.
 */
const SEGMENTS: Segment[] = [
  { path: 'svc', channel: 'qSys', share: 0.35, lumen: 0.0095, oxy: 0, chamber: 'ra' },
  { path: 'ivc', channel: 'qSys', share: 0.65, lumen: 0.0095, oxy: 0, chamber: 'ra' },
  { path: 'rvInflow', channel: 'qTV', share: 1, lumen: 0.014, oxy: 0, chamber: 'rv' },
  { path: 'rvOutflow', channel: 'qPV', share: 1, lumen: 0.012, oxy: 0, chamber: 'rv' },
  { path: 'pulmonaryTrunk', channel: 'qPV', share: 1, lumen: 0.013, oxy: 0, chamber: null },
  { path: 'pa_right', channel: 'qPV', share: 0.55, lumen: 0.0095, oxy: 0, chamber: null },
  { path: 'pa_left', channel: 'qPV', share: 0.45, lumen: 0.0095, oxy: 0, chamber: null },
  { path: 'pv_right-superior', channel: 'qPulm', share: 0.25, lumen: 0.0065, oxy: 1, chamber: 'la' },
  { path: 'pv_right-inferior', channel: 'qPulm', share: 0.25, lumen: 0.0065, oxy: 1, chamber: 'la' },
  { path: 'pv_left-superior', channel: 'qPulm', share: 0.25, lumen: 0.0065, oxy: 1, chamber: 'la' },
  { path: 'pv_left-inferior', channel: 'qPulm', share: 0.25, lumen: 0.0065, oxy: 1, chamber: 'la' },
  { path: 'lvInflow', channel: 'qMV', share: 1, lumen: 0.012, oxy: 1, chamber: 'lv' },
  { path: 'lvOutflow', channel: 'qAV', share: 1, lumen: 0.011, oxy: 1, chamber: 'lv' },
  { path: 'aorta', channel: 'qAV', share: 0.85, lumen: 0.012, oxy: 1, chamber: null }
];

function polyLength(p: THREE.Vector3[]) {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += p[i].distanceTo(p[i - 1]);
  return L;
}

/** Resample a polyline at arc length s (m). */
function at(p: THREE.Vector3[], r: number[], s: number): [THREE.Vector3, number] {
  let acc = 0;
  for (let i = 1; i < p.length; i++) {
    const d = p[i].distanceTo(p[i - 1]);
    if (acc + d >= s || i === p.length - 1) {
      const f = d > 0 ? Math.min(1, Math.max(0, (s - acc) / d)) : 0;
      return [p[i - 1].clone().lerp(p[i], f), r[i - 1] + (r[i] - r[i - 1]) * f];
    }
    acc += d;
  }
  return [p[p.length - 1].clone(), r[r.length - 1]];
}

/**
 * Segment samples: row 2s = (x, y, z, spread), row 2s+1 = (channel, speed
 * coefficient, oxygenation, chamber id + weight). Also returns each segment's
 * share of the cells (by lumen volume drawn).
 */
function buildSegmentTexture(meta: { paths: Record<string, PathMeta>; chambers: Record<string, { centroid: number[] }> }) {
  const data = new Float32Array(N * SEGMENTS.length * 2 * 4);
  const weights: number[] = [];
  SEGMENTS.forEach((seg, r) => {
    const m = meta.paths[seg.path];
    const pts = m.points.map((q) => new THREE.Vector3(q[0], q[1], q[2]));
    const L = polyLength(pts);
    const spacing = L / N;
    let volume = 0;
    for (let i = 0; i < N; i++) {
      const s = (i + 0.5) * spacing;
      const o0 = (r * 2 * N + i) * 4;
      const o1 = ((r * 2 + 1) * N + i) * 4;
      const [pos, rad] = at(pts, m.radii, s);
      // keep cells inside the lumen; chamber paths carry the cavity radius
      const spread = Math.min(Math.max(rad, 0.002), seg.chamber === 'lv' || seg.chamber === 'rv' ? 0.012 : 0.009) * 0.72;
      volume += spread * spread * spacing;
      data[o0] = pos.x;
      data[o0 + 1] = pos.y;
      data[o0 + 2] = pos.z;
      data[o0 + 3] = spread;
      // samples per second per (mL/s): v = Q·share / area; du = v / spacing
      const k = (seg.share * 1e-6) / (Math.PI * seg.lumen * seg.lumen) / spacing;
      let chamber = 1;
      if (seg.chamber) {
        let w = 1;
        if (seg.chamber === 'la' || seg.chamber === 'ra') {
          const c = new THREE.Vector3(...(meta.chambers[seg.chamber].centroid as [number, number, number]));
          w = THREE.MathUtils.clamp(1 - (pos.distanceTo(c) - 0.022) / 0.02, 0, 1);
        }
        if (w > 0.01) chamber = CHAMBER_ID[seg.chamber] + Math.min(w, 1) * 0.98;
      }
      data[o1] = FLOW_CHANNELS.indexOf(seg.channel);
      data[o1 + 1] = k;
      data[o1 + 2] = seg.oxy;
      data[o1 + 3] = chamber;
    }
    weights.push(volume);
  });
  const tex = new THREE.DataTexture(data, N, SEGMENTS.length * 2, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  const total = weights.reduce((a, b) => a + b, 0);
  return { tex, shares: weights.map((w) => w / total) };
}

/** A biconcave disc (Evans–Fung profile, normalised to radius 1), as a lathe. */
function cellGeometry() {
  const half = (x: number) => 0.5 * Math.sqrt(Math.max(0, 1 - x * x)) * (0.207 + 2.003 * x * x - 1.123 * x * x * x * x) + 0.012;
  const n = 6;
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= n; i++) {
    const x = Math.sin((i / n) * Math.PI * 0.5);
    profile.push(new THREE.Vector2(x, -half(x)));
  }
  for (let i = n; i >= 0; i--) {
    const x = Math.sin((i / n) * Math.PI * 0.5);
    profile.push(new THREE.Vector2(x, half(x)));
  }
  const g = new THREE.LatheGeometry(profile, 10);
  g.computeVertexNormals();
  return g;
}

export class BloodFlow {
  readonly mesh: THREE.Mesh;
  readonly count: number;
  private compute: THREE.ComputeNode;
  private dt = uniform(0);
  private flows = uniformArray(new Array(FLOW_CHANNELS.length).fill(0), 'float');
  private flowValues = new Array(FLOW_CHANNELS.length).fill(0);
  readonly opacity = uniform(1);

  constructor(
    private renderer: THREE.WebGPURenderer,
    meta: { paths: Record<string, PathMeta>; chambers: Record<string, { centroid: number[] }> },
    backend: 'webgpu' | 'webgl'
  ) {
    this.count = config.simulation.particles[backend].blood;
    const { tex: segTex, shares } = buildSegmentTexture(meta);

    // particle state: x = sample position along its segment (0..N), y = segment, z = angle around the centreline, w = radial fraction
    const init = new Float32Array(this.count * 4);
    let i = 0;
    shares.forEach((share, seg) => {
      const n = seg === shares.length - 1 ? this.count - i : Math.round(share * this.count);
      for (let j = 0; j < n && i < this.count; j++, i++) {
        // stratified along the segment so the start is already evenly filled
        init[i * 4] = ((j + Math.random()) / n) * N;
        init[i * 4 + 1] = seg;
        init[i * 4 + 2] = Math.random() * Math.PI * 2;
        init[i * 4 + 3] = Math.random();
      }
    });
    const state = instancedArray(init, 'vec4');

    const flows = this.flows;
    const dt = this.dt;
    this.compute = Fn(() => {
      const p = state.element(instanceIndex);
      const u = p.x;
      const row = int(p.y).mul(2).add(1);
      const info = textureLoad(segTex, ivec2(int(floor(u)), row));
      const q = flows.element(int(info.x));
      const du = q.mul(info.y).mul(dt);
      const nu = u.add(du).toVar();
      If(nu.greaterThanEqual(float(N)), () => {
        nu.subAssign(float(N));
      });
      If(nu.lessThan(0), () => {
        nu.addAssign(float(N));
      });
      p.x.assign(nu);
    })().compute(this.count);

    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.45, metalness: 0 });
    const venous = new THREE.Color(config.tissue['blood-venous'] ?? '#4b3f8f');
    const arterial = new THREE.Color(config.tissue['blood-arterial'] ?? '#b3202a');
    const rot = Fn(() => {
      const id = float(instanceIndex);
      return vec3(hash(id).mul(6.283).add(U.time.mul(hash(id.add(3)).mul(2).add(0.5))), hash(id.add(7)).mul(6.283).add(U.time.mul(0.7)), 0);
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- TSL nodes, loosely typed like the rest of this module
    const ventricle = (pw: any, apex: any, axis: any, scale: any) => {
      const rel = pw.sub(apex);
      const h = dot(rel, axis);
      const qv = rel.sub(axis.mul(h));
      return apex.add(axis.mul(h.mul(scale.y))).add(qv.mul(scale.x));
    };
    mat.positionNode = Fn(() => {
      const p = state.element(instanceIndex);
      const u = p.x;
      const i0 = int(floor(u));
      const i1 = i0.add(1).min(N - 1);
      const f = fract(u);
      const row0 = int(p.y).mul(2);
      const a = textureLoad(segTex, ivec2(i0, row0));
      const b = textureLoad(segTex, ivec2(i1, row0));
      const info = textureLoad(segTex, ivec2(i0, row0.add(1)));
      const center = mix(a.xyz, b.xyz, f).toVar();
      const spread = mix(a.w, b.w, f);
      const dir = b.xyz.sub(a.xyz);
      const t = select(length(dir).greaterThan(1e-6), normalize(dir), vec3(0, 1, 0));
      const up = select(abs(t.y).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 1, 0));
      const n1 = normalize(cross(t, up));
      const n2 = cross(t, n1);
      const rad = sqrt(p.w).mul(spread);
      const offset = n1.mul(cos(p.z).mul(rad)).add(n2.mul(sin(p.z).mul(rad)));
      const pos = center.add(offset).toVar();
      // move with the beating chambers (same deformation as the walls, cavity points)
      const cid = floor(info.w);
      const w = fract(info.w).div(0.98);
      If(U.motionOn.greaterThan(0.5), () => {
        If(cid.equal(2), () => {
          pos.assign(mix(pos, ventricle(pos, U.lvApex, U.lvAxis, U.lvScale), w));
        });
        If(cid.equal(3), () => {
          pos.assign(mix(pos, ventricle(pos, U.rvApex, U.rvAxis, U.rvScale), w));
        });
        If(cid.equal(4), () => {
          pos.assign(mix(pos, U.laCenter.add(pos.sub(U.laCenter).mul(U.laScale)), w));
        });
        If(cid.equal(5), () => {
          pos.assign(mix(pos, U.raCenter.add(pos.sub(U.raCenter).mul(U.raScale)), w));
        });
      });
      const local = rotate(positionLocal.mul(CELL), rot());
      return pos.add(local);
    })();
    const vOxy = varying(
      Fn(() => {
        const p = state.element(instanceIndex);
        const i0 = int(floor(p.x));
        const row = int(p.y).mul(2).add(1);
        const a = textureLoad(segTex, ivec2(i0, row)).z;
        const b = textureLoad(segTex, ivec2(i0.add(1).min(N - 1), row)).z;
        return mix(a, b, fract(p.x));
      })()
    );
    mat.normalNode = Fn(() => normalize(cameraViewMatrix.mul(vec4(rotate(normalLocal, rot()), 0)).xyz))();
    mat.colorNode = Fn(() => {
      const side = dot(U.section.xyz, positionWorld).add(U.section.w);
      If(U.sectionOn.greaterThan(0.5).and(side.greaterThan(0)), () => {
        Discard();
      });
      const c = mix(vec3(venous.r, venous.g, venous.b), vec3(arterial.r, arterial.g, arterial.b), smoothstep(0, 1, vOxy));
      return vec4(c, 1);
    })();
    mat.emissiveNode = Fn(() => mix(vec3(venous.r, venous.g, venous.b), vec3(arterial.r, arterial.g, arterial.b), vOxy).mul(0.18))();

    const geo = cellGeometry();
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.count = this.count;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.name = 'blood-cells';
  }

  /** Current model flows (mL/s) and the frame step in simulated seconds. */
  update(flows: Partial<Record<FlowChannel, number>>, simDt: number) {
    FLOW_CHANNELS.forEach((c, i) => {
      this.flowValues[i] = flows[c] ?? 0;
    });
    const arr = this.flows.array as number[];
    for (let i = 0; i < arr.length; i++) arr[i] = this.flowValues[i];
    this.dt.value = simDt;
    if (simDt !== 0) this.renderer.compute(this.compute);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
