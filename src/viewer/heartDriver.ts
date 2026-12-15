/**
 * Drives the heart model from a simulated cardiac cycle: chamber volumes set
 * the wall deformation, valve flows open and close the leaflets, the
 * activation map follows the ECG, coronary arteries fill in diastole and red
 * cells move with the valve flows. One playhead (ms in the record) is shared
 * with the Wiggers diagram, the PV loop and the heart sounds.
 */
import * as THREE from 'three/webgpu';
import type { CycleResult } from '~/sim/circulation';
import { activationParams, AF_QRS_OFFSET } from '~/sim/electrical';
import { BloodFlow } from './bloodFlow';
import { U } from './materials';
import type { Viewer } from './viewer';

export interface HeartDriveFlags {
  motion: boolean;
  electrical: boolean;
  flow: boolean;
  coronary: boolean;
}

type ValveKind = 'mitral' | 'tricuspid' | 'aortic' | 'pulmonary';

const VALVE_OF: [string, ValveKind][] = [
  ['heart.mitral.', 'mitral'],
  ['heart.chordae.mitral', 'mitral'],
  ['heart.tricuspid.', 'tricuspid'],
  ['heart.chordae.tricuspid', 'tricuspid'],
  ['heart.aortic.', 'aortic'],
  ['heart.pulmonary-valve', 'pulmonary']
];

/** Forward flow (mL/s) at which a valve counts as fully open. */
const OPEN_FLOW: Record<ValveKind, number> = { mitral: 70, tricuspid: 70, aortic: 90, pulmonary: 80 };

function lerp(arr: Float32Array, dtMs: number, t: number) {
  const n = arr.length;
  const x = t / dtMs;
  const i = Math.floor(x);
  const f = x - i;
  const a = arr[((i % n) + n) % n];
  const b = arr[(((i + 1) % n) + n) % n];
  return a + (b - a) * f;
}

export class HeartDriver {
  t = 0;
  playing = true;
  speed = 1;
  /** loop the playhead inside [start, end) (a phase held by a tour) */
  window: [number, number] | null = null;
  private result: CycleResult | null = null;
  private flags: HeartDriveFlags = { motion: false, electrical: false, flow: false, coronary: false };
  private max = { lv: 1, rv: 1, la: 1, ra: 1, cor: 1 };
  private valves: { mesh: THREE.Mesh; kind: ValveKind }[] = [];
  private open: Record<ValveKind, number> = { mitral: 0, tricuspid: 0, aortic: 0, pulmonary: 0 };
  private corMaxPath = 100;
  private corCum: Float32Array | null = null;
  private blood: BloodFlow | null = null;
  private off: () => void;
  private listeners = new Set<(t: number) => void>();

  constructor(private viewer: Viewer) {
    const meta = viewer.model.manifest?.meta;
    if (meta?.chambers) {
      const ch = meta.chambers;
      U.lvApex.value.fromArray(ch.lv.apex);
      U.lvAxis.value.fromArray(ch.lv.axis).normalize();
      U.rvApex.value.fromArray(ch.rv.apex);
      U.rvAxis.value.fromArray(ch.rv.axis).normalize();
      U.laCenter.value.fromArray(ch.la.centroid);
      U.raCenter.value.fromArray(ch.ra.centroid);
    }
    this.collectMeshes();
    this.off = viewer.engine.onFrame((dt) => this.frame(dt));
  }

  /** Meshes arrive layer by layer; call again after each layer loads. */
  collectMeshes() {
    this.valves = [];
    let maxPath = 0;
    for (const [id, mesh] of this.viewer.model.meshes) {
      const kind = VALVE_OF.find(([p]) => id.startsWith(p))?.[1];
      if (kind && mesh.morphTargetInfluences?.length) this.valves.push({ mesh, kind });
      if (id.startsWith('heart.coronary.')) {
        const a = mesh.geometry.getAttribute('_path');
        if (a) for (let i = 0; i < a.count; i++) maxPath = Math.max(maxPath, a.getX(i));
      }
    }
    if (maxPath > 0) this.corMaxPath = maxPath;
  }

  onTick(l: (t: number) => void) {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }

  setResult(r: CycleResult) {
    const phase = this.result ? this.t / this.result.durationMs : 0;
    this.result = r;
    const mx = (a: Float32Array) => {
      let m = 0;
      for (let i = 0; i < a.length; i++) m = Math.max(m, a[i]);
      return m || 1;
    };
    this.max = { lv: mx(r.vLV), rv: mx(r.vRV), la: mx(r.vLA), ra: mx(r.vRA), cor: mx(r.qCor) };
    // cumulative coronary inflow from each aortic closure (the filling front)
    const n = r.qCor.length;
    const cum = new Float32Array(n);
    const closes = r.events.filter((e) => e.name === 'AC').map((e) => Math.round(e.tMs / r.dtMs));
    const isClose = new Uint8Array(n);
    for (const c of closes) isClose[((c % n) + n) % n] = 1;
    const start = closes.length ? closes[0] : 0;
    let acc = 0;
    const totals: number[] = [];
    for (let k = 0; k < n; k++) {
      const i = (start + k) % n;
      if (isClose[i] && k > 0) {
        totals.push(acc);
        acc = 0;
      }
      acc += Math.max(0, r.qCor[i]);
      cum[i] = acc;
    }
    totals.push(acc);
    const total = Math.max(...totals, 1e-6);
    for (let i = 0; i < n; i++) cum[i] /= total;
    this.corCum = cum;
    this.t = phase * r.durationMs;
    this.window = null;
  }

  setFlags(f: Partial<HeartDriveFlags>) {
    this.flags = { ...this.flags, ...f };
    U.motionOn.value = this.flags.motion ? 1 : 0;
    U.elecOn.value = this.flags.electrical ? 1 : 0;
    U.corOn.value = this.flags.coronary ? 1 : 0;
    if (this.flags.flow && !this.blood) {
      const meta = this.viewer.model.manifest?.meta;
      if (meta?.paths) {
        this.blood = new BloodFlow(this.viewer.engine.renderer, meta, this.viewer.backend);
        this.viewer.engine.scene.add(this.blood.mesh);
      }
    }
    if (this.blood) this.blood.mesh.visible = this.flags.flow;
    if (!this.flags.motion) {
      U.lvScale.value.set(1, 1);
      U.rvScale.value.set(1, 1);
      U.laScale.value = 1;
      U.raScale.value = 1;
    }
    // at rest the heart shows diastole, as in the textbook sections: AV valves open, semilunar valves closed
    if (!this.flags.motion && !this.flags.flow) for (const v of this.valves) v.mesh.morphTargetInfluences![0] = !this.viewer.valvesClosed && (v.kind === 'mitral' || v.kind === 'tricuspid') ? 1 : 0;
  }

  seek(t: number) {
    if (!this.result) return;
    const D = this.result.durationMs;
    this.t = ((t % D) + D) % D;
    this.apply(0);
  }

  private frame(dt: number) {
    const r = this.result;
    if (!r) return;
    const active = this.flags.motion || this.flags.electrical || this.flags.flow || this.flags.coronary;
    if (!active) return;
    const simDt = this.playing ? dt * 1000 * this.speed : 0;
    let t = this.t + simDt;
    if (this.window) {
      const [a, b] = this.window;
      if (t >= b || t < a) t = a + ((((t - a) % (b - a)) + (b - a)) % (b - a));
    }
    const D = r.durationMs;
    this.t = ((t % D) + D) % D;
    this.apply(simDt);
  }

  private apply(simDtMs: number) {
    const r = this.result!;
    const t = this.t;
    const dtMs = r.dtMs;
    if (this.flags.motion) {
      const vent = (v: number, m: number, out: THREE.Vector2) => {
        const ratio = Math.max(0.15, v / m);
        const sl = Math.pow(ratio, 0.18);
        out.set(Math.sqrt(ratio / sl), sl);
      };
      vent(lerp(r.vLV, dtMs, t), this.max.lv, U.lvScale.value);
      vent(lerp(r.vRV, dtMs, t), this.max.rv, U.rvScale.value);
      U.laScale.value = Math.cbrt(Math.max(0.2, lerp(r.vLA, dtMs, t) / this.max.la));
      U.raScale.value = Math.cbrt(Math.max(0.2, lerp(r.vRA, dtMs, t) / this.max.ra));
    }
    if (this.flags.motion || this.flags.flow) {
      const q: Record<ValveKind, number> = { mitral: lerp(r.qMV, dtMs, t), tricuspid: lerp(r.qTV, dtMs, t), aortic: lerp(r.qAV, dtMs, t), pulmonary: lerp(r.qPV, dtMs, t) };
      // leaflets follow the flow with a short time constant (~12 ms of simulated time)
      const k = simDtMs === 0 ? 1 : 1 - Math.exp(-Math.abs(simDtMs) / 12);
      for (const kind of Object.keys(q) as ValveKind[]) {
        const target = Math.pow(Math.min(1, Math.max(0, q[kind] / OPEN_FLOW[kind])), 0.6);
        this.open[kind] += (target - this.open[kind]) * k;
      }
      for (const v of this.valves) v.mesh.morphTargetInfluences![0] = this.open[v.kind];
    }
    if (this.flags.electrical) this.applyElectrical(r, t);
    if (this.flags.coronary && this.corCum) {
      U.corFront.value = lerp(this.corCum, dtMs, t) * (this.corMaxPath + 12);
      U.corLevel.value = Math.max(0, lerp(r.qCor, dtMs, t)) / this.max.cor;
    }
    if (this.flags.flow && this.blood) {
      this.blood.update(
        {
          qSys: lerp(r.qSys, dtMs, t),
          qTV: lerp(r.qTV, dtMs, t),
          qPV: lerp(r.qPV, dtMs, t),
          qPulm: lerp(r.qPulm, dtMs, t),
          qMV: lerp(r.qMV, dtMs, t),
          qAV: lerp(r.qAV, dtMs, t)
        },
        simDtMs / 1000
      );
    }
    for (const l of this.listeners) l(t);
  }

  private applyElectrical(r: CycleResult, t: number) {
    // the beat containing t, and time since its start
    let b = 0;
    for (let i = 0; i < r.beatStartsMs.length; i++) if (t >= r.beatStartsMs[i]) b = i;
    const start = r.beatStartsMs[b];
    const next = r.beatStartsMs[b + 1] ?? r.durationMs + r.beatStartsMs[0];
    const hr = 60000 / Math.max(200, next - start);
    const p = activationParams(r.rhythm, r.rhythm === 'af' ? r.metrics.hr : hr);
    U.tNow.value = t - start;
    U.af.value = p.atrialFibrillation ? 1 : 0;
    U.pOnset.value = p.pOnset;
    U.atrialVelocity.value = p.atrialVelocity;
    U.qrsOnset.value = p.atrialFibrillation ? AF_QRS_OFFSET : p.qrsOnset;
    U.hvInterval.value = p.hvInterval;
    U.splitAxial.value = p.conductionSplitAxial;
    U.splitWidth.value = p.conductionSplitWidth;
    U.earliestAxial.value = p.earliestAxial;
    U.apicalSlope.value = p.apicalSlope;
    U.basalSlope.value = p.basalSlope;
    U.septumDelay.value = p.septumDelay;
    U.lvDelay.value = p.lvDelay;
    U.rvDelay.value = p.rvDelay;
    U.septumWall.value = p.septumWall;
    U.lvWall.value = p.lvWall;
    U.rvWall.value = p.rvWall;
    U.transmuralVelocity.value = p.transmuralVelocity;
    U.lvSeptalSlope.value = p.lvSeptalSlope;
    U.dSeptumCap.value = p.dSeptumCap;
    U.tMax.value = this.activationSpan(r);
    // with the left bundle blocked, it is reached late through LV muscle: colour it as LV
    const lb = this.viewer.model.meshes.get('heart.conduction.left-bundle');
    if (lb) (lb.userData.lw as { region: number }).region = p.leftBundleBlocked ? 3 : 5;
  }

  /** Latest ventricular activation time of the rhythm (ms from beat start), for the colour scale. */
  activationSpan(r: CycleResult) {
    const p = activationParams(r.rhythm, r.metrics.hr);
    const q = p.atrialFibrillation ? AF_QRS_OFFSET : p.qrsOnset;
    return q + (p.leftBundleBlocked ? 150 : 95);
  }

  dispose() {
    this.off();
    this.blood?.dispose();
    this.blood = null;
    this.listeners.clear();
    U.motionOn.value = 0;
    U.elecOn.value = 0;
    U.corOn.value = 0;
  }
}
