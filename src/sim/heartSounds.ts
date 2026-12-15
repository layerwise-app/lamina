/**
 * Heart sounds and murmurs derived from a simulated cycle, plus a small
 * WebAudio player that synthesises them (damped low-frequency tones and
 * filtered noise; no samples).
 *
 * The player is off by default and creates its AudioContext only in
 * `start()` (call it from a user gesture so the browser allows audio).
 */
import type { CycleResult } from './circulation.ts';

export type HeartSoundKind = 'S1' | 'S2' | 'S3' | 'ejection-murmur' | 'holosystolic-murmur';

export interface HeartSoundComponent {
  /** M1/T1 make up S1, A2/P2 make up S2. */
  label: 'M1' | 'T1' | 'A2' | 'P2' | 'S3';
  /** ms from the record start. */
  tMs: number;
  /** 0..1 */
  intensity: number;
}

export interface HeartSoundEvent {
  kind: HeartSoundKind;
  beat: number;
  /** Start, ms from the record start (may be ≥ durationMs when a murmur wraps; the schedule repeats). */
  tMs: number;
  durationMs: number;
  /** 0..1 loudness. */
  intensity: number;
  /** Dominant pitch, Hz (synthesis hint). */
  pitchHz: number;
  /** Transient sounds: their valve components. */
  components?: HeartSoundComponent[];
  /** Murmurs: relative loudness (0..1) every `envelopeStepMs` from `tMs`. */
  envelope?: Float32Array;
  envelopeStepMs?: number;
}

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
const wrap = (t: number, n: number) => ((t % n) + n) % n;
const ahead = (a: number, b: number, n: number) => wrap(b - a, n);

/** Reference LV dP/dt max of the healthy model at rest, mmHg/s. */
const REF_DPDT = 1400;

function eventTime(result: CycleResult, name: string, beat: number): number {
  const e = result.events.find((ev) => ev.name === name && ev.beat === beat);
  return e ? e.tMs : NaN;
}

/** Murmur envelope from a per-sample loudness function over [from, from + len). */
function envelopeOf(len: number, step: number, f: (k: number) => number): Float32Array {
  const m = Math.max(2, Math.ceil(len / step) + 1);
  const env = new Float32Array(m);
  let peak = 0;
  for (let i = 0; i < m; i++) {
    env[i] = Math.max(0, f(Math.min(i * step, len)));
    peak = Math.max(peak, env[i]);
  }
  if (peak > 0) for (let i = 0; i < m; i++) env[i] /= peak;
  env[0] = 0;
  env[m - 1] = 0;
  return env;
}

/**
 * Sounds of every beat in the record, derived from the model:
 * - S1 (M1 at mitral closure, T1 at tricuspid closure): louder with a brisk LV
 *   pressure rise (dP/dt), softer when the mitral leaflets have drifted shut
 *   long before ventricular systole (long PR interval).
 * - S2 (A2 at aortic closure, P2 at pulmonary closure): A2 louder with a higher
 *   closing pressure and soft in severe aortic stenosis; the A2–P2 order and
 *   split come from the simulated valve timing (reversed in LBBB).
 * - Crescendo–decrescendo ejection murmur shaped by the LV–aortic gradient when
 *   the peak gradient exceeds 25 mmHg (aortic stenosis).
 * - Holosystolic murmur shaped by the regurgitant flow when there is mitral
 *   regurgitation (it runs from S1 through A2 while the LV pressure exceeds LA).
 * - S3 when rapid early filling into a dilated ventricle is checked abruptly:
 *   a restrictive filling pattern (E-wave deceleration time < 120 ms) with mean
 *   LA pressure > 12 mmHg and EDV > 130 mL, as the model shows in HFrEF. (The
 *   S3 of severe MR is not generated: the model's mitral opening in MR is too
 *   late after A2 to place it reliably.)
 */
export function heartSoundSchedule(result: CycleResult): HeartSoundEvent[] {
  const n = result.t.length;
  const out: HeartSoundEvent[] = [];
  const beats = result.beatStartsMs.length;
  const as = result.controls?.aorticStenosis ?? 0;
  const m = result.metrics;

  for (let b = 0; b < beats; b++) {
    const mc = eventTime(result, 'MC', b);
    const tc = eventTime(result, 'TC', b);
    const ao = eventTime(result, 'AO', b);
    const ac = eventTime(result, 'AC', b);
    const pc = eventTime(result, 'PC', b);
    const mo = eventTime(result, 'MO', b);

    // ---- S1
    if (Number.isFinite(mc)) {
      let dpdt = 0;
      for (let k = -5; k < 80; k++) {
        const i = wrap(Math.round(mc) + k, n);
        dpdt = Math.max(dpdt, (result.pLV[(i + 1) % n] - result.pLV[i]) * (1000 / result.dtMs));
      }
      // Time since forward mitral flow stopped: leaflets that have floated shut close quietly.
      let gap = 0;
      for (let k = 0; k < n; k++) {
        if (result.qMV[wrap(Math.round(mc) - k, n)] > 1) {
          gap = k;
          break;
        }
      }
      const preclosure = clamp(1 - (gap - 50) / 200, 0.5, 1);
      const m1 = clamp((0.6 * dpdt * preclosure) / REF_DPDT, 0.08, 1);
      const comps: HeartSoundComponent[] = [{ label: 'M1', tMs: mc, intensity: m1 }];
      if (Number.isFinite(tc)) comps.push({ label: 'T1', tMs: tc, intensity: 0.6 * m1 });
      comps.sort((x, y) => ahead(mc - 200, x.tMs, n) - ahead(mc - 200, y.tMs, n));
      const start = comps[0].tMs;
      const span = ahead(start, comps[comps.length - 1].tMs, n);
      out.push({ kind: 'S1', beat: b, tMs: start, durationMs: span + 80, intensity: m1, pitchHz: 70, components: comps });
    }

    // ---- S2
    if (Number.isFinite(ac)) {
      const a2 = clamp(0.6 * (result.pAo[wrap(Math.round(ac), n)] / 110), 0.05, 1) * (1 - 0.85 * as * as);
      const comps: HeartSoundComponent[] = [{ label: 'A2', tMs: ac, intensity: clamp(a2, 0.03, 1) }];
      if (Number.isFinite(pc)) comps.push({ label: 'P2', tMs: pc, intensity: clamp((0.35 * result.pPA[wrap(Math.round(pc), n)]) / 20, 0.05, 1) });
      // Components may sit on either side of the wrap point; order them on the circle.
      comps.sort((x, y) => ahead(ac - 200, x.tMs, n) - ahead(ac - 200, y.tMs, n));
      const start = comps[0].tMs;
      const span = ahead(start, comps[comps.length - 1].tMs, n);
      out.push({ kind: 'S2', beat: b, tMs: start, durationMs: span + 60, intensity: Math.max(...comps.map((c) => c.intensity)), pitchHz: 110, components: comps });
    }

    // ---- Ejection murmur (aortic stenosis)
    if (Number.isFinite(ao) && Number.isFinite(ac)) {
      const len = ahead(ao, ac, n);
      let peak = 0;
      for (let k = 0; k <= len; k++) {
        const i = wrap(Math.round(ao) + k, n);
        peak = Math.max(peak, result.pLV[i] - result.pAo[i]);
      }
      const loud = clamp((peak - 25) / 55, 0, 1);
      if (loud > 0) {
        const step = 5;
        const envelope = envelopeOf(len, step, (k) => {
          const i = wrap(Math.round(ao + k), n);
          return result.qAV[i] > 0 ? result.pLV[i] - result.pAo[i] : 0;
        });
        out.push({ kind: 'ejection-murmur', beat: b, tMs: ao, durationMs: len, intensity: loud, pitchHz: 250, envelope, envelopeStepMs: step });
      }
    }

    // ---- Holosystolic murmur (mitral regurgitation)
    if (m.regurgitantFraction > 0.05 && Number.isFinite(mc) && Number.isFinite(mo)) {
      const len = ahead(mc, mo, n);
      const step = 5;
      const envelope = envelopeOf(len, step, (k) => -result.qMV[wrap(Math.round(mc + k), n)]);
      out.push({
        kind: 'holosystolic-murmur',
        beat: b,
        tMs: mc,
        durationMs: len,
        intensity: clamp(m.regurgitantFraction / 0.45, 0.15, 1),
        pitchHz: 400,
        envelope,
        envelopeStepMs: step
      });
    }

    // ---- S3
    if (Number.isFinite(mo) && m.edv > 130) {
      let peak = 0;
      let tp = 0;
      for (let k = 0; k < 250; k++) {
        const q = result.qMV[wrap(Math.round(mo) + k, n)];
        if (q > peak) {
          peak = q;
          tp = k;
        }
      }
      let half = NaN;
      for (let k = tp; k < tp + 400; k++) {
        if (result.qMV[wrap(Math.round(mo) + k, n)] < 0.5 * peak) {
          half = k;
          break;
        }
      }
      const decelTime = 2 * (half - tp); // linear extrapolation of the E-wave downslope to zero
      const restrictive = decelTime < 120 && m.laMean > 12;
      if (Number.isFinite(decelTime) && restrictive) {
        // Heard as early inflow is abruptly checked: mid-way down the E-wave deceleration.
        const t = mo + tp + 0.5 * decelTime;
        out.push({
          kind: 'S3',
          beat: b,
          tMs: wrap(t, n),
          durationMs: 50,
          intensity: 0.45,
          pitchHz: 45,
          components: [{ label: 'S3', tMs: wrap(t, n), intensity: 0.45 }]
        });
      }
    }
  }
  out.sort((x, y) => x.tMs - y.tMs);
  return out;
}

/* -------------------------------------------------------------------------- */
/* WebAudio player                                                             */
/* -------------------------------------------------------------------------- */

export interface HeartSoundPlayerOptions {
  /** 0..1 master volume (default 0.6). */
  volume?: number;
  /** Playback rate relative to real time (0.25 = quarter speed). Pitches are unchanged. */
  rate?: number;
}

type AudioContextCtor = typeof AudioContext;

/**
 * Loops the sounds of a cycle in time with the viewer's playhead.
 *
 * ```ts
 * const player = new HeartSoundPlayer();
 * await player.start(result);        // from a click handler
 * player.sync(playheadMs);           // whenever the playhead jumps (or every frame)
 * player.setResult(nextResult);      // after the sliders change
 * player.stop();
 * ```
 */
export class HeartSoundPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private events: HeartSoundEvent[] = [];
  private durationMs = 1000;
  /** Audio-clock time (s) at which record time 0 of cycle 0 plays. */
  private origin = 0;
  /** Unwrapped record time (ms) scheduled so far. */
  private scheduledTo = 0;
  private rate: number;
  private volume: number;
  private live = new Set<AudioScheduledSourceNode>();

  constructor(options: HeartSoundPlayerOptions = {}) {
    this.rate = clamp(options.rate ?? 1, 0.05, 4);
    this.volume = clamp(options.volume ?? 0.6, 0, 1);
  }

  get running(): boolean {
    return this.ctx !== null && this.timer !== null;
  }

  /** Create the AudioContext (first call only) and start looping. */
  async start(result?: CycleResult): Promise<void> {
    if (result) this.setResult(result);
    if (!this.ctx) {
      const w = globalThis as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
      const Ctor = w.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      // Gentle low-pass: chest-piece colouring and protection for small speakers.
      const tone = this.ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 900;
      this.master.connect(tone).connect(this.ctx.destination);
      this.noise = this.makeNoise(this.ctx);
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    if (!this.timer) {
      this.origin = this.ctx.currentTime + 0.05;
      this.scheduledTo = 0;
      this.timer = setInterval(() => this.pump(), 25);
      this.pump();
    }
  }

  /** Stop and release the audio device. */
  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.silence();
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    this.noise = null;
    if (ctx) void ctx.close();
  }

  /** Replace the sounds (e.g. after the controls change); keeps the current phase. */
  setResult(result: CycleResult): void {
    const now = this.nowMs();
    const phase = this.durationMs > 0 ? wrap(now, this.durationMs) / this.durationMs : 0;
    this.events = heartSoundSchedule(result);
    this.durationMs = result.durationMs;
    if (this.ctx && this.timer) {
      this.silence();
      this.realign(phase * this.durationMs);
    }
  }

  /** Align the sound clock with the viewer's playhead (record time, ms). */
  sync(tMs: number): void {
    if (!this.ctx || !this.timer) return;
    const drift = wrap(this.nowMs() - tMs + this.durationMs / 2, this.durationMs) - this.durationMs / 2;
    if (Math.abs(drift) > 15) {
      this.silence();
      this.realign(tMs);
    }
  }

  setRate(rate: number): void {
    const t = this.nowMs();
    this.rate = clamp(rate, 0.05, 4);
    if (this.ctx && this.timer) {
      this.silence();
      this.realign(wrap(t, this.durationMs));
    }
  }

  setVolume(volume: number): void {
    this.volume = clamp(volume, 0, 1);
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
  }

  /* ---------------------------------------------------------------------- */

  /** Current unwrapped record time, ms. */
  private nowMs(): number {
    if (!this.ctx) return 0;
    return (this.ctx.currentTime - this.origin) * 1000 * this.rate;
  }

  private realign(tMs: number) {
    if (!this.ctx) return;
    this.origin = this.ctx.currentTime - tMs / (1000 * this.rate);
    this.scheduledTo = tMs;
    this.pump();
  }

  private silence() {
    for (const s of this.live) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    this.live.clear();
  }

  private pump() {
    const ctx = this.ctx;
    if (!ctx || this.events.length === 0 || this.durationMs <= 0) return;
    const horizon = this.nowMs() + 150 * this.rate;
    const D = this.durationMs;
    const from = Math.max(this.scheduledTo, this.nowMs());
    if (horizon <= from) return;
    const firstCycle = Math.floor(from / D);
    const lastCycle = Math.floor(horizon / D);
    for (let c = firstCycle; c <= lastCycle; c++) {
      for (const e of this.events) {
        const t = c * D + e.tMs;
        if (t >= from && t < horizon) this.play(e, this.origin + t / (1000 * this.rate));
      }
    }
    this.scheduledTo = horizon;
  }

  private play(e: HeartSoundEvent, when: number) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const toAudio = (tMs: number) => when + ahead(e.tMs, tMs, this.durationMs) / (1000 * this.rate);
    if (e.kind === 'S1' || e.kind === 'S2' || e.kind === 'S3') {
      for (const c of e.components ?? []) {
        const s1 = e.kind === 'S1';
        const s3 = e.kind === 'S3';
        this.thud(toAudio(c.tMs), c.label === 'T1' || c.label === 'P2' ? e.pitchHz * 1.15 : e.pitchHz, s3 ? 0.03 : s1 ? 0.03 : 0.018, c.intensity, s3 ? 0 : s1 ? 0.25 : 0.4);
      }
      return;
    }
    if (e.envelope && e.envelopeStepMs) this.murmur(when, e, e.kind === 'ejection-murmur' ? 1.2 : 2.5);
  }

  /** Damped low-frequency tone with a little filtered noise: valve closure sounds. */
  private thud(when: number, pitch: number, decay: number, gain: number, noiseMix: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch * 1.3, when);
    osc.frequency.exponentialRampToValueAtTime(pitch, when + decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, when + decay * 5);
    osc.connect(g).connect(this.master!);
    osc.start(when);
    osc.stop(when + decay * 5 + 0.02);
    this.track(osc);
    if (noiseMix > 0 && this.noise) {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = pitch * 4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, when);
      ng.gain.linearRampToValueAtTime(gain * noiseMix, when + 0.003);
      ng.gain.exponentialRampToValueAtTime(0.0001, when + decay * 2.5);
      src.connect(f).connect(ng).connect(this.master!);
      src.start(when, Math.random() * 1.5);
      src.stop(when + decay * 2.5 + 0.02);
      this.track(src);
    }
  }

  /** Band-passed noise following the murmur envelope. */
  private murmur(when: number, e: HeartSoundEvent, q: number) {
    const ctx = this.ctx!;
    if (!this.noise || !e.envelope) return;
    const dur = Math.max(0.02, e.durationMs / (1000 * this.rate));
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = e.pitchHz;
    f.Q.value = q;
    const g = ctx.createGain();
    const curve = new Float32Array(e.envelope.length);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.max(0.0001, 0.5 * e.intensity * e.envelope[i]);
    g.gain.value = 0.0001;
    g.gain.setValueCurveAtTime(curve, when, dur);
    src.connect(f).connect(g).connect(this.master!);
    src.start(when, Math.random() * 1.5);
    src.stop(when + dur + 0.02);
    this.track(src);
  }

  private track(node: AudioScheduledSourceNode) {
    this.live.add(node);
    node.onended = () => this.live.delete(node);
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = seed / 2147483648 - 1;
    }
    return buf;
  }
}
