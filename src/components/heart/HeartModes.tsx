/**
 * Heart physiology modes: the right-column panels (cardiac cycle, blood flow,
 * electrical activation) and the controller that drives the 3D model from the
 * same simulated record.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAtlas, useAtlasStore, useViewer } from '~/atlas/context';
import { useModePresets } from '~/atlas/useModePresets';
import { config, type CirculationControls } from '~/config/lamina.config';
import { AF_QRS_OFFSET, rhythmTiming } from '~/sim/electrical';
import type { HeartSoundPlayer } from '~/sim/heartSounds';
import { phaseAt, phaseWindows } from '~/sim/phases';
import type { HeartDriver } from '~/viewer/heartDriver';
import { cn } from '~/lib/utils';
import { CirculationLoop, CoronaryTrace, EcgStrip, PvLoop, Wiggers } from './charts';
import { cycleFor, heartClock, useCycle, usePlayheadCoarse } from './cycle';

const H = config.simulation.heart;

/* -------------------------------------------------------------------------- */
/* Controller                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Runs the heart: creates the driver once the model has loaded, feeds it the
 * simulated record, the mode's flags, play state, speed and any phase held
 * by a tour, and plays the heart sounds when asked.
 * `alwaysBeat` keeps the walls and valves moving in Explore (the home page).
 */
export function HeartControllers({ alwaysBeat = false }: { alwaysBeat?: boolean }) {
  const viewer = useViewer();
  const ready = useAtlas((s) => s.loading.done);
  const mode = useAtlas((s) => s.mode);
  const playing = useAtlas((s) => s.playing);
  const speed = useAtlas((s) => s.speed);
  const sound = useAtlas((s) => s.sound);
  const cyclePhase = useAtlas((s) => s.cyclePhase);
  const result = useCycle();
  const [driver, setDriver] = useState<HeartDriver | null>(null);
  const player = useRef<HeartSoundPlayer | null>(null);
  useModePresets('heart');

  useEffect(() => {
    if (!viewer || !ready) return;
    let d: HeartDriver | null = null;
    let cancelled = false;
    void import('~/viewer/heartDriver').then(({ HeartDriver }) => {
      if (cancelled) return;
      d = new HeartDriver(viewer);
      d.onTick((t) => heartClock.set(t));
      heartClock.seeker = (t) => {
        d?.seek(t);
      };
      setDriver(d);
    });
    return () => {
      cancelled = true;
      heartClock.seeker = null;
      d?.dispose();
      setDriver(null);
    };
  }, [viewer, ready]);

  useEffect(() => {
    driver?.setResult(result);
  }, [driver, result]);

  useEffect(() => {
    if (!driver) return;
    const beat = alwaysBeat && !(viewer?.engine.reducedMotion ?? false);
    driver.setFlags({
      motion: mode === 'cycle' || mode === 'flow' || mode === 'electrical' || beat,
      electrical: mode === 'electrical',
      flow: mode === 'flow',
      coronary: mode === 'flow'
    });
  }, [driver, mode, alwaysBeat, viewer]);

  useEffect(() => {
    if (!driver) return;
    driver.playing = playing;
    driver.speed = speed;
  }, [driver, playing, speed]);

  useEffect(() => {
    if (!driver) return;
    if (!cyclePhase) {
      driver.window = null;
      return;
    }
    const w = phaseWindows(result).find((p) => p.id === cyclePhase);
    if (w && w.end > w.start) {
      driver.window = [w.start, w.end];
      driver.seek(w.start);
    }
  }, [driver, cyclePhase, result]);

  // heart sounds: off by default; on only while a physiology mode plays
  const audible = sound && playing && mode !== 'explore';
  useEffect(() => {
    if (!audible) {
      player.current?.stop();
      player.current = null;
      return;
    }
    let cancelled = false;
    void import('~/sim/heartSounds').then(({ HeartSoundPlayer }) => {
      if (cancelled) return;
      const p = new HeartSoundPlayer({ rate: speed });
      player.current = p;
      void p.start(result).then(() => p.sync(heartClock.t));
    });
    const off = heartClock.subscribe((t) => player.current?.sync(t));
    return () => {
      cancelled = true;
      off();
      player.current?.stop();
      player.current = null;
    };
    // the player is recreated only when sound is switched on or off
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audible]);
  useEffect(() => {
    player.current?.setResult(result);
  }, [result]);
  useEffect(() => {
    player.current?.setRate(speed);
  }, [speed]);

  return null;
}

/* -------------------------------------------------------------------------- */
/* Panels                                                                     */
/* -------------------------------------------------------------------------- */

export function HeartModePanel() {
  const mode = useAtlas((s) => s.mode);
  if (mode === 'cycle') return <CyclePanel />;
  if (mode === 'flow') return <FlowPanel />;
  if (mode === 'electrical') return <ElectricalPanel />;
  return null;
}

function Header({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div>
      <p className='lm-eyebrow'>{eyebrow}</p>
      <h2 className='mt-1 text-[1.125rem] font-semibold leading-tight'>{title}</h2>
      {children ? <p className='lm-serif mt-1.5 text-[0.875rem] leading-snug text-lm-muted'>{children}</p> : null}
    </div>
  );
}

function Transport() {
  const store = useAtlasStore();
  const playing = useAtlas((s) => s.playing);
  const speed = useAtlas((s) => s.speed);
  const sound = useAtlas((s) => s.sound);
  const cyclePhase = useAtlas((s) => s.cyclePhase);
  const result = useCycle();
  const windows = useMemo(() => phaseWindows(result), [result]);
  const t = usePlayheadCoarse(50);
  const ph = phaseAt(windows, t);
  return (
    <div className='flex flex-wrap items-center gap-x-2 gap-y-1.5'>
      <button type='button' onClick={() => store.set({ playing: !playing })} className='min-w-[4.25rem] rounded border border-lm-line px-2 py-1 text-[0.8125rem] hover:border-lm-accent' aria-keyshortcuts='Space'>
        {playing ? 'Pause' : 'Play'}
      </button>
      <div role='group' aria-label='Playback speed' className='flex rounded border border-lm-line'>
        {H.speeds.map((s) => (
          <button key={s} type='button' aria-pressed={speed === s} onClick={() => store.set({ speed: s })} className='lm-num px-2 py-1 text-[0.75rem] text-lm-muted aria-pressed:bg-lm-accent-soft aria-pressed:text-lm-ink'>
            {s}×
          </button>
        ))}
      </div>
      <button type='button' aria-pressed={sound} onClick={() => store.set({ sound: !sound })} className='rounded border border-lm-line px-2 py-1 text-[0.75rem] text-lm-muted aria-pressed:border-lm-accent aria-pressed:text-lm-ink' title='Synthesized heart sounds and murmurs'>
        Sound {sound ? 'on' : 'off'}
      </button>
      <span className='lm-num ml-auto text-[0.75rem] text-lm-muted' aria-live='off'>
        {t} ms{ph ? ` · ${ph.label}` : ''}
      </span>
      {cyclePhase ? (
        <p className='w-full text-[0.75rem] text-lm-muted'>
          Looping {ph?.label.toLowerCase() ?? 'one phase'} for the tour.{' '}
          <button type='button' className='underline underline-offset-2 hover:text-lm-ink' onClick={() => store.set({ cyclePhase: null })}>
            Play the whole cycle
          </button>
        </p>
      ) : null}
    </div>
  );
}

function Metric({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className='flex items-baseline justify-between gap-2 border-b border-lm-line py-1'>
      <dt className='text-[0.75rem] text-lm-muted'>{label}</dt>
      <dd className='lm-num text-[0.8125rem]'>
        {value}
        {unit ? <span className='ml-0.5 text-[0.6875rem] text-lm-muted'>{unit}</span> : null}
      </dd>
    </div>
  );
}

function sameControls(a: CirculationControls, b: CirculationControls) {
  return (Object.keys(a) as (keyof CirculationControls)[]).every((k) => Math.abs(a[k] - b[k]) < 1e-6);
}

function CyclePanel() {
  const store = useAtlasStore();
  const result = useCycle();
  const controls = useAtlas((s) => s.controls);
  const rhythm = useAtlas((s) => s.rhythm);
  const windows = useMemo(() => phaseWindows(result), [result]);
  const active = H.presets.find((p) => sameControls(p.controls, controls)) ?? null;
  const healthy = useMemo(() => cycleFor(H.defaults, rhythm), [rhythm]);
  const m = result.metrics;
  const pause = () => store.set({ playing: false });
  const set = (k: keyof CirculationControls, v: number) => {
    const next = { ...controls, [k]: v };
    store.set({ controls: next, preset: H.presets.find((p) => sameControls(p.controls, next))?.id ?? 'custom' });
  };
  return (
    <div className='space-y-4'>
      <Header eyebrow='Heart · Cardiac cycle' title='One heartbeat, simulated'>
        A lumped model of the four chambers, four valves and both circulations sets the wall motion, the valves, the Wiggers diagram and the pressure–volume loop together.
      </Header>
      <Transport />
      <Wiggers result={result} windows={windows} onScrubStart={pause} />
      <div className='flex items-center gap-3 text-[0.6875rem] text-lm-muted' aria-hidden='true'>
        <Swatch color='var(--lm-series-ao)' label='Aortic pressure' />
        <Swatch color='var(--lm-series-lv)' label='LV pressure, volume' />
        <Swatch color='var(--lm-series-la)' label='LA pressure' />
      </div>
      <div className='grid grid-cols-[minmax(0,13rem)_1fr] items-start gap-3'>
        <PvLoop result={result} reference={active?.id === 'healthy' ? null : healthy} />
        <dl>
          <Metric label='EDV' value={m.edv.toFixed(0)} unit='mL' />
          <Metric label='ESV' value={m.esv.toFixed(0)} unit='mL' />
          <Metric label='EF' value={m.ef.toFixed(0)} unit='%' />
          <Metric label='CO' value={m.co.toFixed(1)} unit='L/min' />
        </dl>
      </div>
      <dl className='grid grid-cols-2 gap-x-4'>
        <Metric label='Heart rate' value={m.hr.toFixed(0)} unit='/min' />
        <Metric label='Stroke volume' value={m.sv.toFixed(0)} unit='mL' />
        <Metric label='Aortic' value={`${m.aoSys.toFixed(0)}/${m.aoDia.toFixed(0)}`} unit='mmHg' />
        <Metric label='LV peak' value={m.lvSysPeak.toFixed(0)} unit='mmHg' />
        <Metric label='LA' value={`${m.laMin.toFixed(0)}–${m.laMax.toFixed(0)}`} unit='mmHg' />
        <Metric label='LVEDP' value={m.lvEdp.toFixed(0)} unit='mmHg' />
      </dl>

      <fieldset>
        <legend className='lm-eyebrow mb-1.5'>Presets</legend>
        <div className='flex flex-wrap gap-1'>
          {H.presets.map((p) => (
            <button key={p.id} type='button' aria-pressed={active?.id === p.id} onClick={() => store.set({ controls: { ...p.controls }, preset: p.id })} className='rounded border border-lm-line px-2 py-1 text-[0.75rem] text-lm-muted aria-pressed:border-lm-accent aria-pressed:bg-lm-accent-soft aria-pressed:text-lm-ink'>
              {p.label}
            </button>
          ))}
        </div>
        {active ? (
          <ul className='lm-serif mt-2 space-y-1.5 text-[0.84rem] leading-snug'>
            {active.findings.map((f) => (
              <li key={f} className='border-l-2 border-lm-accent pl-2'>
                {f}
              </li>
            ))}
          </ul>
        ) : (
          <p className='lm-serif mt-2 text-[0.84rem] text-lm-muted'>Custom settings: the numbers above come straight from the model.</p>
        )}
        {rhythm !== 'nsr' ? <p className='mt-2 text-[0.75rem] text-lm-muted'>Rhythm: {H.rhythms.find((r) => r.id === rhythm)?.label}. Change it in Electrical activation.</p> : null}
      </fieldset>

      <fieldset className='space-y-2.5'>
        <legend className='lm-eyebrow mb-1'>Controls</legend>
        <Slider label='Heart rate' unit='beats/min' value={controls.heartRate} range={H.ranges.heartRate} step={1} onChange={(v) => set('heartRate', v)} format={(v) => v.toFixed(0)} />
        <Slider label='Preload' hint='venous return' unit='× normal' value={controls.preload} range={H.ranges.preload} step={0.05} onChange={(v) => set('preload', v)} format={(v) => v.toFixed(2)} />
        <Slider label='Afterload' hint='systemic resistance' unit='× normal' value={controls.afterload} range={H.ranges.afterload} step={0.05} onChange={(v) => set('afterload', v)} format={(v) => v.toFixed(2)} />
        <Slider label='Contractility' hint='end-systolic elastance' unit='× normal' value={controls.contractility} range={H.ranges.contractility} step={0.05} onChange={(v) => set('contractility', v)} format={(v) => v.toFixed(2)} />
        <button type='button' className='text-[0.75rem] text-lm-muted underline underline-offset-2 hover:text-lm-ink' onClick={() => store.set({ controls: { ...H.defaults }, preset: 'healthy' })}>
          Reset to a healthy adult at rest
        </button>
      </fieldset>
      <p className='text-[0.6875rem] leading-snug text-lm-muted'>
        Simplified model for teaching: time-varying elastance chambers, pressure-driven valves and resistance–compliance vessels. Its aortic trace has no dicrotic notch, because valve inertia is not modelled.
      </p>
    </div>
  );
}

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <span className='inline-flex items-center gap-1'>
      <span className='inline-block h-[2px] w-3 rounded' style={{ background: color }} />
      {label}
    </span>
  );
}

function Slider({ label, hint, unit, value, range, step, onChange, format }: { label: string; hint?: string; unit: string; value: number; range: readonly [number, number]; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  const id = `lm-slider-${label.toLowerCase().replace(/\W+/g, '-')}`;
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

function FlowPanel() {
  const result = useCycle();
  const preset = useAtlas((s) => s.preset);
  const windows = useMemo(() => phaseWindows(result), [result]);
  const backend = useAtlas((s) => s.backend);
  const label = H.presets.find((p) => p.id === preset)?.label ?? 'custom settings';
  return (
    <div className='space-y-4'>
      <Header eyebrow='Heart · Blood flow' title='Two circulations in series'>
        Red cells move along the great vessels and through the chambers at speeds set by the model’s valve flows: they wait at the closed mitral valve in systole and rush in when it opens.
      </Header>
      <Transport />
      <CirculationLoop result={result} />
      <div className='flex gap-4 text-[0.75rem] text-lm-muted'>
        <span className='inline-flex items-center gap-1.5'>
          <span className='inline-block size-2.5 rounded-full' style={{ background: 'var(--lm-vein)' }} />
          Deoxygenated
        </span>
        <span className='inline-flex items-center gap-1.5'>
          <span className='inline-block size-2.5 rounded-full' style={{ background: 'var(--lm-artery)' }} />
          Oxygenated
        </span>
      </div>
      <CoronaryTrace result={result} windows={windows} />
      <p className='text-[0.6875rem] leading-snug text-lm-muted'>
        Flows follow the cardiac-cycle settings ({label}). Cells are drawn about 200 times real size (a red cell is 7–8 µm across){backend === 'webgl' ? '; fewer are shown on WebGL 2' : ''}. Coronary arteries brighten as they fill.
      </p>
    </div>
  );
}

function ElectricalPanel() {
  const store = useAtlasStore();
  const result = useCycle();
  const rhythm = useAtlas((s) => s.rhythm);
  const controls = useAtlas((s) => s.controls);
  const preset = H.rhythms.find((r) => r.id === rhythm)!;
  const timing = rhythmTiming(rhythm, controls.heartRate);
  const qrsAt = rhythm === 'af' ? AF_QRS_OFFSET : timing.qrsOnset;
  // matches HeartDriver.activationSpan
  const span = qrsAt + (rhythm === 'lbbb' ? 150 : 95);
  return (
    <div className='space-y-4'>
      <Header eyebrow='Heart · Electrical activation' title='From the sinuatrial node to the last ventricular fibre'>
        The impulse spreads over the atria, pauses in the AV node, then runs down the bundle branches and Purkinje network. Each region takes its colour when the wave reaches it.
      </Header>
      <Transport />
      <fieldset>
        <legend className='lm-eyebrow mb-1.5'>Rhythm</legend>
        <div className='flex flex-wrap gap-1'>
          {H.rhythms.map((r) => (
            <button key={r.id} type='button' aria-pressed={rhythm === r.id} onClick={() => store.set({ rhythm: r.id })} className='rounded border border-lm-line px-2 py-1 text-[0.75rem] text-lm-muted aria-pressed:border-lm-accent aria-pressed:bg-lm-accent-soft aria-pressed:text-lm-ink'>
              {r.label}
            </button>
          ))}
        </div>
      </fieldset>
      <EcgStrip result={result} onScrubStart={() => store.set({ playing: false })} />
      <div>
        <div className='h-2.5 rounded-sm' style={{ background: 'linear-gradient(90deg, rgb(250,230,140) 0%, rgb(237,115,64) 35%, rgb(158,36,89) 70%, rgb(61,31,107) 100%)' }} aria-hidden='true' />
        <div className='lm-num relative mt-1 h-4 text-[0.6875rem] text-lm-muted'>
          <span className='absolute left-0'>0</span>
          <span className='absolute left-[30%] -translate-x-1/2 border-l border-lm-muted pl-1'>QRS {qrsAt}</span>
          <span className='absolute right-0'>{span} ms</span>
        </div>
        <p className='mt-0.5 text-[0.6875rem] text-lm-muted'>Activation time from the beat start. The scale is stretched after QRS onset so the ventricular sequence spreads over most of the colours.</p>
      </div>
      <dl className='grid grid-cols-2 gap-x-4'>
        <Metric label='PR interval' value={timing.prInterval ? String(timing.prInterval) : '—'} unit={timing.prInterval ? 'ms' : undefined} />
        <Metric label='QRS' value={String(timing.qrsDuration)} unit='ms' />
        <Metric label='QT' value={String(timing.qtInterval)} unit='ms' />
        <Metric label='Rate' value={result.metrics.hr.toFixed(0)} unit='/min' />
      </dl>
      <ul className='lm-serif space-y-1.5 text-[0.84rem] leading-snug'>
        {preset.findings.map((f) => (
          <li key={f} className={cn('border-l-2 border-lm-accent pl-2')}>
            {f}
          </li>
        ))}
      </ul>
      <p className='text-[0.6875rem] leading-snug text-lm-muted'>Activation times come from a simplified teaching model (left septum and apex first, the base last), not a patient recording.</p>
    </div>
  );
}
