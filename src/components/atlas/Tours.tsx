import { useNavigate } from '@tanstack/react-router';
import * as THREE from 'three/webgpu';
import { useEffect } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '~/components/ui/dialog';
import { useAtlas, useAtlasStore, useViewer } from '~/atlas/context';
import type { Mode } from '~/atlas/store';
import { config, type LayerState, type OrganKey } from '~/config/lamina.config';
import { tours, type Tour } from '~/data/tours';
import { overviewOf } from '~/atlas/views';

export function ToursDialog({ open, onOpenChange, organ }: { open: boolean; onOpenChange: (o: boolean) => void; organ: OrganKey }) {
  const store = useAtlasStore();
  const navigate = useNavigate();
  const start = (t: Tour) => {
    onOpenChange(false);
    if (t.organ !== organ) {
      void navigate({ to: t.organ === 'heart' ? '/heart' : '/brain', search: { tour: t.id } as never });
      return;
    }
    store.set({ tour: { id: t.id, step: 0 }, view: overviewOf(organ).id, entry: null, selected: null, cardClosed: false, advanced: false });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-w-lg'>
        <DialogHeader>
          <DialogTitle className='lm-title text-[1.75rem]'>Guided tours</DialogTitle>
          <DialogDescription>Short walks through one idea at a time. Use Back and Next, or leave at any step.</DialogDescription>
        </DialogHeader>
        <ul className='divide-y divide-border'>
          {tours.map((t) => (
            <li key={t.id}>
              <button type='button' onClick={() => start(t)} className='w-full rounded-md px-2 py-3 text-left hover:bg-[var(--lm-hover)]'>
                <span className='lm-caps'>
                  {t.organ} · {t.steps.length} steps
                </span>
                <span className='lm-serif mt-1 block text-[1.1875rem] leading-snug'>{t.title}</span>
                <span className='mt-0.5 block text-[0.8125rem] text-muted-foreground'>{t.summary}</span>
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
    if (step.focus?.length) viewer.flyTo(step.focus, view ? new THREE.Vector3(...view.direction) : undefined, 1.1);
    else if (view) viewer.setView(view.id);
    return () => viewer.setGlow([], 0);
  }, [tour, step, viewer, ready, organ, store]);

  if (!tour || !step || !tourState) return null;
  const n = tour.steps.length;
  const i = tourState.step;
  const go = (k: number) => store.set({ tour: { id: tour.id, step: k } });
  return (
    <section aria-labelledby='tour-h' aria-live='polite'>
      <p className='lm-caps pr-10'>Tour · {tour.title}</p>
      <h2 id='tour-h' className='lm-title mt-2 text-[2.25rem]'>
        {step.title}
      </h2>
      <p className='mt-4 text-[0.9375rem] leading-[1.62] text-lm-ink/90'>{step.body}</p>
      <div className='mt-6 flex items-center gap-2'>
        <button type='button' disabled={i === 0} onClick={() => go(i - 1)} className='lm-btn'>
          Back
        </button>
        {i < n - 1 ? (
          <button type='button' onClick={() => go(i + 1)} className='lm-btn' data-primary>
            Next
          </button>
        ) : (
          <button type='button' onClick={() => store.set({ tour: null, cyclePhase: null })} className='lm-btn' data-primary>
            Finish
          </button>
        )}
        <span className='lm-num ml-auto text-[0.75rem] text-lm-muted'>
          {i + 1} / {n}
        </span>
      </div>
      <div className='mt-3 flex gap-1' aria-hidden>
        {tour.steps.map((_, k) => (
          <span key={k} className='h-px flex-1' style={{ background: k <= i ? 'var(--lm-accent)' : 'var(--lm-line)' }} />
        ))}
      </div>
    </section>
  );
}
