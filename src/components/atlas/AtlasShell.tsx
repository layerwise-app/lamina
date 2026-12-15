import { useEffect, useState, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '~/components/ui/dialog';
import { useAtlas, useAtlasStore, useViewer } from '~/atlas/context';
import { structureById } from '~/atlas/structures';
import type { OrganKey } from '~/config/lamina.config';
import { config } from '~/config/lamina.config';
import { cn } from '~/lib/utils';
import { LayerStack } from './LayerStack';
import { SearchDialog } from './SearchDialog';
import { SectionPicker } from './SectionPicker';
import { StructureCard } from './StructureCard';
import { StructureTree } from './StructureTree';
import { Toolbar, type ModeDef } from './Toolbar';
import { TourPanel, ToursDialog } from './Tours';
import { ViewerCanvas } from './ViewerCanvas';

export interface AtlasShellProps {
  organ: OrganKey;
  modes: ModeDef[];
  /** server-rendered introduction shown when nothing is selected */
  intro: ReactNode;
  /** extra controls in the left column (views, cortex colouring) */
  leftExtra?: ReactNode;
  /** per-mode panel in the right column */
  modePanel?: ReactNode;
  /** a mode that replaces the 3D view (the neuron close-up) */
  stage?: ReactNode;
  /** runtime controllers (no UI) */
  controllers?: ReactNode;
}

const SHORTCUTS: [string, string][] = [
  ['⌘K, Ctrl+K or /', 'Search structures'],
  ['Esc', 'Clear the selection or close'],
  ['1 – 4', 'Switch mode'],
  ['[ and ]', 'Peel one layer back or out'],
  ['P', 'Next section plane; Shift+P clears it'],
  ['I', 'Isolate the selection on or off'],
  ['F', 'Focus the camera on the selection'],
  ['R', 'Reset the view'],
  ['Space', 'Play or pause (cardiac cycle, flow, electrical, neuron)'],
  ['T', 'Light or dark theme'],
  ['?', 'Show these shortcuts'],
  ['Double-click', 'Focus the structure under the pointer'],
  ['Drag · right-drag · scroll', 'Rotate · pan · zoom (pinch and two-finger drag on touch)']
];

export function AtlasShell({ organ, modes, intro, leftExtra, modePanel, stage, controllers }: AtlasShellProps) {
  const store = useAtlasStore();
  const viewer = useViewer();
  const selected = useAtlas((s) => s.selected);
  const mode = useAtlas((s) => s.mode);
  const sheet = useAtlas((s) => s.sheet);
  const tour = useAtlas((s) => s.tour);
  const [search, setSearch] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [tours, setTours] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearch(true);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      const s = store.get();
      const peelMax = config.layers[organ].filter((l) => l.peel).length - 1;
      switch (e.key) {
        case '/':
          e.preventDefault();
          setSearch(true);
          break;
        case 'Escape':
          if (s.selected) store.set({ selected: null, isolate: false });
          break;
        case '1':
        case '2':
        case '3':
        case '4': {
          const m = modes[Number(e.key) - 1];
          if (m) store.set({ mode: m.id });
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
          setShortcuts(true);
          break;
        default:
          return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store, viewer, organ, modes]);

  const right = (
    <>
      {tour ? <TourPanel /> : null}
      {selected ? <StructureCard /> : mode === 'explore' && !tour ? intro : null}
      {modePanel ? <div className={cn(selected || tour ? 'mt-4 border-t border-lm-line pt-4' : '')}>{modePanel}</div> : null}
    </>
  );

  const left = (
    <>
      <LayerStack />
      <SectionPicker />
      {leftExtra}
      <StructureTree />
    </>
  );

  return (
    <div className='fixed inset-0 flex flex-col overflow-hidden bg-[var(--lm-viewport-edge)] text-lm-ink'>
      <Toolbar modes={modes} onSearch={() => setSearch(true)} onShortcuts={() => setShortcuts(true)} onTours={() => setTours(true)} />
      <div className='relative min-h-0 flex-1'>
        <div className={cn('absolute inset-0', stage && 'invisible')}>
          <ViewerCanvas organ={organ} panels />
        </div>
        {stage ? <div className='absolute inset-0'>{stage}</div> : null}
        {controllers}
        {/* desktop columns */}
        {/* a stage (the neuron close-up) replaces the organ, so its layer controls step aside */}
        {stage ? null : (
          <aside aria-label='Layers, sections and structures' className='lm-panel lm-no-print absolute bottom-3 left-3 top-3 hidden w-[17rem] flex-col gap-4 overflow-hidden rounded-md p-3 lg:flex'>
            {left}
          </aside>
        )}
        <aside aria-label='Details' className='lm-panel absolute bottom-3 right-3 top-3 hidden w-[22rem] overflow-y-auto rounded-md p-4 lg:block'>
          {right}
        </aside>
        {/* small screens */}
        <MobileBar modes={modes} hideLayers={!!stage} />
        {sheet !== 'none' ? (
          <div className='lm-panel absolute inset-x-0 bottom-12 z-10 flex max-h-[62%] flex-col gap-4 overflow-y-auto rounded-t-lg p-4 lg:hidden' role='dialog' aria-label={sheet === 'layers' ? 'Layers and sections' : sheet === 'mode' ? 'Mode' : 'Details'}>
            <div className='flex justify-end'>
              <button type='button' className='text-[0.75rem] text-lm-muted' onClick={() => store.set({ sheet: 'none' })}>
                Close
              </button>
            </div>
            {sheet === 'layers' ? (
              <>
                <LayerStack />
                <SectionPicker />
                {leftExtra}
              </>
            ) : sheet === 'info' ? (
              <>
                {tour ? <TourPanel /> : null}
                {selected ? <StructureCard /> : intro}
                <StructureTree />
              </>
            ) : (
              <>
                <div className='flex flex-wrap gap-1'>
                  {modes.map((m) => (
                    <button key={m.id} type='button' onClick={() => store.set({ mode: m.id })} aria-pressed={mode === m.id} className='rounded border border-lm-line px-2 py-1 text-[0.8125rem] text-lm-muted aria-pressed:border-lm-accent aria-pressed:text-lm-ink'>
                      {m.label}
                    </button>
                  ))}
                </div>
                {modePanel}
              </>
            )}
          </div>
        ) : null}
        {selected && sheet === 'none' ? <MobilePeek /> : null}
        <a href='https://layerwise.app' target='_blank' rel='noopener' className={cn('lm-no-print absolute bottom-[3.6rem] left-3 hidden text-[0.6875rem] text-lm-muted hover:text-lm-ink lg:bottom-1 lg:block', stage ? 'lg:left-3' : 'lg:left-[18.5rem]')}>
          Powered by Layerwise
        </a>
      </div>
      <SearchDialog open={search} onOpenChange={setSearch} />
      <ToursDialog open={tours} onOpenChange={setTours} organ={organ} />
      <Dialog open={shortcuts} onOpenChange={setShortcuts}>
        <DialogContent className='max-w-md'>
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>Every control is also reachable with Tab and Enter.</DialogDescription>
          </DialogHeader>
          <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[0.8125rem]'>
            {SHORTCUTS.map(([k, v]) => (
              <div key={k} className='contents'>
                <dt className='lm-num text-[0.75rem] text-muted-foreground'>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MobileBar({ modes, hideLayers }: { modes: ModeDef[]; hideLayers: boolean }) {
  const store = useAtlasStore();
  const sheet = useAtlas((s) => s.sheet);
  const mode = useAtlas((s) => s.mode);
  const label = modes.find((m) => m.id === mode)?.short ?? 'Mode';
  const btn = (id: 'layers' | 'info' | 'mode', text: string) => (
    <button type='button' onClick={() => store.set({ sheet: sheet === id ? 'none' : id })} aria-expanded={sheet === id} className={cn('flex-1 py-3 text-[0.8125rem]', sheet === id ? 'text-lm-ink' : 'text-lm-muted')}>
      {text}
    </button>
  );
  return (
    <nav aria-label='Panels' className='lm-panel lm-no-print absolute inset-x-0 bottom-0 z-10 flex h-12 items-stretch border-x-0 border-b-0 lg:hidden'>
      {hideLayers ? null : btn('layers', 'Layers')}
      {btn('mode', label)}
      {btn('info', 'Structures')}
      <a href='https://layerwise.app' target='_blank' rel='noopener' className='flex items-center px-2 text-[0.625rem] text-lm-muted'>
        Powered by Layerwise
      </a>
    </nav>
  );
}

function MobilePeek() {
  const store = useAtlasStore();
  const selected = useAtlas((s) => s.selected);
  return (
    <button type='button' onClick={() => store.set({ sheet: 'info' })} className='lm-panel absolute inset-x-3 bottom-[3.6rem] z-10 rounded-md px-3 py-2 text-left lg:hidden'>
      <span className='lm-eyebrow block'>Selected · tap for details</span>
      <SelectedName id={selected} />
    </button>
  );
}

function SelectedName({ id }: { id: string | null }) {
  return <span className='text-[0.875rem] font-semibold text-lm-ink'>{id ? (structureById.get(id)?.name ?? id) : null}</span>;
}
