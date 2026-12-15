import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { OrganKey } from '~/config/lamina.config';
import type { Viewer } from '~/viewer/viewer';
import { createStore, initialAtlasState, useStore, type AtlasState, type Store } from './store';

export interface AtlasContextValue {
  store: Store<AtlasState>;
  /** the live viewer, once created (client only) */
  viewer: { current: Viewer | null };
  /** subscribers notified when the viewer is created or disposed */
  viewerListeners: Set<(v: Viewer | null) => void>;
  /** a mode may claim clicks on the model (lesion placement, quiz); return true when handled */
  clickHandler: { current: ((id: string | null) => boolean) | null };
}

const Ctx = createContext<AtlasContextValue | null>(null);

export function AtlasProvider({ organ, children }: { organ: OrganKey; children: ReactNode }) {
  const viewer = useRef<Viewer | null>(null);
  const clickHandler = useRef<((id: string | null) => boolean) | null>(null);
  const value = useMemo<AtlasContextValue>(() => ({ store: createStore(initialAtlasState(organ)), viewer, viewerListeners: new Set(), clickHandler }), [organ]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAtlasContext(): AtlasContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAtlasContext outside AtlasProvider');
  return v;
}

export function useAtlas<S>(selector: (s: AtlasState) => S): S {
  return useStore(useAtlasContext().store, selector);
}

export function useAtlasStore(): Store<AtlasState> {
  return useAtlasContext().store;
}

/** The live viewer (re-renders when it is created or disposed). */
export function useViewer(): Viewer | null {
  const ctx = useAtlasContext();
  const [v, setV] = useState<Viewer | null>(ctx.viewer.current);
  useEffect(() => {
    const l = (nv: Viewer | null) => setV(nv);
    ctx.viewerListeners.add(l);
    setV(ctx.viewer.current);
    return () => {
      ctx.viewerListeners.delete(l);
    };
  }, [ctx]);
  return v;
}
