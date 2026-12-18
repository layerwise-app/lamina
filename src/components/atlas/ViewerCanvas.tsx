import { useEffect, useRef, useState } from 'react';
import { config, type OrganKey } from '~/config/lamina.config';
import { useAtlas, useAtlasContext } from '~/atlas/context';
import { decodeState, encodeState } from '~/atlas/deeplink';
import { extraLabels, structureById } from '~/atlas/structures';
import { entryFor, viewById } from '~/atlas/views';
import type { Viewer } from '~/viewer/viewer';
import { Backdrop, type BackdropHandle, type BackdropKind } from './Backdrop';

/** Screen space the side columns cover (CSS px): the organ centres in what is left. */
export interface CanvasInsets {
  /** left and right */
  desktop: [number, number];
  /** top and bottom on desktop (default none) */
  desktopY?: [number, number];
  mobileTop: number;
  mobileBottom: number;
  /** left and right on phones (default none) */
  mobileX?: number;
}

/**
 * Hosts the 3D viewer. The viewer code (three.js) is loaded after first
 * paint, so the page's text renders on the server and appears immediately.
 */
export function ViewerCanvas({
  organ,
  idleRotate = false,
  interactive = true,
  deepLink = true,
  hoverLabels = true,
  insets,
  backdrop = organ,
  only
}: {
  organ: OrganKey;
  idleRotate?: boolean;
  interactive?: boolean;
  deepLink?: boolean;
  hoverLabels?: boolean;
  insets?: CanvasInsets;
  /** the tissue field behind the organ; null draws over the page's own background */
  backdrop?: BackdropKind | null;
  /** load only these layers (the home page) */
  only?: string[];
}) {
  const ctx = useAtlasContext();
  const { store } = ctx;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const backdropRef = useRef<BackdropHandle>(null);
  const insetsRef = useRef(insets);
  insetsRef.current = insets;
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
              if (id && structureById.has(id)) {
                // in a view, a click on one of its listed parts opens that entry's card
                const view = s.mode === 'explore' && !s.tour ? viewById(organ, s.view) : undefined;
                const entry = entryFor(organ, view, id);
                const index = entry && view ? view.entries.indexOf(entry) : -1;
                if (index >= 0 && view && view.id !== organ) store.set({ entry: index, selected: null, isolate: false, cardClosed: false });
                else store.set({ selected: id, entry: null, isolate: false, cardClosed: false });
              } else if (!id) store.set({ selected: null, entry: null, isolate: false });
            },
            plane: (offset) => store.set({ planeOffset: offset }),
            viewLabels: (labels) => setViewLabels(labels)
          },
          { forceWebGL: params.get('renderer') === 'webgl', reducedMotion: reduced, idleRotate, interactive, only }
        );
        if (disposed) {
          viewer.dispose();
          return;
        }
        ctx.viewer.current = viewer;
        for (const l of ctx.viewerListeners) l(viewer);
        store.set({ backend: viewer.backend });
        (window as unknown as { __lamina?: unknown }).__lamina = viewer;
        // keep the model centred between the side columns (desktop) or between the bars (phones)
        const mq = window.matchMedia('(min-width: 1024px)');
        const applyInsets = () => {
          const ins = insetsRef.current;
          if (!viewer || !ins) return;
          if (mq.matches) viewer.engine.setInsets(ins.desktop[0], ins.desktop[1], ins.desktopY?.[1] ?? 0, ins.desktopY?.[0] ?? 0);
          else viewer.engine.setInsets(ins.mobileX ?? 0, ins.mobileX ?? 0, ins.mobileBottom, ins.mobileTop);
        };
        applyInsets();
        mq.addEventListener('change', applyInsets);
        unsubs.push(() => mq.removeEventListener('change', applyInsets));
        insetListeners.current = applyInsets;
        unsubs.push(bindViewer(viewer, store, { facePlane: !link.camera, keepCamera: !!link.camera }));
        const loadPromise = viewer.load(abort.signal);
        // the far field turns a little with the camera
        unsubs.push(
          viewer.engine.onFrame(() => {
            if (!viewer || !backdropRef.current) return;
            const { camera, controls } = viewer.engine;
            const d = camera.position.clone().sub(controls.target).normalize();
            backdropRef.current.parallax(Math.atan2(d.x, d.z) / Math.PI, d.y);
          })
        );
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
              const q = encodeState(store.get(), viewer.userCamera ? viewer.cameraState() : null);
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
      insetListeners.current = null;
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

  const insetListeners = useRef<(() => void) | null>(null);
  const insetKey = insets ? [...insets.desktop, ...(insets.desktopY ?? []), insets.mobileTop, insets.mobileBottom, insets.mobileX ?? 0].join(',') : '';
  useEffect(() => {
    insetListeners.current?.();
  }, [insetKey]);

  const pct = loading.total ? Math.round((loading.loaded / loading.total) * 100) : 0;
  const hoverName = hoverLabels && hovered && hovered !== selected ? (structureById.get(hovered)?.name ?? extraLabels.get(hovered)) : null;

  return (
    <div className='absolute inset-0 overflow-hidden'>
      {backdrop ? <Backdrop ref={backdropRef} kind={backdrop} /> : null}
      <canvas ref={canvasRef} className='absolute inset-0 block h-full w-full touch-none outline-none' aria-label={`Interactive 3D model of the ${organ}. Drag to rotate, scroll or pinch to zoom, click a part to read about it.`} tabIndex={0} />
      {viewLabels?.map((l) =>
        l.visible ? (
          <div key={l.text} className='pointer-events-none absolute left-0 top-0' style={{ transform: `translate(${l.x}px, ${l.y}px) translate(-50%, -50%)` }}>
            <span className='lm-view-label lm-serif'>{l.text}</span>
          </div>
        ) : null
      )}
      {hoverName && hoverAt ? (
        <div className='lm-tip pointer-events-none fixed z-40' style={{ left: hoverAt.x + 14, top: hoverAt.y + 12 }}>
          {hoverName}
        </div>
      ) : null}
      {!loading.done && !loading.error ? (
        <div data-loading-overlay className='pointer-events-none absolute inset-x-0 bottom-28 flex justify-center lg:bottom-16' role='status' aria-live='polite'>
          <div className='w-56 text-center'>
            <div className='flex items-baseline justify-between text-[0.6875rem] tracking-wide text-lm-muted'>
              <span>{loading.total ? `Loading the ${loading.layer ? layerLabel(organ, loading.layer) : 'model'}` : 'Starting the 3D view'}</span>
              <span className='lm-num'>{loading.total ? `${pct}%` : ''}</span>
            </div>
            <div className='mt-1.5 h-px overflow-hidden bg-lm-line'>
              <div className='h-full bg-lm-accent transition-[width] duration-150' style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      ) : null}
      {loading.error ? (
        <div className='absolute inset-0 flex items-center justify-center p-6' role='alert'>
          <div className='max-w-sm text-center'>
            <div className='lm-serif text-[1.375rem] text-lm-ink'>The 3D view could not start</div>
            <p className='mt-2 text-[0.875rem] leading-relaxed text-lm-muted'>{/[.!?]$/.test(loading.error) ? loading.error : `${loading.error}.`} If this keeps happening, your browser may not support WebGPU or WebGL 2. The text on this page still works.</p>
            <button type='button' className='mt-4 text-[0.875rem] font-medium text-lm-accent hover:underline' onClick={() => setAttempt((a) => a + 1)}>
              Try again →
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
