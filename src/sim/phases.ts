/**
 * The six phases of the cardiac cycle, read from a simulated record's valve
 * events: atrial systole (P onset to mitral closure), isovolumic contraction
 * (mitral closure to aortic opening), ejection (aortic opening to closure),
 * isovolumic relaxation (aortic closure to mitral opening), rapid filling
 * (mitral opening until early inflow has fallen to a quarter of its peak) and
 * diastasis (from there to the next beat).
 */
import type { CycleEventName, CycleResult } from './circulation';

export type CyclePhaseId = 'atrial-systole' | 'isovolumic-contraction' | 'ejection' | 'isovolumic-relaxation' | 'rapid-filling' | 'diastasis';

export interface PhaseWindow {
  id: CyclePhaseId;
  label: string;
  /** ms from the record start */
  start: number;
  end: number;
}

export const PHASE_LABELS: Record<CyclePhaseId, string> = {
  'atrial-systole': 'Atrial systole',
  'isovolumic-contraction': 'Isovolumic contraction',
  ejection: 'Ejection',
  'isovolumic-relaxation': 'Isovolumic relaxation',
  'rapid-filling': 'Rapid filling',
  diastasis: 'Diastasis'
};

/** Phase windows of one beat (default: the first beat of the record). */
export function phaseWindows(r: CycleResult, beat = 0): PhaseWindow[] {
  const start = r.beatStartsMs[beat] ?? 0;
  const next = r.beatStartsMs[beat + 1] ?? r.durationMs;
  const ev = (name: CycleEventName) => r.events.find((e) => e.beat === beat && e.name === name)?.tMs;
  const mc = ev('MC');
  const ao = ev('AO');
  const ac = ev('AC');
  const mo = ev('MO');
  if (mc === undefined || ao === undefined || ac === undefined || mo === undefined) return [];
  // end of rapid filling: early mitral inflow falls to a quarter of its peak
  const i0 = Math.round(mo / r.dtMs);
  const i1 = Math.min(Math.round(next / r.dtMs), r.qMV.length);
  let peak = 0;
  let iPeak = i0;
  for (let i = i0; i < i1; i++) {
    if (r.qMV[i] > peak) {
      peak = r.qMV[i];
      iPeak = i;
    }
    // stop at the first trough after the E wave (the A wave comes later)
    if (peak > 0 && r.qMV[i] < peak * 0.25) break;
  }
  let rfEnd = iPeak;
  while (rfEnd < i1 && r.qMV[rfEnd] > peak * 0.25) rfEnd++;
  const rf = Math.min(rfEnd * r.dtMs, next);
  // with no P wave (AF) atrial systole has no window
  const af = r.rhythm === 'af';
  const windows: PhaseWindow[] = [
    { id: 'atrial-systole', label: PHASE_LABELS['atrial-systole'], start: af ? mc : start, end: mc },
    { id: 'isovolumic-contraction', label: PHASE_LABELS['isovolumic-contraction'], start: mc, end: ao },
    { id: 'ejection', label: PHASE_LABELS.ejection, start: ao, end: ac },
    { id: 'isovolumic-relaxation', label: PHASE_LABELS['isovolumic-relaxation'], start: ac, end: mo },
    { id: 'rapid-filling', label: PHASE_LABELS['rapid-filling'], start: mo, end: rf },
    { id: 'diastasis', label: PHASE_LABELS.diastasis, start: rf, end: next }
  ];
  return windows;
}

/** The phase containing record time t (ms). */
export function phaseAt(windows: PhaseWindow[], t: number): PhaseWindow | null {
  for (const w of windows) if (t >= w.start && t < w.end) return w;
  return null;
}
