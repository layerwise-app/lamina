import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useAtlas, useAtlasStore } from '~/atlas/context';
import { CortexPicker } from './ExploreExtras';
import { LayerStack } from './LayerStack';
import { SectionPicker } from './SectionPicker';
import { StructureTree } from './StructureTree';

/**
 * Advanced: the peel stack with per-layer toggles, the section planes, the
 * cortex colouring and the full structure tree with its filter. Closed by
 * default, behind one icon in the top bar; it does not block the model.
 */
export function AdvancedDrawer() {
  const store = useAtlasStore();
  const open = useAtlas((s) => s.advanced);
  const organ = useAtlas((s) => s.organ);
  const mode = useAtlas((s) => s.mode);
  const isolate = useAtlas((s) => s.isolate);
  const selected = useAtlas((s) => s.selected);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') store.set({ advanced: false });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, store]);
  if (!open) return null;
  return (
    <aside aria-label='Advanced' className='lm-popover lm-fade-in fixed inset-x-2 bottom-2 top-16 z-40 flex flex-col rounded-2xl lg:inset-x-auto lg:bottom-5 lg:left-5 lg:top-[4.75rem] lg:w-[21rem]'>
      <div className='flex items-center justify-between px-5 pb-2 pt-4'>
        <div>
          <p className='lm-caps'>Advanced</p>
          <p className='mt-1 text-[0.8125rem] text-lm-muted'>Layers, sections{organ === 'brain' ? ', colours' : ''} and every structure</p>
        </div>
        <button type='button' onClick={() => store.set({ advanced: false })} aria-label='Close Advanced' className='flex size-8 items-center justify-center rounded-full text-lm-muted hover:bg-[var(--lm-hover)] hover:text-lm-ink'>
          <X className='size-[18px]' aria-hidden />
        </button>
      </div>
      <div className='lm-scroll-y flex min-h-0 flex-1 flex-col gap-6 px-5 pb-5 pt-3'>
        {mode === 'neuron' ? null : <LayerStack />}
        {mode === 'neuron' ? null : <SectionPicker />}
        {organ === 'brain' && mode === 'explore' ? <CortexPicker /> : null}
        {selected ? (
          <label className='flex items-center gap-2 text-[0.8125rem] text-lm-ink'>
            <input type='checkbox' checked={isolate} onChange={(e) => store.set({ isolate: e.target.checked })} className='accent-[var(--lm-accent)]' />
            Isolate the selected structure
          </label>
        ) : null}
        <div className='flex min-h-[18rem] flex-1 flex-col'>
          <StructureTree />
        </div>
      </div>
    </aside>
  );
}
