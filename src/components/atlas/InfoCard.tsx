import { ArrowRight, ChevronDown, ChevronUp, Info, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useAtlas, useAtlasStore, useViewer } from '~/atlas/context';
import type { AtlasState, Store } from '~/atlas/store';
import { groupsFor, structureById } from '~/atlas/structures';
import { creditFor, entryIds, entryText, overviewOf, viewById, viewCredit, type AtlasView } from '~/atlas/views';
import { config, type OrganKey } from '~/config/lamina.config';
import { tours } from '~/data/tours';
import { cn } from '~/lib/utils';
import { goMode, goView, openEntry } from './actions';
import type { ModeDef } from './TopBar';
import { TourPanel } from './Tours';

interface NextLink {
  label: string;
  go: () => void;
}

/** What the card shows: a titled card (view, entry, structure) or a self-titled panel (mode, tour). */
interface CardModel {
  key: string;
  label: string;
  title: string;
  latin?: string;
  /** titled cards: the body under the title */
  body?: ReactNode;
  /** self-titled panels (In motion, tours) */
  panel?: ReactNode;
  close: () => void;
  closeLabel: string;
}

function useCard(organ: OrganKey, motion: ModeDef[], modePanel: ReactNode): CardModel | null {
  const store = useAtlasStore();
  const mode = useAtlas((s) => s.mode);
  const tour = useAtlas((s) => s.tour);
  const selected = useAtlas((s) => s.selected);
  const entry = useAtlas((s) => s.entry);
  const viewId = useAtlas((s) => s.view);
  const view = viewById(organ, viewId) ?? overviewOf(organ);

  if (tour) {
    const t = tours.find((x) => x.id === tour.id);
    return {
      key: `tour-${tour.id}`,
      label: 'Guided tour',
      title: t?.title ?? 'Tour',
      panel: (
        <>
          <TourPanel />
          {mode !== 'explore' ? <div className='mt-8 border-t border-lm-line pt-6'>{modePanel}</div> : null}
        </>
      ),
      close: () => store.set({ tour: null, cyclePhase: null }),
      closeLabel: 'Leave the tour'
    };
  }
  if (mode !== 'explore') {
    const m = motion.find((x) => x.id === mode);
    return {
      key: `mode-${mode}`,
      label: 'In motion',
      title: m?.label ?? mode,
      panel: (
        <>
          {selected ? (
            <div className='mb-7 border-b border-lm-line pb-6'>
              <StructureBlock id={selected} compact />
            </div>
          ) : null}
          {modePanel}
        </>
      ),
      close: () => store.set({ cardClosed: true }),
      closeLabel: 'Hide the panel'
    };
  }
  if (selected) {
    const s = structureById.get(selected);
    if (s) {
      return {
        key: `s-${selected}`,
        label: groupsFor(organ).find((g) => g.id === s.group)?.label ?? (organ === 'heart' ? 'Heart' : 'Brain'),
        title: s.name + (s.side ? ` (${s.side})` : ''),
        latin: s.latin,
        body: <StructureBlock id={selected} />,
        close: () => store.set({ selected: null, isolate: false }),
        closeLabel: 'Close the card'
      };
    }
  }
  if (entry !== null && view.entries[entry]) {
    const e = view.entries[entry];
    const ids = entryIds(organ, e);
    const single = ids.length === 1 ? structureById.get(ids[0]) : undefined;
    const nextEntry = view.entries[entry + 1];
    const links: NextLink[] = [];
    if (nextEntry) links.push({ label: nextEntry.label, go: () => openEntry(store, entry + 1) });
    const vn = view.next[0];
    if (vn) links.push(linkFor(store, vn));
    return {
      key: `e-${view.id}-${entry}`,
      label: view.title,
      title: e.label,
      latin: single?.latin,
      body: (
        <>
          <Text>{entryText(organ, e)}</Text>
          <Credit text={creditFor(organ, ids)} />
          <NextLinks links={links} />
        </>
      ),
      close: () => store.set({ entry: null }),
      closeLabel: `Back to ${view.title.toLowerCase()}`
    };
  }
  return {
    key: `v-${view.id}`,
    label: view.label,
    title: view.title,
    body: <ViewBody organ={organ} view={view} />,
    close: () => store.set({ cardClosed: true }),
    closeLabel: 'Close the card'
  };
}

function linkFor(store: Store<AtlasState>, l: { label: string; view?: string; mode?: string }): NextLink {
  return { label: l.label, go: () => (l.view ? goView(store, l.view) : goMode(store, l.mode as AtlasState['mode'])) };
}

function ViewBody({ organ, view }: { organ: OrganKey; view: AtlasView }) {
  const store = useAtlasStore();
  return (
    <>
      <Text>{view.text}</Text>
      {view.planes?.length ? <PlanePicker organ={organ} planes={view.planes} /> : null}
      <Credit text={viewCredit(organ, view)} />
      <NextLinks links={view.next.slice(0, 2).map((l) => linkFor(store, l))} />
    </>
  );
}

/** Imaging planes and sections: a small picker, with the plane's offset. */
function PlanePicker({ organ, planes }: { organ: OrganKey; planes: string[] }) {
  const store = useAtlasStore();
  const plane = useAtlas((s) => s.plane);
  const offset = useAtlas((s) => s.planeOffset);
  const defs = planes.map((id) => config.planes[organ].find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
  return (
    <div className='mt-5'>
      <div className='flex flex-wrap gap-1' role='radiogroup' aria-label={organ === 'heart' ? 'Imaging plane' : 'Section plane'}>
        {defs.map((p) => (
          <button key={p.id} type='button' role='radio' aria-checked={plane === p.id} onClick={() => store.set({ plane: p.id, planeOffset: 0 })} className='lm-chip -ml-0.5'>
            {p.label}
          </button>
        ))}
      </div>
      {plane ? (
        <label className='mt-3 block'>
          <span className='flex justify-between text-[0.6875rem] text-lm-muted'>
            <span>Move the plane</span>
            <span className='lm-num'>{(offset * 1000).toFixed(0)} mm</span>
          </span>
          <input type='range' min={-40} max={40} step={1} value={Math.round(offset * 1000)} onChange={(e) => store.set({ planeOffset: Number(e.target.value) / 1000 })} className='lm-range mt-1 w-full' aria-label='Plane offset in millimetres' />
        </label>
      ) : null}
    </div>
  );
}

/** A structure's card body: description, then supply, nerves and a clinical note on request. */
function StructureBlock({ id, compact }: { id: string; compact?: boolean }) {
  const store = useAtlasStore();
  const viewer = useViewer();
  const isolate = useAtlas((s) => s.isolate);
  const [more, setMore] = useState(false);
  const s = structureById.get(id);
  if (!s) return null;
  const select = (rid: string) => {
    store.set({ selected: rid, isolate: false, cardClosed: false });
    viewer?.flyTo([rid], undefined, 1.6);
  };
  const related = (s.related ?? [])
    .map((r) => structureById.get(r))
    .filter((r): r is NonNullable<typeof r> => !!r)
    .slice(0, 2);
  const hasMore = !!(s.supply || s.innervation || s.clinical);
  return (
    <>
      {compact ? (
        <>
          <p className='lm-caps'>Selected</p>
          <h3 className='lm-title mt-2 text-[1.625rem]'>{s.name}</h3>
        </>
      ) : null}
      <Text>{s.description}</Text>
      {hasMore ? (
        <div className='mt-4'>
          <button type='button' onClick={() => setMore((m) => !m)} aria-expanded={more} className='flex items-center gap-1.5 text-[0.8125rem] text-lm-muted hover:text-lm-ink'>
            Supply, nerves and clinical note
            <ChevronDown className={cn('size-3.5 transition-transform', more ? 'rotate-180' : '')} aria-hidden />
          </button>
          {more ? (
            <dl className='mt-3 space-y-3 text-[0.875rem] leading-relaxed'>
              {s.supply ? <Row term='Blood supply' def={s.supply} /> : null}
              {s.innervation ? <Row term='Innervation' def={s.innervation} /> : null}
              {s.clinical ? <Row term='Clinical note' def={s.clinical} /> : null}
            </dl>
          ) : null}
        </div>
      ) : null}
      <div className='mt-4 flex gap-4 text-[0.8125rem] text-lm-muted'>
        <button type='button' onClick={() => store.set({ isolate: !isolate })} aria-pressed={isolate} className='hover:text-lm-ink aria-pressed:text-lm-ink'>
          {isolate ? 'Show the surroundings' : 'Isolate'}
        </button>
        <button type='button' onClick={() => viewer?.flyTo([s.id], undefined, 1.6)} className='hover:text-lm-ink'>
          Focus
        </button>
      </div>
      {compact ? null : <Credit text={creditFor(s.organ, [s.id])} />}
      <NextLinks links={related.map((r) => ({ label: r.name + (r.side && r.side !== s.side ? ` (${r.side})` : ''), go: () => select(r.id) }))} />
    </>
  );
}

function Row({ term, def }: { term: string; def: string }) {
  return (
    <div>
      <dt className='lm-caps text-[0.625rem]'>{term}</dt>
      <dd className='mt-1 text-lm-ink/90'>{def}</dd>
    </div>
  );
}

function Text({ children }: { children: ReactNode }) {
  return <p className='mt-4 text-[0.9375rem] leading-[1.62] text-lm-ink/90'>{children}</p>;
}

function Credit({ text }: { text: string }) {
  return <p className='mt-5 text-[0.75rem] leading-snug text-lm-muted'>{text}</p>;
}

function NextLinks({ links }: { links: NextLink[] }) {
  if (!links.length) return null;
  return (
    <ul className='mt-6 space-y-2.5'>
      {links.slice(0, 2).map((l) => (
        <li key={l.label}>
          <button type='button' onClick={l.go} className='lm-next text-left'>
            {l.label}
            <ArrowRight className='size-4 shrink-0' aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

function CloseButton({ onClick, label, className }: { onClick: () => void; label: string; className?: string }) {
  return (
    <button type='button' onClick={onClick} aria-label={label} title={label} className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-lm-muted hover:bg-[var(--lm-hover)] hover:text-lm-ink', className)}>
      <X className='size-[18px]' aria-hidden />
    </button>
  );
}

/** The right column (desktop): the card for the view, entry, structure, mode or tour. */
export function InfoCard({ organ, motion, modePanel }: { organ: OrganKey; motion: ModeDef[]; modePanel: ReactNode }) {
  const card = useCard(organ, motion, modePanel);
  const closed = useAtlas((s) => s.cardClosed);
  if (!card || closed) return null;
  if (card.panel) {
    return (
      <div key={card.key} className='lm-fade-in relative'>
        <CloseButton onClick={card.close} label={card.closeLabel} className='absolute -right-1.5 -top-1.5 z-10' />
        {card.panel}
      </div>
    );
  }
  return (
    <article key={card.key} aria-labelledby='card-title' className='lm-fade-in'>
      <div className='flex items-start justify-between gap-3'>
        <p className='lm-caps pt-1.5'>{card.label}</p>
        <CloseButton onClick={card.close} label={card.closeLabel} className='-mr-1.5' />
      </div>
      <h1 id='card-title' className='lm-title mt-2 text-[2.625rem]'>
        {card.title}
      </h1>
      {card.latin ? <p className='lm-serif mt-1.5 text-[1rem] italic text-lm-muted'>{card.latin}</p> : null}
      {card.body}
    </article>
  );
}

/** When the card is closed, one small button brings it back. */
export function CardReopen() {
  const store = useAtlasStore();
  const closed = useAtlas((s) => s.cardClosed);
  if (!closed) return null;
  return (
    <button type='button' onClick={() => store.set({ cardClosed: false })} className='flex size-9 items-center justify-center rounded-full text-lm-muted hover:bg-[var(--lm-hover)] hover:text-lm-ink' aria-label='Show the card'>
      <Info className='size-[18px]' aria-hidden />
    </button>
  );
}

/** Phones: the card as a bottom sheet that starts collapsed to its title. */
export function CardSheet({ organ, motion, modePanel, entries }: { organ: OrganKey; motion: ModeDef[]; modePanel: ReactNode; entries?: ReactNode }) {
  const store = useAtlasStore();
  const sheet = useAtlas((s) => s.sheet);
  const closed = useAtlas((s) => s.cardClosed);
  const card = useCard(organ, motion, modePanel);
  if (!card) return null;
  const open = sheet === 'open';
  if (closed) {
    return (
      <div className='lm-glass fixed bottom-4 right-4 z-20 rounded-full lg:hidden'>
        <CardReopen />
      </div>
    );
  }
  return (
    <section aria-label='Details' className='lm-popover fixed inset-x-0 bottom-0 z-20 rounded-t-[1.25rem] border-x-0 border-b-0 lg:hidden'>
      <div className='flex items-start gap-2 px-5 pb-3 pt-2'>
        <button type='button' onClick={() => store.set({ sheet: open ? 'none' : 'open' })} aria-expanded={open} className='min-w-0 flex-1 text-left'>
          <span className='mx-auto mb-2 block h-1 w-9 rounded-full bg-lm-line' aria-hidden />
          <span className='lm-caps block truncate'>{card.label}</span>
          <span className='mt-1 flex items-center gap-2'>
            <span className='lm-title truncate text-[1.5rem]'>{card.title}</span>
            {open ? <ChevronDown className='size-4 shrink-0 text-lm-muted' aria-hidden /> : <ChevronUp className='size-4 shrink-0 text-lm-muted' aria-hidden />}
          </span>
        </button>
        <CloseButton onClick={card.close} label={card.closeLabel} className='mt-3' />
      </div>
      {open ? (
        <div className='max-h-[58dvh] overflow-y-auto overscroll-contain px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]'>
          {card.panel ? card.panel : card.body}
          {entries}
        </div>
      ) : null}
    </section>
  );
}
