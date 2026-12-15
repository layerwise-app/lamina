/**
 * Cardiac electrical model: rhythm timing, a myocardial activation-time
 * function the viewer can port to a shader, and a synthetic lead II ECG.
 *
 * All times are in milliseconds from the start of a beat. A beat starts at
 * the P-wave onset (or, in atrial fibrillation where there is no P wave, at
 * QRS onset - 160 ms) so that ECG, activation map and mechanics share one
 * clock. `circulation.ts` drives the chamber elastances from these timings.
 */
import type { RhythmId } from '~/config/lamina.config';

/* -------------------------------------------------------------------------- */
/* Rhythm timing                                                               */
/* -------------------------------------------------------------------------- */

export interface RhythmTiming {
  /** P-wave onset (0 for every rhythm: the beat starts here). */
  pOnset: number;
  /** P-wave duration; 0 when there is no P wave (atrial fibrillation). */
  pDuration: number;
  /** PR interval (P onset to QRS onset); 0 when there is no P wave. */
  prInterval: number;
  /** QRS onset from the beat start. */
  qrsOnset: number;
  qrsDuration: number;
  /** T-wave peak from the beat start. */
  tPeak: number;
  /** QT interval: QRS onset to the end of the T wave. */
  qtInterval: number;
}

/** In AF the beat starts this long before the QRS (there is no P wave to anchor it). */
export const AF_QRS_OFFSET = 160;

const NORMAL_QRS = 90;
const LBBB_QRS = 140;
/** Rate-corrected QT used with Fridericia's formula (QT = QTc · RR^(1/3), RR in s). */
const QTC = 390;
const P_DURATION = 100;

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);

function prFor(rhythm: RhythmId, hr: number): number {
  // The PR interval shortens a little as the rate rises (sympathetic tone speeds AV conduction).
  const shortening = 0.44 * (hr - 72);
  if (rhythm === 'av-block-1') return clamp(280 - shortening, 220, 400);
  return clamp(160 - shortening, 120, 200);
}

/**
 * Timing of one beat at a given rate. For AF the rate is that of the
 * preceding RR interval (the QT follows the previous cycle length).
 */
export function rhythmTiming(rhythm: RhythmId, hr: number): RhythmTiming {
  const rate = clamp(hr, 20, 250);
  const rrS = 60 / rate;
  const qrsDuration = rhythm === 'lbbb' ? LBBB_QRS : NORMAL_QRS;
  // Fridericia; a wide QRS lengthens the QT by the extra depolarisation time.
  const qtInterval = Math.round(QTC * Math.cbrt(rrS) + (qrsDuration - NORMAL_QRS));
  if (rhythm === 'af') {
    const qrsOnset = AF_QRS_OFFSET;
    return { pOnset: 0, pDuration: 0, prInterval: 0, qrsOnset, qrsDuration, tPeak: Math.round(qrsOnset + 0.76 * qtInterval), qtInterval };
  }
  const prInterval = Math.round(prFor(rhythm, rate));
  const qrsOnset = prInterval;
  return { pOnset: 0, pDuration: P_DURATION, prInterval, qrsOnset, qrsDuration, tPeak: Math.round(qrsOnset + 0.76 * qtInterval), qtInterval };
}

/* -------------------------------------------------------------------------- */
/* Beat schedule (one beat, or a run of irregular beats in AF)                */
/* -------------------------------------------------------------------------- */

export interface BeatSchedule {
  rhythm: RhythmId;
  /** Mean ventricular rate, beats per minute. */
  hr: number;
  /** Whole record (sum of RR intervals), whole milliseconds. The record repeats periodically. */
  durationMs: number;
  /** Start of each beat (P onset, or QRS onset - 160 ms in AF). */
  beatStartsMs: number[];
  /** RR interval that follows each beat (beat start to next beat start), ms. */
  rrMs: number[];
  /** RR interval that precedes each beat, ms (sets the QT and contraction duration). */
  prevRrMs: number[];
  timings: RhythmTiming[];
}

/** Number of beats recorded in atrial fibrillation. */
export const AF_BEATS = 8;
/** Target coefficient of variation of RR in AF. */
const AF_RR_CV = 0.2;

/** Small deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** RR intervals for AF: irregularly irregular, mean = 60000/hr, CV ≈ 0.2. */
function afIntervals(hr: number, seed: number): number[] {
  const mean = 60000 / clamp(hr, 20, 250);
  const rand = mulberry32(seed);
  // Sum of uniforms ~ normal; no autocorrelation between successive beats.
  const z: number[] = [];
  for (let i = 0; i < AF_BEATS; i++) z.push(rand() + rand() + rand() - 1.5);
  const m = z.reduce((s, v) => s + v, 0) / z.length;
  const sd = Math.sqrt(z.reduce((s, v) => s + (v - m) * (v - m), 0) / z.length) || 1;
  const rr = z.map((v) => mean * clamp(1 + (AF_RR_CV * (v - m)) / sd, 0.6, 1.6));
  // Re-centre so the mean ventricular rate matches the request.
  const k = mean / (rr.reduce((s, v) => s + v, 0) / rr.length);
  return rr.map((v) => Math.max(200, Math.round(v * k)));
}

export function beatSchedule(rhythm: RhythmId, hr: number, seed = 1): BeatSchedule {
  const rate = clamp(hr, 20, 250);
  const rrMs = rhythm === 'af' ? afIntervals(rate, seed) : [Math.round(60000 / rate)];
  const n = rrMs.length;
  const beatStartsMs: number[] = [];
  let t = 0;
  for (const rr of rrMs) {
    beatStartsMs.push(t);
    t += rr;
  }
  const prevRrMs = rrMs.map((_, i) => rrMs[(i - 1 + n) % n]);
  const timings = prevRrMs.map((rr) => rhythmTiming(rhythm, 60000 / rr));
  return { rhythm, hr: (60000 * n) / t, durationMs: t, beatStartsMs, rrMs, prevRrMs, timings };
}

/* -------------------------------------------------------------------------- */
/* Lead II ECG synthesis                                                       */
/* -------------------------------------------------------------------------- */

/** Smooth compact bump rising over [t0, tp] and falling over [tp, t1] (0 outside). */
function bump(t: number, t0: number, tp: number, t1: number): number {
  if (t <= t0 || t >= t1) return 0;
  if (t < tp) return 0.5 - 0.5 * Math.cos((Math.PI * (t - t0)) / (tp - t0));
  return 0.5 + 0.5 * Math.cos((Math.PI * (t - tp)) / (t1 - tp));
}

/** Lead II voltage (mV) of one beat at time `t` from its start (no f-waves). */
export function beatEcg(rhythm: RhythmId, tm: RhythmTiming, t: number): number {
  let v = 0;
  if (rhythm !== 'af') {
    // P wave: right atrial component then left atrial component (upright in lead II).
    const p = tm.pOnset;
    const d = tm.pDuration;
    v += 0.1 * bump(t, p, p + 0.4 * d, p + 0.8 * d);
    v += 0.09 * bump(t, p + 0.2 * d, p + 0.62 * d, p + d);
  }
  const q = tm.qrsOnset;
  const d = tm.qrsDuration;
  const tEnd = q + tm.qtInterval;
  if (rhythm === 'lbbb') {
    // Broad, notched, monophasic R (no septal q: the septum depolarises right to left)
    v += 0.7 * bump(t, q + 0.02 * d, q + 0.3 * d, q + 0.55 * d);
    v += 0.8 * bump(t, q + 0.35 * d, q + 0.68 * d, q + 0.98 * d);
    // Secondary ST-T change discordant to the QRS
    v -= 0.3 * bump(t, q + d, tm.tPeak, tEnd);
  } else {
    v -= 0.08 * bump(t, q, q + 0.11 * d, q + 0.22 * d); // septal q
    v += 1.2 * bump(t, q + 0.12 * d, q + 0.4 * d, q + 0.66 * d); // R
    v -= 0.28 * bump(t, q + 0.55 * d, q + 0.72 * d, q + d); // S
    const tStart = Math.max(q + d + 10, tm.tPeak - 1.7 * (tEnd - tm.tPeak));
    v += 0.32 * bump(t, tStart, tm.tPeak, tEnd); // T
  }
  return v;
}

/** Peak amplitude of the AF fibrillatory baseline in lead II, mV. */
const F_WAVE_PEAK = 0.07;

interface FWave {
  amp: number;
  n: number;
  phase: number;
  modN: number;
  modPhase: number;
}

/** Fibrillatory baseline components, periodic over the record (integer cycles per record). */
function fWaves(durationMs: number, seed: number): FWave[] {
  const rand = mulberry32(seed * 7919 + 17);
  const waves: FWave[] = [];
  for (let i = 0; i < 3; i++) {
    const hz = 5.5 + 2.5 * rand(); // 330–480 per minute
    waves.push({
      amp: 0.022 + 0.012 * rand(),
      n: Math.max(1, Math.round((hz * durationMs) / 1000)),
      phase: 2 * Math.PI * rand(),
      modN: 1 + Math.floor(4 * rand()),
      modPhase: 2 * Math.PI * rand()
    });
  }
  return waves;
}

/**
 * Lead II samples for a schedule, periodic over `schedule.durationMs`
 * (waves that run past the end wrap to the start).
 */
export function synthesizeEcg(schedule: BeatSchedule, dtMs = 1, seed = 1): Float32Array {
  const D = schedule.durationMs;
  const n = Math.round(D / dtMs);
  const out = new Float32Array(n);
  const { rhythm, beatStartsMs, timings } = schedule;
  for (let i = 0; i < n; i++) {
    const t = i * dtMs;
    let v = 0;
    for (let b = 0; b < beatStartsMs.length; b++) {
      for (let k = -1; k <= 1; k++) v += beatEcg(rhythm, timings[b], t - beatStartsMs[b] - k * D);
    }
    out[i] = v;
  }
  if (rhythm === 'af') {
    // Fibrillatory waves: irregular in shape and amplitude, scaled to peak at F_WAVE_PEAK mV.
    const waves = fWaves(D, seed);
    const f = new Float32Array(n);
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const x = (2 * Math.PI * i * dtMs) / D;
      let v = 0;
      for (const w of waves) v += w.amp * (1 + 0.5 * Math.sin(w.modN * x + w.modPhase)) * Math.sin(w.n * x + w.phase);
      f[i] = v;
      peak = Math.max(peak, Math.abs(v));
    }
    const k = peak > 0 ? F_WAVE_PEAK / peak : 0;
    for (let i = 0; i < n; i++) out[i] += k * f[i];
  }
  return out;
}

/** Convenience: schedule plus lead II samples at 1 ms. */
export function ecg(rhythm: RhythmId, hr: number, seed = 1): { schedule: BeatSchedule; dtMs: number; samples: Float32Array } {
  const schedule = beatSchedule(rhythm, hr, seed);
  return { schedule, dtMs: 1, samples: synthesizeEcg(schedule, 1, seed) };
}

/* -------------------------------------------------------------------------- */
/* Activation-time function (portable to a shader)                            */
/* -------------------------------------------------------------------------- */

export type Region = 'ra' | 'la' | 'septum' | 'lv' | 'rv' | 'conduction';

/**
 * Every constant of `activationTime`. Times in ms from the beat start,
 * velocities in mm/ms (= m/s), lengths in mm.
 */
export interface ActivationParams {
  rhythm: RhythmId;
  /** Atria fibrillate: the atrial times are placeholders; flicker the atria instead. */
  atrialFibrillation: boolean;
  /** Left bundle blocked: colour `heart.conduction.left-bundle` with region 'lv' (it is reached late, through muscle). */
  leftBundleBlocked: boolean;
  /** P-wave onset (SA node firing). */
  pOnset: number;
  /** Atrial conduction velocity from the SA node. */
  atrialVelocity: number;
  /** QRS onset: earliest ventricular myocardial activation. */
  qrsOnset: number;
  /** His-bundle-to-ventricle interval: the His bundle fires this long before the QRS. */
  hvInterval: number;
  /** Conduction tissue switches from atrial timing to His–Purkinje timing over [split, split + width] of `axial`. */
  conductionSplitAxial: number;
  conductionSplitWidth: number;
  /** Long-axis position of the earliest endocardial breakthrough (mid-septum). */
  earliestAxial: number;
  /** Endocardial activation delay per unit of `axial` towards the apex (fast, Purkinje). */
  apicalSlope: number;
  /** Endocardial activation delay per unit of `axial` towards the base (sparse Purkinje). */
  basalSlope: number;
  /** Delay of each region's endocardial breakthrough after QRS onset. */
  septumDelay: number;
  lvDelay: number;
  rvDelay: number;
  /** Transmural thickness crossed from depth 0 (endocardium) to 1 (epicardium). */
  septumWall: number;
  lvWall: number;
  rvWall: number;
  /** Endocardium → epicardium conduction velocity. */
  transmuralVelocity: number;
  /** Extra LV delay per mm of distance from the septum (0 in normal conduction; slow muscle spread in LBBB). */
  lvSeptalSlope: number;
  /** `dSeptum` is capped here (the baked field saturates at 11 mm). */
  dSeptumCap: number;
}

export function activationParams(rhythm: RhythmId, hr = 72): ActivationParams {
  const tm = rhythmTiming(rhythm, hr);
  const base: ActivationParams = {
    rhythm,
    atrialFibrillation: rhythm === 'af',
    leftBundleBlocked: rhythm === 'lbbb',
    pOnset: tm.pOnset,
    atrialVelocity: 1.0,
    qrsOnset: tm.qrsOnset,
    hvInterval: 45,
    conductionSplitAxial: -0.15,
    conductionSplitWidth: 0.1,
    earliestAxial: 0.45,
    apicalSlope: 20,
    basalSlope: 88,
    septumDelay: 0,
    lvDelay: 4,
    rvDelay: 6,
    septumWall: 10,
    lvWall: 10,
    rvWall: 4,
    transmuralVelocity: 0.4,
    lvSeptalSlope: 0,
    dSeptumCap: 11
  };
  if (rhythm === 'lbbb') {
    // The right bundle activates the RV and the right side of the septum first;
    // the wavefront crosses the septum and spreads slowly through LV muscle.
    return { ...base, rvDelay: 0, septumDelay: 8, septumWall: 12, lvDelay: 30, lvSeptalSlope: 2.6 };
  }
  return base;
}

/**
 * Activation time (ms from the beat start) of a point of myocardium.
 * `elec` = [dSA mm, axial (0 mitral annulus → 1 apex), depth (0 endo → 1 epi), dSeptum mm].
 *
 * Uses only + − × ÷, min, max and clamp so it ports directly to a shader:
 *   atria:       t = pOnset + dSA / atrialVelocity
 *   conduction:  tA = pOnset + dSA / atrialVelocity
 *                tV = qrsOnset − hvInterval · clamp(1 − axial / earliestAxial, 0, 1) + apicalSlope · max(axial − earliestAxial, 0)
 *                s  = clamp((axial − conductionSplitAxial) / conductionSplitWidth, 0, 1)
 *                t  = tA + s · (tV − tA)
 *   ventricles:  t = qrsOnset + delay[region]
 *                    + apicalSlope · max(axial − earliestAxial, 0) + basalSlope · max(earliestAxial − axial, 0)
 *                    + depth · wall[region] / transmuralVelocity
 *                    + (region == lv ? lvSeptalSlope · min(dSeptum, dSeptumCap) : 0)
 */
export function activationTime(region: Region, elec: [number, number, number, number], p: ActivationParams): number {
  const dSA = Number.isFinite(elec[0]) ? elec[0] : 0;
  const axial = Number.isFinite(elec[1]) ? elec[1] : 0;
  const depth = Number.isFinite(elec[2]) ? clamp(elec[2], 0, 1) : 0;
  const dSeptum = Number.isFinite(elec[3]) ? Math.max(elec[3], 0) : 0;
  const tAtrial = p.pOnset + dSA / p.atrialVelocity;
  if (region === 'ra' || region === 'la') return tAtrial;
  if (region === 'conduction') {
    const tV = p.qrsOnset - p.hvInterval * clamp(1 - axial / p.earliestAxial, 0, 1) + p.apicalSlope * Math.max(axial - p.earliestAxial, 0);
    const s = clamp((axial - p.conductionSplitAxial) / p.conductionSplitWidth, 0, 1);
    return tAtrial + s * (tV - tAtrial);
  }
  const delay = region === 'lv' ? p.lvDelay : region === 'rv' ? p.rvDelay : p.septumDelay;
  const wall = region === 'lv' ? p.lvWall : region === 'rv' ? p.rvWall : p.septumWall;
  const septal = region === 'lv' ? p.lvSeptalSlope * Math.min(dSeptum, p.dSeptumCap) : 0;
  return (
    p.qrsOnset +
    delay +
    p.apicalSlope * Math.max(axial - p.earliestAxial, 0) +
    p.basalSlope * Math.max(p.earliestAxial - axial, 0) +
    (depth * wall) / p.transmuralVelocity +
    septal
  );
}

/**
 * Mean activation delay of the LV and RV free walls after QRS onset (a
 * representative mid-wall point), used by the circulation model to time
 * each ventricle's contraction.
 */
export function ventricularActivationOffsets(rhythm: RhythmId, hr = 72): { lv: number; rv: number } {
  const p = activationParams(rhythm, hr);
  const lv = activationTime('lv', [95, 0.4, 0.5, 9], p) - p.qrsOnset;
  const rv = activationTime('rv', [85, 0.45, 0.5, 8], p) - p.qrsOnset;
  return { lv, rv };
}
