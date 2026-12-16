/**
 * Brain physiology modes: CSF circulation, the neuron close-up (with the
 * neuromuscular junction) and the visual and motor pathways with lesions.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { useAtlas, useAtlasContext, useAtlasStore, useViewer } from '~/atlas/context';
import { extraLabels } from '~/atlas/structures';
import { useModePresets } from '~/atlas/useModePresets';
import { lesionAt, motorLesionById, motorLesions, visualLesionById, visualLesions, type EyeField, type FieldStatus, type MotorLesion, type VisualLesion } from '~/data/brain/lesions';
import { cn } from '~/lib/utils';
import type { CsfFlow, PathwayView } from '~/viewer/brainDriver';
import { NeuronPanel } from './NeuronMode';

for (const l of [...visualLesions, ...motorLesions]) extraLabels.set(`lesion:${l.id}`, `Place a lesion: ${l.label}`);

export function lesionById(id: string): VisualLesion | MotorLesion | undefined {
  return visualLesionById(id) ?? motorLesionById(id);
}

/* -------------------------------------------------------------------------- */
/* Controller                                                                 */
/* -------------------------------------------------------------------------- */

export function BrainControllers() {
  const ctx = useAtlasContext();
  const store = useAtlasStore();
  const viewer = useViewer();
  const ready = useAtlas((s) => s.loading.done);
  const mode = useAtlas((s) => s.mode);
  const csfBlock = useAtlas((s) => s.csfBlock);
  const pathway = useAtlas((s) => s.pathway);
  const lesions = useAtlas((s) => s.lesions);
  const [drivers, setDrivers] = useState<{ csf: CsfFlow; path: PathwayView } | null>(null);
  useModePresets('brain');

  useEffect(() => {
    if (!viewer || !ready) return;
    let d: { csf: CsfFlow; path: PathwayView } | null = null;
    let cancelled = false;
    void import('~/viewer/brainDriver').then(({ CsfFlow, PathwayView }) => {
      if (cancelled) return;
      d = { csf: new CsfFlow(viewer), path: new PathwayView(viewer) };
      setDrivers(d);
    });
    return () => {
      cancelled = true;
      d?.csf.dispose();
      d?.path.dispose();
      setDrivers(null);
    };
  }, [viewer, ready]);

  useEffect(() => {
    if (!drivers) return;
    drivers.csf.setActive(mode === 'csf');
    drivers.path.setActive(mode === 'pathways');
  }, [drivers, mode]);

  useEffect(() => {
    drivers?.csf.setBlocked(csfBlock && mode === 'csf');
  }, [drivers, csfBlock, mode]);

  useEffect(() => {
    drivers?.path.setPathway(pathway);
  }, [drivers, pathway]);

  useEffect(() => {
    if (!drivers) return;
    const l = lesions[0] ? lesionById(lesions[0]) : undefined;
    drivers.path.setLesion(l && l.region.pathway === pathway ? l : null);
  }, [drivers, lesions, pathway]);

  // in Pathways, clicks place lesions: on a site marker, or on a structure the pathway runs through
  useEffect(() => {
    if (mode !== 'pathways') return;
    const handler = (id: string | null) => {
      if (!id) return false;
      const s = store.get();
      let lesion: string | null = null;
      if (id.startsWith('lesion:')) lesion = id.slice(7);
      else {
        const found = lesionAt(id, s.pathway);
        if (found.length) lesion = found[0].id;
      }
      if (!lesion) return false;
      const l = lesionById(lesion);
      store.set({ lesions: s.lesions[0] === lesion ? [] : [lesion], pathway: l?.region.pathway ?? s.pathway, selected: null, isolate: false });
      return true;
    };
    ctx.clickHandler.current = handler;
    return () => {
      if (ctx.clickHandler.current === handler) ctx.clickHandler.current = null;
    };
  }, [mode, ctx, store]);

  return null;
}

/* -------------------------------------------------------------------------- */
/* Panels                                                                     */
/* -------------------------------------------------------------------------- */

export function BrainModePanel() {
  const mode = useAtlas((s) => s.mode);
  if (mode === 'csf') return <CsfPanel />;
  if (mode === 'neuron') return <NeuronPanel />;
  if (mode === 'pathways') return <PathwaysPanel />;
  return null;
}

export function Header({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <div>
      <p className='lm-eyebrow'>{eyebrow}</p>
      <h2 className='mt-1 text-[1.125rem] font-semibold leading-tight'>{title}</h2>
      {children ? <p className='lm-serif mt-1.5 text-[0.875rem] leading-snug text-lm-muted'>{children}</p> : null}
    </div>
  );
}

function CsfPanel() {
  const store = useAtlasStore();
  const blocked = useAtlas((s) => s.csfBlock);
  return (
    <div className='space-y-4'>
      <Header eyebrow='Brain · CSF' title='Where cerebrospinal fluid goes'>
        The choroid plexus secretes CSF into the lateral ventricles. It passes through the interventricular foramina into the third ventricle, down the cerebral aqueduct into the fourth, out through the median and lateral apertures into the subarachnoid space, and back into venous blood through the arachnoid granulations of the superior sagittal sinus.
      </Header>
      <ol className='space-y-1 text-[0.8125rem]'>
        {['Lateral ventricles (choroid plexus)', 'Interventricular foramina (of Monro)', 'Third ventricle', 'Cerebral aqueduct', 'Fourth ventricle', 'Median and lateral apertures', 'Subarachnoid space and cisterns', 'Arachnoid granulations → superior sagittal sinus'].map((s, i) => (
          <li key={s} className='grid grid-cols-[1.25rem_1fr]'>
            <span className='lm-num text-lm-muted'>{i + 1}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <div className='rounded-md border border-lm-line p-3'>
        <label className='flex cursor-pointer items-center justify-between gap-3 text-[0.875rem]'>
          <span>Block the cerebral aqueduct</span>
          <input type='checkbox' checked={blocked} onChange={(e) => store.set({ csfBlock: e.target.checked })} className='size-4 accent-[var(--lm-accent)]' />
        </label>
        <p className='lm-serif mt-2 text-[0.84rem] leading-snug text-lm-muted'>
          {blocked
            ? 'CSF is still made upstream but cannot leave: the lateral and third ventricles enlarge while the fourth ventricle stays small. This is obstructive (non-communicating) hydrocephalus, as in aqueductal stenosis. In a patient it develops over hours to weeks.'
            : 'An adult has about 150 mL of CSF and makes about 500 mL a day, so the whole volume turns over three to four times daily.'}
        </p>
      </div>
      <p className='text-[0.6875rem] leading-snug text-lm-muted'>Particle speeds are schematic. The path through the subarachnoid space is drawn along representative routes over the brain.</p>
    </div>
  );
}

function PathwaysPanel() {
  const store = useAtlasStore();
  const pathway = useAtlas((s) => s.pathway);
  const lesions = useAtlas((s) => s.lesions);
  const lesion = lesions[0] ? lesionById(lesions[0]) : undefined;
  const list = pathway === 'visual' ? visualLesions : motorLesions;
  return (
    <div className='space-y-4'>
      <Header eyebrow='Brain · Pathways' title={pathway === 'visual' ? 'The visual pathway' : 'The corticospinal tract'}>
        {pathway === 'visual'
          ? 'From the retina through the optic nerve, chiasm and tract to the lateral geniculate nucleus, then by the optic radiation (with Meyer’s loop in the temporal lobe) to the calcarine cortex.'
          : 'From the primary motor cortex through the corona radiata, the posterior limb of the internal capsule, the crus cerebri, the basilar pons and the medullary pyramid, crossing at the pyramidal decussation into the lateral corticospinal tract.'}
      </Header>
      <div role='group' aria-label='Pathway' className='flex rounded border border-lm-line text-[0.8125rem]'>
        {(['visual', 'motor'] as const).map((p) => (
          <button key={p} type='button' aria-pressed={pathway === p} onClick={() => store.set({ pathway: p, lesions: [] })} className='flex-1 px-2 py-1.5 text-lm-muted aria-pressed:bg-lm-accent-soft aria-pressed:text-lm-ink'>
            {p === 'visual' ? 'Visual' : 'Motor'}
          </button>
        ))}
      </div>
      <p className='text-[0.75rem] text-lm-muted'>
        Click a gold site on the model, or choose one below. <span className='text-lm-ink'>The pathway tubes are schematic</span>: they follow the real course but are not the real tract boundaries.
      </p>
      {lesion ? <LesionResult lesion={lesion} onClear={() => store.set({ lesions: [] })} /> : null}
      <fieldset>
        <legend className='lm-eyebrow mb-1.5'>Lesion sites</legend>
        <ul className='space-y-0.5'>
          {list.map((l) => (
            <li key={l.id}>
              <button
                type='button'
                aria-pressed={lesion?.id === l.id}
                onClick={() => store.set({ lesions: lesion?.id === l.id ? [] : [l.id] })}
                className='w-full rounded px-2 py-1 text-left text-[0.8125rem] text-lm-muted hover:bg-lm-accent-soft hover:text-lm-ink aria-pressed:bg-lm-accent-soft aria-pressed:text-lm-ink'
              >
                {l.label}
              </button>
            </li>
          ))}
        </ul>
      </fieldset>
    </div>
  );
}

function LesionResult({ lesion, onClear }: { lesion: VisualLesion | MotorLesion; onClear: () => void }) {
  return (
    <section aria-live='polite' className='rounded-md border border-lm-accent/50 bg-lm-accent-soft/40 p-3'>
      <div className='flex items-start justify-between gap-2'>
        <div>
          <p className='lm-eyebrow'>Lesion</p>
          <h3 className='text-[0.9375rem] font-semibold leading-tight'>{lesion.label}</h3>
        </div>
        <button type='button' onClick={onClear} className='text-[0.75rem] text-lm-muted underline underline-offset-2 hover:text-lm-ink'>
          Clear
        </button>
      </div>
      <p className='mt-2 text-[0.875rem] font-medium'>{lesion.deficit.name}</p>
      {lesion.region.pathway === 'visual' ? <VisualFields lesion={lesion as VisualLesion} /> : <MotorDeficitView lesion={lesion as MotorLesion} />}
      <p className='lm-serif mt-2 text-[0.84rem] leading-snug'>{lesion.explanation}</p>
    </section>
  );
}

// Fixed colors in both themes so the legend "dark = lost" always holds.
const quadrantFill = (s: FieldStatus) => (s === 'seen' ? '#eef1f5' : '#11151b');

/** One eye's field as the patient sees it: the left eye's temporal field lies on the left. */
function EyeDiagram({ field, eye }: { field: EyeField; eye: 'left' | 'right' }) {
  const R = 34;
  const c = 40;
  // patient's view: left half of the field / right half
  const leftHalf = eye === 'left' ? { sup: field.temporalSuperior, inf: field.temporalInferior } : { sup: field.nasalSuperior, inf: field.nasalInferior };
  const rightHalf = eye === 'left' ? { sup: field.nasalSuperior, inf: field.nasalInferior } : { sup: field.temporalSuperior, inf: field.temporalInferior };
  const q = (x0: number, y0: number, s: FieldStatus, key: string) => {
    const sx = x0 < 0 ? -1 : 1;
    const sy = y0 < 0 ? -1 : 1;
    const d = `M${c},${c} L${c + sx * R},${c} A${R},${R} 0 0 ${sx * sy < 0 ? 0 : 1} ${c},${c + sy * R} Z`;
    return <path key={key} d={d} fill={quadrantFill(s)} stroke='var(--lm-line)' strokeWidth={1} />;
  };
  const spared = [leftHalf.sup, leftHalf.inf, rightHalf.sup, rightHalf.inf].includes('spared-macula');
  const statuses = [leftHalf.sup, leftHalf.inf, rightHalf.sup, rightHalf.inf];
  const summary = statuses.every((s) => s === 'seen') ? 'full field' : statuses.every((s) => s === 'lost') ? 'no vision' : 'partial loss';
  return (
    <figure className='text-center'>
      <svg viewBox='0 0 80 80' className='mx-auto w-[5.5rem]' role='img' aria-label={`${eye === 'left' ? 'Left' : 'Right'} eye: ${summary}. Upper left ${leftHalf.sup}, lower left ${leftHalf.inf}, upper right ${rightHalf.sup}, lower right ${rightHalf.inf}.`}>
        {q(-1, -1, leftHalf.sup, 'ls')}
        {q(-1, 1, leftHalf.inf, 'li')}
        {q(1, -1, rightHalf.sup, 'rs')}
        {q(1, 1, rightHalf.inf, 'ri')}
        {spared ? <circle cx={c} cy={c} r={7} fill={quadrantFill('seen')} stroke='var(--lm-line)' /> : null}
        <line x1={c} y1={c - R} x2={c} y2={c + R} stroke='var(--lm-muted)' strokeWidth={0.75} />
        <line x1={c - R} y1={c} x2={c + R} y2={c} stroke='var(--lm-muted)' strokeWidth={0.75} />
      </svg>
      <figcaption className='mt-0.5 text-[0.6875rem] text-lm-muted'>{eye === 'left' ? 'Left eye' : 'Right eye'}</figcaption>
    </figure>
  );
}

function VisualFields({ lesion }: { lesion: VisualLesion }) {
  return (
    <div className='mt-2'>
      <div className='flex justify-center gap-6'>
        <EyeDiagram field={lesion.deficit.leftEye} eye='left' />
        <EyeDiagram field={lesion.deficit.rightEye} eye='right' />
      </div>
      <p className='mt-1 text-center text-[0.6875rem] text-lm-muted'>Fields as the patient sees them · dark = lost{Object.values(lesion.deficit.leftEye).includes('spared-macula') || Object.values(lesion.deficit.rightEye).includes('spared-macula') ? ' · light centre = macula spared' : ''}</p>
    </div>
  );
}

function MotorDeficitView({ lesion }: { lesion: MotorLesion }) {
  const d = lesion.deficit;
  const parts: Record<string, boolean> = {
    'Lower face': d.distribution === 'face-arm-leg' || d.distribution === 'arm-face',
    Arm: d.distribution !== 'leg',
    Leg: d.distribution === 'face-arm-leg' || d.distribution === 'leg' || d.distribution === 'arm-leg'
  };
  return (
    <div className='mt-2 space-y-2 text-[0.8125rem]'>
      <p>
        Weak side: <span className='font-medium capitalize'>{d.weakSide}</span> ({d.relation} to the lesion{lesion.aboveDecussation ? ', which lies above the decussation' : ', below the decussation'})
      </p>
      <ul className='flex flex-wrap gap-1.5'>
        {Object.entries(parts).map(([k, weak]) => (
          <li key={k} className={cn('rounded border px-2 py-0.5', weak ? 'border-lm-accent text-lm-ink' : 'border-lm-line text-lm-muted line-through decoration-lm-muted/60')}>
            {k} {weak ? 'weak' : 'spared'}
          </li>
        ))}
      </ul>
      <div>
        <p className='text-[0.75rem] text-lm-muted'>Upper motor neuron signs</p>
        <ul className='lm-serif mt-1 list-disc space-y-0.5 pl-4 text-[0.84rem]'>
          {d.umnSigns.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
