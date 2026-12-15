import { useAtlas, useAtlasStore, useViewer } from '~/atlas/context';
import type { CortexColoring } from '~/atlas/store';
import { config, type LayerState } from '~/config/lamina.config';
import { functionalLegend, lobeLegend, territoryLegend } from '~/data/brain/cortex-maps';
import { cn } from '~/lib/utils';

/** Standard and system views (coronary circulation, valves from above, conduction only). */
export function ViewsPicker() {
  const store = useAtlasStore();
  const viewer = useViewer();
  const organ = useAtlas((s) => s.organ);
  const current = useAtlas((s) => s.view);
  const views = config.views[organ];
  const choose = (id: string) => {
    const v = views.find((x) => x.id === id)!;
    const s = store.get();
    const layers: Record<string, LayerState> = {};
    for (const l of config.layers[organ]) layers[l.id] = v.layers?.[l.id] ?? (current && views.find((x) => x.id === current)?.layers ? l.initial : s.layers[l.id]);
    store.set({ view: id, layers, peel: 0, selected: null, isolate: false, plane: null });
    viewer?.setHidden(v.hide ?? []);
    viewer?.setView(id);
  };
  const note = views.find((v) => v.id === current)?.note;
  return (
    <section aria-labelledby='views-h'>
      <h2 id='views-h' className='lm-eyebrow'>
        Views
      </h2>
      <div className='mt-1.5 flex flex-wrap gap-1'>
        {views.map((v) => (
          <button key={v.id} type='button' onClick={() => choose(v.id)} aria-pressed={current === v.id} className={cn('rounded border px-2 py-1 text-[0.75rem]', current === v.id ? 'border-lm-accent bg-lm-accent-soft text-lm-ink' : 'border-lm-line text-lm-muted hover:text-lm-ink')}>
            {v.label}
          </button>
        ))}
      </div>
      {note ? <p className='lm-serif mt-1.5 text-[0.8125rem] leading-snug text-lm-muted'>{note}</p> : null}
    </section>
  );
}

const CORTEX_OPTIONS: { id: CortexColoring; label: string }[] = [
  { id: 'none', label: 'Tissue' },
  { id: 'lobe', label: 'Lobes' },
  { id: 'function', label: 'Functional areas' },
  { id: 'territory', label: 'Arterial territory' }
];

export function CortexPicker() {
  const store = useAtlasStore();
  const cortex = useAtlas((s) => s.cortex);
  const legend =
    cortex === 'lobe'
      ? lobeLegend.map((l) => ({ id: l.id, label: l.label, color: config.maps.lobe[l.id] }))
      : cortex === 'function'
        ? functionalLegend.map((l) => ({ id: l.id, label: l.label, color: config.maps.function[l.id] }))
        : cortex === 'territory'
          ? territoryLegend.map((l) => ({ id: l.id, label: l.label, color: config.maps.territory[l.id] }))
          : [];
  return (
    <section aria-labelledby='cortex-h'>
      <h2 id='cortex-h' className='lm-eyebrow'>
        Colour the cortex by
      </h2>
      <div className='mt-1.5 flex flex-wrap gap-1' role='radiogroup' aria-label='Cortex colouring'>
        {CORTEX_OPTIONS.map((o) => (
          <button key={o.id} type='button' role='radio' aria-checked={cortex === o.id} onClick={() => store.set({ cortex: o.id })} className={cn('rounded border px-2 py-1 text-[0.75rem]', cortex === o.id ? 'border-lm-accent bg-lm-accent-soft text-lm-ink' : 'border-lm-line text-lm-muted hover:text-lm-ink')}>
            {o.label}
          </button>
        ))}
      </div>
      {legend.length ? (
        <ul className='mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[0.75rem] text-lm-ink'>
          {legend.map((l) => (
            <li key={l.id} className='flex items-center gap-1.5'>
              <span className='h-2.5 w-2.5 shrink-0 rounded-[2px]' style={{ background: l.color }} aria-hidden />
              {l.label}
            </li>
          ))}
          {cortex === 'territory' ? (
            <li className='col-span-2 flex items-center gap-1.5'>
              <span className='h-2.5 w-2.5 shrink-0 rounded-[2px]' style={{ background: `repeating-linear-gradient(45deg, ${config.maps.territory.aca} 0 1px, ${config.maps.territory.mca} 1px 3px)` }} aria-hidden />
              Border zone (watershed): fine hatch in the neighbouring territory&rsquo;s colour where two territories meet
            </li>
          ) : null}
          {cortex !== 'none' ? (
            <li className='col-span-2 flex items-center gap-1.5 text-lm-muted'>
              <span className='h-2.5 w-2.5 shrink-0 rounded-[2px]' style={{ background: config.maps.unassigned }} aria-hidden />
              {cortex === 'function' ? 'Other cortex' : 'Not assigned (see the structure card)'}
            </li>
          ) : null}
        </ul>
      ) : null}
      {cortex === 'function' ? <p className='lm-serif mt-1.5 text-[0.75rem] leading-snug text-lm-muted'>Broca and Wernicke areas are shown on the left only: language is lateralised to the left hemisphere in most people.</p> : null}
    </section>
  );
}
