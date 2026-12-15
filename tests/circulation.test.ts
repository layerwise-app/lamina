import { describe, expect, it } from 'vitest';
import { config } from '~/config/lamina.config';
import type { CirculationControls, RhythmId } from '~/config/lamina.config';
import { CHANNELS, circulationConstants, sampleAt, simulate, type CycleEventName, type CycleResult } from '~/sim/circulation';
import { rhythmTiming } from '~/sim/electrical';
import { heartSoundSchedule } from '~/sim/heartSounds';

const heart = config.simulation.heart;
const preset = (id: string): CirculationControls => {
  const p = heart.presets.find((x) => x.id === id);
  if (!p) throw new Error(`missing preset ${id}`);
  return p.controls;
};

const ev = (r: CycleResult, name: CycleEventName, beat = 0) => {
  const e = r.events.find((x) => x.name === name && x.beat === beat);
  if (!e) throw new Error(`missing event ${name} in beat ${beat}`);
  return e.tMs;
};
/** Forward distance on the periodic record from a to b. */
const ahead = (r: CycleResult, a: number, b: number) => (((b - a) % r.durationMs) + r.durationMs) % r.durationMs;
const ejectionTime = (r: CycleResult) => ahead(r, ev(r, 'AO'), ev(r, 'AC'));
const diastole = (r: CycleResult) => ahead(r, ev(r, 'AC'), ev(r, 'MC'));
const forwardSv = (r: CycleResult) => (r.metrics.co * 1000) / r.metrics.hr;

const healthy = simulate(heart.defaults);
const as = simulate(preset('aortic-stenosis'));
const mr = simulate(preset('mitral-regurgitation'));
const hf = simulate(preset('hfref'));
const ex = simulate(preset('exercise'));

describe('healthy adult at rest', () => {
  const m = healthy.metrics;

  it('uses the config defaults (72 bpm) and records one beat at 1 ms', () => {
    expect(heart.defaults.heartRate).toBe(72);
    expect(healthy.dtMs).toBe(1);
    expect(healthy.beatStartsMs).toEqual([0]);
    expect(healthy.t.length).toBe(healthy.durationMs);
    expect(m.hr).toBeCloseTo(72, 0);
    for (const c of CHANNELS) expect(healthy[c].length).toBe(healthy.durationMs);
  });

  it('LV volumes and ejection fraction', () => {
    expect(m.edv).toBeGreaterThanOrEqual(110);
    expect(m.edv).toBeLessThanOrEqual(130);
    expect(m.esv).toBeGreaterThanOrEqual(40);
    expect(m.esv).toBeLessThanOrEqual(60);
    expect(m.ef).toBeGreaterThanOrEqual(55);
    expect(m.ef).toBeLessThanOrEqual(62);
    expect(m.sv).toBeCloseTo(m.edv - m.esv, 5);
  });

  it('cardiac output ≈ 5 L/min and forward SV equals total SV (no regurgitation)', () => {
    expect(m.co).toBeGreaterThanOrEqual(4.5);
    expect(m.co).toBeLessThanOrEqual(5.6);
    expect(m.regurgitantFraction).toBe(0);
    expect(Math.abs(forwardSv(healthy) - m.sv)).toBeLessThan(1);
  });

  it('aortic pressure ≈ 120/80 mmHg', () => {
    expect(m.aoSys).toBeGreaterThanOrEqual(112);
    expect(m.aoSys).toBeLessThanOrEqual(128);
    expect(m.aoDia).toBeGreaterThanOrEqual(72);
    expect(m.aoDia).toBeLessThanOrEqual(88);
    expect(m.aoMean).toBeGreaterThan(m.aoDia);
    expect(m.aoMean).toBeLessThan(m.aoSys);
    // a normal valve: LV and aortic systolic pressures nearly equal
    expect(m.peakAorticGradient).toBeLessThan(15);
  });

  it('filling pressures', () => {
    expect(m.laMin).toBeGreaterThanOrEqual(5);
    expect(m.laMax).toBeLessThanOrEqual(12);
    expect(m.lvEdp).toBeGreaterThanOrEqual(5);
    expect(m.lvEdp).toBeLessThanOrEqual(12);
    expect(m.raMean).toBeGreaterThanOrEqual(2);
    expect(m.raMean).toBeLessThanOrEqual(6);
  });

  it('right heart ≈ 25/10 mmHg', () => {
    expect(m.paSys).toBeGreaterThanOrEqual(20);
    expect(m.paSys).toBeLessThanOrEqual(30);
    expect(m.paDia).toBeGreaterThanOrEqual(7);
    expect(m.paDia).toBeLessThanOrEqual(14);
    let rvPeak = 0;
    for (const v of healthy.pRV) rvPeak = Math.max(rvPeak, v);
    expect(rvPeak).toBeGreaterThan(20);
    expect(rvPeak).toBeLessThan(32);
  });

  it('isovolumic contraction 40–60 ms, relaxation 60–100 ms', () => {
    expect(m.isovolumicContractionMs).toBeGreaterThanOrEqual(40);
    expect(m.isovolumicContractionMs).toBeLessThanOrEqual(60);
    expect(m.isovolumicRelaxationMs).toBeGreaterThanOrEqual(60);
    expect(m.isovolumicRelaxationMs).toBeLessThanOrEqual(100);
    // during them, LV volume does not change
    const v0 = sampleAt(healthy, ev(healthy, 'MC') + 2).vLV;
    const v1 = sampleAt(healthy, ev(healthy, 'AO') - 1).vLV;
    expect(Math.abs(v1 - v0)).toBeLessThan(0.5);
  });

  it('valve events in Wiggers order, timed by the ECG', () => {
    const names: CycleEventName[] = ['P', 'QRS', 'T', 'MC', 'AO', 'AC', 'MO', 'TC', 'PO', 'PC', 'TO'];
    for (const n of names) expect(healthy.events.filter((e) => e.name === n)).toHaveLength(1);
    const p = ev(healthy, 'P');
    const qrs = ev(healthy, 'QRS');
    expect(p).toBe(0);
    // S1 follows the QRS by the electromechanical delay
    expect(ahead(healthy, qrs, ev(healthy, 'MC'))).toBeGreaterThan(10);
    expect(ahead(healthy, qrs, ev(healthy, 'MC'))).toBeLessThan(80);
    // MC → AO → AC → MO around the circle, all within one cycle of the QRS
    const order = ['MC', 'AO', 'AC', 'MO'].map((n) => ahead(healthy, qrs, ev(healthy, n as CycleEventName)));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // Right heart: tricuspid closes after mitral, pulmonary opens before aortic, P2 after A2
    expect(ahead(healthy, qrs, ev(healthy, 'TC'))).toBeGreaterThanOrEqual(ahead(healthy, qrs, ev(healthy, 'MC')));
    expect(ahead(healthy, qrs, ev(healthy, 'PO'))).toBeLessThan(ahead(healthy, qrs, ev(healthy, 'AO')));
    const split = ahead(healthy, ev(healthy, 'AC'), ev(healthy, 'PC'));
    expect(split).toBeGreaterThan(0);
    expect(split).toBeLessThan(40);
    // S2 near the end of the T wave
    const tEnd = qrs + rhythmTiming('nsr', 72).qtInterval;
    expect(Math.abs(ev(healthy, 'AC') - tEnd)).toBeLessThan(60);
    // ejection ≈ 250–320 ms
    expect(ejectionTime(healthy)).toBeGreaterThan(250);
    expect(ejectionTime(healthy)).toBeLessThan(320);
  });

  it('atria contract after the P wave, ventricles after the QRS', () => {
    let laPeakAt = 0;
    let lvRiseAt = -1;
    for (let i = 0; i < healthy.durationMs; i++) {
      if (healthy.actLA[i] > healthy.actLA[laPeakAt]) laPeakAt = i;
      if (lvRiseAt < 0 && healthy.actLV[i] > 0.01) lvRiseAt = i;
    }
    const qrs = ev(healthy, 'QRS');
    expect(laPeakAt).toBeGreaterThan(60);
    expect(laPeakAt).toBeLessThanOrEqual(qrs + 20);
    expect(lvRiseAt).toBeGreaterThan(qrs);
    expect(lvRiseAt).toBeLessThan(qrs + 50);
    for (const a of [healthy.actLV, healthy.actLA, healthy.actRV, healthy.actRA]) {
      for (const v of a) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });

  it('coronary flow ≈ 4–5% of output and mostly diastolic', () => {
    const n = healthy.durationMs;
    let total = 0;
    let sys = 0;
    let sysN = 0;
    let dia = 0;
    let diaN = 0;
    const mc = ev(healthy, 'MC');
    const ac = ev(healthy, 'AC');
    for (let i = 0; i < n; i++) {
      total += healthy.qCor[i];
      if (ahead(healthy, mc, i) < ahead(healthy, mc, ac)) {
        sys += healthy.qCor[i];
        sysN++;
      } else {
        dia += healthy.qCor[i];
        diaN++;
      }
    }
    const mlMin = (total / n) * 60;
    expect(mlMin).toBeGreaterThan(150);
    expect(mlMin).toBeLessThan(350);
    expect(dia / diaN).toBeGreaterThan(2.5 * (sys / sysN));
  });
});

describe('conservation, steady state and sampling', () => {
  it('total blood volume is constant within 0.5% and equals the initial volume', () => {
    for (const r of [healthy, as, mr, hf, ex, simulate(heart.defaults, { rhythm: 'af' })]) {
      let min = Infinity;
      let max = -Infinity;
      for (const v of r.vTotal) {
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
      expect((max - min) / min).toBeLessThan(0.005);
      const K = circulationConstants;
      const v0 = K.la.v0 + K.lv.v0 + K.sa.v0 + K.sv.v0 + K.ra.v0 + K.rv.v0 + K.pa.v0 + K.pv.v0;
      const vi = Object.values(K.init).reduce((s, v) => s + v, 0);
      const expected = v0 + r.controls.preload * (vi - v0);
      expect(Math.abs(r.vTotal[0] - expected) / expected).toBeLessThan(0.005);
    }
  });

  it('over a cycle, what enters each ventricle leaves it (steady state)', () => {
    for (const r of [healthy, as, mr, hf, ex]) {
      let lvIn = 0;
      let lvOut = 0;
      let rvIn = 0;
      let rvOut = 0;
      for (let i = 0; i < r.durationMs; i++) {
        lvIn += r.qMV[i];
        lvOut += r.qAV[i];
        rvIn += r.qTV[i];
        rvOut += r.qPV[i];
      }
      expect(Math.abs(lvIn - lvOut) / 1000).toBeLessThan(1); // mL per beat
      expect(Math.abs(rvIn - rvOut) / 1000).toBeLessThan(1);
      // and the record joins up at its ends
      for (const c of ['vLV', 'vLA', 'vRV', 'vRA'] as const) expect(Math.abs(r[c][r.durationMs - 1] - r[c][0])).toBeLessThan(1);
    }
  });

  it('sampleAt interpolates and wraps around the record', () => {
    const r = healthy;
    const D = r.durationMs;
    const a = sampleAt(r, 123.5);
    for (const t of [123.5 + D, 123.5 + 3 * D, 123.5 - D, 123.5 - 5 * D]) {
      const b = sampleAt(r, t);
      for (const c of CHANNELS) expect(b[c]).toBeCloseTo(a[c], 4);
      expect(b.t).toBeCloseTo(123.5, 6);
    }
    expect(a.pLV).toBeCloseTo((r.pLV[123] + r.pLV[124]) / 2, 4);
    expect(sampleAt(r, 0).vLV).toBeCloseTo(r.vLV[0], 5);
    // between the last sample and the first
    const end = sampleAt(r, D - 0.5);
    expect(end.vLV).toBeCloseTo((r.vLV[D - 1] + r.vLV[0]) / 2, 4);
    expect(sampleAt(r, -0.5).vLV).toBeCloseTo(end.vLV, 4);
  });

  it('is deterministic and leaks nothing between calls', () => {
    const again = simulate(heart.defaults);
    simulate(preset('hfref'));
    const third = simulate(heart.defaults);
    expect(again.metrics).toEqual(healthy.metrics);
    expect(third.metrics).toEqual(healthy.metrics);
  });

  it('runs in under 300 ms per call', () => {
    simulate(heart.defaults);
    const cases: [CirculationControls, RhythmId][] = [
      ...heart.presets.map((p) => [p.controls, 'nsr'] as [CirculationControls, RhythmId]),
      [heart.defaults, 'af'],
      [{ ...heart.defaults, heartRate: 40 }, 'nsr'],
      [{ ...heart.defaults, heartRate: 180 }, 'af']
    ];
    for (const [c, rhythm] of cases) {
      const t0 = performance.now();
      simulate(c, { rhythm });
      expect(performance.now() - t0).toBeLessThan(300);
    }
  });

  it('stays finite across the slider ranges', () => {
    const { ranges } = heart;
    const corners: CirculationControls[] = [];
    for (const hr of ranges.heartRate) for (const pre of ranges.preload) for (const aft of ranges.afterload) for (const con of ranges.contractility) {
      corners.push({ heartRate: hr, preload: pre, afterload: aft, contractility: con, aorticStenosis: 0, mitralRegurgitation: 0 });
    }
    corners.push({ ...heart.defaults, aorticStenosis: 1 }, { ...heart.defaults, mitralRegurgitation: 1 }, { ...heart.defaults, heartRate: Number.NaN });
    for (const c of corners) {
      const r = simulate(c);
      for (const v of Object.values(r.metrics)) expect(Number.isFinite(v)).toBe(true);
      for (const ch of ['pLV', 'pAo', 'vLV', 'qMV', 'qAV'] as const) for (const v of r[ch]) expect(Number.isFinite(v)).toBe(true);
    }
  });
});

describe('presets change the physiology in the textbook direction', () => {
  it('aortic stenosis: LV systolic pressure well above aortic, longer ejection, narrower pulse pressure', () => {
    expect(as.metrics.peakAorticGradient).toBeGreaterThanOrEqual(40);
    expect(as.metrics.lvSysPeak - as.metrics.aoSys).toBeGreaterThanOrEqual(30);
    expect(as.metrics.lvSysPeak).toBeGreaterThan(healthy.metrics.lvSysPeak + 30);
    expect(ejectionTime(as)).toBeGreaterThan(ejectionTime(healthy) + 10);
    expect(as.metrics.aoSys - as.metrics.aoDia).toBeLessThan(healthy.metrics.aoSys - healthy.metrics.aoDia - 3);
  });

  it('mitral regurgitation: no isovolumic contraction, large v wave, RF > 0.3, lower forward SV', () => {
    expect(healthy.metrics.isovolumicContractionMs).toBeGreaterThan(30);
    expect(mr.metrics.isovolumicContractionMs).toBeLessThan(5);
    expect(mr.metrics.laVWave).toBeGreaterThan(healthy.metrics.laVWave + 5);
    expect(mr.metrics.regurgitantFraction).toBeGreaterThan(0.3);
    expect(forwardSv(mr)).toBeLessThan(forwardSv(healthy) - 5);
    expect(mr.metrics.co).toBeLessThan(healthy.metrics.co);
    // backward flow appears as negative mitral flow during systole
    let minQ = 0;
    for (const v of mr.qMV) minQ = Math.min(minQ, v);
    expect(minQ).toBeLessThan(-50);
  });

  it('HFrEF: EF < 40%, dilated LV, high filling pressures, low output', () => {
    expect(hf.metrics.ef).toBeLessThan(40);
    expect(hf.metrics.edv).toBeGreaterThan(healthy.metrics.edv);
    expect(hf.metrics.esv).toBeGreaterThan(healthy.metrics.esv);
    expect(hf.metrics.lvEdp).toBeGreaterThan(healthy.metrics.lvEdp + 4);
    expect(hf.metrics.laMean).toBeGreaterThan(healthy.metrics.laMean + 3);
    expect(hf.metrics.co).toBeLessThan(healthy.metrics.co);
    expect(hf.metrics.sv).toBeLessThan(healthy.metrics.sv);
  });

  it('exercise: faster, CO ≥ 10 L/min, higher systolic pressure and EF, shorter diastole', () => {
    expect(ex.metrics.hr).toBeGreaterThan(healthy.metrics.hr + 30);
    expect(ex.metrics.co).toBeGreaterThanOrEqual(10);
    expect(ex.metrics.aoSys).toBeGreaterThan(healthy.metrics.aoSys);
    expect(ex.metrics.ef).toBeGreaterThan(healthy.metrics.ef);
    expect(diastole(ex)).toBeLessThan(diastole(healthy) - 100);
  });

  it('every preset has 2–4 findings', () => {
    for (const p of heart.presets) {
      expect(p.findings.length).toBeGreaterThanOrEqual(2);
      expect(p.findings.length).toBeLessThanOrEqual(4);
    }
  });
});

describe('rhythms drive the mechanics', () => {
  it('first-degree AV block: ventricles contract later after the P wave', () => {
    const r = simulate(heart.defaults, { rhythm: 'av-block-1' });
    expect(ev(r, 'QRS') - ev(r, 'P')).toBeGreaterThan(200);
    expect(ahead(r, ev(r, 'QRS'), ev(r, 'MC'))).toBeLessThan(80);
    expect(ev(r, 'MC')).toBeGreaterThan(ev(healthy, 'MC') + 60);
  });

  it('LBBB: late LV contraction, prolonged pre-ejection, reversed S2 split', () => {
    const r = simulate(heart.defaults, { rhythm: 'lbbb' });
    const qrsToAo = (x: CycleResult) => ahead(x, ev(x, 'QRS'), ev(x, 'AO'));
    expect(qrsToAo(r)).toBeGreaterThan(qrsToAo(healthy) + 30);
    // A2 after P2 (paradoxical splitting)
    expect(ahead(r, ev(r, 'PC'), ev(r, 'AC'))).toBeLessThan(100);
    expect(ahead(r, ev(r, 'PC'), ev(r, 'AC'))).toBeGreaterThan(10);
  });

  it('AF: no atrial contraction, irregular beats, record starts 160 ms before the first QRS', () => {
    const r = simulate(heart.defaults, { rhythm: 'af', seed: 3 });
    expect(r.beatStartsMs.length).toBeGreaterThanOrEqual(6);
    expect(r.beatStartsMs[0]).toBe(0);
    for (const v of r.actLA) expect(v).toBe(0);
    for (const v of r.actRA) expect(v).toBe(0);
    expect(r.events.some((e) => e.name === 'P')).toBe(false);
    const qrs = r.events.filter((e) => e.name === 'QRS');
    expect(qrs).toHaveLength(r.beatStartsMs.length);
    qrs.forEach((e) => expect(e.tMs).toBe(r.beatStartsMs[e.beat] + 160));
    // beat-to-beat stroke volume varies with the preceding RR interval
    const sv = r.beatStartsMs.map((s, b) => {
      const e = b + 1 < r.beatStartsMs.length ? r.beatStartsMs[b + 1] : r.durationMs;
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = s; i < e; i++) {
        lo = Math.min(lo, r.vLV[i]);
        hi = Math.max(hi, r.vLV[i]);
      }
      return hi - lo;
    });
    expect(Math.max(...sv) - Math.min(...sv)).toBeGreaterThan(3);
    // losing the atrial kick lowers output a little
    expect(r.metrics.co).toBeLessThan(healthy.metrics.co);
    expect(r.metrics.hr).toBeCloseTo(72, 0);
  });
});

describe('heart sounds', () => {
  it('S1 and S2 every beat; murmurs only with valve disease; S3 in HFrEF', () => {
    const kinds = (r: CycleResult) => heartSoundSchedule(r).map((e) => e.kind);
    expect(kinds(healthy).sort()).toEqual(['S1', 'S2']);
    expect(kinds(as)).toContain('ejection-murmur');
    expect(kinds(as)).not.toContain('holosystolic-murmur');
    expect(kinds(mr)).toContain('holosystolic-murmur');
    expect(kinds(mr)).not.toContain('ejection-murmur');
    expect(kinds(hf)).toContain('S3');
    expect(kinds(ex)).not.toContain('S3');
    const s1 = heartSoundSchedule(healthy).find((e) => e.kind === 'S1')!;
    expect(s1.tMs).toBeCloseTo(ev(healthy, 'MC'), 0);
    // the ejection murmur lies between S1 and S2 and is crescendo–decrescendo
    const m = heartSoundSchedule(as).find((e) => e.kind === 'ejection-murmur')!;
    expect(m.tMs).toBeCloseTo(ev(as, 'AO'), 0);
    const env = Array.from(m.envelope!);
    const peakAt = env.indexOf(Math.max(...env));
    expect(peakAt).toBeGreaterThan(env.length * 0.15);
    expect(peakAt).toBeLessThan(env.length * 0.85);
    // first-degree AV block softens S1
    const avb = simulate(heart.defaults, { rhythm: 'av-block-1' });
    const s1Avb = heartSoundSchedule(avb).find((e) => e.kind === 'S1')!;
    expect(s1Avb.intensity).toBeLessThan(s1.intensity * 0.8);
  });
});
