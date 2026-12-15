import { config } from '~/config/lamina.config';
import { useAtlas, useAtlasStore } from '~/atlas/context';
import { cn } from '~/lib/utils';

export function SectionPicker() {
  const store = useAtlasStore();
  const organ = useAtlas((s) => s.organ);
  const plane = useAtlas((s) => s.plane);
  const offset = useAtlas((s) => s.planeOffset);
  const planes = config.planes[organ];
  return (
    <section aria-labelledby='section-h'>
      <div className='flex items-baseline justify-between'>
        <h2 id='section-h' className='lm-eyebrow'>
          Section
        </h2>
        {plane ? (
          <button type='button' className='text-[0.6875rem] text-lm-muted underline-offset-2 hover:text-lm-ink hover:underline' onClick={() => store.set({ plane: null, planeOffset: 0 })}>
            Clear
          </button>
        ) : null}
      </div>
      <div className='mt-1.5 flex flex-wrap gap-1' role='radiogroup' aria-label='Section plane'>
        {planes.map((p) => (
          <button
            key={p.id}
            type='button'
            role='radio'
            aria-checked={plane === p.id}
            onClick={() => store.set({ plane: plane === p.id ? null : p.id, planeOffset: 0 })}
            className={cn('rounded border px-2 py-1 text-[0.75rem]', plane === p.id ? 'border-lm-accent bg-lm-accent-soft text-lm-ink' : 'border-lm-line text-lm-muted hover:text-lm-ink')}
          >
            {p.label}
          </button>
        ))}
      </div>
      {plane ? (
        <label className='mt-2 block'>
          <span className='flex justify-between text-[0.6875rem] text-lm-muted'>
            <span>Move the plane (or drag its handle)</span>
            <span className='lm-num'>{(offset * 1000).toFixed(0)} mm</span>
          </span>
          <input
            type='range'
            min={-40}
            max={40}
            step={1}
            value={Math.round(offset * 1000)}
            onChange={(e) => store.set({ planeOffset: Number(e.target.value) / 1000 })}
            className='mt-1 w-full accent-[var(--lm-accent)]'
            aria-label='Plane offset in millimetres'
          />
        </label>
      ) : null}
    </section>
  );
}
