/**
 * Deep links: organ (route), mode, layers, peel, plane, selection, preset,
 * rhythm, cortex colouring, pathway lesions and camera, in the query string.
 */
import { config, type LayerState, type OrganKey, type RhythmId } from '~/config/lamina.config';
import type { CameraState } from '~/viewer/viewer';
import type { AtlasState, CortexColoring, Mode } from './store';

const LS: Record<LayerState, string> = { on: '1', off: '0', ghost: 'g' };
const LS_INV: Record<string, LayerState> = { '1': 'on', '0': 'off', g: 'ghost' };

const MODES: Record<OrganKey, Mode[]> = {
  heart: ['explore', 'cycle', 'flow', 'electrical'],
  brain: ['explore', 'csf', 'neuron', 'pathways']
};

export function encodeState(s: AtlasState, camera: CameraState | null): string {
  const p = new URLSearchParams();
  if (s.mode !== 'explore') p.set('mode', s.mode);
  const layers = config.layers[s.organ].map((l) => LS[s.layers[l.id] ?? l.initial]).join('');
  const defaults = config.layers[s.organ].map((l) => LS[l.initial]).join('');
  if (layers !== defaults) p.set('layers', layers);
  if (s.peel > 0) p.set('peel', s.peel.toFixed(2));
  if (s.plane) {
    p.set('plane', s.plane);
    if (Math.abs(s.planeOffset) > 1e-5) p.set('offset', (s.planeOffset * 1000).toFixed(1));
  }
  if (s.selected) p.set('sel', s.selected);
  if (s.isolate) p.set('iso', '1');
  if (s.organ === 'heart') {
    if (s.preset !== 'healthy') p.set('preset', s.preset);
    if (s.rhythm !== 'nsr') p.set('rhythm', s.rhythm);
  }
  if (s.cortex !== 'none') p.set('cortex', s.cortex);
  if (s.mode === 'pathways') {
    p.set('path', s.pathway);
    if (s.lesions.length) p.set('lesions', s.lesions.join(','));
  }
  if (s.csfBlock) p.set('block', '1');
  if (s.tour) {
    p.set('tour', s.tour.id);
    if (s.tour.step) p.set('step', String(s.tour.step + 1));
  }
  if (camera) p.set('cam', [...camera.target, ...camera.position].map((n) => (n * 1000).toFixed(1)).join(','));
  return p.toString();
}

export interface DecodedLink {
  state: Partial<AtlasState>;
  camera: CameraState | null;
}

export function decodeState(organ: OrganKey, search: string): DecodedLink {
  const p = new URLSearchParams(search);
  const state: Partial<AtlasState> = {};
  const mode = p.get('mode') as Mode | null;
  if (mode && MODES[organ].includes(mode)) state.mode = mode;
  const layers = p.get('layers');
  if (layers) {
    const out: Record<string, LayerState> = {};
    config.layers[organ].forEach((l, i) => {
      out[l.id] = LS_INV[layers[i]] ?? l.initial;
    });
    state.layers = out;
  }
  // a mode link without explicit layers opens with that mode's preset view
  const modePreset = state.mode ? (config.modePresets[organ] as Record<string, { layers: Record<string, LayerState>; plane: string | null }>)[state.mode] : undefined;
  if (modePreset && !layers) {
    state.layers = Object.fromEntries(config.layers[organ].map((l) => [l.id, modePreset.layers[l.id] ?? l.initial]));
    if (!p.get('plane') && modePreset.plane) state.plane = modePreset.plane;
  }
  const peel = Number(p.get('peel'));
  if (Number.isFinite(peel) && peel > 0) state.peel = Math.min(peel, config.layers[organ].length);
  const plane = p.get('plane');
  if (plane && config.planes[organ].some((x) => x.id === plane)) {
    state.plane = plane;
    const off = Number(p.get('offset'));
    if (Number.isFinite(off)) state.planeOffset = off / 1000;
  }
  const sel = p.get('sel');
  if (sel && sel.startsWith(`${organ}.`)) state.selected = sel;
  if (p.get('iso') === '1') state.isolate = true;
  if (organ === 'heart') {
    const preset = p.get('preset');
    const def = config.simulation.heart.presets.find((x) => x.id === preset);
    if (def) {
      state.preset = def.id;
      state.controls = { ...def.controls };
    }
    const rhythm = p.get('rhythm') as RhythmId | null;
    if (rhythm && config.simulation.heart.rhythms.some((r) => r.id === rhythm)) state.rhythm = rhythm;
  }
  const cortex = p.get('cortex') as CortexColoring | null;
  if (cortex && ['lobe', 'function', 'territory'].includes(cortex)) state.cortex = cortex;
  const path = p.get('path');
  if (path === 'visual' || path === 'motor') state.pathway = path;
  const lesions = p.get('lesions');
  if (lesions) state.lesions = lesions.split(',').filter(Boolean).slice(0, 6);
  if (p.get('block') === '1') state.csfBlock = true;
  const tour = p.get('tour');
  if (tour && /^[a-z0-9-]+$/.test(tour)) state.tour = { id: tour, step: Math.max(0, (Number(p.get('step')) || 1) - 1) };
  let camera: CameraState | null = null;
  const cam = p.get('cam');
  if (cam) {
    const n = cam.split(',').map((x) => Number(x) / 1000);
    if (n.length === 6 && n.every(Number.isFinite)) camera = { target: [n[0], n[1], n[2]], position: [n[3], n[4], n[5]] };
  }
  return { state, camera };
}
