import { describe, expect, it } from 'vitest';
import { END_PLATE_REST_MV, SynapseSim, type VesicleState } from '~/sim/synapse';

interface Sample {
  t: number;
  v: number;
  open: number;
  cleft: number;
  states: VesicleState[];
}

function run(sim: SynapseSim, ms: number, dt = 0.05): Sample[] {
  const out: Sample[] = [];
  for (let t = 0; t < ms; t += dt) {
    sim.step(dt);
    out.push({ t: sim.timeMs, v: sim.vPost, open: sim.receptorOpen, cleft: sim.cleftTransmitter, states: sim.vesicles.map((v) => v.state) });
  }
  return out;
}

function peak(samples: Sample[], key: 'v' | 'open' | 'cleft'): { value: number; t: number } {
  return samples.reduce((best, s) => (s[key] > best.value ? { value: s[key], t: s.t } : best), { value: -Infinity, t: 0 });
}

describe('SynapseSim', () => {
  it('rests without a spike', () => {
    const sim = new SynapseSim();
    const s = run(sim, 20);
    expect(s.every((x) => x.v === END_PLATE_REST_MV && x.open === 0 && x.cleft === 0)).toBe(true);
    expect(sim.vesicles.every((v) => v.state === 'docked')).toBe(true);
  });

  it('a spike produces an end-plate potential that rises and decays back toward rest', () => {
    const sim = new SynapseSim();
    sim.spike();
    const s = run(sim, 40);
    const p = peak(s, 'v');
    expect(p.value - END_PLATE_REST_MV).toBeGreaterThan(15);
    expect(p.t).toBeGreaterThan(0.5);
    expect(p.t).toBeLessThan(5);
    expect(s[s.length - 1].v - END_PLATE_REST_MV).toBeLessThan(1);
    // monotonic decay after the peak
    const after = s.filter((x) => x.t > p.t);
    for (let i = 1; i < after.length; i++) expect(after[i].v).toBeLessThanOrEqual(after[i - 1].v + 1e-9);
  });

  it('transmitter appears then is cleared; receptors open then close', () => {
    const sim = new SynapseSim();
    sim.spike();
    const s = run(sim, 20);
    const c = peak(s, 'cleft');
    const o = peak(s, 'open');
    expect(c.value).toBeGreaterThan(0.05);
    expect(c.value).toBeLessThanOrEqual(1);
    expect(o.value).toBeGreaterThan(0.1);
    expect(o.value).toBeLessThanOrEqual(1);
    expect(o.t).toBeGreaterThan(c.t); // receptors lag the transmitter
    expect(s[s.length - 1].cleft).toBeLessThan(1e-3);
    expect(s[s.length - 1].open).toBeLessThan(0.01);
  });

  it('vesicles fuse, release, recycle and redock', () => {
    const sim = new SynapseSim();
    sim.spike();
    const s = run(sim, 80, 0.01);
    const seen = (state: VesicleState) => s.some((x) => x.states.includes(state));
    expect(seen('fusing')).toBe(true);
    expect(seen('released')).toBe(true);
    expect(seen('recycling')).toBe(true);
    expect(sim.vesicles.every((v) => v.state === 'docked')).toBe(true);
    for (const v of sim.vesicles) {
      expect(v.x).toBeGreaterThanOrEqual(0);
      expect(v.x).toBeLessThanOrEqual(1);
      expect(v.y).toBeGreaterThanOrEqual(0);
      expect(v.y).toBeLessThanOrEqual(1);
    }
  });

  it('releases the expected number of vesicles deterministically, and more with higher probability', () => {
    const released = (p: number) => {
      const sim = new SynapseSim({ releaseProbability: p });
      sim.spike();
      const ids = new Set<number>();
      for (let i = 0; i < 300; i++) {
        sim.step(0.01);
        for (const v of sim.vesicles) if (v.state !== 'docked') ids.add(v.id);
      }
      return ids.size;
    };
    expect(released(0.3)).toBe(3);
    expect(released(1)).toBe(10);
    expect(released(0)).toBe(0);
  });

  it('is reproducible with a seed', () => {
    const trace = (seed: number) => {
      const sim = new SynapseSim({ seed });
      const out: number[] = [];
      for (let k = 0; k < 5; k++) {
        sim.spike();
        out.push(...run(sim, 10).map((x) => x.v));
      }
      return out;
    };
    expect(trace(7)).toEqual(trace(7));
  });

  it('depresses with depletion and recovers; reset restores rest', () => {
    const sim = new SynapseSim({ releaseProbability: 0.5 });
    sim.spike();
    const first = peak(run(sim, 5), 'open').value;
    sim.spike(); // 5 ms later: half the sites are still recycling
    const second = peak(run(sim, 5), 'open').value;
    expect(second).toBeLessThan(first);
    sim.reset();
    expect(sim.timeMs).toBe(0);
    expect(sim.vPost).toBe(END_PLATE_REST_MV);
    expect(sim.vesicles.every((v) => v.state === 'docked')).toBe(true);
  });
});
