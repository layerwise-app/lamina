import { ArrowLeft, ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAtlas, useAtlasStore } from '~/atlas/context';
import { listedViews, overviewOf, viewById, type AtlasView } from '~/atlas/views';
import type { OrganKey } from '~/config/lamina.config';
import { cn } from '~/lib/utils';
import { goMode, goOverview, goView, openEntry } from './actions';
import type { ModeDef } from './TopBar';

/** The listed view a hidden sub-view belongs to (the one whose "next" link leads to it). */
export function menuViewOf(organ: OrganKey, view: AtlasView): AtlasView {
  if (!view.hidden) return view;
  return listedViews(organ).find((v) => v.next.some((n) => n.view === view.id)) ?? overviewOf(organ);
}

/** Where the student is: the organ, then the view (and its parent for a sub-view), or the mode. */
function useTrail(organ: OrganKey, motion: ModeDef[]) {
  const viewId = useAtlas((s) => s.view);
  const mode = useAtlas((s) => s.mode);
  const tour = useAtlas((s) => s.tour);
  const overview = overviewOf(organ);
  const view = viewById(organ, viewId) ?? overview;
  const trail: string[] = [overview.menu];
  if (tour) trail.push('Tour');
  else if (mode !== 'explore') trail.push(motion.find((m) => m.id === mode)?.label ?? mode);
  else if (view.id !== overview.id) {
    const parent = menuViewOf(organ, view);
    if (parent.id !== view.id && parent.id !== overview.id) trail.push(parent.menu);
    trail.push(view.menu);
  }
  return { trail, atHome: trail.length === 1, view, mode, tour };
}

/**
 * Whether a scroller has more below its visible part (for the soft fade at its bottom edge).
 */
function useMoreBelow<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [more, setMore] = useState(false);
  const measure = useCallback(() => {
    const el = ref.current;
    if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4);
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const c of Array.from(el.children)) ro.observe(c);
    const mo = new MutationObserver(measure);
    mo.observe(el, { childList: true, subtree: true });
    el.addEventListener('scroll', measure, { passive: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, [measure]);
  return { ref, more };
}

/**
 * The left column: a plain serif list on the backdrop. On the organ overview it lists the
 * curated views and In motion (the physiology modes); inside a view, the structures that view
 * shows, then the other views. Groups collapse, a list longer than the column scrolls inside it
 * under a soft fade, and the whole column can be hidden.
 */
export function ViewNav({ organ, motion }: { organ: OrganKey; motion: ModeDef[] }) {
  const store = useAtlasStore();
  const entry = useAtlas((s) => s.entry);
  const { trail, atHome, view, mode, tour } = useTrail(organ, motion);
  const menuView = menuViewOf(organ, view);
  const inView = mode === 'explore' && !tour && view.id !== overviewOf(organ).id;
  const organName = organ === 'heart' ? 'heart' : 'brain';
  const views = inView ? listedViews(organ).filter((v) => v.id !== menuView.id) : listedViews(organ);
  const { ref, more } = useMoreBelow<HTMLElement>();
  const fade = more ? 'linear-gradient(to bottom, #000 calc(100% - 4.5rem), transparent)' : undefined;
  return (
    <nav ref={ref} aria-label='Views of the organ' className='lm-scroll-y lm-on-scene flex h-full flex-col pb-10 pl-10 pr-5 pt-1' style={{ maskImage: fade, WebkitMaskImage: fade }}>
      <div className='flex min-h-9 items-center gap-3 text-[0.875rem] text-lm-muted'>
        {atHome ? null : (
          <button type='button' onClick={() => goOverview(store)} className='-ml-1 flex items-center gap-1.5 rounded px-1 py-1 hover:text-lm-ink' aria-label={`Back to the ${overviewOf(organ).menu.toLowerCase()} overview`}>
            <ArrowLeft className='size-4' aria-hidden />
            Back
          </button>
        )}
        {atHome ? (
          <span className='text-lm-ink' aria-current='page'>
            {trail[0]}
          </span>
        ) : (
          <nav aria-label='Breadcrumb' className='min-w-0 truncate'>
            <button type='button' className='hover:text-lm-ink' onClick={() => goOverview(store)}>
              {trail[0]}
            </button>
          </nav>
        )}
        <button type='button' onClick={() => store.set({ navOpen: false })} className='ml-auto flex size-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--lm-hover)] hover:text-lm-ink' aria-label='Hide the list'>
          <PanelLeftClose className='size-4' aria-hidden />
        </button>
      </div>

      {inView && view.entries.length ? (
        <Group title={view.title} className='mt-6' key={view.id}>
          {view.entries.map((e, i) => (
            <Item key={e.label} small active={entry === i} onClick={() => openEntry(store, i)}>
              {e.label}
            </Item>
          ))}
        </Group>
      ) : null}

      <Group title={inView ? `Other views of the ${organName}` : `Views of the ${organName}`} className={inView ? 'mt-7' : 'mt-6'} key={inView ? 'other' : 'all'}>
        {views.map((v) => (
          <Item key={v.id} small={inView} active={mode === 'explore' && !tour && menuView.id === v.id} onClick={() => goView(store, v.id)}>
            {v.menu}
          </Item>
        ))}
      </Group>

      {inView ? null : (
        <Group title='In motion' className='mt-7'>
          {motion.map((m) => (
            <Item key={m.id} active={mode === m.id && !tour} onClick={() => goMode(store, m.id)}>
              {m.label}
            </Item>
          ))}
        </Group>
      )}
    </nav>
  );
}

function Group({ title, children, className, initiallyOpen = true }: { title: string; children: ReactNode; className?: string; initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <section className={className}>
      <h2>
        <button type='button' onClick={() => setOpen((o) => !o)} aria-expanded={open} className='lm-caps flex w-full items-center gap-1.5 py-1 text-left hover:opacity-80'>
          {title}
          <ChevronDown className={cn('size-3.5 transition-transform', open ? '' : '-rotate-90')} aria-hidden />
        </button>
      </h2>
      {open ? <ul className='mt-2'>{children}</ul> : null}
    </section>
  );
}

function Item({ children, active, onClick, small }: { children: ReactNode; active: boolean; onClick: () => void; small?: boolean }) {
  return (
    <li>
      <button
        type='button'
        onClick={onClick}
        aria-current={active ? 'true' : undefined}
        className={cn(
          'lm-serif group relative block w-full py-[0.3125rem] text-left leading-snug transition-colors',
          small ? 'text-[1rem]' : 'text-[1.1875rem]',
          active ? 'text-lm-ink' : 'text-lm-muted hover:text-lm-ink'
        )}
      >
        <span className={cn('absolute -left-4 top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-lm-accent transition-opacity', active ? 'opacity-100' : 'opacity-0')} aria-hidden />
        {children}
      </button>
    </li>
  );
}

/** The column's "show" button, when it is hidden. */
export function ViewNavToggle() {
  const store = useAtlasStore();
  return (
    <button type='button' onClick={() => store.set({ navOpen: true })} className='flex size-9 items-center justify-center rounded-full text-lm-muted hover:bg-[var(--lm-hover)] hover:text-lm-ink' aria-label='Show the list of views'>
      <PanelLeftOpen className='size-[18px]' aria-hidden />
    </button>
  );
}

/** Phones: views and In motion as one horizontal scroller under the top bar. */
export function ViewScroller({ organ, motion }: { organ: OrganKey; motion: ModeDef[] }) {
  const store = useAtlasStore();
  const viewId = useAtlas((s) => s.view);
  const mode = useAtlas((s) => s.mode);
  const tour = useAtlas((s) => s.tour);
  const view = viewById(organ, viewId) ?? overviewOf(organ);
  const menuView = menuViewOf(organ, view);
  const item = (key: string, label: string, active: boolean, onClick: () => void) => (
    <li key={key} className='shrink-0'>
      <button
        type='button'
        onClick={(e) => {
          onClick();
          e.currentTarget.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }}
        aria-current={active ? 'true' : undefined}
        className={cn('lm-serif relative py-2 text-[1.0625rem] leading-none', active ? 'text-lm-ink' : 'text-lm-muted')}
      >
        {label}
        {active ? <span className='absolute inset-x-0 bottom-0 h-px bg-lm-accent' aria-hidden /> : null}
      </button>
    </li>
  );
  return (
    <nav aria-label='Views of the organ' className='lm-scroll-x lm-on-scene'>
      <ul className='flex items-center gap-5 px-4 pr-8'>
        {listedViews(organ).map((v) => item(v.id, v.menu, mode === 'explore' && !tour && menuView.id === v.id, () => goView(store, v.id)))}
        <li className='h-4 w-px shrink-0 bg-lm-line' aria-hidden />
        {motion.map((m) => item(m.id, m.label, mode === m.id && !tour, () => goMode(store, m.id)))}
      </ul>
    </nav>
  );
}

/** Phones: the open view's structures, listed under the card in the bottom sheet. */
export function ViewEntriesList({ organ }: { organ: OrganKey }) {
  const store = useAtlasStore();
  const viewId = useAtlas((s) => s.view);
  const mode = useAtlas((s) => s.mode);
  const tour = useAtlas((s) => s.tour);
  const entry = useAtlas((s) => s.entry);
  const view = viewById(organ, viewId) ?? overviewOf(organ);
  if (mode !== 'explore' || tour || view.id === overviewOf(organ).id || !view.entries.length) return null;
  return (
    <section className='mt-7 border-t border-lm-line pt-5'>
      <h2 className='lm-caps'>In this view</h2>
      <ul className='mt-2'>
        {view.entries.map((e, i) => (
          <Item key={e.label} small active={entry === i} onClick={() => openEntry(store, i)}>
            {e.label}
          </Item>
        ))}
      </ul>
    </section>
  );
}
