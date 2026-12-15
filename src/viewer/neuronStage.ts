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
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { config, type MyelinState } from '~/config/lamina.config';
import type { NeuronSim } from '~/sim/neuron';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TSL = TSLTyped as any;
const { Fn, If, instancedArray, instanceIndex, uniform, uniformArray, int, float, vec3, vec4, sin, cos, hash, mix, positionLocal, varying, clamp, max, abs } = TSL;

const NODE_GAP = 0.09;
const INTERNODE = 1.05;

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

export class NeuronStage {
  readonly renderer: THREE.WebGPURenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.01, 100);
  controls!: OrbitControls;
  backend: 'webgpu' | 'webgl' = 'webgl';
  private curve!: THREE.CatmullRomCurve3;
  private segs!: THREE.InstancedMesh;
  private myelin!: THREE.InstancedMesh;
  private somaMesh!: THREE.Mesh;
  private dendrites: THREE.Mesh[] = [];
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
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.5;
    const key = new THREE.DirectionalLight('#fff4e8', 2);
    key.position.set(1, 2, 3);
    const fill = new THREE.DirectionalLight('#cfe0ff', 0.7);
    fill.position.set(-2, -1, 1);
    this.scene.add(key, fill, new THREE.HemisphereLight('#dfe8f5', '#3a302c', 0.5));
    this.build();
    this.camera.position.set(0.6, 0.4, 9.5);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.target.set(0.6, 0, 0);
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 20;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.resize();
    document.addEventListener('visibilitychange', this.onVisibility);
    this.start();
  }

  private build() {
    const comps = this.sim.layout.compartments;
    // drawing coordinate along the axon (internodes shortened, nodes widened so they stay visible)
    let u = 0;
    const axonStart = comps.findIndex((c) => c.kind === 'hillock');
    const firstInternode = comps.findIndex((c) => c.kind === 'internode');
    const per = INTERNODE / 14;
    const uOf: number[] = [];
    for (let i = 0; i < comps.length; i++) {
      const c = comps[i];
      if (i < axonStart) {
        uOf.push(-1);
        continue;
      }
      const len = c.kind === 'hillock' ? 0.12 : c.kind === 'node' ? NODE_GAP : per;
      uOf.push(u + len / 2);
      u += len;
    }
    const total = u;
    // a gentle S-curve so the whole axon fits the stage
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      pts.push(new THREE.Vector3(-4.6 + 10.2 * t, 0.9 * Math.sin(t * Math.PI * 1.6 + 0.3) - 0.2 * t, 0.6 * Math.sin(t * Math.PI)));
    }
    this.curve = new THREE.CatmullRomCurve3(pts);
    const L = this.curve.getLength();
    const scale = (L - 0.5) / total;
    this.compU = uOf.map((x) => (x < 0 ? -1 : (0.5 + x * scale) / L));
    this.nodeU = this.sim.layout.nodeIndices.map((i) => this.compU[i]);

    // soma at the start of the curve
    const somaAt = this.curve.getPointAt(0);
    const tan0 = this.curve.getTangentAt(0);
    const soma = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 4), new THREE.MeshPhysicalNodeMaterial({ roughness: 0.5, color: '#9a8a90' }));
    soma.scale.set(1.15, 0.92, 1);
    // the axon starts 0.5 along the curve; the soma's edge meets the axon hillock there
    soma.position.copy(somaAt).addScaledVector(tan0, 0.04);
    this.somaMesh = soma;
    this.scene.add(soma);
    // dendrites: branching tubes from the soma
    const dMat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.55, color: '#8a7d86' });
    const rng = (k: number) => Math.sin(k * 12.9898) * 0.5 + 0.5;
    for (let k = 0; k < 6; k++) {
      const dir = new THREE.Vector3(-0.8 - rng(k), (rng(k + 3) - 0.5) * 2.4, (rng(k + 7) - 0.5) * 1.8).normalize();
      const a = soma.position.clone().addScaledVector(dir, 0.35);
      const b = a.clone().addScaledVector(dir, 0.8).add(new THREE.Vector3(0, (rng(k + 11) - 0.5) * 0.5, 0));
      const c = b.clone().addScaledVector(dir, 0.7).add(new THREE.Vector3(0, (rng(k + 13) - 0.5) * 0.8, (rng(k + 17) - 0.5) * 0.5));
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, b, c]), 16, 0.045, 6), dMat.clone());
      this.dendrites.push(m);
      this.scene.add(m);
    }

    // axon: one short cylinder per compartment, coloured by its potential
    const axonCount = comps.length - axonStart;
    const segGeo = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
    segGeo.rotateZ(Math.PI / 2);
    this.segs = new THREE.InstancedMesh(segGeo, new THREE.MeshPhysicalNodeMaterial({ roughness: 0.45, emissive: new THREE.Color('#000000') }), axonCount);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const X = new THREE.Vector3(1, 0, 0);
    for (let i = axonStart; i < comps.length; i++) {
      const c = comps[i];
      const uu = this.compU[i];
      const p = this.curve.getPointAt(uu);
      const t = this.curve.getTangentAt(uu);
      q.setFromUnitVectors(X, t);
      const len = (c.kind === 'hillock' ? 0.12 : c.kind === 'node' ? NODE_GAP : per) * scale;
      const r = c.kind === 'node' ? 0.05 : c.kind === 'hillock' ? 0.09 - 0.012 * (i - axonStart) : 0.075;
      m.compose(p, q, new THREE.Vector3(len * 1.02, r, r));
      this.segs.setMatrixAt(i - axonStart, m);
      this.segs.setColorAt(i - axonStart, voltageColor(-70, this.color));
    }
    this.scene.add(this.segs);

    // myelin: one sheath per internode
    const nInter = comps.filter((c) => c.kind === 'internode').length / 14;
    const sheathGeo = new THREE.CapsuleGeometry(1, 1, 6, 18);
    sheathGeo.rotateZ(Math.PI / 2);
    this.myelin = new THREE.InstancedMesh(sheathGeo, new THREE.MeshPhysicalNodeMaterial({ color: new THREE.Color(config.tissue['white-matter']), roughness: 0.35, transparent: true, opacity: 0.3, depthWrite: false, clearcoat: 0.4 }), nInter);
    for (let k = 0; k < nInter; k++) {
      const first = firstInternode + k * 15;
      const uu = (this.compU[first] + this.compU[first + 13]) / 2;
      const p = this.curve.getPointAt(uu);
      q.setFromUnitVectors(X, this.curve.getTangentAt(uu));
      // capsule is 3 units long: 0.31 leaves each node of Ranvier exposed
      m.compose(p, q, new THREE.Vector3(INTERNODE * scale * 0.31, 0.16, 0.16));
      this.myelin.setMatrixAt(k, m);
    }
    this.myelin.renderOrder = 2;
    this.scene.add(this.myelin);
    this.buildIons();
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
    this.scene.add(ions);
    void vec4;
    void max;
    void abs;
  }

  setMyelin(state: MyelinState) {
    this.myelin.visible = state !== 'off';
    const mat = this.myelin.material as THREE.MeshPhysicalNodeMaterial;
    mat.opacity = state === 'thinned' ? 0.16 : 0.3;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    for (let k = 0; k < this.myelin.count; k++) {
      this.myelin.getMatrixAt(k, m);
      m.decompose(p, q, s);
      const r = state === 'thinned' ? 0.105 : 0.16;
      m.compose(p, q, s.set(s.x, r, r));
      this.myelin.setMatrixAt(k, m);
    }
    this.myelin.instanceMatrix.needsUpdate = true;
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
    (this.somaMesh.material as THREE.MeshPhysicalNodeMaterial).color.copy(voltageColor(this.sim.v[somaI], this.color)).lerp(new THREE.Color('#9a8a90'), 0.35);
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
    // the neuron spans x ≈ −6.8 (dendrites) … 5.6 (axon end), y ≈ ±1.8 with the ions;
    // on tall screens it is turned upright, soma at the top
    const portrait = visible / h < 0.8;
    this.scene.rotation.z = portrait ? -Math.PI / 2 : 0;
    const long = 12.8;
    const across = 3.6;
    const cx = -0.6;
    const target = portrait ? new THREE.Vector3(0, -cx, 0) : new THREE.Vector3(cx, 0, 0);
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
    const [extentX, extentY] = portrait ? [across, long] : [long, across];
    const dist = Math.max(extentX / 2 / (tanV * (visible / h)), extentY / 2 / tanV) * 1.08;
    if (this.controls) {
      const dir = this.camera.position.clone().sub(this.controls.target).normalize();
      this.controls.target.copy(target);
      this.controls.maxDistance = Math.max(20, dist * 1.6);
      this.camera.position.copy(target).addScaledVector(dir, dist);
    }
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.stop();
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    this.renderer.dispose();
  }
}
