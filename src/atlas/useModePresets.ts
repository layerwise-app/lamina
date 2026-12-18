import { useEffect } from 'react';
import { config, type OrganKey } from '~/config/lamina.config';
import { useAtlasStore } from './context';
import type { AtlasState } from './store';
import { overviewOf, viewById, viewLayers } from './views';

/**
 * Entering a physiology mode ("In motion") applies its layer and section
 * preset from the config; going back to Explore restores the open view's
 * layers and plane. Tours set their own layers, so presets are skipped while
 * a tour runs.
 */
export function useModePresets(organ: OrganKey) {
  const store = useAtlasStore();
  useEffect(() => {
    let prev = store.get().mode;
    return store.subscribe(() => {
      const s = store.get();
      if (s.mode === prev) return;
      prev = s.mode;
      if (s.tour) return;
      if (s.mode === 'explore') {
        const v = viewById(organ, s.view) ?? overviewOf(organ);
        store.set({ layers: viewLayers(organ, v), peel: 0, plane: v.planes?.[0] ?? null, planeOffset: 0 });
        return;
      }
      const preset = (config.modePresets[organ] as Record<string, { layers: AtlasState['layers']; plane: string | null }>)[s.mode];
      if (!preset) return;
      const base = viewLayers(organ, overviewOf(organ));
      store.set({ layers: { ...base, ...preset.layers }, peel: 0, plane: preset.plane, planeOffset: 0 });
    });
  }, [store, organ]);
}
