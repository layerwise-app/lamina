import { describe, expect, it } from 'vitest';
import { config } from '~/config/lamina.config';
import type { RhythmId } from '~/config/lamina.config';
import {
  activationParams,
  activationTime,
  beatSchedule,
  ecg,
  rhythmTiming,
  type ActivationParams,
  type Region
} from '~/sim/electrical';

/** Representative `_ELEC` inputs spanning the ranges baked on the heart mesh. */
function ventricularGrid(): { region: Region; elec: [number, number, number, number] }[] {
  const out: { region: Region; elec: [number, number, number, number] }[] = [];
  for (const region of ['septum', 'lv', 'rv'] as Region[]) {
    for (let axial = -0.2; axial <= 1.13; axial += 0.05) {
      for (let depth = 0; depth <= 1; depth += 0.1) {
        for (const dSeptum of region === 'septum' ? [0] : [0, 2, 5, 8, 11]) {
          out.push({ region, elec: [90, axial, depth, dSeptum] });
        }
      }
    }
  }
  return out;
}

function ventricularSpan(p: ActivationParams) {
  let min = Infinity;
  let max = -Infinity;
  for (const { region, elec } of ventricularGrid()) {
    const t = activationTime(region, elec, p);
    min = Math.min(min, t);
    max = Math.max(max, t);
  }
  return { min, max, span: max - min };
}

const rhythms: RhythmId[] = ['nsr', 'av-block-1', 'lbbb', 'af'];

describe('rhythm timing', () => {
  it('normal sinus rhythm has textbook intervals at 72 bpm', () => {
    const t = rhythmTiming('nsr', 72);
    expect(t.pOnset).toBe(0);
    expect(t.prInterval).toBeGreaterThanOrEqual(120);
    expect(t.prInterval).toBeLessThanOrEqual(200);
    expect(t.qrsDuration).toBeGreaterThanOrEqual(80);
    expect(t.qrsDuration).toBeLessThanOrEqual(100);
    expect(t.qrsOnset).toBe(t.pOnset + t.prInterval);
    expect(t.pDuration).toBeGreaterThanOrEqual(80);
    expect(t.pDuration).toBeLessThan(120);
    // QTc (Bazett) within the normal range
    const qtcBazett = t.qtInterval / Math.sqrt(60 / 72);
    expect(qtcBazett).toBeGreaterThan(360);
    expect(qtcBazett).toBeLessThan(440);
    expect(t.tPeak).toBeGreaterThan(t.qrsOnset + t.qrsDuration);
    expect(t.tPeak).toBeLessThan(t.qrsOnset + t.qtInterval);
  });

  it('QT and PR shorten as the rate rises', () => {
    const slow = rhythmTiming('nsr', 60);
    const fast = rhythmTiming('nsr', 140);
    expect(fast.qtInterval).toBeLessThan(slow.qtInterval);
    expect(fast.prInterval).toBeLessThanOrEqual(slow.prInterval);
    expect(fast.prInterval).toBeGreaterThanOrEqual(120);
  });

  it('first-degree AV block prolongs PR beyond 200 ms and nothing else', () => {
    const nsr = rhythmTiming('nsr', 72);
    const avb = rhythmTiming('av-block-1', 72);
    expect(avb.prInterval).toBeGreaterThan(200);
    expect(avb.qrsDuration).toBe(nsr.qrsDuration);
    expect(avb.qtInterval).toBe(nsr.qtInterval);
  });

  it('LBBB widens the QRS to at least 120 ms', () => {
    expect(rhythmTiming('lbbb', 72).qrsDuration).toBeGreaterThanOrEqual(120);
  });

  it('AF has no P wave and starts the beat 160 ms before the QRS', () => {
    const t = rhythmTiming('af', 72);
    expect(t.pDuration).toBe(0);
    expect(t.qrsOnset).toBe(160);
  });
});

describe('activation-time function', () => {
  it('returns finite values for every region and rhythm, even for bad inputs', () => {
    const regions: Region[] = ['ra', 'la', 'septum', 'lv', 'rv', 'conduction'];
    for (const r of rhythms) {
      const p = activationParams(r);
      for (const region of regions) {
        for (const elec of [
          [0, -0.2, 0, 0],
          [140, 1.2, 1, 80],
          [Number.NaN, Number.POSITIVE_INFINITY, -1, -5]
        ] as [number, number, number, number][]) {
          expect(Number.isFinite(activationTime(region, elec, p))).toBe(true);
        }
      }
      for (const v of Object.values(p)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('flags fibrillating atria and a blocked left bundle', () => {
    expect(activationParams('af').atrialFibrillation).toBe(true);
    expect(activationParams('nsr').atrialFibrillation).toBe(false);
    expect(activationParams('lbbb').leftBundleBlocked).toBe(true);
  });

  it('spreads through the atria from the SA node at ~1 m/s within the P wave', () => {
    const p = activationParams('nsr');
    const tm = rhythmTiming('nsr', 72);
    expect(p.atrialVelocity).toBeGreaterThanOrEqual(0.8);
    expect(p.atrialVelocity).toBeLessThanOrEqual(1.0);
    expect(activationTime('ra', [2, -0.2, 1, 26], p)).toBeLessThan(5);
    // The farthest left atrial wall (~100 mm from the SA node) finishes with the P wave.
    const laLast = activationTime('la', [100, -0.2, 1, 26], p);
    expect(laLast).toBeGreaterThan(tm.pDuration - 20);
    expect(laLast).toBeLessThan(tm.pDuration + 15);
    expect(activationTime('la', [40, -0.2, 1, 26], p)).toBeGreaterThan(activationTime('ra', [20, -0.2, 1, 26], p));
  });

  it('conduction system: AV node with the atria, His bundle before the QRS', () => {
    const p = activationParams('nsr');
    const avNode = activationTime('conduction', [50, -0.2, 0.5, 1], p);
    const his = activationTime('conduction', [60, 0, 0.1, 1], p);
    expect(avNode).toBeLessThan(80);
    expect(his).toBeLessThan(p.qrsOnset);
    expect(his).toBeGreaterThan(p.qrsOnset - 60);
    const avb = activationParams('av-block-1');
    expect(activationTime('conduction', [60, 0, 0.1, 1], avb) - activationTime('conduction', [50, -0.2, 0.5, 1], avb)).toBeGreaterThan(his - avNode + 60);
  });

  it('total ventricular activation time matches the QRS duration (NSR and LBBB)', () => {
    for (const r of ['nsr', 'lbbb', 'av-block-1'] as RhythmId[]) {
      const p = activationParams(r);
      const tm = rhythmTiming(r, 72);
      const { min, span } = ventricularSpan(p);
      expect(min).toBeGreaterThanOrEqual(p.qrsOnset - 1);
      expect(min).toBeLessThan(p.qrsOnset + 10);
      expect(Math.abs(span - tm.qrsDuration)).toBeLessThanOrEqual(15);
    }
  });

  it('NSR: mid-septum and apex activate early, the lateral base last; endo before epi', () => {
    const p = activationParams('nsr');
    const septum = activationTime('septum', [90, 0.45, 0.2, 0], p);
    const lvLateralBase = activationTime('lv', [100, 0.05, 0.5, 11], p);
    const apexEndo = activationTime('lv', [125, 1.0, 0, 11], p);
    expect(septum).toBeLessThan(lvLateralBase);
    expect(apexEndo).toBeLessThan(lvLateralBase);
    expect(activationTime('lv', [100, 0.4, 0, 11], p)).toBeLessThan(activationTime('lv', [100, 0.4, 1, 11], p));
    // Transmural spread at 0.3–0.5 mm/ms
    expect(p.transmuralVelocity).toBeGreaterThanOrEqual(0.3);
    expect(p.transmuralVelocity).toBeLessThanOrEqual(0.5);
  });

  it('LBBB: RV first, LV lateral wall ≥ 40 ms later than in NSR', () => {
    const nsr = activationParams('nsr');
    const lbbb = activationParams('lbbb');
    const lateral: [number, number, number, number] = [100, 0.4, 0.5, 11];
    const shift = activationTime('lv', lateral, lbbb) - lbbb.qrsOnset - (activationTime('lv', lateral, nsr) - nsr.qrsOnset);
    expect(shift).toBeGreaterThanOrEqual(40);
    const rvFirst = activationTime('rv', [85, 0.45, 0, 5], lbbb);
    const lvFirst = activationTime('lv', [95, 0.45, 0, 0], lbbb);
    expect(lvFirst - rvFirst).toBeGreaterThanOrEqual(20);
  });
});

describe('beat schedule', () => {
  it('sinus rhythms are a single beat at the requested rate', () => {
    const s = beatSchedule('nsr', 72);
    expect(s.beatStartsMs).toEqual([0]);
    expect(s.durationMs).toBe(833);
    expect(s.hr).toBeCloseTo(72, 0);
  });

  it('AF is irregularly irregular around the requested rate', () => {
    for (const seed of [1, 2, 3, 4, 5, 42]) {
      for (const hr of [60, 72, 110]) {
        const s = beatSchedule('af', hr, seed);
        expect(s.rrMs.length).toBeGreaterThanOrEqual(6);
        const mean = s.rrMs.reduce((a, b) => a + b, 0) / s.rrMs.length;
        const sd = Math.sqrt(s.rrMs.reduce((a, b) => a + (b - mean) ** 2, 0) / s.rrMs.length);
        expect(sd / mean).toBeGreaterThan(0.1);
        expect(Math.abs(s.hr - hr) / hr).toBeLessThan(0.03);
        // no constant step pattern: successive differences vary in sign
        const diffs = s.rrMs.slice(1).map((v, i) => v - s.rrMs[i]);
        expect(diffs.some((d) => d > 0) && diffs.some((d) => d < 0)).toBe(true);
      }
    }
  });

  it('is deterministic for a seed', () => {
    expect(beatSchedule('af', 80, 7).rrMs).toEqual(beatSchedule('af', 80, 7).rrMs);
    expect(beatSchedule('af', 80, 7).rrMs).not.toEqual(beatSchedule('af', 80, 8).rrMs);
  });
});

describe('lead II ECG', () => {
  const maxAbs = (a: Float32Array, from: number, to: number) => {
    let m = 0;
    for (let i = Math.max(0, from); i < Math.min(a.length, to); i++) m = Math.max(m, Math.abs(a[i]));
    return m;
  };

  it('NSR: upright P wave, isoelectric PR segment, dominant R inside the QRS, upright T', () => {
    const { schedule, samples } = ecg('nsr', 72);
    const tm = schedule.timings[0];
    expect(samples.length).toBe(schedule.durationMs);
    expect(maxAbs(samples, tm.pOnset, tm.pOnset + tm.pDuration)).toBeGreaterThan(0.12);
    expect(maxAbs(samples, tm.pOnset + tm.pDuration + 5, tm.qrsOnset)).toBeLessThan(0.02);
    let rAt = 0;
    for (let i = 0; i < samples.length; i++) if (samples[i] > samples[rAt]) rAt = i;
    expect(rAt).toBeGreaterThan(tm.qrsOnset);
    expect(rAt).toBeLessThan(tm.qrsOnset + tm.qrsDuration);
    expect(samples[rAt]).toBeGreaterThan(0.8);
    expect(samples[tm.tPeak]).toBeGreaterThan(0.2);
    expect(maxAbs(samples, tm.qrsOnset + tm.qtInterval + 2, schedule.durationMs)).toBeLessThan(0.02);
  });

  it('LBBB: broad QRS with a T wave discordant to it', () => {
    const width = (rhythm: RhythmId) => {
      const { schedule, samples } = ecg(rhythm, 72);
      const tm = schedule.timings[0];
      let first = -1;
      let last = -1;
      for (let i = tm.qrsOnset; i < tm.qrsOnset + 200; i++) {
        if (Math.abs(samples[i]) > 0.05) {
          if (first < 0) first = i;
          last = i;
        }
        if (first >= 0 && i > tm.qrsOnset + tm.qrsDuration) break;
      }
      return { w: last - first, t: samples[tm.tPeak] };
    };
    const nsr = width('nsr');
    const lbbb = width('lbbb');
    expect(lbbb.w).toBeGreaterThanOrEqual(115);
    expect(nsr.w).toBeLessThan(100);
    expect(lbbb.t).toBeLessThan(-0.15);
    expect(nsr.t).toBeGreaterThan(0.15);
  });

  it('AF: no P waves, only a small irregular fibrillatory baseline', () => {
    for (const seed of [1, 2, 3]) {
      const { schedule, samples } = ecg('af', 72, seed);
      let windows = 0;
      const shapes: number[][] = [];
      schedule.beatStartsMs.forEach((start, b) => {
        const qrs = start + schedule.timings[b].qrsOnset;
        const prev = (b - 1 + schedule.beatStartsMs.length) % schedule.beatStartsMs.length;
        const prevStart = b === 0 ? schedule.beatStartsMs[prev] - schedule.durationMs : schedule.beatStartsMs[prev];
        const prevTEnd = prevStart + schedule.timings[prev].qrsOnset + schedule.timings[prev].qtInterval;
        const from = qrs - 120;
        if (prevTEnd > from || from < 0) return;
        windows++;
        const m = maxAbs(samples, from, qrs - 20);
        expect(m).toBeLessThan(0.12);
        expect(m).toBeGreaterThan(0.002);
        shapes.push(Array.from(samples.slice(from, qrs - 20)));
      });
      expect(windows).toBeGreaterThanOrEqual(2);
      // the baseline before each QRS differs from beat to beat (no repeating P wave)
      const diff = shapes[0].reduce((s, v, i) => s + Math.abs(v - shapes[1][i]), 0) / shapes[0].length;
      expect(diff).toBeGreaterThan(0.005);
    }
  });

  it('is periodic over the record (the end joins the start)', () => {
    for (const r of rhythms) {
      const { samples } = ecg(r, 72);
      expect(Math.abs(samples[samples.length - 1] - samples[0])).toBeLessThan(0.05);
    }
  });
});

describe('rhythm findings in the config', () => {
  it('every rhythm has 2–3 findings', () => {
    for (const r of config.simulation.heart.rhythms) {
      expect(r.findings.length).toBeGreaterThanOrEqual(2);
      expect(r.findings.length).toBeLessThanOrEqual(3);
    }
  });
});
