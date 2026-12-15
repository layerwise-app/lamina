import { useEffect } from 'react';
import { config, type OrganKey } from '~/config/lamina.config';
import { useAtlasStore } from './context';
import type { AtlasState } from './store';

/**
 * Entering a physiology mode applies its layer and section preset from the
 * config; going back to Explore restores what the student had. Tours set
 * their own layers, so presets are skipped while a tour runs.
 */
export function useModePresets(organ: OrganKey) {
  const store = useAtlasStore();
  useEffect(() => {
    let prev = store.get().mode;
    let saved: Pick<AtlasState, 'layers' | 'peel' | 'plane' | 'planeOffset'> | null = null;
    return store.subscribe(() => {
      const s = store.get();
      if (s.mode === prev) return;
      const from = prev;
      prev = s.mode;
      if (s.tour) return;
      if (from === 'explore') saved = { layers: s.layers, peel: s.peel, plane: s.plane, planeOffset: s.planeOffset };
      if (s.mode === 'explore') {
        // back to what the student had, or the default view if they arrived in a mode
        store.set(saved ?? { layers: Object.fromEntries(config.layers[organ].map((l) => [l.id, l.initial])), peel: 0, plane: null, planeOffset: 0 });
        return;
      }
      const preset = (config.modePresets[organ] as Record<string, { layers: AtlasState['layers']; plane: string | null }>)[s.mode];
      if (!preset) return;
      store.set({ layers: { ...s.layers, ...preset.layers }, peel: 0, plane: preset.plane, planeOffset: 0 });
    });
  }, [store, organ]);
}
