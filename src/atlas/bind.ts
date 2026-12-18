/**
 * Keeps the viewer in step with the atlas store (store → viewer).
 */
import * as THREE from 'three/webgpu';
import { BRAIN_EYES, BRAIN_VISUAL, config } from '~/config/lamina.config';
import { cortexEntryFor, languageAreas } from '~/data/brain/cortex-maps';
import { type ObjectState, U } from '~/viewer/materials';
import type { Viewer } from '~/viewer/viewer';
import type { AtlasState, CortexColoring, Store } from './store';
import { entryIds, viewById, viewScene } from './views';

export function bindViewer(viewer: Viewer, store: Store<AtlasState>, opts: { facePlane: boolean; keepCamera?: boolean }) {
  let prev: AtlasState | null = null;
  const apply = () => {
    const s = store.get();
    const p = prev;
    prev = s;
    for (const l of config.layers[s.organ]) {
      if (!p || p.layers[l.id] !== s.layers[l.id]) viewer.layerStates.set(l.id, s.layers[l.id]);
    }
    if (!p || p.peel !== s.peel) viewer.peel = s.peel;
    // a curated view: what it shows, ghosts and tints, its cut and its camera (moving together)
    const viewChanged = !p || p.view !== s.view;
    if (viewChanged) {
      const v = viewById(s.organ, s.view);
      viewer.applyView(v ? viewScene(s.organ, v) : null, { animate: !!p, camera: !!p || !opts.keepCamera });
    }
    // in brain Explore the eyes would float in front of the frontal lobe: they come back with a
    // visual structure selected, and stay in Pathways (the visual pathway starts at the retina)
    if (s.organ === 'brain' && (p?.mode !== s.mode || p.selected !== s.selected)) {
      const visual = s.selected && (BRAIN_VISUAL.test(s.selected) || cortexEntryFor(s.selected)?.functional === 'primary-visual');
      viewer.setContextHidden(s.mode === 'explore' && !visual ? BRAIN_EYES : []);
    }
    if (!p || p.selected !== s.selected || p.isolate !== s.isolate) {
      viewer.select(s.selected, { isolate: s.isolate });
    } else {
      viewer.applyStates();
    }
    if (!p || p.entry !== s.entry || viewChanged) {
      const v = viewById(s.organ, s.view);
      const e = s.entry != null ? v?.entries[s.entry] : undefined;
      viewer.setEntry(e ? entryIds(s.organ, e) : null, { fly: !!e && !!p && !viewChanged });
    }
    if (!p || p.plane !== s.plane) viewer.setPlane(s.plane, { offset: s.planeOffset, face: !!p || opts.facePlane });
    else if (p.planeOffset !== s.planeOffset && viewer.plane && Math.abs(viewer.plane.offset - s.planeOffset) > 1e-6) viewer.setPlaneOffset(s.planeOffset);
    if (!p || p.cortex !== s.cortex || viewChanged) applyCortex(viewer, s.cortex);
  };
  apply();
  const unsub = store.subscribe(apply);
  // meshes arrive layer by layer: colour the new ones too
  const offLayer = viewer.onLayerLoaded(() => {
    const s = store.get();
    if (s.cortex !== 'none' || viewer.tints.size) applyCortex(viewer, s.cortex);
  });
  return () => {
    unsub();
    offLayer();
  };
}

const hex = (c: string) => new THREE.Color(c);

const TERR_CODE: Record<string, number> = { aca: 1, mca: 2, pca: 3, cerebellar: 4 };

export function applyCortex(viewer: Viewer, mode: CortexColoring) {
  const maps = config.maps;
  // border zones: each cortex patch's territory, by its index in the model's cortex list
  const ids = (viewer.model.manifest?.meta?.cortexIds ?? []) as string[];
  const terrOf = (id: string) => {
    const e = cortexEntryFor(id);
    const t = e?.territory ?? e?.sharedTerritories?.[0];
    return t ? (TERR_CODE[t] ?? 0) : 0;
  };
  U.hatchOn.value = mode === 'territory' ? 1 : 0;
  const arr = U.terrOf.array as number[];
  ids.forEach((id, i) => {
    if (i < arr.length) arr[i] = terrOf(id);
  });
  const colors = U.terrColor.array as THREE.Color[];
  for (const [t, code] of Object.entries(TERR_CODE)) colors[code]?.set(maps.territory[t as keyof typeof maps.territory] ?? maps.unassigned);
  for (const [id, mesh] of viewer.model.meshes) {
    const lw = mesh.userData.lw as ObjectState;
    lw.override = [0, 0, 0, 0];
    lw.override2 = [0, 0, 0, 0];
    lw.terr = terrOf(id);
    if (mode === 'none') continue;
    const layer = viewer.model.layerOf.get(id);
    if (layer !== 'cortex') continue;
    const e = cortexEntryFor(id);
    let color: string | null = null;
    if (mode === 'lobe') color = e?.lobe ? maps.lobe[e.lobe] : maps.unassigned;
    if (mode === 'function') {
      const lang = e?.functional && languageAreas.includes(e.functional);
      // language areas are shown on the left (dominant in most people) only
      if (e?.functional && (!lang || id.startsWith('brain.l.'))) color = maps.function[e.functional];
      else color = null;
    }
    if (mode === 'territory') {
      // one colour per gyrus; the border zones between territories are hatched in the shader
      if (e?.territory) color = maps.territory[e.territory];
      else if (e?.sharedTerritories?.length) color = maps.territory[e.sharedTerritories[0]];
      else color = maps.unassigned;
    }
    if (color) {
      const c = hex(color);
      lw.override = [c.r, c.g, c.b, 0.92];
    } else if (mode === 'function') {
      const c = hex(maps.unassigned);
      lw.override = [c.r, c.g, c.b, 0.55];
    }
  }
  // a view's natural tints (deep nuclei told apart), where no map colours the structure
  for (const [id, color] of viewer.tints) {
    const mesh = viewer.model.meshes.get(id);
    if (!mesh) continue;
    const lw = mesh.userData.lw as ObjectState;
    if (lw.override[3] > 0) continue;
    const c = hex(color);
    lw.override = [c.r, c.g, c.b, 0.85];
  }
}
