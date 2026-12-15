/**
 * Neuron mode: the 3D close-up of a myelinated motor neuron (stage), the
 * controls, a live voltage trace at three recording sites, conduction
 * velocity, and the neuromuscular junction it drives.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAtlas, useAtlasStore } from '~/atlas/context';
import { config, type MyelinState, type NeuronControls } from '~/config/lamina.config';
import { measureConduction, NeuronSim, thresholdCurrent } from '~/sim/neuron';
import { END_PLATE_REST_MV, SynapseSim } from '~/sim/synapse';
import type { NeuronStage } from '~/viewer/neuronStage';
import { Header } from './BrainModes';

const N = config.simulation.neuron;
/** simulated milliseconds per real second at speed 1 */
const MS_PER_S = 1;
const WINDOW_MS = 8;

type Listener = () => void;

/** One neuron per page: the stage, the panel and the synapse share it. */
const runtime = {
  sim: new NeuronSim(N.defaults),
  synapse: new SynapseSim({ seed: 3 }),
  playing: true,
  speed: 1,
  pacing: true,
  lastStim: -Infinity,
  pending: [] as { t: number; amp: number }[],
  trace: { t: [] as number[], v: [[], [], []] as number[][] },
  epp: { t: [] as number[], v: [] as number[] },
  terminalUp: false,
  sites: [] as number[],
  listeners: new Set<Listener>(),
  frameMs: 16.7,
  emit() {
    for (const l of this.listeners) l();
  },
  stimulate(amp?: number) {
    this.sim.stimulate(amp ?? this.sim.controls.stimulus);
    this.lastStim = this.sim.timeMs;
  },
  advance(realDt: number) {
    if (!this.playing) return;
    const ms = Math.min(0.4, realDt * MS_PER_S * this.speed);
    const target = this.sim.timeMs + ms;
    // sub-steps so scheduled stimuli land on time and the trace stays smooth
    while (this.sim.timeMs < target - 1e-9) {
      const now = this.sim.timeMs;
      if (this.pacing && now - this.lastStim >= 6) this.stimulate();
      const due = this.pending.filter((p) => p.t <= now);
      if (due.length) {
        this.pending = this.pending.filter((p) => p.t > now);
        for (const d of due) this.stimulate(d.amp);
      }
      const step = Math.min(0.01, target - now);
      this.sim.step(step);
      this.synapse.step(step);
      const t = this.sim.timeMs;
      this.trace.t.push(t);
      this.sites.forEach((ci, k) => this.trace.v[k].push(this.sim.v[ci]));
      this.epp.t.push(t);
      this.epp.v.push(this.synapse.vPost);
      // the action potential reaching the axon terminal releases transmitter at the junction
      const last = this.sim.v[this.sites[2]];
      if (!this.terminalUp && last > -20) {
        this.terminalUp = true;
        this.synapse.spike();
      } else if (this.terminalUp && last < -50) this.terminalUp = false;
    }
    const cut = this.sim.timeMs - WINDOW_MS;
    let i = 0;
    while (i < this.trace.t.length && this.trace.t[i] < cut) i++;
    if (i) {
      this.trace.t.splice(0, i);
      for (const v of this.trace.v) v.splice(0, i);
    }
    const cut2 = this.sim.timeMs - 24;
    let j = 0;
    while (j < this.epp.t.length && this.epp.t[j] < cut2) j++;
    if (j) {
      this.epp.t.splice(0, j);
      this.epp.v.splice(0, j);
    }
    this.emit();
  },
  reset(controls: NeuronControls) {
    this.sim = new NeuronSim(controls);
    this.synapse = new SynapseSim({ seed: 3 });
    this.lastStim = -Infinity;
    this.pending = [];
    this.trace = { t: [], v: [[], [], []] };
    this.epp = { t: [], v: [] };
    this.terminalUp = false;
  }
};

{
  const layout = runtime.sim.layout;
  const hillock = layout.compartments.findIndex((c) => c.kind === 'hillock') + 1;
  runtime.sites = [hillock, layout.nodeIndices[4], layout.nodeIndices[layout.nodeIndices.length - 1]];
}

function useRuntimeTick(fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const l = () => ref.current();
    runtime.listeners.add(l);
    return () => {
      runtime.listeners.delete(l);
    };
  }, []);
}

/* -------------------------------------------------------------------------- */
/* Stage                                                                      */
/* -------------------------------------------------------------------------- */

export function NeuronStageView() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controls = useAtlas((s) => s.neuron);
  const [error, setError] = useState<string | null>(null);
  const stageRef = useRef<NeuronStage | null>(null);
  const nmjRef = useRef<HTMLButtonElement>(null);
  const store = useAtlasStore();
  const synapseView = useAtlas((s) => s.synapseView);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let stage: NeuronStage | null = null;
    let disposed = false;
    // keep the neuron clear of the details panel on wide screens (22rem + margins)
    const wide = window.matchMedia('(min-width: 1024px)');
    const fit = () => stage?.setInsets(0, wide.matches ? 376 : 0);
    wide.addEventListener('change', fit);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const forceWebGL = new URLSearchParams(window.location.search).get('renderer') === 'webgl';
    void import('~/viewer/neuronStage')
      .then(async ({ NeuronStage }) => {
        if (disposed) return;
        stage = new NeuronStage(canvas, runtime.sim, { forceWebGL, reducedMotion: reduced });
        await stage.init();
        if (disposed) {
          stage.dispose();
          return;
        }
        stageRef.current = stage;
        stage.setMyelin(runtime.sim.controls.myelin);
        fit();
        stage.onFrame((dt) => {
          runtime.advance(dt);
          // keep the junction button on the boutons as the view turns
          const p = stage?.terminalScreen();
          const b = nmjRef.current;
          if (b) {
            b.style.visibility = p ? 'visible' : 'hidden';
            if (p) {
              // stay inside the canvas (and clear of the details panel on wide screens)
              const half = b.offsetWidth / 2 + 8;
              const right = canvas.clientWidth - (wide.matches ? 376 : 0);
              const x = Math.min(Math.max(p.x, half), right - half);
              const y = Math.max(p.y, b.offsetHeight + 18);
              b.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, calc(-100% - 10px))`;
            }
          }
          runtime.frameMs = stage?.frameMs ?? 16.7;
        });
        // read by the browser checks (frame time, model state), like window.__lamina for the organ viewer
        (window as unknown as { __laminaNeuron?: unknown }).__laminaNeuron = { stage, runtime };
      })
      .catch((e: Error) => setError(e.message || 'The 3D view could not start.'));
    return () => {
      disposed = true;
      wide.removeEventListener('change', fit);
      stage?.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    stageRef.current?.setMyelin(controls.myelin);
  }, [controls.myelin]);

  return (
    <div className='lm-viewport absolute inset-0'>
      <canvas ref={canvasRef} className='absolute inset-0 block h-full w-full touch-none outline-none' aria-label='3D close-up of a myelinated motor neuron, coloured by membrane potential. Drag to rotate, scroll to zoom.' tabIndex={0} />
      <button
        ref={nmjRef}
        type='button'
        style={{ visibility: 'hidden' }}
        aria-pressed={synapseView}
        onClick={() => {
          store.set({ synapseView: true, sheet: window.matchMedia('(min-width: 1024px)').matches ? 'none' : 'mode' });
          window.setTimeout(() => document.getElementById('lm-synapse')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        }}
        className='lm-nmj-button absolute left-0 top-0 z-[2] flex items-center gap-1.5 whitespace-nowrap rounded-full border border-lm-accent bg-[color-mix(in_oklab,var(--lm-bg)_82%,transparent)] px-2.5 py-1 text-[0.75rem] text-lm-ink shadow-sm backdrop-blur-sm hover:bg-lm-accent-soft'
      >
        <span className='inline-block size-1.5 rounded-full bg-lm-accent' aria-hidden />
        Neuromuscular junction
        <span aria-hidden>→</span>
      </button>
      <div className='pointer-events-none absolute left-3 top-3 hidden max-w-xs text-[0.75rem] text-lm-muted lg:block'>
        <VoltageLegend />
        <p className='mt-1.5'>Not to scale: internodes are drawn about 40 times shorter than the 1.5 mm they span.</p>
      </div>
      {error ? (
        <div className='absolute inset-0 flex items-center justify-center p-6' role='alert'>
          <div className='lm-panel max-w-sm rounded-md p-4 text-sm'>The neuron view could not start: {error}</div>
        </div>
      ) : null}
    </div>
  );
}

function VoltageLegend() {
  return (
    <div>
      <div className='mb-1'>Membrane potential, mV</div>
      <div className='h-2 w-56 rounded-sm' style={{ background: 'linear-gradient(90deg, rgb(51,64,107) 0%, rgb(69,84,128) 12%, rgb(217,89,56) 45%, rgb(250,184,77) 75%, rgb(255,242,191) 100%)' }} aria-hidden />
      <div className='lm-num mt-0.5 flex w-56 justify-between'>
        <span>−80</span>
        <span>−20</span>
        <span>+40</span>
      </div>
      <div className='mt-1 flex gap-3'>
        <span className='inline-flex items-center gap-1'>
          <span className='inline-block size-2 rounded-full bg-[#f9b840]' /> Na⁺ in
        </span>
        <span className='inline-flex items-center gap-1'>
          <span className='inline-block size-2 rounded-full bg-[#9e8cfa]' /> K⁺ out
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Panel                                                                      */
/* -------------------------------------------------------------------------- */

export function NeuronPanel() {
  const store = useAtlasStore();
  const controls = useAtlas((s) => s.neuron);
  const playing = useAtlas((s) => s.playing);
  const speed = useAtlas((s) => s.speed);
  const synapseView = useAtlas((s) => s.synapseView);
  const [pacing, setPacing] = useState(true);
  const [interval, setIntervalMs] = useState(3);
  const conduction = useMemo(() => measureConduction(controls), [controls]);
  const threshold = useMemo(() => thresholdCurrent(controls), [controls]);

  useEffect(() => {
    runtime.sim.setControls(controls);
  }, [controls]);
  useEffect(() => {
    runtime.playing = playing;
    runtime.speed = speed;
  }, [playing, speed]);
  useEffect(() => {
    runtime.pacing = pacing;
  }, [pacing]);

  const set = (patch: Partial<NeuronControls>) => store.set({ neuron: { ...controls, ...patch } });
  const pair = () => {
    runtime.stimulate();
    runtime.pending.push({ t: runtime.sim.timeMs + interval, amp: controls.stimulus });
    setPacing(false);
  };

  return (
    <div className='space-y-4'>
      <Header eyebrow='Brain · Neuron' title='An action potential, compartment by compartment'>
        A Hodgkin–Huxley model of a myelinated motor axon: sodium channels open, the membrane depolarizes, potassium channels repolarize it, and the impulse jumps from node to node of Ranvier.
      </Header>
      <div className='flex flex-wrap items-center gap-2'>
        <button type='button' onClick={() => store.set({ playing: !playing })} className='min-w-[4.25rem] rounded border border-lm-line px-2 py-1 text-[0.8125rem] hover:border-lm-accent'>
          {playing ? 'Pause' : 'Play'}
        </button>
        <button type='button' onClick={() => runtime.stimulate()} className='rounded border border-lm-accent bg-lm-accent-soft px-2 py-1 text-[0.8125rem]'>
          Stimulate
        </button>
        <div role='group' aria-label='Slow motion' className='flex rounded border border-lm-line'>
          {[0.25, 1, 4].map((s) => (
            <button key={s} type='button' aria-pressed={speed === s} onClick={() => store.set({ speed: s })} title={`${s} ms of model time per second`} className='lm-num px-2 py-1 text-[0.75rem] text-lm-muted aria-pressed:bg-lm-accent-soft aria-pressed:text-lm-ink'>
              {s} ms/s
            </button>
          ))}
        </div>
        <label className='ml-auto flex items-center gap-1.5 text-[0.75rem] text-lm-muted'>
          <input type='checkbox' checked={pacing} onChange={(e) => setPacing(e.target.checked)} className='accent-[var(--lm-accent)]' />
          Repeat every 6 ms
        </label>
      </div>
      <Trace />
      <dl className='grid grid-cols-2 gap-x-4 text-[0.8125rem]'>
        <div className='flex justify-between border-b border-lm-line py-1'>
          <dt className='text-lm-muted'>Conduction</dt>
          <dd className='lm-num'>{conduction.velocityMps ? `${conduction.velocityMps.toFixed(1)} m/s` : 'blocked'}</dd>
        </div>
        <div className='flex justify-between border-b border-lm-line py-1'>
          <dt className='text-lm-muted'>Threshold</dt>
          <dd className='lm-num'>{threshold.toFixed(2)} nA</dd>
        </div>
      </dl>

      <div id='lm-synapse' className='scroll-mt-4 rounded-md border border-lm-line p-3'>
        <label className='flex cursor-pointer items-center justify-between gap-3 text-[0.875rem]'>
          <span>
            Synapse: the neuromuscular junction
            <span className='block text-[0.75rem] text-lm-muted'>Where this axon releases acetylcholine onto a muscle fibre</span>
          </span>
          <input type='checkbox' checked={synapseView} onChange={(e) => store.set({ synapseView: e.target.checked })} className='size-4 accent-[var(--lm-accent)]' />
        </label>
        {synapseView ? <SynapseView /> : null}
      </div>

      <fieldset className='space-y-2.5'>
        <legend className='lm-eyebrow mb-1'>Controls</legend>
        <Range label='Stimulus' unit='× threshold' value={controls.stimulus} range={N.ranges.stimulus} step={0.05} onChange={(v) => set({ stimulus: v })} format={(v) => v.toFixed(2)} />
        <div>
          <p className='text-[0.8125rem]'>Myelin</p>
          <div role='radiogroup' aria-label='Myelin' className='mt-1 flex rounded border border-lm-line'>
            {(['normal', 'thinned', 'off'] as MyelinState[]).map((m) => (
              <button key={m} type='button' role='radio' aria-checked={controls.myelin === m} onClick={() => set({ myelin: m })} className='flex-1 px-2 py-1 text-[0.75rem] text-lm-muted aria-checked:bg-lm-accent-soft aria-checked:text-lm-ink'>
                {m === 'normal' ? 'Normal' : m === 'thinned' ? 'Thinned (MS)' : 'None'}
              </button>
            ))}
          </div>
        </div>
        <Range label='Temperature' unit='°C' value={controls.temperature} range={N.ranges.temperature} step={0.5} onChange={(v) => set({ temperature: v })} format={(v) => v.toFixed(1)} />
        <Range label='Sodium channel block' hint='e.g. lidocaine, tetrodotoxin' unit='%' value={controls.naBlock * 100} range={[0, 100]} step={1} onChange={(v) => set({ naBlock: v / 100 })} format={(v) => v.toFixed(0)} />
        <div className='flex items-end gap-2'>
          <div className='flex-1'>
            <Range label='Second stimulus after' unit='ms' value={interval} range={[0.5, 10]} step={0.5} onChange={setIntervalMs} format={(v) => v.toFixed(1)} />
          </div>
          <button type='button' onClick={pair} className='rounded border border-lm-line px-2 py-1 text-[0.75rem] hover:border-lm-accent'>
            Stimulate twice
          </button>
        </div>
        <p className='lm-serif text-[0.8125rem] leading-snug text-lm-muted'>
          A second stimulus within about 1 ms falls in the absolute refractory period and fails however strong it is; a little later, in the relative refractory period, it needs a larger stimulus.
        </p>
        <button type='button' onClick={() => store.set({ neuron: { ...N.defaults } })} className='text-[0.75rem] text-lm-muted underline underline-offset-2 hover:text-lm-ink'>
          Reset the controls
        </button>
      </fieldset>

    </div>
  );
}

function Range({ label, hint, unit, value, range, step, onChange, format }: { label: string; hint?: string; unit: string; value: number; range: readonly [number, number]; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  const id = `lm-n-${label.toLowerCase().replace(/\W+/g, '-')}`;
  return (
    <div>
      <div className='flex items-baseline justify-between text-[0.8125rem]'>
        <label htmlFor={id}>
          {label}
          {hint ? <span className='ml-1 text-[0.6875rem] text-lm-muted'>{hint}</span> : null}
        </label>
        <span className='lm-num text-[0.75rem]'>
          {format(value)} <span className='text-lm-muted'>{unit}</span>
        </span>
      </div>
      <input id={id} type='range' min={range[0]} max={range[1]} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className='mt-1 w-full accent-[var(--lm-accent)]' />
    </div>
  );
}

const SITE_COLORS = ['var(--lm-series-lv)', 'var(--lm-series-la)', 'var(--lm-series-ao)'];
const SITE_LABELS = ['Initial segment', 'Node 5', 'Last node'];

/** Oscilloscope of the last 8 ms at three recording sites. */
function Trace() {
  const W = 320;
  const H = 150;
  const L = 30;
  const y = (mv: number) => 10 + ((50 - mv) / 140) * (H - 28);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const last = useRef(0);
  useRuntimeTick(() => {
    const now = performance.now();
    if (now - last.current < 33) return;
    last.current = now;
    const { t, v } = runtime.trace;
    if (!t.length) return;
    const t1 = t[t.length - 1];
    const x = (tt: number) => L + ((tt - (t1 - WINDOW_MS)) / WINDOW_MS) * (W - L - 6);
    const step = Math.max(1, Math.floor(t.length / 300));
    v.forEach((series, k) => {
      let d = '';
      for (let i = 0; i < series.length; i += step) d += `${i ? 'L' : 'M'}${x(t[i]).toFixed(1)},${y(series[i]).toFixed(1)}`;
      paths.current[k]?.setAttribute('d', d);
    });
  });
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className='w-full' role='img' aria-label='Membrane potential over the last 8 ms at the axon initial segment, node 5 and the last node.'>
        {[40, 0, -40, -70].map((mv) => (
          <g key={mv}>
            <line x1={L} x2={W - 6} y1={y(mv)} y2={y(mv)} stroke='var(--lm-line)' strokeDasharray={mv === -70 ? '3 3' : undefined} />
            <text x={L - 4} y={y(mv) + 3} textAnchor='end' className='lm-num fill-lm-muted text-[8px]'>
              {mv}
            </text>
          </g>
        ))}
        <text x={L + 2} y={8} className='fill-lm-muted text-[8px]'>
          mV · last 8 ms (sweeps left)
        </text>
        {SITE_COLORS.map((c, k) => (
          <path key={k} ref={(el) => void (paths.current[k] = el)} fill='none' stroke={c} strokeWidth={1.5} strokeLinejoin='round' />
        ))}
      </svg>
      <figcaption className='mt-1 flex flex-wrap gap-3 text-[0.6875rem] text-lm-muted'>
        {SITE_LABELS.map((l, k) => (
          <span key={l} className='inline-flex items-center gap-1'>
            <span className='inline-block h-[2px] w-3 rounded' style={{ background: SITE_COLORS[k] }} />
            {l}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

/* -------------------------------------------------------------------------- */
/* Neuromuscular junction                                                     */
/* -------------------------------------------------------------------------- */

const VESICLE_FILL: Record<string, string> = { docked: 'var(--lm-accent)', fusing: '#f2d38a', released: 'transparent', recycling: 'var(--lm-muted)' };

function SynapseView() {
  const W = 300;
  const H = 210;
  const vesRefs = useRef<(SVGCircleElement | null)[]>([]);
  const cleftRef = useRef<SVGRectElement>(null);
  const recRefs = useRef<(SVGRectElement | null)[]>([]);
  const caRef = useRef<SVGTextElement>(null);
  const eppRef = useRef<SVGPathElement>(null);
  const last = useRef(0);
  const nRec = 12;
  useRuntimeTick(() => {
    const now = performance.now();
    if (now - last.current < 33) return;
    last.current = now;
    const s = runtime.synapse;
    s.vesicles.forEach((v, i) => {
      const el = vesRefs.current[i];
      if (!el) return;
      el.setAttribute('cx', String(30 + v.x * 240));
      el.setAttribute('cy', String(70 - v.y * 46));
      el.setAttribute('fill', VESICLE_FILL[v.state]);
      el.setAttribute('stroke', v.state === 'released' ? 'transparent' : 'var(--lm-ink)');
    });
    cleftRef.current?.setAttribute('opacity', String(0.08 + 0.7 * s.cleftTransmitter));
    const open = Math.round(s.receptorOpen * nRec);
    recRefs.current.forEach((r, i) => r?.setAttribute('fill', i < open ? 'var(--lm-accent)' : 'var(--lm-muted)'));
    if (caRef.current) caRef.current.textContent = s.calcium > 0.05 ? 'Ca²⁺ entering' : '';
    const { t, v } = runtime.epp;
    if (t.length && eppRef.current) {
      const t1 = t[t.length - 1];
      const x = (tt: number) => 30 + ((tt - (t1 - 24)) / 24) * (W - 36);
      const yy = (mv: number) => 196 - ((mv - END_PLATE_REST_MV) / 60) * 40;
      const step = Math.max(1, Math.floor(t.length / 240));
      let d = '';
      for (let i = 0; i < t.length; i += step) d += `${i ? 'L' : 'M'}${x(t[i]).toFixed(1)},${yy(v[i]).toFixed(1)}`;
      eppRef.current.setAttribute('d', d);
    }
  });
  return (
    <figure className='mt-3'>
      <svg viewBox={`0 0 ${W} ${H}`} className='w-full' role='img' aria-label='Neuromuscular junction: synaptic vesicles dock and fuse when the action potential arrives, acetylcholine crosses the cleft and opens nicotinic receptors, producing an end-plate potential.'>
        {/* presynaptic terminal */}
        <path d='M14,82 L14,24 Q14,10 30,10 L270,10 Q286,10 286,24 L286,82 Z' fill='var(--lm-accent-soft)' stroke='var(--lm-line)' />
        <text x={20} y={22} className='fill-lm-muted text-[8px]'>
          Axon terminal
        </text>
        <text ref={caRef} x={280} y={22} textAnchor='end' className='fill-lm-ink text-[8px]' />
        {runtime.synapse.vesicles.map((v, i) => (
          <circle key={v.id} ref={(el) => void (vesRefs.current[i] = el)} r={5} cx={30 + v.x * 240} cy={70 - v.y * 46} fill='var(--lm-accent)' stroke='var(--lm-ink)' strokeWidth={0.6} />
        ))}
        {/* cleft */}
        <rect ref={cleftRef} x={14} y={84} width={272} height={14} fill='var(--lm-csf)' opacity={0.1} />
        <text x={150} y={94} textAnchor='middle' className='fill-lm-muted text-[7.5px]'>
          synaptic cleft · acetylcholine
        </text>
        {/* muscle membrane and receptors */}
        <rect x={14} y={100} width={272} height={44} rx={4} fill='color-mix(in oklab, var(--lm-artery) 18%, transparent)' stroke='var(--lm-line)' />
        {Array.from({ length: nRec }, (_, i) => (
          <rect key={i} ref={(el) => void (recRefs.current[i] = el)} x={26 + i * 22} y={100} width={8} height={10} rx={2} fill='var(--lm-muted)' />
        ))}
        <text x={20} y={134} className='fill-lm-muted text-[8px]'>
          Motor end plate · nicotinic receptors (gold = open)
        </text>
        {/* end-plate potential */}
        <line x1={30} x2={W - 6} y1={196} y2={196} stroke='var(--lm-line)' strokeDasharray='3 3' />
        <text x={26} y={199} textAnchor='end' className='lm-num fill-lm-muted text-[8px]'>
          −90
        </text>
        <text x={26} y={159} textAnchor='end' className='lm-num fill-lm-muted text-[8px]'>
          −30
        </text>
        <path ref={eppRef} fill='none' stroke='var(--lm-series-ao)' strokeWidth={1.5} />
        <text x={W - 6} y={156} textAnchor='end' className='fill-lm-muted text-[8px]'>
          End-plate potential, mV (last 24 ms)
        </text>
      </svg>
      <figcaption className='lm-serif mt-1 text-[0.8125rem] leading-snug text-lm-muted'>
        When the action potential reaches the terminal, voltage-gated calcium channels open and vesicles fuse, releasing acetylcholine. It opens nicotinic receptors on the end plate and produces an end-plate potential large enough to fire the muscle fibre; acetylcholinesterase then clears the cleft.
      </figcaption>
    </figure>
  );
}
