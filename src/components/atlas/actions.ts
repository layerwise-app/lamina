/**
 * Navigation shared by the left column, the card's "next" links, search,
 * the keyboard and the mobile scroller: open a view, go back to the organ
 * overview, or start a physiology mode ("In motion").
 */
import type { AtlasState, Mode, Store } from '~/atlas/store';
import { overviewOf, viewById, viewLayers } from '~/atlas/views';

/** Open a curated view: its layers, cut or imaging plane and colouring, with nothing selected. */
export function goView(store: Store<AtlasState>, id: string) {
  const s = store.get();
  const v = viewById(s.organ, id) ?? overviewOf(s.organ);
  store.set({
    view: v.id,
    mode: 'explore',
    tour: null,
    cyclePhase: null,
    layers: viewLayers(s.organ, v),
    peel: 0,
    plane: v.planes?.[0] ?? null,
    planeOffset: 0,
    cortex: v.cortex ?? 'none',
    selected: null,
    isolate: false,
    entry: null,
    cardClosed: false,
    sheet: 'none'
  });
}

/** Back to the organ overview (from a view, a mode or a tour). */
export function goOverview(store: Store<AtlasState>) {
  goView(store, overviewOf(store.get().organ).id);
}

/** Start a physiology mode: from the overview, so its own layer and plane preset applies cleanly. */
export function goMode(store: Store<AtlasState>, mode: Mode) {
  const s = store.get();
  if (mode === 'explore') {
    goOverview(store);
    return;
  }
  const overview = overviewOf(s.organ);
  store.set({ view: overview.id, mode, tour: null, selected: null, isolate: false, entry: null, cardClosed: false, cortex: overview.cortex ?? 'none', sheet: 'none' });
}

/** Open an entry of the current view's structure list (highlight, frame, card). */
export function openEntry(store: Store<AtlasState>, index: number) {
  store.set({ entry: index, selected: null, isolate: false, cardClosed: false });
}
