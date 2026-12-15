import { useNavigate } from '@tanstack/react-router';
import * as THREE from 'three/webgpu';
import { useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '~/components/ui/dialog';
import { useAtlas, useAtlasStore, useViewer } from '~/atlas/context';
import type { Mode } from '~/atlas/store';
import { config, type LayerState, type OrganKey } from '~/config/lamina.config';
import { tours, type Tour } from '~/data/tours';

export function ToursDialog({ open, onOpenChange, organ }: { open: boolean; onOpenChange: (o: boolean) => void; organ: OrganKey }) {
  const store = useAtlasStore();
  const navigate = useNavigate();
  const start = (t: Tour) => {
    onOpenChange(false);
    if (t.organ !== organ) {
      void navigate({ to: t.organ === 'heart' ? '/heart' : '/brain', search: { tour: t.id } as never });
      return;
    }
    store.set({ tour: { id: t.id, step: 0 } });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-w-lg'>
        <DialogHeader>
          <DialogTitle>Guided tours</DialogTitle>
          <DialogDescription>Short walks through one idea at a time. Use Back and Next, or leave at any step.</DialogDescription>
        </DialogHeader>
        <ul className='divide-y divide-border'>
          {tours.map((t) => (
            <li key={t.id}>
              <button type='button' onClick={() => start(t)} className='w-full py-3 text-left hover:bg-accent/50'>
                <span className='lm-eyebrow'>
                  {t.organ} · {t.steps.length} steps
                </span>
                <span className='block text-[0.9375rem] font-semibold'>{t.title}</span>
                <span className='lm-serif block text-[0.875rem] text-muted-foreground'>{t.summary}</span>
              </button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

/** The current tour step, applied to the store and viewer whenever it changes. */
export function TourPanel() {
  const store = useAtlasStore();
  const viewer = useViewer();
  const tourState = useAtlas((s) => s.tour);
  const organ = useAtlas((s) => s.organ);
  const ready = useAtlas((s) => s.loading.done);
  const tour = tours.find((t) => t.id === tourState?.id && t.organ === organ);
  const step = tour?.steps[tourState?.step ?? 0];

  useEffect(() => {
    if (!tour || !step) return;
    const s = store.get();
    const layers: Record<string, LayerState> = { ...s.layers };
    if (step.layers) Object.assign(layers, step.layers);
    store.set({
      mode: step.mode as Mode,
      layers,
      peel: 0,
      plane: step.plane === undefined ? s.plane : step.plane,
      planeOffset: 0,
      selected: null,
      isolate: false,
      cyclePhase: step.cyclePhase ?? null,
      pathway: step.pathway ?? s.pathway
    });
    if (!viewer || !ready) return;
    viewer.setGlow(step.focus ?? [], 1);
    const view = step.view ? config.views[organ].find((v) => v.id === step.view) : null;
    if (step.focus?.length) viewer.flyTo(step.focus, view ? new THREE.Vector3(...view.direction) : undefined, 1.5);
    else if (view) viewer.setView(view.id);
    return () => viewer.setGlow([], 0);
  }, [tour, step, viewer, ready, organ, store]);

  if (!tour || !step || !tourState) return null;
  const n = tour.steps.length;
  const i = tourState.step;
  const go = (k: number) => store.set({ tour: { id: tour.id, step: k } });
  return (
    <section aria-labelledby='tour-h' aria-live='polite' className='mb-4 border-b border-lm-line pb-4'>
      <div className='flex items-baseline justify-between'>
        <span className='lm-eyebrow'>
          Tour · {tour.title}
        </span>
        <button type='button' className='text-[0.6875rem] text-lm-muted hover:text-lm-ink' onClick={() => store.set({ tour: null, cyclePhase: null })}>
          Leave
        </button>
      </div>
      <h2 id='tour-h' className='mt-1.5 text-[1.0625rem] font-semibold leading-snug'>
        {step.title}
      </h2>
      <p className='lm-serif mt-1.5 text-[0.9375rem] leading-relaxed'>{step.body}</p>
      <div className='mt-3 flex items-center gap-2'>
        <button type='button' disabled={i === 0} onClick={() => go(i - 1)} className='rounded border border-lm-line px-2.5 py-1 text-[0.8125rem] text-lm-ink disabled:opacity-40'>
          Back
        </button>
        <button type='button' disabled={i >= n - 1} onClick={() => go(i + 1)} className='rounded border border-lm-accent bg-lm-accent-soft px-2.5 py-1 text-[0.8125rem] text-lm-ink disabled:opacity-40'>
          Next
        </button>
        <span className='lm-num ml-auto text-[0.75rem] text-lm-muted'>
          {i + 1} / {n}
        </span>
      </div>
      <div className='mt-2 flex gap-0.5' aria-hidden>
        {tour.steps.map((_, k) => (
          <span key={k} className='h-0.5 flex-1 rounded' style={{ background: k <= i ? 'var(--lm-accent)' : 'var(--lm-line)' }} />
        ))}
      </div>
    </section>
  );
}
