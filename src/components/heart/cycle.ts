/**
 * Shared cardiac-cycle state for the heart page: the simulated record for the
 * current controls (memoised, so the 3D model, the Wiggers diagram, the PV
 * loop and the sounds all read the same numbers) and a playhead clock that
 * ticks every frame without re-rendering React.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { useAtlas } from '~/atlas/context';
import type { CirculationControls, RhythmId } from '~/config/lamina.config';
import { simulate, type CycleResult } from '~/sim/circulation';

const cache = new Map<string, CycleResult>();

export function cycleFor(controls: CirculationControls, rhythm: RhythmId): CycleResult {
  const key = JSON.stringify([controls.heartRate, controls.preload, controls.afterload, controls.contractility, controls.aorticStenosis, controls.mitralRegurgitation, rhythm]);
  let r = cache.get(key);
  if (!r) {
    r = simulate(controls, { rhythm });
    cache.set(key, r);
    if (cache.size > 24) cache.delete(cache.keys().next().value as string);
  }
  return r;
}

/** The record for the page's current controls and rhythm. */
export function useCycle(): CycleResult {
  const controls = useAtlas((s) => s.controls);
  const rhythm = useAtlas((s) => s.rhythm);
  return useMemo(() => cycleFor(controls, rhythm), [controls, rhythm]);
}

type Tick = (t: number) => void;

/** Playhead in ms within the current record. One per page (there is only one heart on screen). */
export const heartClock = {
  t: 0,
  listeners: new Set<Tick>(),
  /** set by the driver: move the playhead (scrubbing) */
  seeker: null as Tick | null,
  seek(t: number) {
    if (this.seeker) this.seeker(t);
    else this.set(t);
  },
  set(t: number) {
    this.t = t;
    for (const l of this.listeners) l(t);
  },
  subscribe(l: Tick) {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  }
};

/** A throttled React view of the playhead (for text readouts, ~10 Hz). */
export function usePlayheadCoarse(stepMs = 100): number {
  return useSyncExternalStore(
    (cb) => {
      let last = -1;
      return heartClock.subscribe((t) => {
        const q = Math.floor(t / stepMs);
        if (q !== last) {
          last = q;
          cb();
        }
      });
    },
    () => Math.floor(heartClock.t / stepMs) * stepMs,
    () => 0
  );
}

/** Linear sample of a channel at record time t (ms), wrapping. */
export function sample(arr: Float32Array, dtMs: number, t: number): number {
  const n = arr.length;
  const x = t / dtMs;
  const i = Math.floor(x);
  const f = x - i;
  const a = arr[((i % n) + n) % n];
  const b = arr[(((i + 1) % n) + n) % n];
  return a + (b - a) * f;
}
