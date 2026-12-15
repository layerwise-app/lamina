/**
 * Hodgkin–Huxley compartmental cable model of a myelinated α-motor neuron.
 *
 * The cell is one unbranched cable of 171 compartments, proximal → distal:
 *
 *   3 dendrites (passive, 200 µm each, 3 → 6 µm) → soma (40 µm, somatic shunt)
 *   → hillock (10 µm) + initial segment (2 × 15 µm, 3.5 µm; kind 'hillock')
 *   → 11 internodes (1.5 mm, axon 10 µm, each split into 14 compartments)
 *     separated by 10 nodes of Ranvier (1 µm long, 4 µm constriction).
 *
 * `xUm` is the compartment centre along the cell, soma = 0 (dendrites < 0).
 *
 * Units used internally: mV, ms, nF, µS, nA (µS·mV = nA, nF·mV/ms = nA);
 * specific values in µF/cm², mS/cm², µA/cm², Ω·cm (Ri 70 axon, 100 soma and
 * dendrites).
 *
 * Membrane (densities in mS/cm², Cm 1 µF/cm² except nodes 2 µF/cm²)
 *                    gNa    gK    gL
 *   dendrites          0     0   0.1
 *   soma             300    50   2      (low-resistance somatic shunt)
 *   hillock          500   150   0.5
 *   initial segment 1500   450   1      (highest density → spike starts here)
 *   node            3000   300  30
 *   bare axon        120    36   0.3    (internodes when myelin is 'off')
 *   Currents follow Hodgkin & Huxley (1952): I_Na = gNa m³h (V − E_Na),
 *   I_K = gK n⁴ (V − E_K), I_L = gL (V − E_L), with the HH rate functions
 *   shifted so that rest is −70 mV, E_Na = +50 mV and E_K = −90 mV. Each
 *   compartment's E_L is set so that the undrugged cell rests at exactly
 *   −70 mV. The Na blocker multiplies every gNa by (1 − naBlock).
 *
 * Temperature
 *   All gating rates are multiplied by φ(T) = PHI_REF · Q10^((T − 37) / 10)
 *   with Q10 = 3, reference temperature 37 °C and PHI_REF = 3 (at 37 °C the
 *   channels gate 3× faster than HH's squid axon at 6.3 °C). Only gating is
 *   temperature dependent, so warming shortens the spike and the Na charge it
 *   delivers: this is what makes a thinly myelinated axon fail when heated
 *   (Uhthoff's phenomenon) — it is not imposed separately.
 *
 * Myelin (single-cable sheath model)
 *   A myelinated internode is the axon in series with 2·N_L lamellar membranes
 *   (N_L lamellae); per unit axon area c = c_lam / (2 N_L), g = g_lam / (2 N_L)
 *   with c_lam = 1 µF/cm² and g_lam = 1 mS/cm² per membrane. The axolemma under
 *   the sheath carries no voltage-gated channels.
 *   - normal:  N_L = 156 (2.5 µm sheath, 16 nm period: fibre 15 µm, g-ratio 0.67)
 *   - thinned: N_L = 18 (multiple-sclerosis-like thin sheath): 8.7× the
 *              internodal capacitance and leak, so each node must charge far
 *              more membrane. Conduction slows ~6× with small nodal spikes and
 *              fails at ≥ 40 °C or with ≥ 20 % Na block (normal myelin keeps
 *              conducting with 70 % block).
 *   - off:     internodes become bare axon (continuous conduction).
 *
 * Numerics
 *   Fixed dt = NEURON_DT_MS = 5 µs. Each step advances the gates by exponential
 *   Euler (x∞ and rate sums tabulated at 0.1 mV, linearly interpolated) and then
 *   the voltages by backward Euler with the ionic conductances linearised over
 *   the step (tridiagonal Thomas solve). Backward Euler is L-stable, so the
 *   model cannot blow up at any setting. Results change < 1 % when dt is halved
 *   or the internodes are split twice as finely.
 *
 * Measured at 37 °C (defaults): rest −70.0 mV; threshold of a 1 ms soma pulse
 *   ≈ 1.2 nA; soma peak ≈ +34 mV at 1.5×, nodes +33…+39 mV; conduction
 *   velocity normal ≈ 32 m/s, thinned ≈ 5 m/s, off ≈ 1.8 m/s.
 *
 * Sign convention of `iNa`, `iK`: membrane current densities in µA/cm² of the
 *   compartment's own membrane, positive = outward (physiological convention).
 *   During the upstroke iNa < 0 (Na⁺ flows in); during repolarisation iK > 0
 *   (K⁺ flows out). Passive compartments (dendrites, myelinated internodes)
 *   carry no Na/K channels, so both are 0 there.
 */
import type { MyelinState, NeuronControls } from '~/config/lamina.config';

/* -------------------------------------------------------------------------- */
/* Model constants                                                             */
/* -------------------------------------------------------------------------- */

/** Fixed integration step (ms). */
export const NEURON_DT_MS = 0.005;
/** Resting potential of the undrugged cell (mV). */
export const NEURON_REST_MV = -70;

const E_NA = 50;
const E_K = -90;
const Q10 = 3;
/** Reference temperature of the gating rates (°C). */
const T_REF = 37;
/** Rate multiplier (relative to HH 1952 squid rates at 6.3 °C) at T_REF. */
const PHI_REF = 3;

/** Axial resistivities (Ω·cm). */
const RI_AXON = 70;
const RI_SOMA = 100;

interface MembraneSpec {
  /** µF/cm² */
  cm: number;
  /** mS/cm² */
  gNa: number;
  gK: number;
  gL: number;
}

const DENDRITE: MembraneSpec = { cm: 1, gNa: 0, gK: 0, gL: 0.1 };
const SOMA: MembraneSpec = { cm: 1, gNa: 300, gK: 50, gL: 2 };
const HILLOCK: MembraneSpec = { cm: 1, gNa: 500, gK: 150, gL: 0.5 };
const INITIAL_SEGMENT: MembraneSpec = { cm: 1, gNa: 1500, gK: 450, gL: 1 };
const NODE: MembraneSpec = { cm: 2, gNa: 3000, gK: 300, gL: 30 };
/** Bare (unmyelinated) axon membrane, used for internodes when myelin is off. */
const BARE_AXON: MembraneSpec = { cm: 1, gNa: 120, gK: 36, gL: 0.3 };

/** Lamellar membrane properties (per membrane; two membranes per lamella). */
const LAMELLA_CM = 1;
const LAMELLA_GM = 1;
const LAMELLAE: Record<Exclude<MyelinState, 'off'>, number> = { normal: 156, thinned: 18 };

/* Geometry (µm) */
const DENDRITES = [
  { lengthUm: 200, diameterUm: 3 },
  { lengthUm: 200, diameterUm: 4.5 },
  { lengthUm: 200, diameterUm: 6 }
]; // distal → proximal
const SOMA_DIAMETER_UM = 40; // modelled as a cylinder with length = diameter (area π d²)
const HILLOCK_SEGMENTS = [
  { lengthUm: 10, diameterUm: 6, spec: HILLOCK },
  { lengthUm: 15, diameterUm: 3.5, spec: INITIAL_SEGMENT },
  { lengthUm: 15, diameterUm: 3.5, spec: INITIAL_SEGMENT }
];
const AXON_DIAMETER_UM = 10;
const N_INTERNODES = 11;
const INTERNODE_LENGTH_UM = 1500;
const INTERNODE_SEGMENTS = 14;
const NODE_LENGTH_UM = 1;
const NODE_DIAMETER_UM = 4;

/** Spike detection level for arrival times (mV). */
const ARRIVAL_MV = -40;

/* -------------------------------------------------------------------------- */
/* Layout                                                                      */
/* -------------------------------------------------------------------------- */

export type CompartmentKind = 'dendrite' | 'soma' | 'hillock' | 'internode' | 'node';

export interface NeuronCompartment {
  kind: CompartmentKind;
  /** Index of this compartment in the state arrays (`v`, `m`, …). */
  index: number;
  /**
   * Ordinal of the structure within its kind: internode k (all 14 of its
   * compartments share k), node k (node k lies between internodes k and k + 1),
   * dendrite k (0 = next to the soma), hillock 0 = hillock, 1–2 = initial segment.
   */
  segment: number;
  lengthUm: number;
  diameterUm: number;
  /** Centre of the compartment along the cell (µm), soma = 0, dendrites < 0, axon > 0. */
  xUm: number;
}

export interface NeuronLayout {
  compartments: NeuronCompartment[];
  /** Compartment indices of the nodes of Ranvier, proximal → distal. */
  nodeIndices: number[];
}

interface CompartmentDef extends NeuronCompartment {
  ri: number;
  spec: MembraneSpec | null; // null = internode (depends on myelin state)
}

function buildCompartments(): CompartmentDef[] {
  const out: CompartmentDef[] = [];
  const push = (c: Omit<CompartmentDef, 'index'>) => out.push({ ...c, index: out.length });
  const somaHalf = SOMA_DIAMETER_UM / 2;

  // dendrites, distal → proximal, ending at the soma surface
  let x = -somaHalf - DENDRITES.reduce((s, d) => s + d.lengthUm, 0);
  DENDRITES.forEach((d, i) => {
    push({ kind: 'dendrite', segment: DENDRITES.length - 1 - i, lengthUm: d.lengthUm, diameterUm: d.diameterUm, xUm: x + d.lengthUm / 2, ri: RI_SOMA, spec: DENDRITE });
    x += d.lengthUm;
  });
  push({ kind: 'soma', segment: 0, lengthUm: SOMA_DIAMETER_UM, diameterUm: SOMA_DIAMETER_UM, xUm: 0, ri: RI_SOMA, spec: SOMA });
  x = somaHalf;
  HILLOCK_SEGMENTS.forEach((h, i) => {
    push({ kind: 'hillock', segment: i, lengthUm: h.lengthUm, diameterUm: h.diameterUm, xUm: x + h.lengthUm / 2, ri: RI_AXON, spec: h.spec });
    x += h.lengthUm;
  });
  const segLen = INTERNODE_LENGTH_UM / INTERNODE_SEGMENTS;
  for (let k = 0; k < N_INTERNODES; k++) {
    if (k > 0) {
      push({ kind: 'node', segment: k - 1, lengthUm: NODE_LENGTH_UM, diameterUm: NODE_DIAMETER_UM, xUm: x + NODE_LENGTH_UM / 2, ri: RI_AXON, spec: NODE });
      x += NODE_LENGTH_UM;
    }
    for (let s = 0; s < INTERNODE_SEGMENTS; s++) {
      push({ kind: 'internode', segment: k, lengthUm: segLen, diameterUm: AXON_DIAMETER_UM, xUm: x + segLen / 2, ri: RI_AXON, spec: null });
      x += segLen;
    }
  }
  return out;
}

const DEFS = buildCompartments();

/** The (fixed) geometry of the model cell. */
export const neuronLayout: NeuronLayout = {
  compartments: DEFS.map(({ kind, index, segment, lengthUm, diameterUm, xUm }) => ({ kind, index, segment, lengthUm, diameterUm, xUm })),
  nodeIndices: DEFS.filter((c) => c.kind === 'node').map((c) => c.index)
};

const N_COMP = DEFS.length;
const SOMA_INDEX = DEFS.findIndex((c) => c.kind === 'soma');
const HILLOCK_INDICES = DEFS.filter((c) => c.kind === 'hillock').map((c) => c.index);

/** Membrane area (cm²) of each compartment (lateral cylinder surface). */
const AREA = Float64Array.from(DEFS, (c) => Math.PI * c.diameterUm * c.lengthUm * 1e-8);

/** Axial conductance (µS) between compartment i and i + 1. */
const G_AXIAL = (() => {
  const g = new Float64Array(N_COMP - 1);
  const halfR = (c: CompartmentDef) => (4 * c.ri * (c.lengthUm / 2) * 1e-4) / (Math.PI * (c.diameterUm * 1e-4) ** 2); // Ω
  for (let i = 0; i < N_COMP - 1; i++) g[i] = 1e6 / (halfR(DEFS[i]) + halfR(DEFS[i + 1]));
  return g;
})();

/* -------------------------------------------------------------------------- */
/* Gating kinetics                                                             */
/* -------------------------------------------------------------------------- */

function vtrap(x: number, y: number): number {
  const r = x / y;
  return Math.abs(r) < 1e-6 ? y * (1 - r / 2) : x / (Math.exp(r) - 1);
}

/** HH (1952) rate constants (ms⁻¹, at φ = 1) for membrane potential v (mV). */
function hhRates(v: number): [number, number, number, number, number, number] {
  const u = v - NEURON_REST_MV;
  return [
    0.1 * vtrap(25 - u, 10),
    4 * Math.exp(-u / 18),
    0.07 * Math.exp(-u / 20),
    1 / (Math.exp((30 - u) / 10) + 1),
    0.01 * vtrap(10 - u, 10),
    0.125 * Math.exp(-u / 80)
  ];
}

function steadyState(v: number): { m: number; h: number; n: number } {
  const [am, bm, ah, bh, an, bn] = hhRates(v);
  return { m: am / (am + bm), h: ah / (ah + bh), n: an / (an + bn) };
}

const TAB_VMIN = -150;
const TAB_VMAX = 150;
const TAB_DV = 0.1;
const TAB_N = Math.round((TAB_VMAX - TAB_VMIN) / TAB_DV) + 1;
const TAB_STRIDE = 6;
const TAB_XMAX = TAB_N - 1 - 1e-9;

/** Rate sums at φ = 1 and steady states, tabulated once. */
const BASE_TABLE = (() => {
  const t = new Float64Array(TAB_N * TAB_STRIDE);
  for (let k = 0; k < TAB_N; k++) {
    const [am, bm, ah, bh, an, bn] = hhRates(TAB_VMIN + k * TAB_DV);
    const o = k * TAB_STRIDE;
    t[o] = am / (am + bm);
    t[o + 1] = am + bm;
    t[o + 2] = ah / (ah + bh);
    t[o + 3] = ah + bh;
    t[o + 4] = an / (an + bn);
    t[o + 5] = an + bn;
  }
  return t;
})();

const gateTables = new Map<number, Float64Array>();

/** Table of [m∞, 1 − e^(−dt/τm), h∞, …] for a temperature (exponential-Euler coefficients). */
function gateTable(temperature: number): Float64Array {
  const key = Math.round(temperature * 1000) / 1000;
  let t = gateTables.get(key);
  if (t) return t;
  const phi = PHI_REF * Math.pow(Q10, (key - T_REF) / 10);
  t = new Float64Array(BASE_TABLE.length);
  for (let o = 0; o < t.length; o += 2) {
    t[o] = BASE_TABLE[o];
    t[o + 1] = 1 - Math.exp(-NEURON_DT_MS * phi * BASE_TABLE[o + 1]);
  }
  if (gateTables.size > 64) gateTables.clear();
  gateTables.set(key, t);
  return t;
}

/* -------------------------------------------------------------------------- */
/* Simulation                                                                  */
/* -------------------------------------------------------------------------- */

interface Pulse {
  start: number; // step index (inclusive)
  end: number; // step index (exclusive)
  nA: number;
}

const REST_GATES = steadyState(NEURON_REST_MV);

function membraneFor(def: CompartmentDef, myelin: MyelinState): MembraneSpec {
  if (def.spec) return def.spec;
  if (myelin === 'off') return BARE_AXON;
  const nl = LAMELLAE[myelin];
  return { cm: LAMELLA_CM / (2 * nl), gNa: 0, gK: 0, gL: LAMELLA_GM / (2 * nl) };
}

/** Leak reversal that makes the undrugged membrane rest at NEURON_REST_MV. */
function leakReversal(spec: MembraneSpec): number {
  if (spec.gL <= 0) return NEURON_REST_MV;
  const { m, h, n } = REST_GATES;
  const iNa = spec.gNa * m * m * m * h * (NEURON_REST_MV - E_NA);
  const iK = spec.gK * n * n * n * n * (NEURON_REST_MV - E_K);
  return NEURON_REST_MV + (iNa + iK) / spec.gL;
}

export class NeuronSim {
  readonly layout: NeuronLayout = neuronLayout;
  readonly v = new Float64Array(N_COMP);
  readonly m = new Float64Array(N_COMP);
  readonly h = new Float64Array(N_COMP);
  readonly n = new Float64Array(N_COMP);
  readonly iNa = new Float64Array(N_COMP);
  readonly iK = new Float64Array(N_COMP);

  private _controls: NeuronControls;
  private stepCount = 0;
  private carry = 0;
  private pulses: Pulse[] = [];

  // effective membrane parameters (per compartment)
  private readonly cap = new Float64Array(N_COMP); // nF
  private readonly gNaMax = new Float64Array(N_COMP); // µS (blocker applied)
  private readonly gKMax = new Float64Array(N_COMP); // µS
  private readonly gL = new Float64Array(N_COMP); // µS
  private readonly eL = new Float64Array(N_COMP); // mV
  private readonly gNaDensity = new Float64Array(N_COMP); // mS/cm² (blocker applied)
  private readonly gKDensity = new Float64Array(N_COMP); // mS/cm²
  private table: Float64Array;

  // scratch for the tridiagonal solve
  private readonly cp = new Float64Array(N_COMP);
  private readonly dp = new Float64Array(N_COMP);

  constructor(controls: NeuronControls) {
    this._controls = { ...controls };
    this.table = gateTable(controls.temperature);
    this.applyControls();
    this.reset();
  }

  get controls(): Readonly<NeuronControls> {
    return this._controls;
  }

  get timeMs(): number {
    return this.stepCount * NEURON_DT_MS;
  }

  /** Changes controls without resetting the membrane state. */
  setControls(c: Partial<NeuronControls>): void {
    this._controls = { ...this._controls, ...c };
    this.applyControls();
  }

  private applyControls(): void {
    const { myelin, naBlock, temperature } = this._controls;
    const block = 1 - Math.min(1, Math.max(0, naBlock));
    this.table = gateTable(temperature);
    for (let i = 0; i < N_COMP; i++) {
      const spec = membraneFor(DEFS[i], myelin);
      const a = AREA[i] * 1e3; // cm² → (mS→µS, µF→nF)
      this.cap[i] = spec.cm * a;
      this.gNaDensity[i] = spec.gNa * block;
      this.gKDensity[i] = spec.gK;
      this.gNaMax[i] = spec.gNa * block * a;
      this.gKMax[i] = spec.gK * a;
      this.gL[i] = spec.gL * a;
      this.eL[i] = leakReversal(spec);
    }
  }

  /** Returns to rest (−70 mV, steady-state gates), clears stimuli and time. */
  reset(): void {
    this.v.fill(NEURON_REST_MV);
    this.m.fill(REST_GATES.m);
    this.h.fill(REST_GATES.h);
    this.n.fill(REST_GATES.n);
    this.stepCount = 0;
    this.carry = 0;
    this.pulses = [];
    this.updateCurrents();
  }

  /**
   * Injects a current pulse into the soma starting now.
   * @param amplitude multiples of the 1 ms threshold current (default: controls.stimulus)
   * @param durationMs pulse length (default 1 ms)
   */
  stimulate(amplitude: number = this._controls.stimulus, durationMs = 1): void {
    this.injectNA(amplitude * thresholdCurrent(this._controls), durationMs);
  }

  /** Injects an absolute current (nA) into the soma starting now. */
  injectNA(nA: number, durationMs = 1): void {
    if (!(nA !== 0 && durationMs > 0 && Number.isFinite(nA))) return;
    const steps = Math.max(1, Math.round(durationMs / NEURON_DT_MS));
    this.pulses.push({ start: this.stepCount, end: this.stepCount + steps, nA });
  }

  /** Advances by `ms` using the fixed internal step. */
  step(ms: number): void {
    if (!(ms > 0)) return;
    this.carry += ms;
    const n = Math.floor(this.carry / NEURON_DT_MS + 1e-9);
    if (n <= 0) return;
    this.carry -= n * NEURON_DT_MS;
    this.advance(n);
  }

  /** Advances by a whole number of internal steps. */
  advance(steps: number): void {
    const v = this.v;
    const m = this.m;
    const h = this.h;
    const nn = this.n;
    const tab = this.table;
    const cap = this.cap;
    const gNaMax = this.gNaMax;
    const gKMax = this.gKMax;
    const gL = this.gL;
    const eL = this.eL;
    const cp = this.cp;
    const dp = this.dp;
    const invDt = 1 / NEURON_DT_MS;
    const invDv = 1 / TAB_DV;

    for (let s = 0; s < steps; s++) {
      // stimulus current at the soma (nA)
      let iStim = 0;
      if (this.pulses.length) {
        const k = this.stepCount;
        for (const p of this.pulses) if (k >= p.start && k < p.end) iStim += p.nA;
      }

      // 1. gates: exponential Euler at the current voltage
      for (let i = 0; i < N_COMP; i++) {
        let x = (v[i] - TAB_VMIN) * invDv;
        if (x < 0) x = 0;
        else if (x > TAB_XMAX) x = TAB_XMAX;
        const k = x | 0;
        const f = x - k;
        const o = k * TAB_STRIDE;
        const o2 = o + TAB_STRIDE;
        const mi = tab[o] + f * (tab[o2] - tab[o]);
        const mc = tab[o + 1] + f * (tab[o2 + 1] - tab[o + 1]);
        const hi = tab[o + 2] + f * (tab[o2 + 2] - tab[o + 2]);
        const hc = tab[o + 3] + f * (tab[o2 + 3] - tab[o + 3]);
        const ni = tab[o + 4] + f * (tab[o2 + 4] - tab[o + 4]);
        const nc = tab[o + 5] + f * (tab[o2 + 5] - tab[o + 5]);
        m[i] += (mi - m[i]) * mc;
        h[i] += (hi - h[i]) * hc;
        nn[i] += (ni - nn[i]) * nc;
      }

      // 2. voltages: backward Euler, tridiagonal (Thomas) solve
      let gPrev = 0; // axial conductance to the previous compartment
      for (let i = 0; i < N_COMP; i++) {
        const mi = m[i];
        const ni = nn[i];
        const n2 = ni * ni;
        const gna = gNaMax[i] * mi * mi * mi * h[i];
        const gk = gKMax[i] * n2 * n2;
        const gNext = i < N_COMP - 1 ? G_AXIAL[i] : 0;
        const cdt = cap[i] * invDt;
        const b = cdt + gna + gk + gL[i] + gPrev + gNext;
        let d = cdt * v[i] + gna * E_NA + gk * E_K + gL[i] * eL[i];
        if (i === SOMA_INDEX) d += iStim;
        // a_i = −gPrev, c_i = −gNext
        if (i === 0) {
          cp[i] = -gNext / b;
          dp[i] = d / b;
        } else {
          const denom = b + gPrev * cp[i - 1];
          cp[i] = -gNext / denom;
          dp[i] = (d + gPrev * dp[i - 1]) / denom;
        }
        gPrev = gNext;
      }
      v[N_COMP - 1] = dp[N_COMP - 1];
      for (let i = N_COMP - 2; i >= 0; i--) v[i] = dp[i] - cp[i] * v[i + 1];

      this.stepCount++;
      if (this.pulses.length && this.pulses.some((p) => p.end <= this.stepCount)) {
        this.pulses = this.pulses.filter((p) => p.end > this.stepCount);
      }
    }
    this.updateCurrents();
  }

  private updateCurrents(): void {
    for (let i = 0; i < N_COMP; i++) {
      const mi = this.m[i];
      const ni = this.n[i];
      this.iNa[i] = this.gNaDensity[i] * mi * mi * mi * this.h[i] * (this.v[i] - E_NA);
      this.iK[i] = this.gKDensity[i] * ni * ni * ni * ni * (this.v[i] - E_K);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Threshold, conduction and traces                                            */
/* -------------------------------------------------------------------------- */

const thresholdCache = new Map<string, number>();
/** 1× sits this far above the bisected knife-edge so that a 1× pulse fires reliably from rest. */
const THRESHOLD_MARGIN = 1.02;

/** True if a 1 ms soma pulse of `nA` makes the soma or initial segment fire. */
function pulseFires(sim: NeuronSim, nA: number, durationMs: number): boolean {
  sim.reset();
  sim.injectNA(nA, durationMs);
  const watch = [SOMA_INDEX, ...HILLOCK_INDICES];
  const maxSteps = Math.round((durationMs + 10) / NEURON_DT_MS);
  const pulseEnd = Math.round(durationMs / NEURON_DT_MS);
  let prev = NEURON_REST_MV;
  for (let s = 0; s < maxSteps; s++) {
    sim.advance(1);
    let vmax = -Infinity;
    for (const i of watch) vmax = Math.max(vmax, sim.v[i]);
    if (vmax > 0) return true;
    if (s > pulseEnd + 200 && vmax < NEURON_REST_MV + 8 && vmax < prev) return false;
    prev = vmax;
  }
  return false;
}

/**
 * Absolute current (nA) of a 1× stimulus: the threshold of a 1 ms soma pulse,
 * found by bisection (to 0.1 %) on the full model, returned as the smallest
 * tested current that fired. The stimulator is calibrated on the undrugged
 * cell: the threshold depends on temperature and myelin state but not on
 * `naBlock`, so a Na-channel blocker shows up as a stimulus that no longer
 * reaches threshold (with full block nothing fires). 1× is set 2 % above the
 * bisected knife-edge (THRESHOLD_MARGIN) so that a 1× pulse fires reliably
 * from rest; 0.98× of the returned value fails. Cached by temperature and
 * myelin state.
 */
export function thresholdCurrent(controls: NeuronControls): number {
  const key = `${controls.myelin}|${controls.temperature.toFixed(2)}`;
  const cached = thresholdCache.get(key);
  if (cached !== undefined) return cached;
  const value = findThreshold({ ...controls, naBlock: 0 }, 1) * THRESHOLD_MARGIN;
  thresholdCache.set(key, value);
  return value;
}

/** Bisection for the threshold current (nA) of an (undrugged) soma pulse; Infinity if inexcitable. */
function findThreshold(controls: NeuronControls, durationMs: number): number {
  const sim = new NeuronSim(controls);
  let hi = 1;
  let lo: number;
  if (pulseFires(sim, hi, durationMs)) {
    lo = hi / 2;
    while (pulseFires(sim, lo, durationMs)) {
      hi = lo;
      lo /= 2;
      if (lo < 1e-6) return hi;
    }
  } else {
    lo = hi;
    hi *= 2;
    while (!pulseFires(sim, hi, durationMs)) {
      lo = hi;
      hi *= 2;
      if (hi > 1e4) return Infinity;
    }
  }
  while ((hi - lo) / hi > 1e-3) {
    const mid = (lo + hi) / 2;
    if (pulseFires(sim, mid, durationMs)) hi = mid;
    else lo = mid;
  }
  return hi;
}

export interface ConductionResult {
  /** Conduction velocity between two distal nodes (m/s); null if the spike did not reach them. */
  velocityMps: number | null;
  /** Spike arrival time at each node (ms after stimulus onset); NaN where the spike never arrived. */
  arrivalMs: number[];
  /** True if the spike failed to reach the last node. */
  blocked: boolean;
}

/** Test pulse used by `measureConduction`, in multiples of threshold. */
const CONDUCTION_TEST_PULSE = 3;
const conductionCache = new Map<string, ConductionResult>();

/**
 * Stimulates the soma with a 3× threshold, 1 ms test pulse (independent of
 * `controls.stimulus`, so the result characterises the axon) and times the
 * upward crossing of −40 mV (30 mV above rest; spikes in thinly myelinated
 * axons peak well below 0 mV) at every node. The velocity is the distance
 * between two distal nodes (the 5th and 9th of 10, away from the soma and the
 * sealed end) divided by the difference of their arrival times. `blocked`
 * also covers a spike that was never initiated (e.g. naBlock = 1). Cached by
 * controls (excluding `stimulus`).
 */
export function measureConduction(controls: NeuronControls): ConductionResult {
  const key = `${controls.myelin}|${controls.temperature.toFixed(2)}|${controls.naBlock.toFixed(3)}`;
  const cached = conductionCache.get(key);
  if (cached) return { ...cached, arrivalMs: [...cached.arrivalMs] };

  const sim = new NeuronSim(controls);
  sim.stimulate(CONDUCTION_TEST_PULSE, 1);
  const nodes = neuronLayout.nodeIndices;
  const arrival = nodes.map(() => NaN);
  const prev = nodes.map((i) => sim.v[i]);
  let lastEvent = 1;
  const maxMs = 120;
  while (sim.timeMs < maxMs) {
    sim.advance(1);
    const t = sim.timeMs;
    for (let k = 0; k < nodes.length; k++) {
      const vi = sim.v[nodes[k]];
      if (Number.isNaN(arrival[k]) && prev[k] < ARRIVAL_MV && vi >= ARRIVAL_MV) {
        arrival[k] = t - NEURON_DT_MS * ((vi - ARRIVAL_MV) / (vi - prev[k]));
        lastEvent = t;
      }
      prev[k] = vi;
    }
    if (!Number.isNaN(arrival[nodes.length - 1])) break;
    if (t > lastEvent + 10) break;
  }
  const a = Math.max(0, nodes.length - 6);
  const b = nodes.length - 2;
  const dt = arrival[b] - arrival[a];
  const dx = neuronLayout.compartments[nodes[b]].xUm - neuronLayout.compartments[nodes[a]].xUm;
  const velocityMps = Number.isFinite(dt) && dt > 0 ? (dx / dt) * 1e-3 : null;
  const result: ConductionResult = { velocityMps, arrivalMs: arrival, blocked: Number.isNaN(arrival[nodes.length - 1]) };
  if (conductionCache.size > 256) conductionCache.clear();
  conductionCache.set(key, result);
  return { ...result, arrivalMs: [...arrival] };
}

export interface TraceOptions {
  durationMs: number;
  /** Soma pulses; amplitude in multiples of threshold, duration default 1 ms. */
  stimuli: { tMs: number; amplitude: number; durationMs?: number }[];
  /** Compartment indices to record. */
  record: number[];
  /** Sampling interval of the returned trace (ms, default 0.02, rounded to whole steps). */
  sampleMs?: number;
}

/** Runs the model from rest and records membrane potential at the given compartments. */
export function runTrace(controls: NeuronControls, opts: TraceOptions): { t: Float32Array; v: Float32Array[] } {
  const sim = new NeuronSim(controls);
  const every = Math.max(1, Math.round((opts.sampleMs ?? 0.02) / NEURON_DT_MS));
  const totalSteps = Math.max(0, Math.round(opts.durationMs / NEURON_DT_MS));
  const nSamples = Math.floor(totalSteps / every) + 1;
  const t = new Float32Array(nSamples);
  const v = opts.record.map(() => new Float32Array(nSamples));
  const stimuli = opts.stimuli
    .map((s) => ({ step: Math.max(0, Math.round(s.tMs / NEURON_DT_MS)), amplitude: s.amplitude, durationMs: s.durationMs ?? 1 }))
    .sort((a, b) => a.step - b.step);
  let next = 0;
  const sample = (k: number) => {
    t[k] = sim.timeMs;
    for (let r = 0; r < opts.record.length; r++) v[r][k] = sim.v[opts.record[r]];
  };
  for (let s = 0; s <= totalSteps; s++) {
    while (next < stimuli.length && stimuli[next].step === s) {
      sim.stimulate(stimuli[next].amplitude, stimuli[next].durationMs);
      next++;
    }
    if (s % every === 0) sample(s / every);
    if (s < totalSteps) sim.advance(1);
  }
  return { t, v };
}
