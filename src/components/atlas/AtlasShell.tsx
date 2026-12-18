import { useEffect, useState, type ReactNode } from 'react';
import { useAtlas, useAtlasStore, useViewer } from '~/atlas/context';
import { listedViews, overviewOf, viewById } from '~/atlas/views';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '~/components/ui/dialog';
import type { OrganKey } from '~/config/lamina.config';
import { config } from '~/config/lamina.config';
import { cn } from '~/lib/utils';
import { goMode, goOverview, goView, openEntry } from './actions';
import { AdvancedDrawer } from './AdvancedDrawer';
import { CardReopen, CardSheet, InfoCard } from './InfoCard';
import { SearchDialog } from './SearchDialog';
import { TopBar, type ModeDef } from './TopBar';
import { ToursDialog } from './Tours';
import { ViewControls, Hint } from './ViewControls';
import { ViewerCanvas } from './ViewerCanvas';
import { menuViewOf, ViewEntriesList, ViewNav, ViewNavToggle, ViewScroller } from './ViewNav';

export interface AtlasShellProps {
  organ: OrganKey;
  /** the physiology modes listed under "In motion" */
  motion: ModeDef[];
  /** the open mode's panel (charts and controls), shown in the card */
  modePanel?: ReactNode;
  /** a mode that replaces the 3D view (the neuron close-up) */
  stage?: ReactNode;
  /** runtime controllers (no UI) */
  controllers?: ReactNode;
  /** server-rendered summary for search engines and screen readers */
  summary: ReactNode;
}

const SHORTCUTS: [string, string][] = [
  ['⌘K, Ctrl+K or /', 'Search anatomy'],
  ['← and →', 'Previous or next view'],
  ['↑ and ↓', 'Previous or next structure in the view'],
  ['Esc', 'Close the card, or clear the selection'],
  ['1 – 4', 'The overview, then each In motion mode'],
  ['R', 'Recentre the view'],
  ['F', 'Focus the camera on the selection'],
  ['I', 'Isolate the selection on or off'],
  ['[ and ]', 'Peel one layer back or out'],
  ['P', 'Next section plane; Shift+P clears it'],
  ['A', 'Advanced: layers, sections and every structure'],
  ['Space', 'Play or pause (In motion)'],
  ['T', 'Light or dark theme'],
  ['?', 'Help and shortcuts'],
  ['Double-click', 'Focus the structure under the pointer'],
  ['Drag · right-drag · scroll', 'Rotate · pan · zoom (pinch and two-finger drag on touch)']
];

/* desktop column widths (px) and the space they cover, for centring the organ */
const NAV_W = 272;
const CARD_W = 392;
const MODE_W = 432;
const EDGE = 72;

/**
 * The atlas page: the organ fills the screen on its backdrop; the top bar,
 * the view list (left), the card (right) and the zoom controls sit directly
 * on it. Advanced controls live in a drawer. On phones the list becomes a
 * scroller under the top bar and the card a bottom sheet.
 */
export function AtlasShell({ organ, motion, modePanel, stage, controllers, summary }: AtlasShellProps) {
  const store = useAtlasStore();
  const viewer = useViewer();
  const mode = useAtlas((s) => s.mode);
  const tour = useAtlas((s) => s.tour);
  const navOpen = useAtlas((s) => s.navOpen);
  const cardClosed = useAtlas((s) => s.cardClosed);
  const [search, setSearch] = useState(false);
  const [help, setHelp] = useState(false);
  const [tours, setTours] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearch(true);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"][data-state="open"]')) return;
      const s = store.get();
      const peelMax = config.layers[organ].filter((l) => l.peel).length - 1;
      switch (e.key) {
        case '/':
          e.preventDefault();
          setSearch(true);
          break;
        case 'Escape':
          if (s.advanced) store.set({ advanced: false });
          else if (s.selected) store.set({ selected: null, isolate: false });
          else if (s.entry !== null) store.set({ entry: null });
          else if (!s.cardClosed) store.set({ cardClosed: true });
          break;
        case 'ArrowRight':
        case 'ArrowLeft': {
          if (s.mode !== 'explore' || s.tour) return;
          const list = listedViews(organ);
          const cur = menuViewOf(organ, viewById(organ, s.view) ?? overviewOf(organ));
          const i = Math.max(0, list.findIndex((v) => v.id === cur.id));
          goView(store, list[(i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length].id);
          break;
        }
        case 'ArrowDown':
        case 'ArrowUp': {
          const v = viewById(organ, s.view);
          if (s.mode !== 'explore' || s.tour || !v || v.id === overviewOf(organ).id || !v.entries.length) return;
          e.preventDefault();
          const n = v.entries.length;
          const i = s.entry === null ? (e.key === 'ArrowDown' ? 0 : n - 1) : (s.entry + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
          openEntry(store, i);
          break;
        }
        case '1':
          goOverview(store);
          break;
        case '2':
        case '3':
        case '4': {
          const m = motion[Number(e.key) - 2];
          if (m) goMode(store, m.id);
          break;
        }
        case ']':
          store.set({ peel: Math.min(peelMax, Math.floor(s.peel) + 1) });
          break;
        case '[':
          store.set({ peel: Math.max(0, Math.ceil(s.peel) - 1) });
          break;
        case 'p':
        case 'P': {
          if (e.shiftKey) {
            store.set({ plane: null, planeOffset: 0 });
            break;
          }
          const planes = config.planes[organ];
          const i = planes.findIndex((p) => p.id === s.plane);
          store.set({ plane: planes[(i + 1) % planes.length].id, planeOffset: 0 });
          break;
        }
        case 'a':
          store.set({ advanced: !s.advanced });
          break;
        case 'i':
          if (s.selected) store.set({ isolate: !s.isolate });
          break;
        case 'f':
          if (s.selected) viewer?.flyTo([s.selected], undefined, 1.6);
          break;
        case 'r':
          viewer?.frameOrgan();
          break;
        case ' ':
          if (s.mode !== 'explore') {
            e.preventDefault();
            store.set({ playing: !s.playing });
          }
          break;
        case 't':
          document.querySelector<HTMLButtonElement>('[data-theme-toggle]')?.click();
          break;
        case '?':
          setHelp(true);
          break;
        default:
          return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store, viewer, organ, motion]);

  const wide = mode !== 'explore' || !!tour;
  const right = cardClosed ? EDGE : wide ? MODE_W : CARD_W;
  const left = navOpen ? NAV_W : EDGE;

  return (
    <div className='fixed inset-0 overflow-hidden bg-[var(--lm-viewport-edge)] text-lm-ink'>
      <div className={cn('absolute inset-0', stage && 'invisible')}>
        <ViewerCanvas organ={organ} insets={{ desktop: [left, right], mobileTop: 100, mobileBottom: 86 }} />
      </div>
      {stage ? <div className='absolute inset-0 pt-14 lg:pt-[4.5rem]'>{stage}</div> : null}
      {controllers}

      {/* soft scrims keep the columns' text readable over the backdrop */}
      <div className='lm-scrim-left pointer-events-none absolute inset-y-0 left-0 hidden w-[22rem] lg:block' aria-hidden style={{ opacity: navOpen ? 1 : 0, transition: 'opacity 300ms' }} />
      <div className='lm-scrim-right pointer-events-none absolute inset-y-0 right-0 hidden w-[30rem] lg:block' aria-hidden style={{ opacity: cardClosed ? 0 : 1, transition: 'opacity 300ms' }} />

      <TopBar onSearch={() => setSearch(true)} onHelp={() => setHelp(true)} onTours={() => setTours(true)} />

      {/* desktop: left column */}
      <div className='absolute bottom-0 left-0 top-[4.5rem] z-10 hidden lg:block' style={{ width: navOpen ? NAV_W : undefined }}>
        {navOpen ? (
          <ViewNav organ={organ} motion={motion} />
        ) : (
          <div className='pl-8 pt-1'>
            <ViewNavToggle />
          </div>
        )}
      </div>

      {/* desktop: the card */}
      <aside aria-label='Details' className='lm-scroll-y lm-on-scene absolute right-0 top-[4.5rem] z-10 hidden max-h-[calc(100%-10rem)] pb-6 pl-4 pr-10 lg:block' style={{ width: cardClosed ? undefined : right }}>
        {cardClosed ? (
          <div className='-mr-2 flex justify-end'>
            <CardReopen />
          </div>
        ) : (
          <InfoCard organ={organ} motion={motion} modePanel={modePanel} />
        )}
      </aside>

      {/* desktop: zoom, recentre, scale; and the hint */}
      {stage ? null : (
        <>
          <div className='absolute bottom-6 right-10 z-10 hidden lg:block'>
            <ViewControls />
          </div>
          <div className='absolute bottom-7 hidden lg:block' style={{ left: left, right: right }}>
            <Hint />
          </div>
        </>
      )}

      {/* phones: the views scroller, the hint, the scale and recentre, and the card as a bottom sheet */}
      <div className='absolute inset-x-0 top-14 z-10 lg:hidden'>
        <ViewScroller organ={organ} motion={motion} />
      </div>
      {stage ? null : (
        <>
          <div className='absolute inset-x-0 bottom-[6.25rem] z-10 lg:hidden'>
            <Hint />
          </div>
          <div className='absolute right-3 top-[6.5rem] z-10 lg:hidden'>
            <ViewControls compact />
          </div>
        </>
      )}
      <CardSheet organ={organ} motion={motion} modePanel={modePanel} entries={<ViewEntriesList organ={organ} />} />

      <AdvancedDrawer />

      {/* server-rendered: what this page is, for search engines and screen readers */}
      <div className='sr-only'>{summary}</div>

      <SearchDialog open={search} onOpenChange={setSearch} />
      <ToursDialog open={tours} onOpenChange={setTours} organ={organ} />
      <HelpDialog open={help} onOpenChange={setHelp} />
    </div>
  );
}

function HelpDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-w-lg'>
        <DialogHeader>
          <DialogTitle className='lm-title text-[1.75rem]'>Moving around</DialogTitle>
          <DialogDescription>
            Pick a view on the left to open the organ the way an anatomist would: cut, turned and lit for one idea. Click any part to read about it. In motion runs the physiology. Advanced (the sliders icon) has every layer, section and structure.
          </DialogDescription>
        </DialogHeader>
        <dl className='grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-[0.8125rem]'>
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className='contents'>
              <dt className='lm-num text-[0.75rem] text-muted-foreground'>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p className='text-[0.75rem] text-muted-foreground'>For education only; not for diagnosis. Every control is also reachable with Tab and Enter.</p>
      </DialogContent>
    </Dialog>
  );
}
