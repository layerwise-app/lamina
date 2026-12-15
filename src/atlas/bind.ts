/**
 * Keeps the viewer in step with the atlas store (store → viewer).
 */
import * as THREE from 'three/webgpu';
import { config } from '~/config/lamina.config';
import { cortexEntryFor, languageAreas } from '~/data/brain/cortex-maps';
import type { ObjectState } from '~/viewer/materials';
import type { Viewer } from '~/viewer/viewer';
import type { AtlasState, CortexColoring, Store } from './store';

export function bindViewer(viewer: Viewer, store: Store<AtlasState>, opts: { facePlane: boolean }) {
  let prev: AtlasState | null = null;
  const apply = () => {
    const s = store.get();
    const p = prev;
    prev = s;
    for (const l of config.layers[s.organ]) {
      if (!p || p.layers[l.id] !== s.layers[l.id]) viewer.layerStates.set(l.id, s.layers[l.id]);
    }
    if (!p || p.peel !== s.peel) viewer.peel = s.peel;
    if (!p || p.selected !== s.selected || p.isolate !== s.isolate) {
      viewer.select(s.selected, { isolate: s.isolate });
    } else {
      viewer.applyStates();
    }
    if (!p || p.plane !== s.plane) viewer.setPlane(s.plane, { offset: s.planeOffset, face: !!p || opts.facePlane });
    else if (p.planeOffset !== s.planeOffset && viewer.plane && Math.abs(viewer.plane.offset - s.planeOffset) > 1e-6) viewer.setPlaneOffset(s.planeOffset);
    if (!p || p.cortex !== s.cortex) applyCortex(viewer, s.cortex);
  };
  apply();
  const unsub = store.subscribe(apply);
  // meshes arrive layer by layer: colour the new ones too
  const offLayer = viewer.onLayerLoaded(() => {
    const s = store.get();
    if (s.cortex !== 'none') applyCortex(viewer, s.cortex);
  });
  return () => {
    unsub();
    offLayer();
  };
}

const hex = (c: string) => new THREE.Color(c);

export function applyCortex(viewer: Viewer, mode: CortexColoring) {
  const maps = config.maps;
  for (const [id, mesh] of viewer.model.meshes) {
    const lw = mesh.userData.lw as ObjectState;
    lw.override = [0, 0, 0, 0];
    lw.override2 = [0, 0, 0, 0];
    if (mode === 'none') continue;
    const layer = viewer.model.layerOf.get(id);
    if (layer !== 'cortex') continue;
    const e = cortexEntryFor(id);
    let color: string | null = null;
    let color2: string | null = null;
    if (mode === 'lobe') color = e?.lobe ? maps.lobe[e.lobe] : maps.unassigned;
    if (mode === 'function') {
      const lang = e?.functional && languageAreas.includes(e.functional);
      // language areas are shown on the left (dominant in most people) only
      if (e?.functional && (!lang || id.startsWith('brain.l.'))) color = maps.function[e.functional];
      else color = null;
    }
    if (mode === 'territory') {
      if (e?.territory) color = maps.territory[e.territory];
      else if (e?.sharedTerritories?.length) {
        color = maps.territory[e.sharedTerritories[0]];
        color2 = maps.territory[e.sharedTerritories[1] ?? e.sharedTerritories[0]];
      } else color = maps.unassigned;
      if (e?.watershed?.length === 2) {
        const other = e.watershed.find((t) => t !== e.territory) ?? e.watershed[1];
        color2 = maps.territory[other];
      }
    }
    if (color) {
      const c = hex(color);
      lw.override = [c.r, c.g, c.b, 0.92];
    } else if (mode === 'function') {
      const c = hex(maps.unassigned);
      lw.override = [c.r, c.g, c.b, 0.55];
    }
    if (color2) {
      const c = hex(color2);
      lw.override2 = [c.r, c.g, c.b, 0.85];
    }
  }
}
