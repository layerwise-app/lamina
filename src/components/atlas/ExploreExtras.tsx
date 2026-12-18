import { useAtlas, useAtlasStore } from '~/atlas/context';
import type { CortexColoring } from '~/atlas/store';
import { config } from '~/config/lamina.config';
import { functionalLegend, lobeLegend, territoryLegend } from '~/data/brain/cortex-maps';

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
      <h2 id='cortex-h' className='lm-caps'>
        Colour the cortex by
      </h2>
      <div className='mt-1.5 flex flex-wrap gap-1' role='radiogroup' aria-label='Cortex colouring'>
        {CORTEX_OPTIONS.map((o) => (
          <button key={o.id} type='button' role='radio' aria-checked={cortex === o.id} onClick={() => store.set({ cortex: o.id })} className='lm-chip'>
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
