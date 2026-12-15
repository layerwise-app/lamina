/**
 * Neuromuscular junction (motor nerve terminal → skeletal-muscle end plate) at
 * body temperature, producing an end-plate potential (EPP).
 *
 * Chain of events after `spike()` (all times in ms):
 *
 * 1. Ca²⁺ entry. The action potential opens voltage-gated Ca²⁺ channels after
 *    0.2 ms; the normalised Ca²⁺ signal at the active zone is an alpha function
 *    (peak 1 at 0.45 ms after the spike, τ 0.25 ms). Overlapping spikes add.
 * 2. Release. Each docked vesicle fuses with hazard λ(t) = k·Ca(t)⁴ (fourth-
 *    power Ca²⁺ cooperativity, Dodge & Rahamimoff 1967), with k chosen so that
 *    one isolated spike releases a docked vesicle with probability
 *    `releaseProbability` (default 0.3). At the spike every docked vesicle is
 *    given a release quantile u and fuses when 1 − e^(−∫λ) reaches u:
 *    - without a seed u is a stratified quantile ((j + ½)/D for the D docked
 *      vesicles, in a fixed spread-out order), so the number released is the
 *      deterministic expectation p·D rounded to whole vesicles;
 *    - with `seed`, u is drawn from a seeded PRNG (mulberry32), which is exact
 *      sampling of independent Bernoulli(p) releases with Ca²⁺-shaped timing.
 *    10 release sites are shown; each stands for ~15 quanta, so the default
 *    (3 of 10 sites) matches the ~50 quanta a mammalian NMJ releases per
 *    impulse.
 * 3. Vesicle cycle (for display): docked → fusing (0.15 ms, transmitter flows
 *    out) → released (merged into the membrane, 2 ms) → recycling
 *    (endocytosis, refilling and redocking, 40 ms — compressed from the
 *    seconds it takes in vivo so that depletion is visible in the slowed view)
 *    → docked. A depleted active zone releases fewer quanta (short-term
 *    depression).
 * 4. Acetylcholine in the cleft, normalised so that 1 ≈ all sites releasing at
 *    once: dA/dt = J_release − A/τ, τ = 0.2 ms (hydrolysis by
 *    acetylcholinesterase plus diffusion out of the cleft).
 * 5. Nicotinic receptors, open fraction O: dO/dt = k_on·A·(1 − O) − k_off·O,
 *    k_on = 8 ms⁻¹ per unit A, k_off = 1 ms⁻¹ (channel open time ≈ EPC decay
 *    τ ≈ 1 ms). Default release opens ~35 % of the receptors.
 *    A is the cleft average; each quantum saturates its own receptor patch, so
 *    quanta add (nearly) linearly, hence the first-order dependence on A.
 * 6. End-plate membrane (passive, 3 ms time constant, rest −90 mV):
 *    C·dV/dt = −g_L (V − E_rest) − ḡ_ACh·O·(V − E_ACh), E_ACh = 0 mV,
 *    ḡ_ACh = 6·g_L. Default release gives an EPP from −90 to ≈ −52 mV peaking
 *    ~2 ms after the spike and decaying back to rest over ~15 ms. The muscle
 *    action potential that such an EPP would trigger is not modelled, so
 *    `vPost` shows the EPP itself (as recorded with muscle Na channels
 *    blocked).
 *
 * Fixed internal step 0.01 ms; every state variable is advanced with its exact
 * exponential solution for the step, so the model is unconditionally stable.
 */

export type VesicleState = 'docked' | 'fusing' | 'released' | 'recycling';

export interface Vesicle {
  id: number;
  state: VesicleState;
  /** Position along the active zone, 0..1. */
  x: number;
  /** Distance from the presynaptic membrane into the terminal, 0..1 (0 = fused into the membrane). */
  y: number;
}

/** Fixed integration step (ms). */
export const SYNAPSE_DT_MS = 0.01;
/** Resting potential of the end-plate (mV). */
export const END_PLATE_REST_MV = -90;

const N_SITES = 10;
const DEFAULT_RELEASE_PROBABILITY = 0.3;

const CA_DELAY = 0.2;
const CA_TAU = 0.25;
/** ∫ Ca⁴ dt of one alpha-function transient: τ·e⁴·4!/4⁵. */
const CA4_INTEGRAL = CA_TAU * Math.exp(4) * (24 / 1024);

const T_FUSE = 0.15;
const T_RELEASED = 2;
const T_RECYCLE = 40;

const CLEFT_TAU = 0.2;
/** Fusion-pore peak response of one vesicle: (τ/T_FUSE)(1 − e^(−T_FUSE/τ)). */
const QUANTUM = 1 / (N_SITES * (CLEFT_TAU / T_FUSE) * (1 - Math.exp(-T_FUSE / CLEFT_TAU)));

const K_ON = 8;
const K_OFF = 1;

const TAU_M = 3;
const E_ACH = 0;
const G_ACH_RATIO = 6; // ḡ_ACh / g_L

const DOCK_Y = 0.15;
const RECYCLE_RISE = 0.5;
/** Order in which docked vesicles receive increasing release quantiles (spreads releases across the zone). */
const SPREAD_ORDER = [4, 7, 1, 9, 2, 6, 0, 8, 3, 5];

interface SiteState {
  /** Time the vesicle entered its current state (ms). */
  since: number;
  /** Release quantile for the current spike (NaN = not armed). */
  u: number;
  /** Accumulated release hazard since arming. */
  hazard: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SynapseSim {
  readonly vesicles: Vesicle[];
  readonly releaseProbability: number;

  private readonly seed: number | undefined;
  private random: (() => number) | null = null;
  private readonly sites: SiteState[];
  private readonly siteX: number[];
  private readonly kRelease: number;
  private stepCount = 0;
  private carry = 0;
  private spikeTimes: number[] = [];
  private ca = 0;
  private cleft = 0;
  private open = 0;
  private v = END_PLATE_REST_MV;

  constructor(opts: { seed?: number; releaseProbability?: number } = {}) {
    const p = Math.min(0.999, Math.max(0, opts.releaseProbability ?? DEFAULT_RELEASE_PROBABILITY));
    this.releaseProbability = p;
    this.kRelease = -Math.log(1 - p) / CA4_INTEGRAL;
    this.seed = opts.seed;
    // evenly spaced sites with a small fixed jitter
    this.siteX = Array.from({ length: N_SITES }, (_, i) => 0.08 + (0.84 * (i + 0.5)) / N_SITES + 0.02 * Math.sin(i * 2.4));
    this.vesicles = this.siteX.map((x, id) => ({ id, state: 'docked' as VesicleState, x, y: DOCK_Y }));
    this.sites = this.siteX.map(() => ({ since: 0, u: NaN, hazard: 0 }));
    this.reset();
  }

  get timeMs(): number {
    return this.stepCount * SYNAPSE_DT_MS;
  }
  /** Normalised acetylcholine concentration in the cleft, 0..1. */
  get cleftTransmitter(): number {
    return Math.min(1, Math.max(0, this.cleft));
  }
  /** Fraction of end-plate nicotinic receptors open, 0..1. */
  get receptorOpen(): number {
    return this.open;
  }
  /** End-plate membrane potential (mV). */
  get vPost(): number {
    return this.v;
  }
  /** Normalised presynaptic Ca²⁺ signal at the active zone (1 = peak of one spike). */
  get calcium(): number {
    return this.ca;
  }

  reset(): void {
    this.stepCount = 0;
    this.carry = 0;
    this.spikeTimes = [];
    this.ca = 0;
    this.cleft = 0;
    this.open = 0;
    this.v = END_PLATE_REST_MV;
    this.random = this.seed === undefined ? null : mulberry32(this.seed);
    for (let i = 0; i < N_SITES; i++) {
      const ves = this.vesicles[i];
      ves.state = 'docked';
      ves.x = this.siteX[i];
      ves.y = DOCK_Y;
      this.sites[i].since = 0;
      this.sites[i].u = NaN;
      this.sites[i].hazard = 0;
    }
  }

  /** A presynaptic action potential arrives now. */
  spike(): void {
    const t = this.timeMs;
    this.spikeTimes.push(t);
    const docked = SPREAD_ORDER.filter((i) => this.vesicles[i].state === 'docked');
    docked.forEach((i, j) => {
      const site = this.sites[i];
      site.u = this.random ? this.random() : (j + 0.5) / docked.length;
      site.hazard = 0;
    });
  }

  /** Advances by `ms` using the fixed internal step. */
  step(ms: number): void {
    if (!(ms > 0)) return;
    this.carry += ms;
    const n = Math.floor(this.carry / SYNAPSE_DT_MS + 1e-9);
    this.carry -= n * SYNAPSE_DT_MS;
    for (let s = 0; s < n; s++) this.advance();
  }

  private advance(): void {
    const dt = SYNAPSE_DT_MS;
    const t = this.timeMs; // start of the step
    const tMid = t + dt / 2;

    // 1. presynaptic Ca²⁺ (alpha functions, evaluated mid-step)
    let ca = 0;
    for (const ts of this.spikeTimes) {
      const s = (tMid - ts - CA_DELAY) / CA_TAU;
      if (s > 0) ca += s * Math.exp(1 - s);
    }
    this.ca = ca;
    if (this.spikeTimes.length && t - this.spikeTimes[0] > CA_DELAY + 20 * CA_TAU) this.spikeTimes.shift();
    const hazardStep = this.kRelease * ca * ca * ca * ca * dt;

    // 2. vesicles: release decisions and the display cycle
    let flux = 0; // transmitter released during this step (normalised units)
    for (let i = 0; i < N_SITES; i++) {
      const ves = this.vesicles[i];
      const site = this.sites[i];
      const age = t + dt - site.since;
      switch (ves.state) {
        case 'docked':
          if (!Number.isNaN(site.u) && hazardStep > 0) {
            site.hazard += hazardStep;
            if (1 - Math.exp(-site.hazard) >= site.u) {
              ves.state = 'fusing';
              site.since = t + dt;
              site.u = NaN;
            }
          }
          break;
        case 'fusing':
          flux += (QUANTUM * Math.min(dt, Math.max(0, T_FUSE - (age - dt)))) / T_FUSE;
          ves.y = DOCK_Y * Math.max(0, 1 - age / T_FUSE);
          if (age >= T_FUSE - 1e-9) {
            ves.state = 'released';
            ves.y = 0;
            site.since = t + dt;
          }
          break;
        case 'released':
          if (age >= T_RELEASED - 1e-9) {
            ves.state = 'recycling';
            site.since = t + dt;
          }
          break;
        case 'recycling': {
          const p = Math.min(1, age / T_RECYCLE);
          const edge = this.siteX[i] < 0.5 ? -1 : 1;
          ves.x = this.siteX[i] + edge * 0.08 * Math.sin(Math.PI * p);
          ves.y = DOCK_Y * p + RECYCLE_RISE * Math.sin(Math.PI * p);
          if (p >= 1) {
            ves.state = 'docked';
            ves.x = this.siteX[i];
            ves.y = DOCK_Y;
            site.since = t + dt;
            site.u = NaN;
            site.hazard = 0;
          }
          break;
        }
      }
    }

    // 3. cleft ACh: release flux (constant over the step) and clearance
    const decay = Math.exp(-dt / CLEFT_TAU);
    this.cleft = this.cleft * decay + (flux / dt) * CLEFT_TAU * (1 - decay);

    // 4. receptors (cleft concentration taken at the end of the step)
    const a = this.cleft;
    const rate = K_ON * a + K_OFF;
    const oInf = (K_ON * a) / rate;
    this.open = oInf + (this.open - oInf) * Math.exp(-rate * dt);

    // 5. end-plate membrane (conductances relative to g_L)
    const gSyn = G_ACH_RATIO * this.open;
    const gTot = 1 + gSyn;
    const vInf = (END_PLATE_REST_MV + gSyn * E_ACH) / gTot;
    this.v = vInf + (this.v - vInf) * Math.exp((-gTot * dt) / TAU_M);

    this.stepCount++;
  }
}
