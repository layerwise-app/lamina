import { useAtlas, useAtlasStore, useViewer } from '~/atlas/context';
import { structureById } from '~/atlas/structures';
import { config } from '~/config/lamina.config';

/** The selected structure's card: names, description, supply, innervation, clinical note, related links. */
export function StructureCard({ onClose }: { onClose?: () => void }) {
  const store = useAtlasStore();
  const viewer = useViewer();
  const selected = useAtlas((s) => s.selected);
  const isolate = useAtlas((s) => s.isolate);
  const s = selected ? structureById.get(selected) : null;
  if (!s) return null;
  const layer = config.layers[s.organ].find((l) => l.id === s.layer);
  const go = (id: string) => {
    store.set({ selected: id, isolate: true });
    viewer?.flyTo([id], undefined, 1.6);
  };
  return (
    <article aria-labelledby='card-h' className='text-lm-ink'>
      <div className='flex items-start gap-2'>
        <span className='mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full' style={{ background: config.tissue[s.tissue] }} aria-hidden />
        <div className='min-w-0 flex-1'>
          <h2 id='card-h' className='text-[1.0625rem] font-semibold leading-snug'>
            {s.name}
          </h2>
          {s.latin ? <p className='lm-serif text-[0.875rem] italic text-lm-muted'>{s.latin}</p> : null}
          <p className='mt-0.5 text-[0.6875rem] text-lm-muted'>
            {layer?.label}
            {s.side ? ` · ${s.side}` : ''}
          </p>
        </div>
        <button type='button' aria-label='Close the card and clear the selection' className='-mr-1 rounded px-1.5 text-lg leading-none text-lm-muted hover:text-lm-ink' onClick={() => (onClose ? onClose() : store.set({ selected: null, isolate: false }))}>
          ×
        </button>
      </div>
      <p className='lm-serif mt-2.5 text-[0.9375rem] leading-relaxed'>{s.description}</p>
      <dl className='mt-3 space-y-2 text-[0.8125rem]'>
        {s.supply ? <Row term='Blood supply' def={s.supply} /> : null}
        {s.innervation ? <Row term='Innervation' def={s.innervation} /> : null}
        {s.clinical ? <Row term='Clinical note' def={s.clinical} /> : null}
      </dl>
      {s.related?.length ? (
        <div className='mt-3'>
          <div className='lm-eyebrow'>Related</div>
          <ul className='mt-1 flex flex-wrap gap-1'>
            {s.related
              .map((id) => structureById.get(id))
              .filter((r): r is NonNullable<typeof r> => !!r)
              .map((r) => (
                <li key={r.id}>
                  <button type='button' onClick={() => go(r.id)} className='rounded border border-lm-line px-1.5 py-0.5 text-[0.75rem] text-lm-muted hover:border-lm-accent hover:text-lm-ink'>
                    {r.name}
                    {r.side ? ` (${r.side[0].toUpperCase()})` : ''}
                  </button>
                </li>
              ))}
          </ul>
        </div>
      ) : null}
      <div className='mt-3 flex gap-1.5'>
        <button type='button' onClick={() => store.set({ isolate: !isolate })} aria-pressed={isolate} className='rounded border border-lm-line px-2 py-1 text-[0.75rem] text-lm-muted hover:text-lm-ink aria-pressed:border-lm-accent aria-pressed:text-lm-ink'>
          {isolate ? 'Show surroundings' : 'Isolate'}
        </button>
        <button type='button' onClick={() => viewer?.flyTo([s.id], undefined, 1.6)} className='rounded border border-lm-line px-2 py-1 text-[0.75rem] text-lm-muted hover:text-lm-ink'>
          Focus
        </button>
      </div>
    </article>
  );
}

function Row({ term, def }: { term: string; def: string }) {
  return (
    <div>
      <dt className='lm-eyebrow'>{term}</dt>
      <dd className='lm-serif mt-0.5 leading-relaxed text-lm-ink'>{def}</dd>
    </div>
  );
}
