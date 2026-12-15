import { describe, expect, it } from 'vitest';
import { config, type NeuronControls } from '~/config/lamina.config';
import { NeuronSim, measureConduction, neuronLayout, runTrace, thresholdCurrent } from '~/sim/neuron';

const defaults: NeuronControls = { ...config.simulation.neuron.defaults };
const soma = neuronLayout.compartments.find((c) => c.kind === 'soma')!.index;
/** A node a few internodes from the soma: a spike counted here has really propagated. */
const probeNode = neuronLayout.nodeIndices[2];

function max(a: Float32Array): number {
  let m = -Infinity;
  for (const x of a) m = Math.max(m, x);
  return m;
}

/** Number of upward crossings of `level` (mV). */
function spikes(a: Float32Array, level = 0): number {
  let n = 0;
  for (let i = 1; i < a.length; i++) if (a[i - 1] < level && a[i] >= level) n++;
  return n;
}

/** Spikes at the probe node for a list of soma pulses `[tMs, amplitude]`. */
function spikeCount(stimuli: [number, number][], controls: NeuronControls = defaults, durationMs = 40): number {
  const r = runTrace(controls, { durationMs, stimuli: stimuli.map(([tMs, amplitude]) => ({ tMs, amplitude })), record: [probeNode] });
  return spikes(r.v[0]);
}

/** Full width at half amplitude (ms) of the first spike in a trace. */
function halfWidth(t: Float32Array, v: Float32Array): number {
  const rest = v[0];
  const half = (max(v) + rest) / 2;
  let up = NaN;
  for (let i = 1; i < v.length; i++) {
    if (Number.isNaN(up) && v[i - 1] < half && v[i] >= half) up = t[i];
    else if (!Number.isNaN(up) && v[i - 1] >= half && v[i] < half) return t[i] - up;
  }
  return NaN;
}

describe('layout', () => {
  it('orders compartments proximal → distal with the soma at x = 0', () => {
    const kinds = neuronLayout.compartments.map((c) => c.kind);
    expect(kinds[0]).toBe('dendrite');
    expect(kinds.indexOf('soma')).toBeGreaterThan(kinds.lastIndexOf('dendrite'));
    expect(kinds.indexOf('hillock')).toBe(kinds.indexOf('soma') + 1);
    expect(kinds.indexOf('internode')).toBeGreaterThan(kinds.lastIndexOf('hillock'));
    expect(neuronLayout.compartments[soma].xUm).toBe(0);
    neuronLayout.compartments.forEach((c, i) => {
      expect(c.index).toBe(i);
      if (i > 0) expect(c.xUm).toBeGreaterThan(neuronLayout.compartments[i - 1].xUm);
    });
    expect(neuronLayout.nodeIndices.length).toBeGreaterThanOrEqual(6);
    for (const i of neuronLayout.nodeIndices) expect(neuronLayout.compartments[i].kind).toBe('node');
  });
});

describe('NeuronSim', () => {
  it('rests near −70 mV without stimulus for 50 ms', () => {
    const sim = new NeuronSim(defaults);
    sim.step(50);
    expect(sim.timeMs).toBeCloseTo(50, 6);
    for (const v of sim.v) {
      expect(v).toBeGreaterThan(-72);
      expect(v).toBeLessThan(-68);
    }
  });

  it('fires at 1.5× threshold with a soma peak of +30…+40 mV, not at 0.5×', () => {
    const fire = runTrace(defaults, { durationMs: 10, stimuli: [{ tMs: 0, amplitude: 1.5 }], record: [soma, probeNode], sampleMs: 0.005 });
    expect(max(fire.v[0])).toBeGreaterThan(30);
    expect(max(fire.v[0])).toBeLessThan(40);
    expect(spikes(fire.v[1])).toBe(1);

    const sub = runTrace(defaults, { durationMs: 10, stimuli: [{ tMs: 0, amplitude: 0.5 }], record: [soma, probeNode] });
    expect(max(sub.v[0])).toBeLessThan(-50);
    expect(spikes(sub.v[1])).toBe(0);
  });

  it('a 1× stimulus fires from rest and 0.95× does not', () => {
    expect(spikeCount([[0, 1]])).toBe(1);
    expect(spikeCount([[0, 0.95]])).toBe(0);
  });

  it('is absolutely refractory: a 3× stimulus 1 ms after the first fails', () => {
    expect(spikeCount([[0, 1.5], [1, 3]])).toBe(1);
    expect(spikeCount([[0, 1.5], [1, 4]])).toBe(1);
  });

  it('is relatively refractory at 4–5 ms and recovers by 20 ms', () => {
    for (const dt of [4, 5]) {
      expect(spikeCount([[0, 1.5], [dt, 1]])).toBe(1);
      expect(spikeCount([[0, 1.5], [dt, 3]])).toBe(2);
    }
    expect(spikeCount([[0, 1.5], [20, 1]])).toBe(2);
  });

  it('gates faster when warmer (narrower spike)', () => {
    const width = (temperature: number) => {
      const r = runTrace({ ...defaults, temperature }, { durationMs: 10, stimuli: [{ tMs: 0, amplitude: 2 }], record: [probeNode], sampleMs: 0.005 });
      expect(spikes(r.v[0])).toBe(1);
      return halfWidth(r.t, r.v[0]);
    };
    const w30 = width(30);
    const w37 = width(37);
    const w40 = width(40);
    expect(w37).toBeLessThan(w30);
    expect(w40).toBeLessThan(w37);
  });

  it('does not fire with full Na block, even at the maximum stimulus', () => {
    const r = runTrace({ ...defaults, naBlock: 1 }, { durationMs: 10, stimuli: [{ tMs: 0, amplitude: 4 }], record: [soma, probeNode] });
    expect(max(r.v[0])).toBeLessThan(0);
    expect(spikes(r.v[1])).toBe(0);
  });

  it('reports inward Na and outward K current during the spike', () => {
    const sim = new NeuronSim(defaults);
    sim.stimulate(1.5);
    let minNa = 0;
    let maxK = 0;
    for (let i = 0; i < 200; i++) {
      sim.step(0.02);
      minNa = Math.min(minNa, sim.iNa[probeNode]);
      maxK = Math.max(maxK, sim.iK[probeNode]);
    }
    expect(minNa).toBeLessThan(-100);
    expect(maxK).toBeGreaterThan(10);
  });

  it('setControls keeps the state, reset returns to rest', () => {
    const sim = new NeuronSim(defaults);
    sim.stimulate(2);
    sim.step(1);
    const before = Float64Array.from(sim.v);
    sim.setControls({ temperature: 30, myelin: 'off' });
    expect(sim.timeMs).toBeCloseTo(1, 6);
    expect(Array.from(sim.v)).toEqual(Array.from(before));
    sim.step(5);
    sim.reset();
    expect(sim.timeMs).toBe(0);
    for (const v of sim.v) expect(v).toBe(-70);
  });

  it('stays finite at the extremes of every control', () => {
    for (const myelin of ['normal', 'thinned', 'off'] as const) {
      for (const temperature of [20, 42]) {
        for (const naBlock of [0, 1]) {
          const sim = new NeuronSim({ stimulus: 4, myelin, temperature, naBlock });
          for (let k = 0; k < 5; k++) {
            sim.stimulate(4, 3);
            sim.step(1.7);
          }
          sim.step(10);
          for (const arr of [sim.v, sim.m, sim.h, sim.n, sim.iNa, sim.iK]) for (const x of arr) expect(Number.isFinite(x)).toBe(true);
          for (const v of sim.v) {
            expect(v).toBeGreaterThan(-100);
            expect(v).toBeLessThan(80);
          }
        }
      }
    }
  });

  it('step(0.5) runs in < 4 ms', () => {
    const sim = new NeuronSim(defaults);
    sim.stimulate();
    for (let i = 0; i < 20; i++) sim.step(0.5);
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) sim.step(0.5);
    expect((performance.now() - t0) / 100).toBeLessThan(4);
  });
});

describe('thresholdCurrent', () => {
  it('is a positive, cached current that ignores naBlock', () => {
    const a = thresholdCurrent(defaults);
    expect(a).toBeGreaterThan(0);
    expect(Number.isFinite(a)).toBe(true);
    const t0 = performance.now();
    expect(thresholdCurrent({ ...defaults, stimulus: 3, naBlock: 0.5 })).toBe(a);
    expect(performance.now() - t0).toBeLessThan(5);
  });
});

describe('measureConduction', () => {
  it('conducts faster with myelin; thinned myelin is slower or blocks', () => {
    const normal = measureConduction(defaults);
    const off = measureConduction({ ...defaults, myelin: 'off' });
    const thinned = measureConduction({ ...defaults, myelin: 'thinned' });
    expect(normal.blocked).toBe(false);
    expect(off.blocked).toBe(false);
    expect(normal.velocityMps!).toBeGreaterThan(20); // tens of m/s
    expect(normal.velocityMps!).toBeLessThan(100);
    expect(off.velocityMps!).toBeGreaterThan(0.8); // ≈ 1–3 m/s unmyelinated
    expect(off.velocityMps!).toBeLessThan(3.5);
    expect(normal.velocityMps!).toBeGreaterThan(off.velocityMps!);
    expect(thinned.blocked || thinned.velocityMps! < normal.velocityMps!).toBe(true);
    expect(normal.arrivalMs).toHaveLength(neuronLayout.nodeIndices.length);
    for (let k = 1; k < normal.arrivalMs.length; k++) expect(normal.arrivalMs[k]).toBeGreaterThan(normal.arrivalMs[k - 1]);
  });

  it('thinned myelin fails with heat (Uhthoff) and with partial Na block; normal myelin does not', () => {
    expect(measureConduction({ ...defaults, myelin: 'thinned', temperature: 42 }).blocked).toBe(true);
    expect(measureConduction({ ...defaults, myelin: 'thinned', naBlock: 0.3 }).blocked).toBe(true);
    expect(measureConduction({ ...defaults, temperature: 42 }).blocked).toBe(false);
    expect(measureConduction({ ...defaults, naBlock: 0.3 }).blocked).toBe(false);
  });

  it('reports a block with NaN arrivals when Na channels are fully blocked', () => {
    const r = measureConduction({ ...defaults, naBlock: 1 });
    expect(r.blocked).toBe(true);
    expect(r.velocityMps).toBeNull();
    expect(r.arrivalMs.every(Number.isNaN)).toBe(true);
  });

  it('runs in < 1 s', () => {
    const t0 = performance.now();
    measureConduction({ ...defaults, myelin: 'off', temperature: 21.37 });
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});
