/**
 * Physiology charts for the heart page: the Wiggers diagram, the
 * pressure–volume loop, an ECG strip, the circulation loop schematic and the
 * coronary flow trace. Every chart reads the same simulated record and the
 * same playhead (heartClock); the cursor moves without re-rendering React.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { CycleResult } from '~/sim/circulation';
import { heartSoundSchedule } from '~/sim/heartSounds';
import { phaseAt, type PhaseWindow } from '~/sim/phases';
import { heartClock, sample } from './cycle';

const fmt = (n: number, d = 0) => n.toFixed(d);

function pathOf(arr: Float32Array, dtMs: number, x: (t: number) => number, y: (v: number) => number, maxPts = 420) {
  const n = arr.length;
  const step = Math.max(1, Math.floor(n / maxPts));
  let d = '';
  for (let i = 0; i < n; i += step) d += `${i ? 'L' : 'M'}${x(i * dtMs).toFixed(1)},${y(arr[i]).toFixed(1)}`;
  d += `L${x(n * dtMs).toFixed(1)},${y(arr[0]).toFixed(1)}`;
  return d;
}

function extent(arr: Float32Array) {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < arr.length; i++) {
    if (arr[i] < lo) lo = arr[i];
    if (arr[i] > hi) hi = arr[i];
  }
  return [lo, hi] as const;
}

/** Subscribe an imperative cursor updater to the playhead. */
function usePlayhead(update: (t: number) => void) {
  const ref = useRef(update);
  ref.current = update;
  useEffect(() => {
    ref.current(heartClock.t);
    return heartClock.subscribe((t) => ref.current(t));
  }, []);
}

/** Pointer scrubbing and keyboard stepping over a time axis. */
function useScrub(duration: number, toT: (clientX: number, el: SVGSVGElement) => number, onScrubStart?: () => void) {
  const dragging = useRef(false);
  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onScrubStart?.();
    heartClock.seek(toT(e.clientX, e.currentTarget));
  };
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (dragging.current) heartClock.seek(toT(e.clientX, e.currentTarget));
  };
  const onPointerUp = () => {
    dragging.current = false;
  };
  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    const step = e.shiftKey ? 50 : 10;
    let t = heartClock.t;
    if (e.key === 'ArrowRight') t += step;
    else if (e.key === 'ArrowLeft') t -= step;
    else if (e.key === 'Home') t = 0;
    else if (e.key === 'End') t = duration - 1;
    else return;
    e.preventDefault();
    onScrubStart?.();
    heartClock.seek(((t % duration) + duration) % duration);
  };
  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onKeyDown };
}

/* -------------------------------------------------------------------------- */
/* Wiggers diagram                                                            */
/* -------------------------------------------------------------------------- */

const W = 320;
const L = 30;
const R = 8;

export function Wiggers({ result: r, windows, onScrubStart }: { result: CycleResult; windows: PhaseWindow[]; onScrubStart?: () => void }) {
  const D = r.durationMs;
  const x = (t: number) => L + (t / D) * (W - L - R);
  const rows = { phase: [0, 14], ecg: [18, 52], p: [58, 182], v: [192, 240], s: [246, 260], axis: [262, 274] } as const;
  const H = 276;
  const model = useMemo(() => {
    const [eLo, eHi] = extent(r.ecg);
    const ey = (v: number) => rows.ecg[1] - ((v - eLo) / Math.max(eHi - eLo, 1e-6)) * (rows.ecg[1] - rows.ecg[0]);
    const pTop = Math.ceil((Math.max(r.metrics.lvSysPeak, r.metrics.aoSys) + 8) / 20) * 20;
    const py = (v: number) => rows.p[1] - (Math.max(0, v) / pTop) * (rows.p[1] - rows.p[0]);
    const [vLo, vHi] = extent(r.vLV);
    const v0 = Math.floor((vLo - 5) / 10) * 10;
    const v1 = Math.ceil((vHi + 5) / 10) * 10;
    const vy = (v: number) => rows.v[1] - ((v - v0) / (v1 - v0)) * (rows.v[1] - rows.v[0]);
    const pTicks: number[] = [];
    for (let p = 0; p <= pTop; p += pTop > 160 ? 40 : 40) pTicks.push(p);
    const sounds = heartSoundSchedule(r);
    return {
      ecg: pathOf(r.ecg, r.dtMs, x, ey),
      la: pathOf(r.pLA, r.dtMs, x, py),
      lv: pathOf(r.pLV, r.dtMs, x, py),
      ao: pathOf(r.pAo, r.dtMs, x, py),
      vol: pathOf(r.vLV, r.dtMs, x, vy),
      py,
      vy,
      pTop,
      pTicks,
      v0,
      v1,
      sounds
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);

  const cursor = useRef<SVGLineElement>(null);
  const [hover, setHover] = useState<{ t: number; px: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [now, setNow] = useState(0);
  usePlayhead((t) => {
    cursor.current?.setAttribute('x1', String(x(t)));
    cursor.current?.setAttribute('x2', String(x(t)));
    setNow((prev) => (Math.abs(prev - t) > 40 || t < prev ? Math.round(t / 10) * 10 : prev));
  });
  const toT = (clientX: number, el: SVGSVGElement) => {
    const b = el.getBoundingClientRect();
    const sx = ((clientX - b.left) / b.width) * W;
    return Math.min(D - 1, Math.max(0, ((sx - L) / (W - L - R)) * D));
  };
  const scrub = useScrub(D, toT, onScrubStart);
  const phaseNow = phaseAt(windows, now);

  // direct labels: aorta and LA at the right end of their traces, LV above its systolic peak
  const endT = D - 1;
  let iPeak = 0;
  for (let i = 0; i < r.pLV.length; i++) if (r.pLV[i] > r.pLV[iPeak]) iPeak = i;
  const labels: { key: string; text: string; x: number; y: number; anchor: 'end' | 'middle' }[] = [
    { key: 'ao', text: 'Aorta', x: W - R - 2, y: model.py(sample(r.pAo, r.dtMs, endT)) - 3, anchor: 'end' },
    { key: 'lv', text: 'LV', x: x(iPeak * r.dtMs), y: model.py(r.pLV[iPeak]) - 4, anchor: 'middle' },
    { key: 'la', text: 'LA', x: W - R - 2, y: model.py(sample(r.pLA, r.dtMs, endT)) - 3, anchor: 'end' }
  ];

  return (
    <figure className='relative'>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className='w-full touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-lm-accent'
        role='slider'
        tabIndex={0}
        aria-label='Wiggers diagram: drag or use the arrow keys to move the playhead'
        aria-valuemin={0}
        aria-valuemax={Math.round(D)}
        aria-valuenow={now}
        aria-valuetext={`${now} ms${phaseNow ? `, ${phaseNow.label}` : ''}`}
        onPointerLeave={() => setHover(null)}
        {...scrub}
        onPointerMove={(e) => {
          scrub.onPointerMove(e);
          const t = toT(e.clientX, e.currentTarget);
          setHover({ t, px: e.clientX - e.currentTarget.getBoundingClientRect().left });
        }}
      >
        {/* phase bands: isovolumic phases shaded */}
        {windows.map((w) => {
          const x0 = x(w.start);
          const x1 = x(w.end);
          const iso = w.id === 'isovolumic-contraction' || w.id === 'isovolumic-relaxation';
          const short = { 'atrial-systole': 'Atr', 'isovolumic-contraction': 'IVC', ejection: 'Ejection', 'isovolumic-relaxation': 'IVR', 'rapid-filling': 'Filling', diastasis: 'Diastasis' }[w.id];
          const fits = x1 - x0 > short.length * 4.6 + 4;
          return (
            <g key={w.id}>
              {iso ? <rect x={x0} y={rows.phase[1]} width={Math.max(0, x1 - x0)} height={rows.v[1] - rows.phase[1]} fill='var(--lm-accent-soft)' /> : null}
              <line x1={x0} x2={x0} y1={rows.phase[0] + 2} y2={rows.v[1]} stroke='var(--lm-line)' strokeWidth={1} />
              {fits ? (
                <text x={(x0 + x1) / 2} y={rows.phase[1] - 4} textAnchor='middle' className='fill-lm-muted text-[8px]'>
                  {short}
                </text>
              ) : null}
            </g>
          );
        })}
        {/* ECG */}
        <text x={2} y={rows.ecg[0] + 9} className='fill-lm-muted text-[8px]'>
          ECG
        </text>
        <path d={model.ecg} fill='none' stroke='currentColor' strokeWidth={1.25} className='text-lm-ink' />
        {/* pressure axis */}
        {model.pTicks.map((p) => (
          <g key={p}>
            <line x1={L} x2={W - R} y1={model.py(p)} y2={model.py(p)} stroke='var(--lm-line)' strokeWidth={0.75} />
            <text x={L - 4} y={model.py(p) + 3} textAnchor='end' className='lm-num fill-lm-muted text-[8px]'>
              {p}
            </text>
          </g>
        ))}
        <text x={L + 3} y={rows.p[0] + 7} className='fill-lm-muted text-[8px]'>
          Pressure, mmHg
        </text>
        <path d={model.la} fill='none' stroke='var(--lm-series-la)' strokeWidth={1.5} />
        <path d={model.ao} fill='none' stroke='var(--lm-series-ao)' strokeWidth={1.5} />
        <path d={model.lv} fill='none' stroke='var(--lm-series-lv)' strokeWidth={1.5} />
        {labels.map((l) => (
          <text key={l.key} x={l.x} y={l.y} textAnchor={l.anchor} className='fill-lm-ink text-[8px] font-medium'>
            {l.text}
          </text>
        ))}
        {/* LV volume */}
        {[model.v0, model.v1].map((v) => (
          <text key={v} x={L - 4} y={model.vy(v) + 3} textAnchor='end' className='lm-num fill-lm-muted text-[8px]'>
            {v}
          </text>
        ))}
        <line x1={L} x2={W - R} y1={model.vy(model.v0)} y2={model.vy(model.v0)} stroke='var(--lm-line)' strokeWidth={0.75} />
        <path d={model.vol} fill='none' stroke='var(--lm-series-lv)' strokeWidth={1.5} strokeDasharray='0' />
        <text x={W - R - 2} y={rows.v[1] - 3} textAnchor='end' className='fill-lm-ink text-[8px] font-medium'>
          LV volume, mL
        </text>
        {/* heart sounds */}
        <text x={2} y={rows.s[1] - 3} className='fill-lm-muted text-[8px]'>
          Sounds
        </text>
        {model.sounds.map((s, i) =>
          s.kind === 'S1' || s.kind === 'S2' || s.kind === 'S3' ? (
            <g key={i}>
              <rect x={x(s.tMs % D) - 1} y={rows.s[0] + 2} width={2} height={rows.s[1] - rows.s[0] - 4} rx={1} className='fill-lm-ink' />
              <text x={x(s.tMs % D) + 3} y={rows.s[1] - 3} className='fill-lm-ink text-[8px]'>
                {s.kind}
              </text>
            </g>
          ) : (
            <rect key={i} x={x(s.tMs % D)} y={rows.s[0] + 4} width={Math.max(1, x(Math.min(D, (s.tMs % D) + s.durationMs)) - x(s.tMs % D))} height={rows.s[1] - rows.s[0] - 8} rx={2} fill='var(--lm-accent-soft)' stroke='var(--lm-accent)' strokeWidth={0.5}>
              <title>{s.kind === 'ejection-murmur' ? 'Ejection (crescendo–decrescendo) murmur' : 'Holosystolic murmur'}</title>
            </rect>
          )
        )}
        {/* time axis */}
        {(() => {
          const step = D > 2000 ? 1000 : 200;
          const ticks = Array.from({ length: Math.floor(D / step) + 1 }, (_, i) => i * step).filter((t) => x(D) - x(t) > 22 || t === 0);
          return ticks.map((t, i) => (
            <text key={t} x={x(t)} y={rows.axis[1]} textAnchor={i === 0 ? 'start' : 'middle'} className='lm-num fill-lm-muted text-[8px]'>
              {D > 2000 ? `${t / 1000}` : t}
              {i === ticks.length - 1 ? (D > 2000 ? ' s' : ' ms') : ''}
            </text>
          ));
        })()}
        {/* hover crosshair */}
        {hover ? <line x1={x(hover.t)} x2={x(hover.t)} y1={rows.ecg[0]} y2={rows.v[1]} stroke='var(--lm-muted)' strokeWidth={0.75} strokeDasharray='2 2' /> : null}
        {/* playhead */}
        <line ref={cursor} x1={L} x2={L} y1={rows.phase[0]} y2={rows.s[1]} stroke='var(--lm-accent)' strokeWidth={1.5} />
      </svg>
      {hover ? <HoverReadout r={r} t={hover.t} px={hover.px} windows={windows} /> : null}
    </figure>
  );
}

function HoverReadout({ r, t, px, windows }: { r: CycleResult; t: number; px: number; windows: PhaseWindow[] }) {
  const ph = phaseAt(windows, t);
  const left = px > 170;
  return (
    <div className='lm-panel pointer-events-none absolute top-6 z-10 rounded border border-lm-line px-2 py-1 text-[0.6875rem] shadow-sm' style={left ? { right: `calc(100% - ${px - 10}px)` } : { left: px + 10 }}>
      <div className='lm-num text-lm-muted'>
        {fmt(t)} ms{ph ? ` · ${ph.label}` : ''}
      </div>
      <div className='lm-num grid grid-cols-[auto_auto] gap-x-2'>
        <span>Aorta</span>
        <span className='text-right'>{fmt(sample(r.pAo, r.dtMs, t))} mmHg</span>
        <span>LV</span>
        <span className='text-right'>{fmt(sample(r.pLV, r.dtMs, t))} mmHg</span>
        <span>LA</span>
        <span className='text-right'>{fmt(sample(r.pLA, r.dtMs, t), 1)} mmHg</span>
        <span>LV volume</span>
        <span className='text-right'>{fmt(sample(r.vLV, r.dtMs, t))} mL</span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Pressure–volume loop                                                       */
/* -------------------------------------------------------------------------- */

export function PvLoop({ result: r, reference }: { result: CycleResult; reference?: CycleResult | null }) {
  const S = 168;
  const pad = { l: 28, r: 6, t: 8, b: 22 };
  const model = useMemo(() => {
    const vs = [r.vLV, reference?.vLV].filter(Boolean) as Float32Array[];
    const ps = [r.pLV, reference?.pLV].filter(Boolean) as Float32Array[];
    let vMin = Infinity;
    let vMax = -Infinity;
    let pMax = 0;
    for (const a of vs) {
      const [lo, hi] = extent(a);
      vMin = Math.min(vMin, lo);
      vMax = Math.max(vMax, hi);
    }
    for (const a of ps) pMax = Math.max(pMax, extent(a)[1]);
    const v0 = Math.max(0, Math.floor((vMin - 10) / 20) * 20);
    const v1 = Math.ceil((vMax + 10) / 20) * 20;
    const p1 = Math.ceil((pMax + 10) / 40) * 40;
    const xs = (v: number) => pad.l + ((v - v0) / (v1 - v0)) * (S - pad.l - pad.r);
    const ys = (p: number) => S - pad.b - (Math.max(0, p) / p1) * (S - pad.t - pad.b);
    const loop = (res: CycleResult) => {
      // first beat only (AF records hold several)
      const end = Math.round((res.beatStartsMs[1] ?? res.durationMs) / res.dtMs);
      const step = Math.max(1, Math.floor(end / 300));
      let d = '';
      for (let i = 0; i < end; i += step) d += `${i ? 'L' : 'M'}${xs(res.vLV[i]).toFixed(1)},${ys(res.pLV[i]).toFixed(1)}`;
      return d + 'Z';
    };
    return { xs, ys, v0, v1, p1, path: loop(r), ref: reference && reference !== r ? loop(reference) : null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, reference]);
  const dot = useRef<SVGCircleElement>(null);
  usePlayhead((t) => {
    dot.current?.setAttribute('cx', String(model.xs(sample(r.vLV, r.dtMs, t))));
    dot.current?.setAttribute('cy', String(model.ys(sample(r.pLV, r.dtMs, t))));
  });
  const m = r.metrics;
  return (
    <figure>
      <svg viewBox={`0 0 ${S} ${S}`} className='w-full max-w-[13rem]' role='img' aria-label={`Left ventricular pressure–volume loop: end-diastolic volume ${fmt(m.edv)} mL, end-systolic volume ${fmt(m.esv)} mL, peak pressure ${fmt(m.lvSysPeak)} mmHg`}>
        {[0, model.p1 / 2, model.p1].map((p) => (
          <g key={p}>
            <line x1={pad.l} x2={S - pad.r} y1={model.ys(p)} y2={model.ys(p)} stroke='var(--lm-line)' strokeWidth={0.75} />
            <text x={pad.l - 4} y={model.ys(p) + 3} textAnchor='end' className='lm-num fill-lm-muted text-[8px]'>
              {p}
            </text>
          </g>
        ))}
        {[model.v0, (model.v0 + model.v1) / 2, model.v1].map((v, i) => (
          <text key={v} x={model.xs(v)} y={S - pad.b + 10} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} className='lm-num fill-lm-muted text-[8px]'>
            {v}
          </text>
        ))}
        <text x={(pad.l + S - pad.r) / 2} y={S - 3} textAnchor='middle' className='fill-lm-muted text-[8px]'>
          LV volume, mL
        </text>
        <text x={S - pad.r - 2} y={pad.t + 9} textAnchor='end' className='fill-lm-muted text-[8px]'>
          LV pressure, mmHg
        </text>
        {model.ref ? <path d={model.ref} fill='none' stroke='var(--lm-muted)' strokeWidth={1} strokeDasharray='3 3' /> : null}
        <path d={model.path} fill='var(--lm-accent-soft)' stroke='var(--lm-series-lv)' strokeWidth={1.5} strokeLinejoin='round' />
        <circle ref={dot} r={4} fill='var(--lm-accent)' stroke='var(--lm-panel)' strokeWidth={2} />
      </svg>
      {model.ref ? <figcaption className='mt-1 text-[0.6875rem] text-lm-muted'>Dashed: healthy adult at rest, for comparison.</figcaption> : null}
    </figure>
  );
}

/* -------------------------------------------------------------------------- */
/* ECG strip                                                                  */
/* -------------------------------------------------------------------------- */

export function EcgStrip({ result: r, onScrubStart }: { result: CycleResult; onScrubStart?: () => void }) {
  const H = 84;
  const D = r.durationMs;
  const x = (t: number) => 6 + (t / D) * (W - 12);
  const model = useMemo(() => {
    const [lo, hi] = extent(r.ecg);
    const y = (v: number) => H - 14 - ((v - lo) / Math.max(hi - lo, 1e-6)) * (H - 26);
    const waves = r.events.filter((e) => e.beat === 0 && (e.name === 'P' || e.name === 'QRS' || e.name === 'T'));
    return { d: pathOf(r.ecg, r.dtMs, x, y, 600), waves, y };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r]);
  const cursor = useRef<SVGLineElement>(null);
  usePlayhead((t) => {
    cursor.current?.setAttribute('x1', String(x(t)));
    cursor.current?.setAttribute('x2', String(x(t)));
  });
  const toT = (clientX: number, el: SVGSVGElement) => {
    const b = el.getBoundingClientRect();
    return Math.min(D - 1, Math.max(0, ((((clientX - b.left) / b.width) * W - 6) / (W - 12)) * D));
  };
  const scrub = useScrub(D, toT, onScrubStart);
  // 200 ms grid (one large ECG box at 25 mm/s)
  const grid = Array.from({ length: Math.floor(D / 200) + 1 }, (_, i) => i * 200);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className='w-full touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-lm-accent' role='slider' tabIndex={0} aria-label='ECG, lead II: drag or use the arrow keys to move the playhead' aria-valuemin={0} aria-valuemax={Math.round(D)} aria-valuenow={0} {...scrub}>
      {grid.map((t) => (
        <line key={t} x1={x(t)} x2={x(t)} y1={4} y2={H - 12} stroke='var(--lm-line)' strokeWidth={0.75} />
      ))}
      <path d={model.d} fill='none' stroke='currentColor' className='text-lm-ink' strokeWidth={1.4} />
      {model.waves.map((w) => (
        <text key={w.name} x={x(w.tMs + (w.name === 'P' ? 45 : w.name === 'QRS' ? 40 : 0))} y={10} textAnchor='middle' className='fill-lm-muted text-[8px]'>
          {w.name}
        </text>
      ))}
      <text x={W - 6} y={H - 2} textAnchor='end' className='fill-lm-muted text-[8px]'>
        Lead II · grid 200 ms
      </text>
      <line ref={cursor} x1={6} x2={6} y1={2} y2={H - 12} stroke='var(--lm-accent)' strokeWidth={1.5} />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Pulmonary / systemic loop schematic                                        */
/* -------------------------------------------------------------------------- */

const LOOP_LINKS: { id: string; d: string; flow: keyof CycleResult; oxy: boolean; label?: [number, number, string] }[] = [
  { id: 'vc', d: 'M60,196 L60,150', flow: 'qSys', oxy: false, label: [64, 176, 'Venae cavae'] },
  { id: 'tv', d: 'M60,118 L60,98', flow: 'qTV', oxy: false },
  { id: 'pv', d: 'M60,66 L60,36 L112,36', flow: 'qPV', oxy: false, label: [64, 30, 'Pulmonary arteries'] },
  { id: 'pulm', d: 'M208,36 L260,36 L260,66', flow: 'qPulm', oxy: true, label: [256, 30, 'Pulmonary veins'] },
  { id: 'mv', d: 'M260,98 L260,118', flow: 'qMV', oxy: true },
  { id: 'av', d: 'M260,150 L260,196', flow: 'qAV', oxy: true, label: [256, 176, 'Aorta'] }
];

const LOOP_BOXES: { id: string; x: number; y: number; w: number; h: number; label: string; oxy: boolean; vol?: keyof CycleResult }[] = [
  { id: 'lungs', x: 112, y: 20, w: 96, h: 32, label: 'Lungs', oxy: true },
  { id: 'ra', x: 34, y: 66, w: 52, h: 32, label: 'RA', oxy: false, vol: 'vRA' },
  { id: 'rv', x: 34, y: 118, w: 52, h: 32, label: 'RV', oxy: false, vol: 'vRV' },
  { id: 'la', x: 234, y: 66, w: 52, h: 32, label: 'LA', oxy: true, vol: 'vLA' },
  { id: 'lv', x: 234, y: 118, w: 52, h: 32, label: 'LV', oxy: true, vol: 'vLV' },
  { id: 'body', x: 112, y: 196, w: 96, h: 32, label: 'Body', oxy: false }
];

export function CirculationLoop({ result: r }: { result: CycleResult }) {
  const peaks = useMemo(() => {
    const out: Record<string, number> = {};
    for (const l of LOOP_LINKS) out[l.id] = Math.max(1, extent(r[l.flow] as Float32Array)[1]);
    for (const b of LOOP_BOXES) if (b.vol) out[b.id] = extent(r[b.vol] as Float32Array)[1];
    return out;
  }, [r]);
  const linkRefs = useRef<Record<string, SVGPathElement | null>>({});
  const boxRefs = useRef<Record<string, SVGRectElement | null>>({});
  usePlayhead((t) => {
    for (const l of LOOP_LINKS) {
      const q = sample(r[l.flow] as Float32Array, r.dtMs, t);
      const k = Math.max(0, Math.min(1, q / peaks[l.id]));
      const el = linkRefs.current[l.id];
      if (el) {
        el.style.opacity = String(0.22 + 0.78 * k);
        el.style.strokeWidth = String(2 + 4 * k);
      }
    }
    for (const b of LOOP_BOXES) {
      const el = boxRefs.current[b.id];
      if (el && b.vol) {
        const v = sample(r[b.vol] as Float32Array, r.dtMs, t) / peaks[b.id];
        const s = Math.cbrt(Math.max(0.2, v));
        el.setAttribute('transform', `translate(${b.x + b.w / 2} ${b.y + b.h / 2}) scale(${s}) translate(${-b.w / 2} ${-b.h / 2})`);
      }
    }
  });
  return (
    <svg viewBox='0 0 320 236' className='w-full' role='img' aria-label='Schematic of the pulmonary and systemic circulations: veins to the right heart, through the lungs, to the left heart and out through the aorta to the body. Each link brightens with its flow.'>
      <defs>
        <marker id='lm-arrow' viewBox='0 0 8 8' refX='6' refY='4' markerWidth='5' markerHeight='5' orient='auto-start-reverse'>
          <path d='M0,0 L8,4 L0,8 Z' fill='context-stroke' />
        </marker>
      </defs>
      {LOOP_LINKS.map((l) => (
        <g key={l.id}>
          <path ref={(el) => void (linkRefs.current[l.id] = el)} d={l.d} fill='none' stroke={l.oxy ? 'var(--lm-artery)' : 'var(--lm-vein)'} strokeWidth={2} strokeLinecap='round' markerEnd='url(#lm-arrow)' style={{ opacity: 0.3 }} />
          {l.label ? (
            <text x={l.label[0]} y={l.label[1]} textAnchor={l.label[0] > 160 ? 'end' : 'start'} className='fill-lm-muted text-[8.5px]'>
              {l.label[2]}
            </text>
          ) : null}
        </g>
      ))}
      {/* body to venae cavae */}
      <path d='M112,212 L60,212 L60,198' fill='none' stroke='var(--lm-vein)' strokeWidth={2} opacity={0.35} />
      <path d='M260,198 L260,212 L208,212' fill='none' stroke='var(--lm-artery)' strokeWidth={2} opacity={0.35} markerEnd='url(#lm-arrow)' />
      {LOOP_BOXES.map((b) => (
        <g key={b.id}>
          <rect ref={(el) => void (boxRefs.current[b.id] = el)} x={b.vol ? 0 : b.x} y={b.vol ? 0 : b.y} transform={b.vol ? `translate(${b.x} ${b.y})` : undefined} width={b.w} height={b.h} rx={6} fill='var(--lm-panel)' stroke={b.oxy ? 'var(--lm-artery)' : 'var(--lm-vein)'} strokeWidth={1.25} />
          <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 4} textAnchor='middle' className='fill-lm-ink text-[10px] font-medium'>
            {b.label}
          </text>
        </g>
      ))}
      <text x={160} y={118} textAnchor='middle' className='fill-lm-muted text-[8.5px]'>
        Pulmonary circuit above · systemic below
      </text>
      <text x={160} y={130} textAnchor='middle' className='fill-lm-muted text-[8.5px]'>
        Boxes scale with chamber volume
      </text>
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Coronary flow                                                              */
/* -------------------------------------------------------------------------- */

export function CoronaryTrace({ result: r, windows }: { result: CycleResult; windows: PhaseWindow[] }) {
  const H = 64;
  const D = r.durationMs;
  const x = (t: number) => 30 + (t / D) * (W - 38);
  const model = useMemo(() => {
    const [, hi] = extent(r.qCor);
    const y = (v: number) => H - 12 - (Math.max(0, v) / Math.max(hi, 1e-6)) * (H - 22);
    // share of coronary inflow that arrives in diastole (aortic closure to the next mitral closure)
    const sys = windows.filter((w) => w.id === 'isovolumic-contraction' || w.id === 'ejection');
    let total = 0;
    let systolic = 0;
    const end = Math.round((r.beatStartsMs[1] ?? D) / r.dtMs);
    for (let i = 0; i < end; i++) {
      const q = Math.max(0, r.qCor[i]);
      total += q;
      const t = i * r.dtMs;
      if (sys.some((w) => t >= w.start && t < w.end)) systolic += q;
    }
    return { d: pathOf(r.qCor, r.dtMs, x, y), hi, y, diastolicShare: total > 0 ? 1 - systolic / total : 0, sys };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, windows]);
  const cursor = useRef<SVGLineElement>(null);
  usePlayhead((t) => {
    cursor.current?.setAttribute('x1', String(x(t)));
    cursor.current?.setAttribute('x2', String(x(t)));
  });
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className='w-full' role='img' aria-label={`Coronary inflow over one beat; ${Math.round(model.diastolicShare * 100)}% arrives in diastole.`}>
        {model.sys.map((w) => (
          <rect key={w.id} x={x(w.start)} y={4} width={Math.max(0, x(w.end) - x(w.start))} height={H - 16} fill='var(--lm-accent-soft)' />
        ))}
        <line x1={30} x2={W - 8} y1={model.y(0)} y2={model.y(0)} stroke='var(--lm-line)' />
        <path d={model.d} fill='none' stroke='var(--lm-series-ao)' strokeWidth={1.5} />
        <text x={26} y={model.y(model.hi) + 3} textAnchor='end' className='lm-num fill-lm-muted text-[8px]'>
          {fmt(model.hi * 60)}
        </text>
        <text x={26} y={model.y(0) + 3} textAnchor='end' className='lm-num fill-lm-muted text-[8px]'>
          0
        </text>
        <text x={W - 8} y={H - 2} textAnchor='end' className='fill-lm-muted text-[8px]'>
          Coronary inflow, mL/min · shaded: systole
        </text>
        <line ref={cursor} x1={30} x2={30} y1={2} y2={H - 12} stroke='var(--lm-accent)' strokeWidth={1.5} />
      </svg>
      <figcaption className='lm-serif mt-1 text-[0.8125rem] leading-snug text-lm-muted'>
        {Math.round(model.diastolicShare * 100)}% of the coronary inflow in this beat arrives in diastole: contracting myocardium squeezes its own intramural vessels in systole.
      </figcaption>
    </figure>
  );
}
