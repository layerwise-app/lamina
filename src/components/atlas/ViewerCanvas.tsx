import { useEffect, useRef, useState } from 'react';
import { config, type OrganKey } from '~/config/lamina.config';
import { useAtlas, useAtlasContext } from '~/atlas/context';
import { decodeState, encodeState } from '~/atlas/deeplink';
import { extraLabels, structureById } from '~/atlas/structures';
import { cn } from '~/lib/utils';
import type { LabelLayout, Viewer } from '~/viewer/viewer';

/**
 * Hosts the 3D viewer. The viewer code (three.js) is loaded after first
 * paint, so the page's text renders on the server and appears immediately.
 */
export function ViewerCanvas({ organ, idleRotate = false, interactive = true, deepLink = true, panels = false, hoverLabels = true, insets, transparent = false }: { organ: OrganKey; idleRotate?: boolean; interactive?: boolean; deepLink?: boolean; panels?: boolean; hoverLabels?: boolean; insets?: { desktop: [number, number]; mobileBottom: number }; /** draw over the page's own background (home hero) */ transparent?: boolean }) {
  const ctx = useAtlasContext();
  const { store } = ctx;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<SVGLineElement>(null);
  const dotRef = useRef<SVGCircleElement>(null);
  const [attempt, setAttempt] = useState(0);
  const loading = useAtlas((s) => s.loading);
  const selected = useAtlas((s) => s.selected);
  const hovered = useAtlas((s) => s.hovered);
  const [hoverAt, setHoverAt] = useState<{ x: number; y: number } | null>(null);
  const [viewLabels, setViewLabels] = useState<{ text: string; x: number; y: number; visible: boolean }[] | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let viewer: Viewer | null = null;
    let disposed = false;
    const abort = new AbortController();
    const unsubs: (() => void)[] = [];
    const params = new URLSearchParams(window.location.search);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const link = deepLink ? decodeState(organ, window.location.search) : { state: {}, camera: null };
    if (deepLink) store.set(link.state);
    store.set({ loading: { loaded: 0, total: 0, done: false } });

    (async () => {
      try {
        const [{ Viewer }, { bindViewer }, structures] = await Promise.all([import('~/viewer/viewer'), import('~/atlas/bind'), import('~/atlas/structures').then((m) => m.structuresFor(organ))]);
        if (disposed) return;
        viewer = await Viewer.create(
          canvas,
          organ,
          structures,
          {
            progress: (p) => store.set({ loading: { loaded: p.loaded, total: p.total, layer: p.layer, done: false } }),
            ready: () => store.set((s) => ({ loading: { ...s.loading, done: true } })),
            hover: (id, at) => {
              store.set({ hovered: id });
              setHoverAt(at ?? null);
            },
            click: (id) => {
              const s = store.get();
              if (s.mode === 'pathways' || ctx.clickHandler.current) {
                if (ctx.clickHandler.current?.(id)) return;
              }
              if (id && structureById.has(id)) store.set({ selected: id, isolate: true });
              else if (!id) store.set({ selected: null, isolate: false });
            },
            label: (layout) => placeLabel(layout, labelRef.current, lineRef.current, dotRef.current),
            plane: (offset) => store.set({ planeOffset: offset }),
            viewLabels: (labels) => setViewLabels(labels)
          },
          { forceWebGL: params.get('renderer') === 'webgl', reducedMotion: reduced, idleRotate, interactive }
        );
        if (disposed) {
          viewer.dispose();
          return;
        }
        ctx.viewer.current = viewer;
        for (const l of ctx.viewerListeners) l(viewer);
        store.set({ backend: viewer.backend });
        (window as unknown as { __lamina?: unknown }).__lamina = viewer;
        unsubs.push(bindViewer(viewer, store, { facePlane: !link.camera }));
        const loadPromise = viewer.load(abort.signal);
        if (panels || insets) {
          // keep the model centred between the side panels (desktop) or above the bottom bar (phones)
          const ins = insets ?? { desktop: [308, 364] as [number, number], mobileBottom: 48 };
          const mq = window.matchMedia('(min-width: 1024px)');
          const apply = () => (mq.matches ? viewer?.engine.setInsets(ins.desktop[0], ins.desktop[1], 0) : viewer?.engine.setInsets(0, 0, ins.mobileBottom));
          apply();
          mq.addEventListener('change', apply);
          unsubs.push(() => mq.removeEventListener('change', apply));
        }
        if (link.camera) {
          viewer.cameraTouched = true;
          const cam = link.camera;
          const once = () => viewer?.setCamera(cam, false);
          setTimeout(once, 0);
        }
        await loadPromise;
        if (link.camera) viewer.setCamera(link.camera, false);
        if (deepLink) {
          let t: ReturnType<typeof setTimeout> | undefined;
          const write = () => {
            clearTimeout(t);
            t = setTimeout(() => {
              if (!viewer) return;
              const q = encodeState(store.get(), viewer.cameraState());
              const url = `${window.location.pathname}${q ? `?${q}` : ''}`;
              window.history.replaceState(window.history.state, '', url);
            }, 250);
          };
          unsubs.push(store.subscribe(write));
          viewer.engine.controls.addEventListener('end', write);
          unsubs.push(() => viewer?.engine.controls.removeEventListener('end', write));
        }
      } catch (err) {
        if (disposed || (err as Error).name === 'AbortError') return;
        console.error(err);
        store.set((s) => ({ loading: { ...s.loading, done: false, error: (err as Error).message || 'The 3D view could not start.' } }));
      }
    })();

    return () => {
      disposed = true;
      abort.abort();
      for (const u of unsubs) u();
      if (viewer) {
        for (const l of ctx.viewerListeners) l(null);
        ctx.viewer.current = null;
        viewer.dispose();
      }
    };
    // the viewer is created once per organ (and per retry); later prop changes are applied by their own effects
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organ, attempt]);

  const pct = loading.total ? Math.round((loading.loaded / loading.total) * 100) : 0;
  const hoverName = hoverLabels && hovered && hovered !== selected ? (structureById.get(hovered)?.name ?? extraLabels.get(hovered)) : null;
  const selectedS = selected ? structureById.get(selected) : null;

  return (
    <div className={cn('absolute inset-0 overflow-hidden', !transparent && 'lm-viewport')}>
      <canvas ref={canvasRef} className='absolute inset-0 block h-full w-full touch-none outline-none' aria-label={`Interactive 3D model of the ${organ}. Drag to rotate, scroll or pinch to zoom, click a structure to select it.`} tabIndex={0} />
      <svg className='pointer-events-none absolute inset-0 h-full w-full' aria-hidden>
        <line ref={lineRef} stroke='var(--lm-accent)' strokeWidth={1} opacity={0} />
        <circle ref={dotRef} r={2.5} fill='var(--lm-accent)' opacity={0} />
      </svg>
      <div ref={labelRef} className='pointer-events-none absolute left-0 top-0 max-w-[15rem] opacity-0' aria-hidden>
        {selectedS ? (
          <div className='border-l border-lm-accent py-0.5 pl-2'>
            <div className='text-[0.8125rem] font-semibold leading-tight text-lm-ink'>{selectedS.name}</div>
            {selectedS.latin ? <div className='lm-serif text-[0.75rem] italic leading-tight text-lm-muted'>{selectedS.latin}</div> : null}
          </div>
        ) : null}
      </div>
      {viewLabels?.map((l) =>
        l.visible ? (
          <div key={l.text} className='pointer-events-none absolute left-0 top-0' style={{ transform: `translate(${l.x}px, ${l.y}px) translate(-50%, -50%)` }}>
            <span className='lm-view-label whitespace-nowrap rounded-sm px-1.5 py-0.5 text-[0.75rem] font-semibold text-lm-ink'>{l.text}</span>
          </div>
        ) : null
      )}
      {hoverName && hoverAt ? (
        <div className='lm-panel pointer-events-none fixed z-30 rounded px-2 py-1 text-xs text-lm-ink' style={{ left: hoverAt.x + 14, top: hoverAt.y + 12 }}>
          {hoverName}
        </div>
      ) : null}
      {!loading.done && !loading.error ? (
        <div data-loading-overlay className='pointer-events-none absolute inset-x-0 bottom-24 flex justify-center md:bottom-10' role='status' aria-live='polite'>
          <div className='lm-panel w-64 rounded-md px-3 py-2'>
            <div className='flex items-baseline justify-between text-xs text-lm-muted'>
              <span>{loading.total ? `Loading ${loading.layer ? layerLabel(organ, loading.layer) : 'model'}` : 'Starting the 3D view'}</span>
              <span className='lm-num'>{loading.total ? `${pct}%` : ''}</span>
            </div>
            <div className='mt-1.5 h-0.5 overflow-hidden rounded bg-lm-line'>
              <div className='h-full bg-lm-accent transition-[width] duration-150' style={{ width: `${pct}%` }} />
            </div>
            {loading.total ? <div className='lm-num mt-1 text-[0.6875rem] text-lm-muted'>{(loading.loaded / 1048576).toFixed(1)} of {(loading.total / 1048576).toFixed(1)} MB</div> : null}
          </div>
        </div>
      ) : null}
      {loading.error ? (
        <div className='absolute inset-0 flex items-center justify-center p-6' role='alert'>
          <div className='lm-panel max-w-sm rounded-md p-4'>
            <div className='text-sm font-semibold text-lm-ink'>The 3D view could not start</div>
            <p className='lm-serif mt-1 text-sm text-lm-muted'>{/[.!?]$/.test(loading.error) ? loading.error : `${loading.error}.`} If this keeps happening, your browser may not support WebGPU or WebGL 2. The text on this page still works.</p>
            <button type='button' className='mt-3 rounded border border-lm-line px-3 py-1.5 text-sm text-lm-ink hover:bg-lm-accent-soft' onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function layerLabel(organ: OrganKey, layer: string) {
  const label = config.layers[organ].find((l) => l.id === layer)?.label ?? layer.replace(/-/g, ' ');
  // lower-case the words for the running text, but keep abbreviations (CSF)
  return label.replace(/\b[A-Z][a-z]+\b/g, (w) => w.toLowerCase());
}

function placeLabel(layout: LabelLayout | null, box: HTMLDivElement | null, line: SVGLineElement | null, dot: SVGCircleElement | null) {
  if (!box || !line || !dot) return;
  if (!layout) {
    box.style.opacity = '0';
    line.setAttribute('opacity', '0');
    dot.setAttribute('opacity', '0');
    return;
  }
  const w = box.offsetWidth;
  const x = layout.side === 'right' ? layout.box.x : layout.box.x - w;
  box.style.transform = `translate(${x}px, ${layout.box.y}px)`;
  box.style.opacity = '1';
  const ly = layout.box.y + 10;
  const lx = layout.side === 'right' ? layout.box.x - 2 : layout.box.x + 2;
  line.setAttribute('x1', String(layout.anchor.x));
  line.setAttribute('y1', String(layout.anchor.y));
  line.setAttribute('x2', String(lx));
  line.setAttribute('y2', String(ly));
  line.setAttribute('opacity', '0.9');
  dot.setAttribute('cx', String(layout.anchor.x));
  dot.setAttribute('cy', String(layout.anchor.y));
  dot.setAttribute('opacity', '1');
}
