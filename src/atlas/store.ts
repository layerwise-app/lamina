/**
 * Atlas state: one small external store per page, read with selectors.
 * The 3D viewer reads and writes it imperatively; React reads it through
 * `useAtlas(selector)`.
 */
import { useSyncExternalStore } from 'react';
import { config, type CirculationControls, type LayerState, type NeuronControls, type OrganKey, type RhythmId } from '~/config/lamina.config';

export type HeartMode = 'explore' | 'cycle' | 'flow' | 'electrical';
export type BrainMode = 'explore' | 'csf' | 'neuron' | 'pathways';
export type Mode = HeartMode | BrainMode;
export type CortexColoring = 'none' | 'lobe' | 'function' | 'territory';

export interface LoadingState {
  loaded: number;
  total: number;
  layer?: string;
  done: boolean;
  error?: string;
}

export interface AtlasState {
  organ: OrganKey;
  mode: Mode;
  layers: Record<string, LayerState>;
  peel: number;
  plane: string | null;
  planeOffset: number;
  selected: string | null;
  hovered: string | null;
  isolate: boolean;
  /** the curated view (src/data/views.ts); the organ overview by default */
  view: string;
  /** index of the open entry in the view's structure list */
  entry: number | null;
  /** the student closed the card (it opens again on the next selection) */
  cardClosed: boolean;
  /** left column shown (it can be hidden) */
  navOpen: boolean;
  /** the Advanced drawer (layers, sections, colours, structure tree) */
  advanced: boolean;
  cortex: CortexColoring;
  // heart physiology
  preset: string;
  controls: CirculationControls;
  rhythm: RhythmId;
  speed: number;
  playing: boolean;
  /** playhead in ms within the simulated record */
  playhead: number;
  sound: boolean;
  // brain physiology
  neuron: NeuronControls;
  synapseView: boolean;
  pathway: 'visual' | 'motor';
  lesions: string[];
  csfBlock: boolean;
  // learning
  tour: { id: string; step: number } | null;
  /** a phase of the cardiac cycle to hold on (set by tours) */
  cyclePhase: string | null;
  // viewer status
  loading: LoadingState;
  backend: 'webgpu' | 'webgl' | null;
  /** the card on small screens: collapsed to its title, or open */
  sheet: 'none' | 'open';
}

type Listener = () => void;

export interface Store<T> {
  get(): T;
  set(patch: Partial<T> | ((s: T) => Partial<T>)): void;
  subscribe(l: Listener): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => state,
    set(patch) {
      const p = typeof patch === 'function' ? patch(state) : patch;
      let changed = false;
      for (const k in p) {
        if (!Object.is(state[k as keyof T], p[k as keyof T])) {
          changed = true;
          break;
        }
      }
      if (!changed) return;
      state = { ...state, ...p };
      for (const l of listeners) l();
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    }
  };
}

export function initialAtlasState(organ: OrganKey): AtlasState {
  const layers: Record<string, LayerState> = {};
  for (const l of config.layers[organ]) layers[l.id] = l.initial;
  return {
    organ,
    mode: 'explore',
    layers,
    peel: 0,
    plane: null,
    planeOffset: 0,
    selected: null,
    hovered: null,
    isolate: false,
    view: organ,
    entry: null,
    cardClosed: false,
    navOpen: true,
    advanced: false,
    cortex: 'none',
    preset: 'healthy',
    controls: { ...config.simulation.heart.defaults },
    rhythm: 'nsr',
    speed: 1,
    playing: true,
    playhead: 0,
    sound: false,
    neuron: { ...config.simulation.neuron.defaults },
    synapseView: false,
    pathway: 'visual',
    lesions: [],
    csfBlock: false,
    tour: null,
    cyclePhase: null,
    loading: { loaded: 0, total: 0, done: false },
    backend: null,
    sheet: 'none'
  };
}

export function useStore<T, S>(store: Store<T>, selector: (s: T) => S): S {
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.get()),
    () => selector(store.get())
  );
}
