/**
 * Lumped-parameter closed-loop model of the circulation.
 *
 * Four time-varying-elastance chambers (LA, LV, RA, RV), four pressure-driven
 * valves (diode + linear resistance + Bernoulli orifice term), three-element
 * Windkessel systemic and pulmonary arteries, compliant systemic and pulmonary
 * veins, and a coronary branch whose flow is throttled in systole by
 * intramyocardial pressure. Chamber activation is timed by the electrical
 * model (`electrical.ts`) so the ECG and the mechanics agree.
 *
 * Units: volume mL, pressure mmHg, flow mL/s, time ms (integration in s).
 */
import type { CirculationControls, RhythmId } from '~/config/lamina.config';
import { beatSchedule, synthesizeEcg, ventricularActivationOffsets, type BeatSchedule } from './electrical.ts';

/* -------------------------------------------------------------------------- */
/* Public types                                                                */
/* -------------------------------------------------------------------------- */

export type CycleEventName = 'P' | 'QRS' | 'T' | 'MC' | 'AO' | 'AC' | 'MO' | 'TC' | 'PO' | 'PC' | 'TO';

export interface CycleEvent {
  /** P/QRS = wave onset, T = T-wave peak; valve events: M/A/T/P = mitral/aortic/tricuspid/pulmonary, C/O = closure/opening. */
  name: CycleEventName;
  /** ms from the record start. */
  tMs: number;
  /** Index of the beat the event belongs to (mechanical events belong to the beat whose QRS precedes them). */
  beat: number;
}

export interface CycleMetrics {
  /** Mean ventricular rate, bpm. */
  hr: number;
  /** LV end-diastolic and end-systolic volume, mL. */
  edv: number;
  esv: number;
  /** Total LV stroke volume EDV − ESV (includes any regurgitant volume), mL. */
  sv: number;
  /** Ejection fraction, percent (0–100). */
  ef: number;
  /** Forward cardiac output through the aortic valve, L/min. */
  co: number;
  /** Aortic root pressure, mmHg. */
  aoSys: number;
  aoDia: number;
  aoMean: number;
  lvSysPeak: number;
  /** LV pressure at mitral closure, mmHg. */
  lvEdp: number;
  laMin: number;
  laMax: number;
  laMean: number;
  /** Peak LA pressure from mitral closure to just after mitral opening (the v wave), mmHg. */
  laVWave: number;
  raMean: number;
  paSys: number;
  paDia: number;
  /** Peak instantaneous LV − aortic pressure difference during ejection, mmHg. */
  peakAorticGradient: number;
  /** Mitral regurgitant volume / total LV stroke volume (0–1). */
  regurgitantFraction: number;
  /** Mitral closure to aortic opening, excluding any time blood leaks back through the mitral valve, ms. */
  isovolumicContractionMs: number;
  /** Aortic closure to mitral opening, excluding any time blood leaks back through the mitral valve, ms. */
  isovolumicRelaxationMs: number;
}

export interface CycleResult {
  /** Sample spacing, ms (1). */
  dtMs: number;
  /** Whole record, ms. The record is periodic: its end joins its start. */
  durationMs: number;
  /** Beat starts: P-wave onset, or QRS onset − 160 ms in AF. The record starts at the first. */
  beatStartsMs: number[];
  rhythm: RhythmId;
  controls: CirculationControls;
  /** ms */
  t: Float32Array;
  /** mmHg */
  pLV: Float32Array;
  pLA: Float32Array;
  pAo: Float32Array;
  pRV: Float32Array;
  pRA: Float32Array;
  pPA: Float32Array;
  /** mL */
  vLV: Float32Array;
  vLA: Float32Array;
  vRV: Float32Array;
  vRA: Float32Array;
  /** Valve flows, mL/s: + forward, − regurgitant. */
  qMV: Float32Array;
  qAV: Float32Array;
  qTV: Float32Array;
  qPV: Float32Array;
  /** Systemic (through the arterioles), pulmonary and coronary flow, mL/s. */
  qSys: Float32Array;
  qPulm: Float32Array;
  qCor: Float32Array;
  /** 0..1 activation (elastance drive), for wall motion. */
  actLV: Float32Array;
  actLA: Float32Array;
  actRV: Float32Array;
  actRA: Float32Array;
  /** Lead II, mV. */
  ecg: Float32Array;
  /** Total blood volume in every compartment, mL (constant: a conservation check). */
  vTotal: Float32Array;
  events: CycleEvent[];
  metrics: CycleMetrics;
  /** Beats simulated before recording, and whether the beat-to-beat change fell below 0.1 mL. */
  solver: { beats: number; converged: boolean };
}

export type ChannelName =
  | 'pLV' | 'pLA' | 'pAo' | 'pRV' | 'pRA' | 'pPA'
  | 'vLV' | 'vLA' | 'vRV' | 'vRA'
  | 'qMV' | 'qAV' | 'qTV' | 'qPV'
  | 'qSys' | 'qPulm' | 'qCor'
  | 'actLV' | 'actLA' | 'actRV' | 'actRA'
  | 'ecg' | 'vTotal';

export const CHANNELS: readonly ChannelName[] = [
  'pLV', 'pLA', 'pAo', 'pRV', 'pRA', 'pPA',
  'vLV', 'vLA', 'vRV', 'vRA',
  'qMV', 'qAV', 'qTV', 'qPV',
  'qSys', 'qPulm', 'qCor',
  'actLV', 'actLA', 'actRV', 'actRA',
  'ecg', 'vTotal'
];

export type CycleSample = { t: number } & Record<ChannelName, number>;

/* -------------------------------------------------------------------------- */
/* Model constants (healthy adult at rest)                                     */
/* -------------------------------------------------------------------------- */

export const circulationConstants = {
  /** Ventricles: P = e·Ees·(V − V0) + (1 − e)·A·(exp(B·(V − V0)) − 1) */
  lv: { ees: 2.5, v0: 5, edA: 0.3, edB: 0.031 },
  rv: { ees: 0.55, v0: 5, edA: 0.2, edB: 0.022 },
  /** Atria: P = (Emin + e·(Emax − Emin))·(V − V0) */
  la: { emin: 0.18, emax: 0.4, v0: 10 },
  ra: { emin: 0.1, emax: 0.25, v0: 10 },
  /** Systemic arteries: compliance mL/mmHg, unstressed volume mL, characteristic impedance and SVR mmHg·s/mL. */
  sa: { c: 1.8, v0: 600, zc: 0.06, r: 1.1 },
  /** Systemic veins and venous return resistance. */
  sv: { c: 60, v0: 2500, r: 0.04 },
  pa: { c: 3.5, v0: 100, zc: 0.012, r: 0.08 },
  pv: { c: 12, v0: 200, r: 0.01 },
  /** Coronary branch (aorta → right atrium); intramyocardial pressure = kIm · LV pressure. */
  cor: { r: 15, kIm: 0.8 },
  /** Effective orifice areas, cm². Orifice term ΔP = 4·v² (v in m/s). */
  valves: { mitral: 5, tricuspid: 6, aortic: 4, pulmonary: 4, aorticCritical: 0.3, rLin: 0.003, mrEroaMax: 0.6 },
  /**
   * Contraction timing, ms at 72 bpm.
   * - Ventricles start contracting `ventricularEmd` after QRS onset (electromechanical
   *   delay), shifted by how much later each wall is activated than in NSR (LBBB: LV
   *   ≈ 50 ms late); the RV lags the LV by `rvLag` in normal conduction.
   * - Atria start `raOnset`/`laOnset` after P onset: local activation (RA ≈ 20 ms,
   *   LA ≈ 50 ms, from the activation map) plus ≈ 30 ms electromechanical delay.
   * - Rise (tc) and relaxation (tr) times scale with the preceding RR interval
   *   as (RR/833)^rateExp, so diastole shortens more than systole as the rate rises.
   */
  timing: {
    ventricularEmd: 25,
    rvLag: 6,
    tcV: 320,
    trV: 120,
    raOnset: 50,
    laOnset: 80,
    tcA: 80,
    trA: 100,
    rateExpV: 0.65,
    rateExpA: 0.5
  },
  /** Initial (healthy steady-state) volumes, mL. */
  init: { la: 49, lv: 107, sa: 762, sv: 2842, ra: 25, rv: 92, pa: 144, pv: 294 },
  /** Integration step (ms), convergence tolerance (largest change of any compartment volume between cycles, mL) and caps. */
  solver: { dtMs: 0.5, tolMl: 0.1, maxBeats: 300, maxSimulatedMs: 240000 }
} as const;

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

function sanitize(c: CirculationControls): CirculationControls {
  const num = (v: number, d: number) => (Number.isFinite(v) ? v : d);
  return {
    heartRate: clamp(num(c.heartRate, 72), 30, 200),
    preload: clamp(num(c.preload, 1), 0.3, 2),
    afterload: clamp(num(c.afterload, 1), 0.3, 3),
    contractility: clamp(num(c.contractility, 1), 0.1, 2.5),
    aorticStenosis: clamp(num(c.aorticStenosis, 0), 0, 1),
    mitralRegurgitation: clamp(num(c.mitralRegurgitation, 0), 0, 1)
  };
}

/** Orifice coefficient K (mmHg per (mL/s)²) for an effective area in cm²: ΔP = 4·(Q/(100·A))². */
const orificeK = (areaCm2: number) => 4e-4 / (areaCm2 * areaCm2);

/** Flow (mL/s) through a valve for ΔP = R·Q + K·Q² (0 when ΔP ≤ 0). */
function valveFlow(dp: number, r: number, k: number): number {
  return dp > 0 ? (2 * dp) / (r + Math.sqrt(r * r + 4 * k * dp)) : 0;
}

/** Elastance drive: sine rise to 1 over tc, cosine fall over tr. */
function driveShape(x: number, tc: number, tr: number): number {
  if (x <= 0) return 0;
  if (x < tc) return Math.sin((0.5 * Math.PI * x) / tc);
  if (x < tc + tr) return 0.5 + 0.5 * Math.cos((Math.PI * (x - tc)) / tr);
  return 0;
}

/** Add one contraction to a periodic drive array sampled every `step` ms (max of overlapping beats). */
function addContraction(arr: Float64Array, step: number, onset: number, tc: number, tr: number) {
  const n = arr.length;
  const i0 = Math.floor(onset / step);
  const i1 = Math.ceil((onset + tc + tr) / step);
  for (let i = i0; i <= i1; i++) {
    const v = driveShape(i * step - onset, tc, tr);
    if (v <= 0) continue;
    const j = ((i % n) + n) % n;
    if (v > arr[j]) arr[j] = v;
  }
}

interface Drives {
  la: Float64Array;
  lv: Float64Array;
  ra: Float64Array;
  rv: Float64Array;
  /** Mechanical onset of each beat's LV and RV contraction, ms from the record start. */
  lvOnset: number[];
  rvOnset: number[];
}

function buildDrives(schedule: BeatSchedule, step: number): Drives {
  const T = circulationConstants.timing;
  const n = Math.round(schedule.durationMs / step);
  const d: Drives = { la: new Float64Array(n), lv: new Float64Array(n), ra: new Float64Array(n), rv: new Float64Array(n), lvOnset: [], rvOnset: [] };
  const rhythm = schedule.rhythm;
  // Ventricular contraction follows the mean local activation time of each wall.
  const ref = ventricularActivationOffsets('nsr');
  const cur = ventricularActivationOffsets(rhythm);
  const lvShift = cur.lv - ref.lv;
  const rvShift = cur.rv - ref.rv;
  for (let b = 0; b < schedule.beatStartsMs.length; b++) {
    const start = schedule.beatStartsMs[b];
    const tm = schedule.timings[b];
    const rr = schedule.prevRrMs[b];
    const fv = Math.pow(rr / 833, T.rateExpV);
    const trV = T.trV * fv;
    const fa = Math.pow(rr / 833, T.rateExpA);
    const q = start + tm.qrsOnset + T.ventricularEmd;
    d.lvOnset.push(q + lvShift);
    d.rvOnset.push(q + T.rvLag + rvShift);
    addContraction(d.lv, step, q + lvShift, T.tcV * fv, trV);
    addContraction(d.rv, step, q + T.rvLag + rvShift, T.tcV * fv, trV);
    if (rhythm !== 'af') {
      addContraction(d.ra, step, start + tm.pOnset + T.raOnset, T.tcA * fa, T.trA * fa);
      addContraction(d.la, step, start + tm.pOnset + T.laOnset, T.tcA * fa, T.trA * fa);
    }
  }
  return d;
}

/* State vector: volumes of LA, LV, systemic arteries, systemic veins, RA, RV, pulmonary arteries, pulmonary veins. */
const S_LA = 0, S_LV = 1, S_SA = 2, S_SV = 3, S_RA = 4, S_RV = 5, S_PA = 6, S_PV = 7;
const NS = 8;
/* Observation vector layout. */
const O_PLA = 0, O_PLV = 1, O_PAO = 2, O_PRA = 3, O_PRV = 4, O_PPA = 5,
  O_QMV = 6, O_QAV = 7, O_QTV = 8, O_QPV = 9, O_QSYS = 10, O_QPULM = 11, O_QCOR = 12;
const NO = 13;

type Evaluate = (y: Float64Array, eLA: number, eLV: number, eRA: number, eRV: number, dy: Float64Array, obs: Float64Array | null) => void;

function makeModel(ctl: CirculationControls): Evaluate {
  const K = circulationConstants;
  const lvEes = K.lv.ees * ctl.contractility;
  const rvEes = K.rv.ees * ctl.contractility;
  const lvV0 = K.lv.v0, lvA = K.lv.edA, lvB = K.lv.edB;
  const rvV0 = K.rv.v0, rvA = K.rv.edA, rvB = K.rv.edB;
  const laEmin = K.la.emin, laDE = K.la.emax - K.la.emin, laV0 = K.la.v0;
  const raEmin = K.ra.emin, raDE = K.ra.emax - K.ra.emin, raV0 = K.ra.v0;
  const saC = K.sa.c, saV0 = K.sa.v0, zcAo = K.sa.zc, rSys = K.sa.r * ctl.afterload;
  const svC = K.sv.c, svV0 = K.sv.v0, rVen = K.sv.r;
  const paC = K.pa.c, paV0 = K.pa.v0, zcPa = K.pa.zc, rPulm = K.pa.r;
  const pvC = K.pv.c, pvV0 = K.pv.v0, rPvn = K.pv.r;
  const rCor = K.cor.r, kIm = K.cor.kIm;
  const rLin = K.valves.rLin;
  const s = ctl.aorticStenosis;
  // Effective orifice area falls steeply as stenosis advances: 4 cm² → ~1.8 (s 0.5) → ~0.7 (s 0.8) → 0.3 cm² (s 1).
  const aorticArea = K.valves.aortic * Math.pow(1 - s, 1.3) + K.valves.aorticCritical * s;
  const kAV = orificeK(aorticArea);
  const kMV = orificeK(K.valves.mitral);
  const kTV = orificeK(K.valves.tricuspid);
  const kPV = orificeK(K.valves.pulmonary);
  const eroa = K.valves.mrEroaMax * ctl.mitralRegurgitation;
  const kMR = eroa > 1e-4 ? orificeK(eroa) : 0;
  const rAV = rLin + zcAo;
  const rPV = rLin + zcPa;

  return (y, eLA, eLV, eRA, eRV, dy, obs) => {
    const vLV = y[S_LV], vRV = y[S_RV];
    const pLA = (laEmin + eLA * laDE) * (y[S_LA] - laV0);
    const pLV = eLV * lvEes * (vLV - lvV0) + (1 - eLV) * lvA * (Math.exp(lvB * (vLV - lvV0)) - 1);
    const pSA = (y[S_SA] - saV0) / saC;
    const pSV = (y[S_SV] - svV0) / svC;
    const pRA = (raEmin + eRA * raDE) * (y[S_RA] - raV0);
    const pRV = eRV * rvEes * (vRV - rvV0) + (1 - eRV) * rvA * (Math.exp(rvB * (vRV - rvV0)) - 1);
    const pPA = (y[S_PA] - paV0) / paC;
    const pPV = (y[S_PV] - pvV0) / pvC;

    let qMV = valveFlow(pLA - pLV, rLin, kMV);
    if (kMR > 0 && pLV > pLA) qMV = -valveFlow(pLV - pLA, rLin, kMR);
    const qAV = valveFlow(pLV - pSA, rAV, kAV);
    const qTV = valveFlow(pRA - pRV, rLin, kTV);
    const qPV = valveFlow(pRV - pPA, rPV, kPV);
    const qSys = (pSA - pSV) / rSys;
    const back = kIm * pLV > pRA ? kIm * pLV : pRA;
    const qCor = pSA > back ? (pSA - back) / rCor : 0;
    const qVen = (pSV - pRA) / rVen;
    const qPulm = (pPA - pPV) / rPulm;
    const qPvn = (pPV - pLA) / rPvn;

    dy[S_LA] = qPvn - qMV;
    dy[S_LV] = qMV - qAV;
    dy[S_SA] = qAV - qSys - qCor;
    dy[S_SV] = qSys - qVen;
    dy[S_RA] = qVen + qCor - qTV;
    dy[S_RV] = qTV - qPV;
    dy[S_PA] = qPV - qPulm;
    dy[S_PV] = qPulm - qPvn;

    if (obs) {
      obs[O_PLA] = pLA;
      obs[O_PLV] = pLV;
      obs[O_PAO] = pSA + zcAo * qAV;
      obs[O_PRA] = pRA;
      obs[O_PRV] = pRV;
      obs[O_PPA] = pPA + zcPa * qPV;
      obs[O_QMV] = qMV;
      obs[O_QAV] = qAV;
      obs[O_QTV] = qTV;
      obs[O_QPV] = qPV;
      obs[O_QSYS] = qSys;
      obs[O_QPULM] = qPulm;
      obs[O_QCOR] = qCor;
    }
  };
}

/* -------------------------------------------------------------------------- */
/* Simulation                                                                  */
/* -------------------------------------------------------------------------- */

interface Recorded {
  t: Float32Array;
  pLV: Float32Array; pLA: Float32Array; pAo: Float32Array; pRV: Float32Array; pRA: Float32Array; pPA: Float32Array;
  vLV: Float32Array; vLA: Float32Array; vRV: Float32Array; vRA: Float32Array;
  qMV: Float32Array; qAV: Float32Array; qTV: Float32Array; qPV: Float32Array;
  qSys: Float32Array; qPulm: Float32Array; qCor: Float32Array;
  actLV: Float32Array; actLA: Float32Array; actRV: Float32Array; actRA: Float32Array;
  vTotal: Float32Array;
}

/**
 * Run the model to a periodic steady state and record the last cycle (one
 * beat, or a run of irregular beats in atrial fibrillation) at 1 ms.
 */
export function simulate(controls: CirculationControls, options: { rhythm?: RhythmId; seed?: number } = {}): CycleResult {
  const rhythm: RhythmId = options.rhythm ?? 'nsr';
  const seed = options.seed ?? 1;
  const ctl = sanitize(controls);
  const K = circulationConstants;
  const schedule = beatSchedule(rhythm, ctl.heartRate, seed);
  const N = schedule.durationMs; // samples at 1 ms
  const dtMs = K.solver.dtMs;
  const sub = Math.round(1 / dtMs); // integration steps per sample
  const steps = N * sub;
  // Drives sampled at half the integration step (RK4 midpoints).
  const drives = buildDrives(schedule, dtMs / 2);
  const G = drives.lv.length;
  const evaluate = makeModel(ctl);

  // Initial state: unstressed volume + preload × nominal stressed volume.
  const init = K.init;
  const v0 = [K.la.v0, K.lv.v0, K.sa.v0, K.sv.v0, K.ra.v0, K.rv.v0, K.pa.v0, K.pv.v0];
  const vi = [init.la, init.lv, init.sa, init.sv, init.ra, init.rv, init.pa, init.pv];
  const y = new Float64Array(NS);
  for (let i = 0; i < NS; i++) y[i] = v0[i] + ctl.preload * (vi[i] - v0[i]);

  const k1 = new Float64Array(NS), k2 = new Float64Array(NS), k3 = new Float64Array(NS), k4 = new Float64Array(NS);
  const tmp = new Float64Array(NS);
  const obs = new Float64Array(NO);
  const scratch = new Float64Array(NS);
  const h = dtMs / 1000; // s
  const { la: dLA, lv: dLV, ra: dRA, rv: dRV } = drives;

  const stepRK4 = (s: number) => {
    const g0 = (2 * s) % G;
    const g1 = g0 + 1;
    const g2 = (g0 + 2) % G;
    evaluate(y, dLA[g0], dLV[g0], dRA[g0], dRV[g0], k1, null);
    for (let i = 0; i < NS; i++) tmp[i] = y[i] + 0.5 * h * k1[i];
    evaluate(tmp, dLA[g1], dLV[g1], dRA[g1], dRV[g1], k2, null);
    for (let i = 0; i < NS; i++) tmp[i] = y[i] + 0.5 * h * k2[i];
    evaluate(tmp, dLA[g1], dLV[g1], dRA[g1], dRV[g1], k3, null);
    for (let i = 0; i < NS; i++) tmp[i] = y[i] + h * k3[i];
    evaluate(tmp, dLA[g2], dLV[g2], dRA[g2], dRV[g2], k4, null);
    for (let i = 0; i < NS; i++) y[i] += (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
  };

  // Run whole periods until the state at the period start stops changing.
  const beatsPerPeriod = schedule.beatStartsMs.length;
  const maxPeriods = Math.max(4, Math.min(Math.ceil(K.solver.maxBeats / beatsPerPeriod), Math.ceil(K.solver.maxSimulatedMs / N)));
  let periods = 0;
  const prev = new Float64Array(NS);
  let converged = false;
  for (let period = 0; period < maxPeriods && !converged; period++) {
    periods++;
    prev.set(y);
    for (let s = 0; s < steps; s++) stepRK4(s);
    let diff = 0;
    for (let i = 0; i < NS; i++) diff = Math.max(diff, Math.abs(y[i] - prev[i]));
    converged = period >= 2 && diff < K.solver.tolMl;
  }

  // Record the final period.
  const f32 = () => new Float32Array(N);
  const rec: Recorded = {
    t: f32(), pLV: f32(), pLA: f32(), pAo: f32(), pRV: f32(), pRA: f32(), pPA: f32(),
    vLV: f32(), vLA: f32(), vRV: f32(), vRA: f32(),
    qMV: f32(), qAV: f32(), qTV: f32(), qPV: f32(), qSys: f32(), qPulm: f32(), qCor: f32(),
    actLV: f32(), actLA: f32(), actRV: f32(), actRA: f32(), vTotal: f32()
  };
  for (let s = 0; s < steps; s++) {
    if (s % sub === 0) {
      const i = s / sub;
      const g = (2 * s) % G;
      evaluate(y, dLA[g], dLV[g], dRA[g], dRV[g], scratch, obs);
      rec.t[i] = i;
      rec.pLA[i] = obs[O_PLA];
      rec.pLV[i] = obs[O_PLV];
      rec.pAo[i] = obs[O_PAO];
      rec.pRA[i] = obs[O_PRA];
      rec.pRV[i] = obs[O_PRV];
      rec.pPA[i] = obs[O_PPA];
      rec.qMV[i] = obs[O_QMV];
      rec.qAV[i] = obs[O_QAV];
      rec.qTV[i] = obs[O_QTV];
      rec.qPV[i] = obs[O_QPV];
      rec.qSys[i] = obs[O_QSYS];
      rec.qPulm[i] = obs[O_QPULM];
      rec.qCor[i] = obs[O_QCOR];
      rec.vLA[i] = y[S_LA];
      rec.vLV[i] = y[S_LV];
      rec.vRA[i] = y[S_RA];
      rec.vRV[i] = y[S_RV];
      rec.actLA[i] = dLA[g];
      rec.actLV[i] = dLV[g];
      rec.actRA[i] = dRA[g];
      rec.actRV[i] = dRV[g];
      let total = 0;
      for (let k = 0; k < NS; k++) total += y[k];
      rec.vTotal[i] = total;
    }
    stepRK4(s);
  }

  const ecg = synthesizeEcg(schedule, 1, seed);
  const vt = valveTimes(rec, schedule, drives);
  const events = detectEvents(rec, schedule, vt);
  const metrics = computeMetrics(rec, schedule, vt);
  return {
    dtMs: 1,
    durationMs: N,
    beatStartsMs: schedule.beatStartsMs.slice(),
    rhythm,
    controls: ctl,
    ...rec,
    ecg,
    events,
    metrics,
    solver: { beats: periods * beatsPerPeriod, converged }
  };
}

/* -------------------------------------------------------------------------- */
/* Events and metrics                                                          */
/* -------------------------------------------------------------------------- */

const wrap = (t: number, n: number) => ((t % n) + n) % n;

/** First index after `from` (circular, within one period) where the flow crosses into (open) or out of (close) forward flow. */
function findCrossing(q: Float32Array, from: number, kind: 'open' | 'close', dir: 1 | -1): number {
  const n = q.length;
  for (let k = 1; k <= n; k++) {
    const i = wrap(Math.round(from) + dir * k, n);
    const a = q[wrap(i - 1, n)];
    const b = q[i];
    if (kind === 'open' ? a <= 0 && b > 0 : a > 0 && b <= 0) {
      // Linear interpolation of the zero crossing between samples i−1 and i.
      const frac = kind === 'close' ? a / (a - b) : b !== a ? -a / (b - a) : 0;
      return i - 1 + clamp(frac, 0, 1);
    }
  }
  return NaN;
}

/** Circular forward distance from a to b. */
const ahead = (a: number, b: number, n: number) => wrap(b - a, n);

interface BeatValveTimes {
  qrs: number;
  mc: number; ao: number; ac: number; mo: number;
  tc: number; po: number; pc: number; to: number;
}

/**
 * First time at or after `onset` (and before `limit`) when ventricular pressure
 * reaches atrial pressure: the atrioventricular valve is shut by the
 * contracting ventricle here, even if forward flow had already stopped at the
 * end of atrial systole (a diode valve "floats" shut earlier).
 */
function closureAfter(pV: Float32Array, pA: Float32Array, onset: number, limit: number): number {
  const n = pV.length;
  const len = ahead(onset, limit, n);
  const i0 = Math.ceil(onset);
  for (let k = 0; k <= len; k++) {
    const i = wrap(i0 + k, n);
    if (pV[i] >= pA[i]) {
      const j = wrap(i - 1, n);
      const a = pV[j] - pA[j];
      const b = pV[i] - pA[i];
      return k === 0 || a >= 0 ? i0 + k : i - 1 + clamp(-a / (b - a), 0, 1);
    }
  }
  return limit;
}

/** Valve closure: the later of the end of forward flow and the pressure crossover after contraction onset. */
function avClosure(q: Float32Array, pV: Float32Array, pA: Float32Array, onset: number, semilunarOpen: number): number {
  const n = q.length;
  const flowEnd = findCrossing(q, semilunarOpen, 'close', -1);
  const crossover = closureAfter(pV, pA, wrap(onset, n), semilunarOpen);
  if (!Number.isFinite(flowEnd)) return crossover;
  // Both lie before the semilunar valve opening; take the one closer to it.
  return ahead(flowEnd, semilunarOpen, n) < ahead(crossover, semilunarOpen, n) ? flowEnd : crossover;
}

function valveTimes(rec: Recorded, schedule: BeatSchedule, drives: Drives): BeatValveTimes[] {
  const n = rec.t.length;
  return schedule.beatStartsMs.map((start, b) => {
    const qrs = wrap(start + schedule.timings[b].qrsOnset, n);
    const ao = findCrossing(rec.qAV, qrs, 'open', 1);
    const mc = avClosure(rec.qMV, rec.pLV, rec.pLA, drives.lvOnset[b], ao);
    const ac = findCrossing(rec.qAV, ao, 'close', 1);
    const mo = findCrossing(rec.qMV, ac, 'open', 1);
    const po = findCrossing(rec.qPV, qrs, 'open', 1);
    const tc = avClosure(rec.qTV, rec.pRV, rec.pRA, drives.rvOnset[b], po);
    const pc = findCrossing(rec.qPV, po, 'close', 1);
    const to = findCrossing(rec.qTV, pc, 'open', 1);
    return { qrs, mc, ao, ac, mo, tc, po, pc, to };
  });
}

function detectEvents(rec: Recorded, schedule: BeatSchedule, vt: BeatValveTimes[]): CycleEvent[] {
  const n = rec.t.length;
  const events: CycleEvent[] = [];
  schedule.beatStartsMs.forEach((start, b) => {
    const tm = schedule.timings[b];
    if (schedule.rhythm !== 'af') events.push({ name: 'P', tMs: wrap(start + tm.pOnset, n), beat: b });
    events.push({ name: 'QRS', tMs: wrap(start + tm.qrsOnset, n), beat: b });
    events.push({ name: 'T', tMs: wrap(start + tm.tPeak, n), beat: b });
    const v = vt[b];
    const mech: [CycleEventName, number][] = [
      ['MC', v.mc], ['TC', v.tc], ['PO', v.po], ['AO', v.ao], ['AC', v.ac], ['PC', v.pc], ['TO', v.to], ['MO', v.mo]
    ];
    for (const [name, t] of mech) if (Number.isFinite(t)) events.push({ name, tMs: wrap(t, n), beat: b });
  });
  events.sort((a, b) => a.tMs - b.tMs);
  return events;
}

/** Sample a channel at fractional index with wrap-around. */
function at(arr: Float32Array, t: number): number {
  const n = arr.length;
  const tt = wrap(t, n);
  const i0 = Math.floor(tt);
  const f = tt - i0;
  return arr[i0] * (1 - f) + arr[(i0 + 1) % n] * f;
}

function computeMetrics(rec: Recorded, schedule: BeatSchedule, vt: BeatValveTimes[]): CycleMetrics {
  const n = rec.t.length;
  const beats = schedule.beatStartsMs.length;
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(a.length, 1);
  const edv: number[] = [], esv: number[] = [], lvPeak: number[] = [], aoSys: number[] = [], aoDia: number[] = [];
  const paSys: number[] = [], paDia: number[] = [], lvEdp: number[] = [], vWave: number[] = [], grad: number[] = [];
  const ivc: number[] = [], ivr: number[] = [];
  for (let b = 0; b < beats; b++) {
    const s = schedule.beatStartsMs[b];
    const e = s + schedule.rrMs[b];
    let vMax = -Infinity, vMin = Infinity, pMax = -Infinity, aMax = -Infinity, aMin = Infinity, ppMax = -Infinity, ppMin = Infinity, g = 0;
    for (let i = s; i < e; i++) {
      const j = i % n;
      vMax = Math.max(vMax, rec.vLV[j]);
      vMin = Math.min(vMin, rec.vLV[j]);
      pMax = Math.max(pMax, rec.pLV[j]);
      aMax = Math.max(aMax, rec.pAo[j]);
      aMin = Math.min(aMin, rec.pAo[j]);
      ppMax = Math.max(ppMax, rec.pPA[j]);
      ppMin = Math.min(ppMin, rec.pPA[j]);
      if (rec.qAV[j] > 0) g = Math.max(g, rec.pLV[j] - rec.pAo[j]);
    }
    edv.push(vMax); esv.push(vMin); lvPeak.push(pMax); aoSys.push(aMax); aoDia.push(aMin);
    paSys.push(ppMax); paDia.push(ppMin); grad.push(g);
    const v = vt[b];
    if (Number.isFinite(v.mc)) lvEdp.push(at(rec.pLV, v.mc));
    // v wave: LA peak from mitral closure until shortly after mitral opening
    if (Number.isFinite(v.mc) && Number.isFinite(v.mo)) {
      const len = ahead(v.mc, v.mo, n) + 15;
      let m = -Infinity;
      for (let k = 0; k <= len; k++) m = Math.max(m, rec.pLA[wrap(Math.round(v.mc) + k, n)]);
      vWave.push(m);
    }
    // Isovolumic periods: valve-closed intervals minus any time blood leaks back through the mitral valve.
    const leakFree = (from: number, to: number) => {
      const len = ahead(from, to, n);
      let leak = 0;
      for (let k = 1; k <= Math.floor(len); k++) if (Math.abs(rec.qMV[wrap(Math.floor(from) + k, n)]) > 2) leak += 1;
      return Math.max(0, len - leak);
    };
    if (Number.isFinite(v.mc) && Number.isFinite(v.ao)) ivc.push(leakFree(v.mc, v.ao));
    if (Number.isFinite(v.ac) && Number.isFinite(v.mo)) ivr.push(leakFree(v.ac, v.mo));
  }
  let fwd = 0, regurg = 0, ao = 0, laSum = 0, raSum = 0, laMin = Infinity, laMax = -Infinity;
  for (let i = 0; i < n; i++) {
    fwd += Math.max(rec.qAV[i], 0);
    regurg += Math.max(-rec.qMV[i], 0);
    ao += rec.pAo[i];
    laSum += rec.pLA[i];
    raSum += rec.pRA[i];
    laMin = Math.min(laMin, rec.pLA[i]);
    laMax = Math.max(laMax, rec.pLA[i]);
  }
  fwd /= 1000; // mL over the record (1 ms samples, flow in mL/s)
  regurg /= 1000;
  const sv = mean(edv.map((v, i) => v - esv[i]));
  const meanEdv = mean(edv);
  return {
    hr: (60000 * beats) / n,
    edv: meanEdv,
    esv: mean(esv),
    sv,
    ef: (100 * sv) / meanEdv,
    co: (fwd / n) * 60, // mL/ms·60000/1000 → L/min
    aoSys: mean(aoSys),
    aoDia: mean(aoDia),
    aoMean: ao / n,
    lvSysPeak: mean(lvPeak),
    lvEdp: mean(lvEdp),
    laMin,
    laMax,
    laMean: laSum / n,
    laVWave: mean(vWave),
    raMean: raSum / n,
    paSys: mean(paSys),
    paDia: mean(paDia),
    peakAorticGradient: mean(grad),
    regurgitantFraction: fwd + regurg > 0 ? regurg / (fwd + regurg) : 0,
    isovolumicContractionMs: mean(ivc),
    isovolumicRelaxationMs: mean(ivr)
  };
}

/* -------------------------------------------------------------------------- */
/* Sampling                                                                    */
/* -------------------------------------------------------------------------- */

/** Every channel linearly interpolated at `tMs`, wrapping around the record. */
export function sampleAt(result: CycleResult, tMs: number): CycleSample {
  const n = result.t.length;
  const tt = wrap(Number.isFinite(tMs) ? tMs / result.dtMs : 0, n);
  const i0 = Math.floor(tt) % n;
  const i1 = (i0 + 1) % n;
  const f = tt - Math.floor(tt);
  const out = { t: tt * result.dtMs } as CycleSample;
  for (const c of CHANNELS) {
    const a = result[c];
    out[c] = a[i0] * (1 - f) + a[i1] * f;
  }
  return out;
}
