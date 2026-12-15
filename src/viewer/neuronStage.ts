/**
 * The neuron close-up: a myelinated motor neuron drawn along a gentle curve
 * (not to scale: internodes are shortened ~40×), coloured by the membrane
 * potential of each compartment of the Hodgkin–Huxley cable model, with
 * Na⁺ and K⁺ ions moving through the nodes of Ranvier as their currents flow.
 * Ions are advanced by a TSL compute pass on WebGPU or WebGL 2.
 */
import * as THREE from 'three/webgpu';
import * as TSLTyped from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { config, type MyelinState } from '~/config/lamina.config';
import type { NeuronSim } from '~/sim/neuron';
import { studioScene } from './studio';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TSL = TSLTyped as any;
const { Fn, If, instancedArray, instanceIndex, uniform, uniformArray, int, float, vec3, sin, cos, hash, mix, positionLocal, positionWorld, cameraPosition, varying, clamp, abs, max, normalView, positionViewDirection } = TSL;

/** drawing lengths (scene units) before the axon is scaled to fit its curve */
const NODE_GAP = 0.13;
const INTERNODE = 1.0;
const HILLOCK_LEN = [0.5, 0.2, 0.2];
const AXON_R = 0.075;
const MYELIN_R = { normal: 0.165, thinned: 0.11 };
/** resting tint of the soma and dendrites, mixed with the voltage colour */
const CELL_TINT = new THREE.Color('#b9a4a6');

/** Membrane potential (mV) → colour: slate at rest, through amber to pale yellow at the peak. */
export function voltageColor(mv: number, out = new THREE.Color()) {
  const t = Math.min(1, Math.max(0, (mv + 80) / 120));
  const stops = [
    [0, 0.2, 0.25, 0.42],
    [0.12, 0.27, 0.33, 0.5],
    [0.45, 0.85, 0.35, 0.22],
    [0.75, 0.98, 0.72, 0.3],
    [1, 1, 0.95, 0.75]
  ];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const a = stops[i - 1];
      const b = stops[i];
      const f = (t - a[0]) / (b[0] - a[0]);
      return out.setRGB(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f);
    }
  }
  return out.setRGB(1, 0.95, 0.75);
}

/** Deterministic PRNG (mulberry32), so the dendritic tree is the same on every visit. */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function anyPerp(t: THREE.Vector3) {
  const a = Math.abs(t.x) < 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  return a.sub(t.clone().multiplyScalar(a.dot(t))).normalize();
}

/**
 * A smooth tube along a polyline whose radius follows `radii`, with
 * parallel-transported frames (no twisting) and a rounded tip.
 */
function taperedTube(pts: THREE.Vector3[], radii: number[], sides = 8, cap = true): THREE.BufferGeometry {
  const n = pts.length;
  const tang = pts.map((_, i) => pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize());
  const rings: { p: THREE.Vector3; r: number; t: THREE.Vector3 }[] = pts.map((p, i) => ({ p, r: radii[i], t: tang[i] }));
  if (cap) {
    const p = pts[n - 1];
    const t = tang[n - 1];
    const r = radii[n - 1];
    for (let k = 1; k <= 3; k++) {
      const phi = (k / 4) * (Math.PI / 2);
      rings.push({ p: p.clone().addScaledVector(t, r * Math.sin(phi)), r: r * Math.cos(phi), t });
    }
  }
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  let nrm = anyPerp(rings[0].t);
  const v = new THREE.Vector3();
  rings.forEach((ring, i) => {
    nrm = nrm.sub(ring.t.clone().multiplyScalar(nrm.dot(ring.t))).normalize();
    const bin = ring.t.clone().cross(nrm);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      v.copy(nrm).multiplyScalar(Math.cos(a)).addScaledVector(bin, Math.sin(a));
      pos.push(ring.p.x + v.x * ring.r, ring.p.y + v.y * ring.r, ring.p.z + v.z * ring.r);
      nor.push(v.x, v.y, v.z);
    }
    if (i > 0) {
      const a0 = (i - 1) * sides;
      const b0 = i * sides;
      for (let j = 0; j < sides; j++) {
        const j1 = (j + 1) % sides;
        idx.push(a0 + j, b0 + j, a0 + j1, a0 + j1, b0 + j, b0 + j1);
      }
    }
  });
  if (cap) {
    const last = rings[rings.length - 1];
    const tip = pos.length / 3;
    const p = pts[n - 1].clone().addScaledVector(last.t, radii[n - 1]);
    pos.push(p.x, p.y, p.z);
    nor.push(last.t.x, last.t.y, last.t.z);
    const b0 = (rings.length - 1) * sides;
    for (let j = 0; j < sides; j++) idx.push(b0 + j, tip, b0 + ((j + 1) % sides));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

function mergeAll(geos: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged;
}

export class NeuronStage {
  readonly renderer: THREE.WebGPURenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.01, 200);
  controls!: OrbitControls;
  backend: 'webgpu' | 'webgl' = 'webgl';
  /** everything that turns upright on tall screens */
  private root = new THREE.Group();
  private curve!: THREE.CatmullRomCurve3;
  private segs!: THREE.InstancedMesh;
  private myelin!: THREE.InstancedMesh;
  private schwann!: THREE.InstancedMesh;
  private sheathFrames: { p: THREE.Vector3; q: THREE.Quaternion; len: number }[] = [];
  private somaMat!: THREE.MeshPhysicalNodeMaterial;
  private dendriteMat!: THREE.MeshPhysicalNodeMaterial;
  private hillockMat!: THREE.MeshPhysicalNodeMaterial;
  private terminalMat!: THREE.MeshPhysicalNodeMaterial;
  private myelinOpacity = uniform(1);
  private fitBox = new THREE.Box3();
  /** nucleus and nucleolus centres in world space (the soma shader traces them) */
  private nucleusAt = new THREE.Vector3();
  private nucleolusAt = new THREE.Vector3();
  private nucleusLocal: THREE.Vector3[] = [];
  /** centre of the boutons on the muscle fibre, for the junction label */
  private terminalAt = new THREE.Vector3();
  private compU: number[] = [];
  private nodeU: number[] = [];
  private ionCompute: THREE.ComputeNode | null = null;
  private naFlux = uniformArray(new Array(12).fill(0), 'float');
  private kFlux = uniformArray(new Array(12).fill(0), 'float');
  private ionDt = uniform(0);
  private resizeObserver?: ResizeObserver;
  private running = false;
  private last = 0;
  private onFrameCb: ((dt: number) => void) | null = null;
  private color = new THREE.Color();
  frameMs = 16.7;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private sim: NeuronSim,
    private opts: { forceWebGL?: boolean; reducedMotion?: boolean } = {}
  ) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true, alpha: true, forceWebGL: !!opts.forceWebGL });
  }

  async init() {
    await this.renderer.init();
    this.backend = (this.renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(studioScene(), 0.035).texture;
    this.scene.environmentIntensity = 0.85;
    const key = new THREE.DirectionalLight('#fff2e4', 2.1);
    key.position.set(-2, 3, 4);
    const fill = new THREE.DirectionalLight('#cfdcff', 0.6);
    fill.position.set(3, -1, 2);
    const rim = new THREE.DirectionalLight('#e8f0ff', 1.3);
    rim.position.set(0.5, 1.5, -4);
    this.scene.add(key, fill, rim, new THREE.HemisphereLight('#dfe8f5', '#2e2826', 0.35));
    this.scene.add(this.root);
    this.build();
    this.camera.position.set(0, 0, 20);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 40;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.resize();
    document.addEventListener('visibilitychange', this.onVisibility);
    this.start();
  }

  private build() {
    const comps = this.sim.layout.compartments;
    const rand = prng(11);
    const axonStart = comps.findIndex((c) => c.kind === 'hillock');
    const firstInternode = comps.findIndex((c) => c.kind === 'internode');
    const per = INTERNODE / 14;
    const drawLen = (i: number) => {
      const c = comps[i];
      if (c.kind === 'hillock') return HILLOCK_LEN[Math.min(2, i - axonStart)];
      return c.kind === 'node' ? NODE_GAP : per;
    };

    // ---- soma: a multipolar cell body drawn out into its dendrites and axon hillock
    const S = new THREE.Vector3(-4.3, 1.9, 0);
    const R = 0.68;
    const axonDir = new THREE.Vector3(1, -0.5, 0.08).normalize();
    const primaries: THREE.Vector3[] = [];
    const base = Math.atan2(axonDir.y, axonDir.x);
    [68, 118, 160, 200, 244, 292].forEach((deg, k) => {
      const a = base + THREE.MathUtils.degToRad(deg + (rand() - 0.5) * 14);
      primaries.push(new THREE.Vector3(Math.cos(a), Math.sin(a), (rand() - 0.5) * 0.9 + (k % 2 ? 0.25 : -0.2)).normalize());
    });
    const somaRadius = (d: THREE.Vector3) => {
      let r = 1;
      for (const p of primaries) r += 0.5 * Math.max(0, d.dot(p)) ** 10;
      r += 0.32 * Math.max(0, d.dot(axonDir)) ** 6;
      return R * r;
    };
    const ico = new THREE.IcosahedronGeometry(1, 24);
    ico.deleteAttribute('normal');
    ico.deleteAttribute('uv');
    const somaGeo = mergeVertices(ico);
    ico.dispose();
    {
      const p = somaGeo.getAttribute('position') as THREE.BufferAttribute;
      const d = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        d.fromBufferAttribute(p, i).normalize();
        const r = somaRadius(d) * (1 + 0.02 * Math.sin(d.x * 9 + d.y * 7) * Math.sin(d.z * 8));
        p.setXYZ(i, d.x * r, d.y * r * 0.94, d.z * r * 0.9);
      }
      somaGeo.computeVertexNormals();
    }
    const fres = Fn(() => float(1).sub(abs(normalView.dot(positionViewDirection))))();
    // the soma is opaque; its nucleus and nucleolus show through the cytoplasm by tracing the
    // view ray through them in the fragment shader (no blending against the dark background)
    this.nucleusAt.copy(S).add(new THREE.Vector3(-0.05, 0.05, 0.1));
    this.nucleolusAt.copy(this.nucleusAt).add(new THREE.Vector3(0.06, 0.05, 0.1));
    this.nucleusLocal = [this.nucleusAt.clone(), this.nucleolusAt.clone()];
    const chord = (centre: THREE.Vector3, r: number) =>
      Fn(() => {
        const d = positionWorld.sub(cameraPosition).normalize();
        const oc = positionWorld.sub(uniform(centre));
        const b = oc.dot(d);
        const disc = b.mul(b).sub(oc.dot(oc)).add(r * r);
        return TSL.sqrt(max(disc, 0)).div(r).mul(TSL.step(b, 0));
      })();
    const inNucleus = chord(this.nucleusAt, 0.3);
    const inNucleolus = chord(this.nucleolusAt, 0.09);
    this.somaMat = new THREE.MeshPhysicalNodeMaterial({ color: CELL_TINT, roughness: 0.4, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color('#f6e2dc'), clearcoat: 0.35, clearcoatRoughness: 0.3 });
    const cyto = TSL.materialColor;
    const faceOn = float(1).sub(fres).pow(0.7);
    // pale nucleoplasm inside a darker nuclear envelope, and a dense nucleolus
    const nucBody = TSL.smoothstep(0.0, 0.35, inNucleus);
    const envelope = nucBody.mul(float(1).sub(TSL.smoothstep(0.2, 0.55, inNucleus)));
    const nucCol = mix(vec3(0.62, 0.55, 0.8), vec3(0.3, 0.22, 0.48), envelope);
    // Nissl substance: a faint coarse mottle through the cytoplasm
    const nissl = TSL.smoothstep(0.15, 0.6, TSL.mx_noise_float(positionLocal.mul(16)));
    const cytoN = cyto.mul(mix(float(1.03), float(0.86), nissl));
    this.somaMat.colorNode = mix(mix(cytoN, nucCol, nucBody.mul(faceOn).mul(0.9)), vec3(0.2, 0.1, 0.3), TSL.smoothstep(0.0, 0.4, inNucleolus).mul(faceOn).mul(0.95));
    const soma = new THREE.Mesh(somaGeo, this.somaMat);
    soma.position.copy(S);
    this.root.add(soma);

    // ---- dendritic tree: each primary dendrite bifurcates three times, tapering and wandering
    const tubes: THREE.BufferGeometry[] = [];
    const spines: { p: THREE.Vector3; n: THREE.Vector3; s: number }[] = [];
    const grow = (p0: THREE.Vector3, dir0: THREE.Vector3, r0: number, len: number, depth: number) => {
      const steps = Math.max(5, Math.round(len / 0.07));
      const r1 = r0 * 0.7;
      const pts = [p0.clone()];
      const radii = [r0];
      const d = dir0.clone();
      const cur = p0.clone();
      for (let s = 1; s <= steps; s++) {
        d.add(new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.34)).normalize();
        // keep spreading away from the soma
        d.lerp(cur.clone().sub(S).normalize(), 0.1).normalize();
        cur.addScaledVector(d, len / steps);
        pts.push(cur.clone());
        radii.push(r0 + (r1 - r0) * (s / steps) ** 0.8);
        if (depth >= 2 && s > 1) {
          // dendritic spines along the distal branches
          const t = pts[s].clone().sub(pts[s - 1]).normalize();
          for (let k = 0; k < 1; k++) {
            const n = anyPerp(t).applyAxisAngle(t, rand() * Math.PI * 2);
            spines.push({ p: pts[s].clone().addScaledVector(t, (rand() - 0.5) * (len / steps)).addScaledVector(n, radii[s] * 0.8), n, s: 0.55 + rand() * 0.35 });
          }
        }
      }
      tubes.push(taperedTube(pts, radii, depth < 2 ? 10 : 7, true));
      this.fitBox.expandByPoint(cur);
      if (depth >= 3) return;
      const axis = anyPerp(d).applyAxisAngle(d, rand() * Math.PI * 2);
      const a1 = 0.38 + rand() * 0.25;
      const a2 = 0.38 + rand() * 0.25;
      for (const a of [a1, -a2]) grow(cur, d.clone().applyAxisAngle(axis, a), r1 * 0.86, len * (0.7 + rand() * 0.18), depth + 1);
    };
    for (const p of primaries) {
      const start = S.clone().add(p.clone().multiplyScalar(somaRadius(p) * 0.9).multiply(new THREE.Vector3(1, 0.94, 0.9)));
      grow(start, p, 0.135, 0.78 + rand() * 0.2, 0);
    }
    this.dendriteMat = new THREE.MeshPhysicalNodeMaterial({ color: CELL_TINT, roughness: 0.45, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color('#f3dcd6'), clearcoat: 0.3, clearcoatRoughness: 0.35 });
    const dendrites = new THREE.Mesh(mergeAll(tubes), this.dendriteMat);
    this.root.add(dendrites);
    const spineGeo = mergeAll([new THREE.CylinderGeometry(0.009, 0.012, 0.06, 5, 1, true).translate(0, 0.03, 0), new THREE.SphereGeometry(0.026, 8, 6).translate(0, 0.07, 0)].map((g) => g.toNonIndexed()));
    const spineMesh = new THREE.InstancedMesh(spineGeo, this.dendriteMat, spines.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    spines.forEach((sp, i) => {
      q.setFromUnitVectors(Y, sp.n);
      m.compose(sp.p, q, new THREE.Vector3(sp.s, sp.s, sp.s));
      spineMesh.setMatrixAt(i, m);
    });
    this.root.add(spineMesh);

    // ---- axon: hillock, initial segment, 11 myelinated internodes and 10 nodes of Ranvier,
    // descending in a broad S to the muscle fibre it supplies
    const a0 = S.clone().add(axonDir.clone().multiplyScalar(R * 1.1));
    const ctrl = [a0, new THREE.Vector3(-2.3, 0.85, 0.35), new THREE.Vector3(-0.4, 0.35, 0.55), new THREE.Vector3(1.4, -0.35, 0.3), new THREE.Vector3(3.1, -1.05, -0.1), new THREE.Vector3(4.6, -1.5, -0.25)];
    this.curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
    const L = this.curve.getLength();
    let total = 0;
    for (let i = axonStart; i < comps.length; i++) total += drawLen(i);
    const scale = L / total;
    this.compU = [];
    let u = 0;
    for (let i = 0; i < comps.length; i++) {
      if (i < axonStart) {
        this.compU.push(-1);
        continue;
      }
      const len = drawLen(i);
      this.compU.push(((u + len / 2) * scale) / L);
      u += len;
    }
    this.nodeU = this.sim.layout.nodeIndices.map((i) => this.compU[i]);
    for (let i = 0; i <= 40; i++) this.fitBox.expandByPoint(this.curve.getPointAt(i / 40));

    // hillock: a cone from the soma narrowing into the initial segment
    const hEnd = (HILLOCK_LEN[0] * scale) / L;
    const hPts: THREE.Vector3[] = [];
    const hR: number[] = [];
    for (let k = 0; k <= 12; k++) {
      const f = k / 12;
      hPts.push(this.curve.getPointAt(f * hEnd * 1.05));
      hR.push(AXON_R + (0.26 - AXON_R) * (1 - f) ** 2.2);
    }
    this.hillockMat = new THREE.MeshPhysicalNodeMaterial({ color: CELL_TINT, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3 });
    this.root.add(new THREE.Mesh(taperedTube(hPts, hR, 20, false), this.hillockMat));

    // the axon membrane: one short cylinder per compartment, coloured by its potential
    const axonCount = comps.length - axonStart;
    const segGeo = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true);
    segGeo.rotateZ(Math.PI / 2);
    this.segs = new THREE.InstancedMesh(segGeo, new THREE.MeshPhysicalNodeMaterial({ roughness: 0.38, clearcoat: 0.3 }), axonCount);
    const X = new THREE.Vector3(1, 0, 0);
    for (let i = axonStart; i < comps.length; i++) {
      const c = comps[i];
      const uu = this.compU[i];
      const p = this.curve.getPointAt(uu);
      q.setFromUnitVectors(X, this.curve.getTangentAt(uu));
      const len = drawLen(i) * scale;
      const r = c.kind === 'node' ? AXON_R * 0.82 : i === axonStart ? 0.001 : AXON_R;
      m.compose(p, q, new THREE.Vector3(len * 1.04, r, r));
      this.segs.setMatrixAt(i - axonStart, m);
      this.segs.setColorAt(i - axonStart, voltageColor(-70, this.color));
    }
    this.root.add(this.segs);

    // myelin: one glossy sheath per internode (one Schwann cell each), its ends rolled
    // down to the axon at the paranodes so every node of Ranvier is a clear, bare gap
    const nInter = comps.filter((c) => c.kind === 'internode').length / 14;
    const profile: THREE.Vector2[] = [];
    for (let k = 0; k <= 40; k++) {
      const y = -0.5 + k / 40;
      const e = Math.abs(y);
      const r = e < 0.36 ? 1 : 0.46 + 0.54 * Math.sqrt(Math.max(0, 1 - ((e - 0.36) / 0.14) ** 2));
      profile.push(new THREE.Vector2(r, y));
    }
    const sheathGeo = new THREE.LatheGeometry(profile, 56);
    sheathGeo.rotateZ(-Math.PI / 2);
    const myelinMat = new THREE.MeshPhysicalNodeMaterial({ color: '#efe5d3', roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.1, sheen: 0.4, sheenColor: new THREE.Color('#fff6e8'), transparent: true, depthWrite: false });
    // the spiral wrapping of the lamellae, faint, and a see-through middle so the axon's
    // potential still reads under the sheath
    const along = positionLocal.x;
    const ang = TSL.atan(positionLocal.z, positionLocal.y);
    const wrap = sin(along.mul(Math.PI * 2 * 26).add(ang)).mul(0.5).add(0.5);
    myelinMat.colorNode = vec3(0.94, 0.9, 0.83).mul(mix(float(0.93), float(1.02), wrap));
    myelinMat.opacityNode = mix(float(0.5), float(0.96), fres.pow(1.3)).mul(this.myelinOpacity);
    this.myelin = new THREE.InstancedMesh(sheathGeo, myelinMat, nInter);
    const schwannGeo = new THREE.SphereGeometry(1, 20, 12);
    this.schwann = new THREE.InstancedMesh(schwannGeo, new THREE.MeshPhysicalNodeMaterial({ color: '#cbbfd9', roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }), nInter);
    for (let k = 0; k < nInter; k++) {
      const first = firstInternode + k * 15;
      const ua = this.compU[first] - (per * scale) / 2 / L;
      const ub = this.compU[first + 13] + (per * scale) / 2 / L;
      const pa = this.curve.getPointAt(ua);
      const pb = this.curve.getPointAt(ub);
      const p = pa.clone().add(pb).multiplyScalar(0.5);
      const qq = new THREE.Quaternion().setFromUnitVectors(X, pb.clone().sub(pa).normalize());
      this.sheathFrames.push({ p, q: qq, len: pa.distanceTo(pb) });
    }
    this.layoutMyelin('normal');
    this.myelin.renderOrder = 2;
    this.root.add(this.myelin, this.schwann);

    // ---- axon terminal: the last node leads into a bare preterminal axon that branches over
    // a skeletal muscle fibre and ends in boutons at the motor end plate
    const E = this.curve.getPointAt(1);
    const tE = this.curve.getTangentAt(1);
    const P = E.clone().addScaledVector(tE, 0.3);
    const fibreDir = new THREE.Vector3(1, -0.12, 0).normalize();
    const C = P.clone().add(new THREE.Vector3(0.35, -0.98, -0.05));
    const RF = 0.52;
    const up = new THREE.Vector3(0, 1, 0).sub(fibreDir.clone().multiplyScalar(fibreDir.y)).normalize();
    const side = fibreDir.clone().cross(up);
    const termTubes: THREE.BufferGeometry[] = [taperedTube([E.clone().addScaledVector(tE, -0.02), E.clone().addScaledVector(tE, 0.15), P], [AXON_R, AXON_R * 0.95, AXON_R * 0.9], 14, false)];
    const boutons: THREE.Vector3[] = [];
    [-0.62, -0.22, 0.2, 0.62].forEach((o, k) => {
      const phi = (k % 2 ? 0.32 : -0.28) + (rand() - 0.5) * 0.2;
      const nrm = up.clone().multiplyScalar(Math.cos(phi)).addScaledVector(side, Math.sin(phi));
      const Q = C.clone().addScaledVector(fibreDir, o).addScaledVector(nrm, RF + 0.02);
      boutons.push(Q.clone().addScaledVector(nrm, 0.03));
      const mid = P.clone().lerp(Q, 0.5).addScaledVector(nrm, 0.22).addScaledVector(tE, 0.08);
      const bez = new THREE.QuadraticBezierCurve3(P, mid, Q);
      const pts = bez.getPoints(14);
      termTubes.push(taperedTube(pts, pts.map((_, i) => AXON_R * 0.75 - (AXON_R * 0.3 * i) / 14), 10, false));
    });
    this.terminalMat = new THREE.MeshPhysicalNodeMaterial({ color: CELL_TINT, roughness: 0.38, clearcoat: 0.3 });
    this.root.add(new THREE.Mesh(mergeAll(termTubes), this.terminalMat));
    const boutonMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), this.terminalMat, boutons.length);
    boutons.forEach((b, i) => {
      m.compose(b, new THREE.Quaternion(), new THREE.Vector3(0.1, 0.075, 0.1));
      boutonMesh.setMatrixAt(i, m);
    });
    this.root.add(boutonMesh);
    this.terminalAt.copy(C).addScaledVector(up, RF + 0.1);
    // the muscle fibre, cut at both ends, with its cross-striations (A and I bands)
    const fibreLen = 3.4;
    const fibreGeo = new THREE.CylinderGeometry(RF, RF, fibreLen, 48, 1, false);
    fibreGeo.rotateZ(-Math.PI / 2);
    const fibreMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.25 });
    // sarcomeres ~2.5 µm repeat: fine A (dark) and I (light) bands, with faint myofibril streaks along the fibre
    const band = cos(positionLocal.x.mul((Math.PI * 2) / 0.045)).mul(0.5).add(0.5);
    const streak = sin(TSL.atan(positionLocal.z, positionLocal.y).mul(60)).mul(0.5).add(0.5);
    const capFace = TSL.step(fibreLen / 2 - 0.001, abs(positionLocal.x));
    const sideCol = mix(vec3(0.6, 0.22, 0.2), vec3(0.72, 0.33, 0.3), TSL.smoothstep(0.35, 0.65, band)).mul(mix(float(0.94), float(1.03), streak));
    fibreMat.colorNode = mix(sideCol, vec3(0.5, 0.16, 0.15), capFace);
    const fibre = new THREE.Mesh(fibreGeo, fibreMat);
    fibre.position.copy(C).addScaledVector(fibreDir, 0.25);
    fibre.quaternion.setFromUnitVectors(X, fibreDir);
    fibre.userData.fit = true;
    this.root.add(fibre);
    this.fitBox.expandByObject(fibre);
    this.fitBox.expandByObject(soma);
    this.buildIons();
  }

  /** Place the myelin sheaths and Schwann cell nuclei for the current myelin state. */
  private layoutMyelin(state: MyelinState) {
    const r = state === 'thinned' ? MYELIN_R.thinned : MYELIN_R.normal;
    const m = new THREE.Matrix4();
    const off = new THREE.Vector3();
    this.sheathFrames.forEach((f, k) => {
      m.compose(f.p, f.q, new THREE.Vector3(f.len, r, r));
      this.myelin.setMatrixAt(k, m);
      // the Schwann cell nucleus bulges from the sheath halfway along, alternating sides
      off.set(0, Math.cos(k * 2.1 + 0.6), Math.sin(k * 2.1 + 0.6) * 0.8 + 0.4).normalize().applyQuaternion(f.q);
      m.compose(f.p.clone().addScaledVector(off, r * 0.93), f.q, new THREE.Vector3(f.len * 0.16, r * 0.34, r * 0.34));
      this.schwann.setMatrixAt(k, m);
    });
    this.myelin.instanceMatrix.needsUpdate = true;
    this.schwann.instanceMatrix.needsUpdate = true;
  }

/** Na⁺ (amber) and K⁺ (violet) ions at the hillock and each node of Ranvier. */
  private buildIons() {
    const count = config.simulation.particles[this.backend].ions;
    const sites = [this.compU[this.sim.layout.compartments.findIndex((c) => c.kind === 'hillock') + 1], ...this.nodeU].slice(0, 12);
    const pos = sites.map((u) => this.curve.getPointAt(u));
    const tan = sites.map((u) => this.curve.getTangentAt(u));
    const siteData = new Float32Array(12 * 4 * 2);
    pos.forEach((p, i) => {
      siteData.set([p.x, p.y, p.z, 0], i * 4);
      siteData.set([tan[i].x, tan[i].y, tan[i].z, 0], 48 + i * 4);
    });
    const sitesArr = uniformArray(
      Array.from({ length: 12 }, (_, i) => new THREE.Vector3(siteData[i * 4], siteData[i * 4 + 1], siteData[i * 4 + 2])),
      'vec3'
    );
    const tansArr = uniformArray(
      Array.from({ length: 12 }, (_, i) => new THREE.Vector3(siteData[48 + i * 4], siteData[48 + i * 4 + 1], siteData[48 + i * 4 + 2])),
      'vec3'
    );
    // state: x = site, y = angle, z = radius (0 inside axon .. 1 far outside), w = species (0 Na, 1 K)
    const init = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const k = i % 2;
      init.set([Math.floor(Math.random() * sites.length), Math.random() * Math.PI * 2, k === 0 ? 0.55 + Math.random() * 0.45 : Math.random() * 0.4, k], i * 4);
    }
    const state = instancedArray(init, 'vec4');
    const na = this.naFlux;
    const kk = this.kFlux;
    const dt = this.ionDt;
    this.ionCompute = Fn(() => {
      const s = state.element(instanceIndex);
      const site = int(s.x);
      const isK = s.w;
      const flux = mix(na.element(site), kk.element(site), isK);
      // Na⁺ moves inward and K⁺ outward in proportion to the current; otherwise ions jitter
      const jitter = hash(float(instanceIndex).add(s.y.mul(13.1))).sub(0.5).mul(0.25);
      const dir = mix(float(-1), float(1), isK);
      const nr = s.z.add(dir.mul(flux).mul(dt).mul(2.2)).add(jitter.mul(dt)).toVar();
      // recycle: Na⁺ that has entered reappears outside; K⁺ that has left reappears inside
      If(nr.lessThan(0), () => {
        nr.assign(float(1));
      });
      If(nr.greaterThan(1), () => {
        nr.assign(mix(float(1), float(0.02), isK));
      });
      // pumps slowly restore the gradients between spikes
      const home = mix(float(0.75), float(0.2), isK);
      nr.addAssign(home.sub(nr).mul(dt).mul(0.08));
      s.z.assign(clamp(nr, 0, 1));
      s.y.addAssign(dt.mul(0.4));
    })().compute(count);
    const vSpecies = varying(Fn(() => state.element(instanceIndex).w)());
    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.4 });
    mat.positionNode = Fn(() => {
      const s = state.element(instanceIndex);
      const site = int(s.x);
      const c = sitesArr.element(site);
      const t = tansArr.element(site);
      const up = vec3(0, 0, 1);
      const n1 = up.sub(t.mul(up.dot(t))).normalize();
      const n2 = t.cross(n1);
      const r = mix(float(0.02), float(0.32), s.z);
      const along = hash(float(instanceIndex).mul(1.7)).sub(0.5).mul(0.16);
      const p = c.add(n1.mul(cos(s.y).mul(r))).add(n2.mul(sin(s.y).mul(r))).add(t.mul(along));
      return p.add(positionLocal.mul(0.012));
    })();
    mat.colorNode = Fn(() => mix(vec3(0.98, 0.72, 0.25), vec3(0.62, 0.55, 0.98), vSpecies))();
    mat.emissiveNode = Fn(() => mix(vec3(0.5, 0.3, 0.05), vec3(0.25, 0.2, 0.55), vSpecies))();
    const ions = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), mat);
    ions.count = count;
    ions.frustumCulled = false;
    this.root.add(ions);
  }

  setMyelin(state: MyelinState) {
    this.myelin.visible = state !== 'off';
    this.schwann.visible = state !== 'off';
    this.myelinOpacity.value = state === 'thinned' ? 0.72 : 1;
    this.layoutMyelin(state);
  }

  onFrame(cb: (dt: number) => void) {
    this.onFrameCb = cb;
  }

  /** Colour the membrane and feed the ion fluxes from the current model state. */
  sync() {
    const comps = this.sim.layout.compartments;
    const axonStart = comps.findIndex((c) => c.kind === 'hillock');
    for (let i = axonStart; i < comps.length; i++) this.segs.setColorAt(i - axonStart, voltageColor(this.sim.v[i], this.color));
    if (this.segs.instanceColor) this.segs.instanceColor.needsUpdate = true;
    const somaI = comps.findIndex((c) => c.kind === 'soma');
    // soma and dendrites keep a cell tint; the hillock and terminal follow their compartments
    this.somaMat.color.copy(voltageColor(this.sim.v[somaI], this.color)).lerp(CELL_TINT, 0.5);
    this.dendriteMat.color.copy(voltageColor(this.sim.v[Math.max(0, somaI - 1)], this.color)).lerp(CELL_TINT, 0.55);
    this.hillockMat.color.copy(voltageColor(this.sim.v[axonStart], this.color)).lerp(CELL_TINT, 0.2);
    this.terminalMat.color.copy(voltageColor(this.sim.v[comps.length - 1], this.color)).lerp(CELL_TINT, 0.2);
    const sites = [axonStart + 1, ...this.sim.layout.nodeIndices].slice(0, 12);
    const naArr = this.naFlux.array as number[];
    const kArr = this.kFlux.array as number[];
    sites.forEach((ci, k) => {
      // current densities (µA/cm²) peak near 10⁴ at a node during a spike; normalise to 0..1
      naArr[k] = Math.min(1, Math.max(0, -this.sim.iNa[ci]) / 9000);
      kArr[k] = Math.min(1, Math.max(0, this.sim.iK[ci]) / 7000);
    });
  }

  private onVisibility = () => {
    if (document.hidden) this.stop();
    else this.start();
  };

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.renderer.setAnimationLoop(this.tick);
  }

  stop() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  private tick = (now: number) => {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.frameMs = this.frameMs * 0.93 + (now - this.last) * 0.07;
    this.last = now;
    this.controls.update(dt);
    this.onFrameCb?.(dt);
    this.sync();
    this.ionDt.value = this.opts.reducedMotion ? dt * 0.3 : dt;
    if (this.ionCompute) this.renderer.compute(this.ionCompute);
    this.renderer.render(this.scene, this.camera);
  };

  /** Screen space taken by side panels (px): the neuron is centred in what is left. */
  private insets = { left: 0, right: 0 };
  setInsets(left: number, right: number) {
    this.insets = { left, right };
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const visible = Math.max(200, w - this.insets.left - this.insets.right);
    const shift = (this.insets.right - this.insets.left) / 2;
    if (shift !== 0) this.camera.setViewOffset(w, h, shift, 0, w, h);
    else this.camera.clearViewOffset();
    // on tall screens the neuron turns upright, soma at the top
    const portrait = visible / h < 0.9;
    this.root.rotation.z = portrait ? -Math.PI / 2 : 0;
    this.root.updateMatrixWorld(true);
    if (this.nucleusLocal.length) {
      this.nucleusAt.copy(this.nucleusLocal[0]).applyMatrix4(this.root.matrixWorld);
      this.nucleolusAt.copy(this.nucleusLocal[1]).applyMatrix4(this.root.matrixWorld);
    }
    const box = this.fitBox.clone().applyMatrix4(this.root.matrixWorld);
    const size = box.getSize(new THREE.Vector3());
    const target = box.getCenter(new THREE.Vector3());
    // fill the free part of the canvas: the axon spans it edge to edge
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const dist = Math.max(size.x / 2 / (tanV * (visible / h)), size.y / 2 / tanV) * 1.04 + size.z / 2;
    if (this.controls) {
      this.controls.target.copy(target);
      this.controls.maxDistance = Math.max(40, dist * 1.6);
      this.camera.position.copy(target).add(new THREE.Vector3(0.04, 0.1, 1).normalize().multiplyScalar(dist));
    }
    this.camera.updateProjectionMatrix();
  }

  /** Screen position (CSS px) of the neuromuscular junction, or null when it is behind the camera. */
  terminalScreen(): { x: number; y: number } | null {
    const p = this.terminalAt.clone().applyMatrix4(this.root.matrixWorld).project(this.camera);
    if (p.z > 1) return null;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h };
  }

  dispose() {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    this.renderer.dispose();
  }
}
