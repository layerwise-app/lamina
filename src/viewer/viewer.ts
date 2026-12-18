/**
 * The viewer facade used by the React UI: layers and peeling, sections with
 * a drag handle, hover/selection with labels, camera moves, and the hooks
 * the physiology modes use to drive the model.
 */
import * as THREE from 'three/webgpu';
import { config, type LayerState, type OrganKey } from '~/config/lamina.config';
import type { Structure } from '~/data/types';
import { Engine } from './engine';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { sectionOnlyMaterial, setDetailTexture, setNormalTextures, U, type ObjectState } from './materials';
import { OrganModel, type CutPlane, type LoadProgress, type Pickable } from './organ';

/** A cut in the shader: the section, an optional slab depth behind it, or a trim plane across it. */
interface Cut {
  normal: THREE.Vector3;
  point: THREE.Vector3;
  /** keep only this deep behind the cut (fraction of the organ radius); 0 for none */
  slab: number;
  /** a second plane across the first (removing the side its normal points to) */
  trim?: CutPlane | null;
}

const cloneCut = (c: Cut): Cut => ({ normal: c.normal.clone(), point: c.point.clone(), slab: c.slab, trim: c.trim ? { normal: c.trim.normal.clone(), point: c.trim.point.clone() } : null });

export interface CameraState {
  target: [number, number, number];
  position: [number, number, number];
  /** camera up vector; +Y (superior) when absent */
  up?: [number, number, number];
}

/** Share of the free viewport height the organ's bounding sphere fills when framed. */
export const FRAME_FILL = 0.72;
const Y_UP = new THREE.Vector3(0, 1, 0);

export interface LabelLayout {
  visible: boolean;
  anchor: { x: number; y: number };
  box: { x: number; y: number };
  side: 'left' | 'right';
}

export interface ViewerCallbacks {
  progress?: (p: LoadProgress) => void;
  layerLoaded?: (layer: string) => void;
  ready?: () => void;
  hover?: (id: string | null, at?: { x: number; y: number }) => void;
  select?: (id: string | null) => void;
  /** a click with no drag; the id under the pointer (may be null) and the world point */
  click?: (id: string | null, point: THREE.Vector3 | null) => void;
  label?: (layout: LabelLayout | null) => void;
  plane?: (offset: number) => void;
  /** labels pinned to anatomy by the current view, in canvas pixels; null clears them */
  viewLabels?: (labels: { text: string; x: number; y: number; visible: boolean }[] | null) => void;
}

/** A curated view, resolved to mesh IDs (see src/data/views.ts and src/atlas/views.ts). */
export interface ViewScene {
  id: string;
  hide: string[];
  ghost: string[];
  show: string[];
  highlight: string[];
  tints: Record<string, string>;
  unclipped: string[];
  /** drawn only as their cut faces */
  sectionOnly?: string[];
  /** opacity of the ghosts (1 is the usual haze) */
  ghostStrength?: number;
  /** moved back onto the view's cut (schematic) */
  ontoCut?: string[];
  valvesClosed: boolean;
  glowConduction: boolean;
  labels: { text: string; at: string }[];
  cut: ViewCutDef | null;
  camera: {
    direction?: [number, number, number];
    face?: boolean;
    up?: 'superior' | 'anterior' | 'posterior' | 'base' | 'septum';
    tilt?: [number, number];
    frame?: string[];
    zoom?: number;
    fill?: number;
    shift?: [number, number];
  };
}

/** A view's cut, as written in src/data/views.ts. */
export interface ViewCutDef {
  plane: string;
  flip?: boolean;
  slab?: number;
  offset?: number;
  trim?: { plane?: string; along?: 'superior' | 'anterior' | 'posterior' | 'base' | 'septum'; offset?: number; flip?: boolean };
}

/** How long a view change takes: camera and cut move together. */
export const VIEW_SECONDS = 1.0;

export interface ViewerOptions {
  forceWebGL?: boolean;
  reducedMotion?: boolean;
  idleRotate?: boolean;
  interactive?: boolean;
  /** load only these layers (the home page shows the outside of each organ) */
  only?: string[];
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class Viewer {
  readonly engine: Engine;
  readonly model: OrganModel;
  readonly layerStates = new Map<string, LayerState>();
  peel = 0;
  selected: string | null = null;
  hovered: string | null = null;
  isolate = false;
  hidden = new Set<string>();
  /** extra structures forced to ghost (e.g. by a mode) */
  ghosted = new Set<string>();
  plane: { id: string; normal: THREE.Vector3; point: THREE.Vector3; offset: number; up: THREE.Vector3; slab: number } | null = null;
  private cb: ViewerCallbacks;
  private dissolves = new Map<string, { from: number; to: number; t: number; dur: number }>();
  private cameraTween: { from: CameraState; to: CameraState; t: number; dur: number } | null = null;
  private viewLabels: { text: string; at: THREE.Vector3 }[] = [];
  /** the current curated view */
  view: ViewScene | null = null;
  private viewHide = new Set<string>();
  private viewSectionOnly = new Set<string>();
  private viewGhost = new Set<string>();
  private viewShow = new Set<string>();
  /** soft natural tints set by the view (applied after any cortex colouring) */
  readonly tints = new Map<string, string>();
  private viewGlow: string[] = [];
  private explicitGlow: { ids: string[]; amount: number } = { ids: [], amount: 0 };
  /** the cut a view makes (no handle); a section the student picks takes over from it */
  private viewCut: Cut | null = null;
  /** the cut on screen while it moves between views */
  private cutShown: Cut | null = null;
  private cutTween: { from: Cut; to: Cut; off: boolean; t: number; dur: number } | null = null;
  /** what the shader's second plane is: a slab's back face (parallel to the cut) or a trim across it */
  private secondKind: 'slab' | 'trim' | null = null;
  private glowTarget = 0;
  private raycaster = new THREE.Raycaster();
  private pointer = { x: 0, y: 0, down: false, moved: 0, startX: 0, startY: 0 };
  private handle: THREE.Group;
  private planeOutline: THREE.Line;
  private draggingHandle = false;
  /** the plane's frame stays up until then (ms, performance.now) after the plane last moved */
  private outlineUntil = 0;
  private lastHoverAt = 0;
  private disposed = false;
  private extraPickables: { group: THREE.Object3D; id: (o: THREE.Object3D) => string | null }[] = [];

  static async create(canvas: HTMLCanvasElement, organ: OrganKey, structures: Structure[], cb: ViewerCallbacks, opts: ViewerOptions = {}) {
    const v = new Viewer(canvas, organ, structures, cb, opts);
    await v.engine.init();
    v.setup();
    return v;
  }

  private constructor(
    readonly canvas: HTMLCanvasElement,
    readonly organ: OrganKey,
    structures: Structure[],
    cb: ViewerCallbacks,
    readonly opts: ViewerOptions
  ) {
    this.cb = cb;
    this.engine = new Engine(canvas, { forceWebGL: opts.forceWebGL, reducedMotion: opts.reducedMotion });
    this.model = new OrganModel(organ, new Map(structures.map((s) => [s.id, s])));
    for (const l of config.layers[organ]) this.layerStates.set(l.id, l.initial);
    this.handle = makeHandle();
    this.planeOutline = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicNodeMaterial({ color: 0xe3a679, transparent: true, opacity: 0.16 }));
  }

  private setup() {
    const { engine } = this;
    engine.scene.add(this.model.root);
    this.handle.visible = false;
    this.planeOutline.visible = false;
    engine.scene.add(this.handle, this.planeOutline);
    engine.camera.position.set(0, 0, 0.5);
    engine.controls.autoRotate = !!this.opts.idleRotate && !this.opts.reducedMotion;
    engine.controls.autoRotateSpeed = 0.55;
    engine.controls.enabled = this.opts.interactive !== false;
    engine.onFrame((dt) => this.frame(dt));
    engine.controls.addEventListener('start', () => {
      this.cameraTouched = true;
      this.userCamera = true;
    });
    if (this.opts.interactive !== false) {
      this.canvas.addEventListener('pointerdown', this.onDown);
      this.canvas.addEventListener('pointermove', this.onMove);
      window.addEventListener('pointerup', this.onUp);
      this.canvas.addEventListener('pointerleave', this.onLeave);
      this.canvas.addEventListener('dblclick', this.onDouble);
    }
  }

  get backend() {
    return this.engine.backend;
  }

  /** shared shader uniforms (for tests and debugging) */
  get uniforms() {
    return U;
  }

  async load(signal?: AbortSignal) {
    void loadDetailTexture(this.engine.renderer);
    let first = true;
    await this.model.load(
      (p) => this.cb.progress?.(p),
      (layer) => {
        this.setUnclipped(this.unclipped);
        this.placeOntoCut();
        this.applyStates();
        if (first) {
          first = false;
          // the view's cut and labels need the manifest, which has only just arrived
          if (this.view) this.applyView(this.view, { animate: false, camera: !this.cameraTouched });
          else this.frameOrgan(false);
          if (this.pendingPlane) this.setPlane(this.pendingPlane.planeId, this.pendingPlane.opts);
        }
        if (U.sectionOn.value > 0.5) this.scheduleFragments();
        for (const l of this.layerListeners) l(layer);
        this.cb.layerLoaded?.(layer);
      },
      signal,
      this.opts.only
    );
    this.model.updateBounds();
    this.engine.post?.setScale(this.model.bounds.radius);
    this.setShaderAnatomy();
    // a view's cut is sized by the organ (offset, slab depth): settle it on the full bounds
    if (this.view?.cut && !this.plane) {
      this.viewCut = this.cutFromMeta(this.view.cut);
      this.cutTween = null;
      this.writeCut(this.viewCut);
      this.placeOntoCut();
    }
    this.applyStates();
    // refit once everything is in, unless the camera was set by a link or moved by the student
    if (!this.cameraTouched) {
      if (this.plane && this.planeFaced) this.setPlane(this.plane.id, { offset: this.plane.offset });
      else this.frameOrgan(true);
    }
    this.cb.ready?.();
  }

  /** Anatomy the shaders need before any mode runs: the LV axis (cut muscle fibres), the folia centre. */
  private setShaderAnatomy() {
    const meta = this.model.manifest?.meta;
    if (this.organ === 'heart' && meta?.chambers?.lv) {
      U.lvApex.value.fromArray(meta.chambers.lv.apex);
      U.lvAxis.value.fromArray(meta.chambers.lv.axis).normalize();
    }
    if (this.organ === 'brain') {
      const s = this.model.sphereOf(['brain.fourth-ventricle']);
      if (s) U.foliaCenter.value.copy(s.center);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Layers                                                             */
  /* ------------------------------------------------------------------ */

  setLayerState(layer: string, state: LayerState) {
    this.layerStates.set(layer, state);
    this.applyStates();
  }

  /** Peel depth: layers of the peel stack with index < depth are removed; the fractional part dissolves the next one. */
  setPeel(depth: number) {
    this.peel = depth;
    this.applyStates();
  }

  setHidden(ids: string[]) {
    this.hidden = new Set(ids);
    this.applyStates();
  }

  /** structures the current mode keeps out of the way (the eyes in brain Explore) */
  private contextHidden = new Set<string>();

  setContextHidden(ids: string[]) {
    if (ids.length === this.contextHidden.size && ids.every((id) => this.contextHidden.has(id))) return;
    this.contextHidden = new Set(ids);
    this.applyStates();
  }

  /** structures hidden by the current section plane (fragments the cut leaves beside the organ) */
  private planeHidden = new Set<string>();

  /** Layers (or structure IDs) exempt from the current cut. */
  /**
   * Move the view's ``ontoCut`` structures along the cut's normal until their centre lies just in
   * front of it (and every other structure back home). Re-run as layers arrive.
   */
  private placeOntoCut() {
    const ids = new Set(this.plane ? [] : (this.view?.ontoCut ?? []));
    const cut = this.viewCut;
    for (const [id, mesh] of this.model.meshes) {
      const home = mesh.userData.home as THREE.Vector3 | undefined;
      if (!ids.has(id) || !cut) {
        if (home) {
          mesh.position.copy(home);
          mesh.updateMatrixWorld(true);
          delete mesh.userData.home;
        }
        continue;
      }
      if (!home) mesh.userData.home = mesh.position.clone();
      mesh.position.copy(mesh.userData.home as THREE.Vector3);
      mesh.updateMatrixWorld(true);
      mesh.geometry.computeBoundingBox();
      const centre = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
      const ahead = cut.normal.dot(centre) - cut.normal.dot(cut.point) - 0.002;
      if (ahead > 0) {
        // the model root is unscaled and unrotated: world and parent space share their axes
        mesh.position.addScaledVector(cut.normal, -ahead);
        mesh.updateMatrixWorld(true);
      }
    }
  }

  /** Structures the current cut leaves whole (re-applied as later layers arrive). */
  private unclipped: string[] = [];
  private setUnclipped(items: string[]) {
    this.unclipped = items;
    const set = new Set(items);
    for (const [id, mesh] of this.model.meshes) {
      (mesh.userData.lw as ObjectState).clip = set.has(id) || set.has(this.model.layerOf.get(id) ?? '') ? 0 : 1;
    }
  }

  private fragTimer: ReturnType<typeof setTimeout> | null = null;

  /** Re-run the speck culling for the current cut: at once, or once a handle drag pauses. */
  private scheduleFragments() {
    if (this.organ !== 'heart' || this.disposed) return;
    if (this.fragTimer) clearTimeout(this.fragTimer);
    this.fragTimer = setTimeout(() => {
      this.fragTimer = null;
      this.applyFragments();
    }, this.draggingHandle ? 120 : 0);
  }

  private applyFragments() {
    const plane = U.sectionOn.value > 0.5 ? U.section.value : null;
    const slab = U.slabOn.value > 0.5 && this.secondKind !== 'trim' ? U.slab.value : null;
    const r = this.model.bounds.radius;
    this.model.cullFragments(plane, slab, (id) => {
      const layer = this.model.layerOf.get(id);
      // Long-axis views look end-on at branches passing behind the wall.
      // The Ventricular wall slab keeps its vessels' short cut pieces (the view hides the free-wall branches).
      if (layer === 'coronary') return slab && !this.plane ? r * 0.025 : r * (this.plane && !slab ? 0.22 : 0.12);
      if (id === 'heart.epicardial-fat') return r * 0.12;
      if (slab && (layer === 'conduction' || id.startsWith('heart.rv.papillary.'))) return r * 0.06;
      return 0;
    });
  }

  setGhosted(ids: string[]) {
    this.ghosted = new Set(ids);
    this.applyStates();
  }

  /** Effective state of every mesh from layer toggles, the peel, selection isolate and hidden sets. */
  applyStates() {
    const peelLayers = config.layers[this.organ].filter((l) => l.peel).map((l) => l.id);
    const whole = Math.floor(this.peel);
    const frac = this.peel - whole;
    for (const [id, mesh] of this.model.meshes) {
      const layer = this.model.layerOf.get(id)!;
      let state: LayerState = this.layerStates.get(layer) ?? 'on';
      const pi = peelLayers.indexOf(layer);
      let dissolve = 0;
      if (pi >= 0 && pi < whole) state = 'off';
      else if (pi === whole && frac > 0 && state !== 'off') dissolve = frac;
      if (this.viewShow.has(id)) state = 'on';
      if (this.viewGhost.has(id) && state !== 'off') state = 'ghost';
      if (this.viewHide.has(id)) state = 'off';
      if (this.hidden.has(id) || this.planeHidden.has(id) || this.contextHidden.has(id)) state = 'off';
      if (state === 'on' && this.ghosted.has(id)) state = 'ghost';
      if (this.isolate && this.selected && state !== 'off') state = id === this.selected ? 'on' : 'ghost';
      const lw = mesh.userData.lw as ObjectState;
      const tissue = mesh.userData.tissue as string;
      if (state === 'off') {
        const anim = this.dissolves.get(id);
        // fade out what was on screen; a mesh hidden as it loads never appears at all
        if (mesh.visible && mesh.userData.shown && !anim && !this.engine.reducedMotion && lw.dissolve < 1 && frac === 0) {
          this.dissolves.set(id, { from: lw.dissolve, to: 1, t: 0, dur: 0.45 });
        } else if (!anim) {
          mesh.visible = false;
        }
      } else {
        this.dissolves.delete(id);
        const wasHidden = !mesh.visible;
        mesh.visible = true;
        lw.dissolve = dissolve;
        if (wasHidden && !this.engine.reducedMotion && dissolve === 0) {
          lw.dissolve = 1;
          this.dissolves.set(id, { from: 1, to: 0, t: 0, dur: 0.35 });
        }
        // a structure shown only in section keeps its (invisible) surface for the cap's stencil count
        const sectionOnly = state === 'on' && this.viewSectionOnly.has(id) && !this.plane;
        mesh.material = sectionOnly ? sectionOnlyMaterial() : this.model.materialFor(tissue, state === 'ghost' ? 'ghost' : 'solid', mesh);
        mesh.userData.state = state;
        mesh.userData.shown = true;
      }
      if (state === 'off') mesh.userData.state = 'off';
    }
  }

  meshState(id: string): LayerState {
    const m = this.model.meshes.get(id);
    if (!m || !m.visible) return 'off';
    return (m.userData.state as LayerState) ?? 'on';
  }

  /* ------------------------------------------------------------------ */
  /* Selection                                                          */
  /* ------------------------------------------------------------------ */

  select(id: string | null, opts: { fly?: boolean; isolate?: boolean } = {}) {
    if (this.selected) this.lw(this.selected).selected = 0;
    this.selected = id && this.model.meshes.has(id) ? id : null;
    if (this.selected) this.lw(this.selected).selected = 1;
    if (opts.isolate !== undefined) this.isolate = opts.isolate;
    if (!this.selected) this.isolate = false;
    this.applyStates();
    if (this.selected && opts.fly) this.flyTo([this.selected]);
    this.cb.select?.(this.selected);
  }

  setIsolate(on: boolean) {
    this.isolate = on;
    this.applyStates();
  }

  /** Light up structures (tours, quiz); the current view's own highlight stays underneath. */
  setGlow(ids: string[], amount = 1) {
    this.explicitGlow = { ids, amount };
    this.updateGlow();
  }

  private updateGlow() {
    for (const m of this.model.meshes.values()) (m.userData.lw as ObjectState).glow = 0;
    for (const id of this.viewGlow) if (this.model.meshes.has(id)) this.lw(id).glow = 0.55;
    for (const id of this.explicitGlow.ids) if (this.model.meshes.has(id)) this.lw(id).glow = Math.max(this.lw(id).glow, this.explicitGlow.amount);
  }

  /** Highlight a set of structures (a view's list entry) without isolating them. */
  private entryIds: string[] = [];
  setEntry(ids: string[] | null, opts: { fly?: boolean } = {}) {
    for (const id of this.entryIds) if (this.model.meshes.has(id)) this.lw(id).selected = 0;
    this.entryIds = ids ?? [];
    for (const id of this.entryIds) if (this.model.meshes.has(id)) this.lw(id).selected = 1;
    if (ids?.length && opts.fly) this.flyTo(ids, undefined, 1.25);
  }

  lw(id: string): ObjectState {
    return this.model.meshes.get(id)!.userData.lw as ObjectState;
  }

  /* ------------------------------------------------------------------ */
  /* Camera                                                             */
  /* ------------------------------------------------------------------ */

  cameraState(): CameraState {
    const { camera, controls } = this.engine;
    const st: CameraState = { target: controls.target.toArray() as CameraState['target'], position: camera.position.toArray() as CameraState['position'] };
    if (camera.up.distanceToSquared(Y_UP) > 1e-6) st.up = camera.up.toArray() as CameraState['up'];
    return st;
  }

  /** Move toward (factor < 1) or away from (factor > 1) the orbit target. */
  zoomBy(factor: number) {
    const { camera, controls } = this.engine;
    const off = camera.position.clone().sub(controls.target);
    off.setLength(THREE.MathUtils.clamp(off.length() * factor, controls.minDistance, controls.maxDistance));
    this.cameraTouched = true;
    this.userCamera = true;
    this.setCamera({ ...this.cameraState(), position: controls.target.clone().add(off).toArray() as CameraState['position'] }, true, 0.4);
  }

  /** CSS pixels per metre at the orbit target (the scale bar). */
  pixelsPerMetre() {
    const { camera, controls } = this.engine;
    const d = camera.position.distanceTo(controls.target);
    return (this.canvas.clientHeight || 1) / (2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  }

  /** set when a link or the student has placed the camera */
  cameraTouched = false;
  /** the student has moved the camera since the view set it (links then carry the camera) */
  userCamera = false;

  setCamera(to: CameraState, animate = true, dur = 0.85) {
    if (!animate || this.engine.reducedMotion) {
      this.engine.controls.target.fromArray(to.target);
      this.engine.camera.position.fromArray(to.position);
      this.applyUp(to.up ? new THREE.Vector3(...to.up) : Y_UP);
      this.cameraTween = null;
      return;
    }
    this.cameraTween = { from: this.cameraState(), to, t: 0, dur };
  }

  /** Point the camera's up vector (and the orbit axis with it) along ``up``. */
  private applyUp(up: THREE.Vector3) {
    const { camera, controls } = this.engine;
    camera.up.copy(up).normalize();
    const c = controls as unknown as { _quat: THREE.Quaternion; _quatInverse: THREE.Quaternion };
    c._quat.setFromUnitVectors(camera.up, Y_UP);
    c._quatInverse.copy(c._quat).invert();
    camera.lookAt(controls.target);
  }

  /** Frame structures (or the whole organ), keeping the current viewing direction unless one is given. */
  flyTo(ids: string[] | null, direction?: THREE.Vector3, distanceScale = 1, animate = true) {
    const sphere = ids ? this.model.sphereOf(ids) : this.model.bounds.clone();
    if (!sphere) return;
    const { camera, controls } = this.engine;
    const dir = direction ? direction.clone().normalize() : camera.position.clone().sub(controls.target).normalize();
    if (!Number.isFinite(dir.x) || dir.lengthSq() < 0.5) dir.set(0, 0, 1);
    const upV = direction && Math.abs(dir.y) > 0.98 ? new THREE.Vector3(0, 0, -Math.sign(dir.y)) : new THREE.Vector3(0, 1, 0);
    let target = sphere.center.clone();
    let dist = this.fitDistance(sphere.radius);
    if (!ids) {
      // the whole organ: fit what is actually visible from this side, so it fills the frame
      const w = upV.clone().sub(dir.clone().multiplyScalar(upV.dot(dir))).normalize();
      const u = new THREE.Vector3().crossVectors(w, dir).normalize();
      const ext = this.model.extentOnPlane(sphere.center, u, w, (_, id) => this.onScreen(id));
      target = sphere.center.clone().addScaledVector(u, (ext.minU + ext.maxU) / 2).addScaledVector(w, (ext.minW + ext.maxW) / 2);
      dist = this.fitRect((ext.maxU - ext.minU) / 2, (ext.maxW - ext.minW) / 2) + sphere.radius * 0.25;
    }
    const pos = target.clone().add(dir.multiplyScalar(dist * distanceScale));
    const up = direction && Math.abs(dir.y) > 0.98 ? upV.toArray() : undefined;
    this.setCamera({ target: target.toArray() as CameraState['target'], position: pos.toArray() as CameraState['position'], up: up as CameraState['up'] }, animate);
  }

  /**
   * Camera distance at which a sphere of this radius spans ``fill`` of the free
   * viewport height (or 90% of the free width where that is narrower, as on phones).
   */
  private fitDistance(radius: number, fill = FRAME_FILL) {
    const camera = this.engine.camera;
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const free = this.engine.freeFraction();
    const t = Math.min(tanV * free.y * fill, tanV * camera.aspect * free.x * 0.9);
    return (Math.max(radius, 0.004) * Math.sqrt(1 + t * t)) / t;
  }

  /** Camera distance at which a rectangle of these half-sizes fills ``fill`` of the free height (90% of the free width at most). */
  private fitRect(halfW: number, halfH: number, fill = FRAME_FILL) {
    const camera = this.engine.camera;
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const free = this.engine.freeFraction();
    return Math.max(Math.max(halfH, 0.004) / (tanV * free.y * fill), Math.max(halfW, 0.004) / (tanV * camera.aspect * free.x * 0.9));
  }

  /** Frame the current view (or the whole organ from the front when there is none). */
  frameOrgan(animate = true) {
    this.userCamera = false;
    if (this.view) {
      this.setCamera(this.viewCamera(this.view), animate, VIEW_SECONDS);
      return;
    }
    const view = config.views[this.organ][0];
    this.flyTo(null, new THREE.Vector3(...view.direction), 1, animate);
  }

  /** A camera preset from the config (tours): its direction, fitted to what is shown. */
  setView(viewId: string) {
    const view = config.views[this.organ].find((v) => v.id === viewId);
    if (!view) return;
    this.flyTo(view.frame ?? null, new THREE.Vector3(...view.direction), 1);
  }

  /* ------------------------------------------------------------------ */
  /* Curated views                                                      */
  /* ------------------------------------------------------------------ */

  /**
   * Show a curated view: structures shown, ghosted, hidden and tinted, its
   * highlight, the cut and the camera. The camera and the cut move together
   * over VIEW_SECONDS; layer changes dissolve in and out meanwhile. Layer
   * states come from the store (set alongside), so call this after them.
   */
  applyView(scene: ViewScene | null, opts: { animate?: boolean; camera?: boolean } = {}) {
    const animate = opts.animate !== false && !this.engine.reducedMotion;
    this.view = scene;
    this.viewHide = new Set(scene?.hide ?? []);
    this.viewSectionOnly = new Set(scene?.sectionOnly ?? []);
    this.viewGhost = new Set(scene?.ghost ?? []);
    this.viewShow = new Set(scene?.show ?? []);
    this.tints.clear();
    for (const [id, c] of Object.entries(scene?.tints ?? {})) this.tints.set(id, c);
    this.viewGlow = scene?.highlight ?? [];
    this.updateGlow();
    this.setUnclipped(scene?.unclipped ?? []);
    this.setValvesClosed(!!scene?.valvesClosed);
    this.glowTarget = scene?.glowConduction ? 1 : 0;
    if (!animate) U.conductionGlow.value = this.glowTarget;
    this.ghostTarget = scene?.ghostStrength ?? 1;
    if (!animate) U.ghostStrength.value = this.ghostTarget;
    this.applyStates();
    this.viewLabels = [];
    for (const l of scene?.labels ?? []) {
      const at = this.anchor(l.at);
      if (at) this.viewLabels.push({ text: l.text, at });
    }
    if (!this.viewLabels.length) this.cb.viewLabels?.(null);
    this.viewCut = scene?.cut ? this.cutFromMeta(scene.cut) : null;
    this.placeOntoCut();
    if (!this.plane) this.moveCut(this.viewCut, animate);
    if (scene && opts.camera !== false && this.model.manifest) {
      this.userCamera = false;
      this.setCamera(this.viewCamera(scene), animate, VIEW_SECONDS);
    }
  }

  /** A cut from the model's plane definitions. */
  private cutFromMeta(cut: ViewCutDef): Cut | null {
    const plane = (key: string, flip?: boolean, offset?: number): CutPlane | null => {
      const meta = this.model.manifest?.meta?.planes?.[key];
      if (!meta) return null;
      const normal = new THREE.Vector3(...(meta.normal as [number, number, number])).normalize();
      if (flip) normal.negate();
      const point = new THREE.Vector3(...(meta.point as [number, number, number])).addScaledVector(normal, (offset ?? 0) * (this.model.bounds.radius || 0.08));
      return { normal, point };
    };
    const main = plane(cut.plane, cut.flip, cut.offset);
    if (!main) return null;
    let trim: CutPlane | null = null;
    const t = cut.trim;
    if (t?.plane) trim = plane(t.plane, t.flip, t.offset);
    else if (t?.along) {
      // square to the cut, through the crux, pushed out along the anatomical direction
      const meta = this.model.manifest?.meta;
      const normal = this.anatomicalUp(t.along, main.normal);
      if (t.flip) normal.negate();
      const m = meta?.valves?.mitral?.center;
      const tr = meta?.valves?.tricuspid?.center;
      const crux = m && tr ? new THREE.Vector3(...(m as [number, number, number])).add(new THREE.Vector3(...(tr as [number, number, number]))).multiplyScalar(0.5) : this.model.bounds.center.clone();
      trim = { normal, point: crux.addScaledVector(normal, (t.offset ?? 0) * (this.model.bounds.radius || 0.08)) };
    }
    return { ...main, slab: cut.slab ?? 0, trim };
  }

  /**
   * Slide the shader's cut to ``to``: from no cut it sweeps in from outside the organ, to no cut it
   * sweeps out, and between two cuts it turns and moves.
   */
  private moveCut(to: Cut | null, animate: boolean) {
    const r = this.model.bounds.radius || 0.08;
    const c = this.model.bounds.center;
    const away = (pl: CutPlane): CutPlane => ({ normal: pl.normal.clone(), point: c.clone().addScaledVector(pl.normal, r * 1.15) });
    const outside = (cut: Cut): Cut => ({ ...away(cut), slab: cut.slab, trim: cut.trim ? away(cut.trim) : null });
    const from = this.cutShown ? cloneCut(this.cutShown) : to ? outside(to) : null;
    if (!from && !to) return;
    const target = to ? cloneCut(to) : outside(from!);
    if (!animate) {
      this.cutTween = null;
      this.writeCut(to);
      return;
    }
    // a trim that comes or goes sweeps in from (or out to) beyond the organ
    if (target.trim && !from!.trim) from!.trim = away(target.trim);
    if (from!.trim && !target.trim) target.trim = away(from!.trim);
    this.cutTween = { from: from!, to: target, off: !to, t: 0, dur: VIEW_SECONDS };
  }

  /** Put a cut in the shader uniforms (null turns it off). */
  private writeCut(cut: Cut | null) {
    this.cutShown = cut ? cloneCut(cut) : null;
    if (!cut) {
      U.sectionOn.value = 0;
      U.slabOn.value = 0;
      this.secondKind = null;
      this.scheduleFragments();
      return;
    }
    const { normal: n, point: p, slab } = cut;
    U.section.value.set(n.x, n.y, n.z, -n.dot(p));
    U.sectionOn.value = 1;
    if (slab > 0) {
      const back = p.clone().addScaledVector(n, -slab * this.model.bounds.radius);
      U.slab.value.set(-n.x, -n.y, -n.z, n.dot(back));
      U.slabOn.value = 1;
      this.secondKind = 'slab';
    } else if (cut.trim) {
      const t = cut.trim;
      U.slab.value.set(t.normal.x, t.normal.y, t.normal.z, -t.normal.dot(t.point));
      U.slabOn.value = 1;
      this.secondKind = 'trim';
    } else {
      U.slabOn.value = 0;
      this.secondKind = null;
    }
  }

  /** Whether a mesh will be on screen once the current changes settle (solid or ghosted). */
  private shown(id: string) {
    return this.onScreen(id) && this.meshState(id) !== 'off';
  }

  /**
   * The camera for a view: square-on to its cut or along its direction, turned by its tilt, then
   * fitted (with perspective depth) to the structures it frames, or to everything shown (solid or
   * ghosted) on the kept side of its cut.
   */
  viewCamera(scene: ViewScene): CameraState {
    const cam = scene.camera;
    const cut = this.plane ? { normal: this.plane.normal, point: this.plane.point.clone().addScaledVector(this.plane.normal, this.plane.offset), slab: this.plane.slab } : this.viewCut;
    let dir: THREE.Vector3;
    let up: THREE.Vector3;
    if (cam.face && cut) {
      dir = cut.normal.clone();
      const planeUp = this.plane ? this.plane.up.clone() : this.anatomicalUp(cam.up ?? 'superior', dir);
      up = planeUp;
    } else {
      dir = new THREE.Vector3(...(cam.direction ?? [0, 0, 1])).normalize();
      up = cam.up ? this.anatomicalUp(cam.up, dir) : Math.abs(dir.y) > 0.98 ? new THREE.Vector3(0, 0, -Math.sign(dir.y)) : Y_UP.clone().projectOnPlane(dir).normalize();
    }
    if (cam.tilt) {
      const right = new THREE.Vector3().crossVectors(up, dir).normalize();
      dir.applyAxisAngle(up, THREE.MathUtils.degToRad(cam.tilt[0]));
      right.applyAxisAngle(up, THREE.MathUtils.degToRad(cam.tilt[0]));
      dir.applyAxisAngle(right, THREE.MathUtils.degToRad(cam.tilt[1]));
      up.applyAxisAngle(right, THREE.MathUtils.degToRad(cam.tilt[1]));
    }
    const w = up.clone().projectOnPlane(dir).normalize();
    const u = new THREE.Vector3().crossVectors(w, dir).normalize();
    const frame = cam.frame?.length ? new Set(cam.frame) : null;
    const trim = !this.plane && this.viewCut?.trim ? this.viewCut.trim : null;
    const inside = (p: THREE.Vector3) => {
      if (!cut) return true;
      const d = cut.normal.dot(p) - cut.normal.dot(cut.point);
      if (d > 0.002) return false;
      if (trim && trim.normal.dot(p) - trim.normal.dot(trim.point) > 0.002) return false;
      return !(cut.slab > 0 && d < -cut.slab * this.model.bounds.radius - 0.002);
    };
    // ghosts count: a mode that ghosts the great vessels still frames the whole heart
    // structures exempt from the cut count wherever they are
    const whole = new Set(scene.unclipped);
    const keep = (p: THREE.Vector3, id: string) => (frame ? frame.has(id) : this.shown(id)) && (whole.has(id) || inside(p));
    const c = this.model.bounds.center;
    const ext = this.model.extentOnPlane(c, u, w, keep, dir);
    const halfW = (ext.maxU - ext.minU) / 2;
    const halfH = (ext.maxW - ext.minW) / 2;
    let target = c.clone().addScaledVector(u, (ext.minU + ext.maxU) / 2).addScaledVector(w, (ext.minW + ext.maxW) / 2);
    if (cam.face && cut) {
      // onto the cut, along the line of sight (so a tilted view stays centred on the same point)
      const along = cut.normal.dot(dir);
      const off = cut.normal.dot(target) - cut.normal.dot(cut.point);
      if (Math.abs(along) > 0.2) target.addScaledVector(dir, -off / along);
      else target.addScaledVector(cut.normal, -off);
    }
    if (cam.shift) target = target.addScaledVector(u, cam.shift[0] * halfW).addScaledVector(w, cam.shift[1] * halfH);
    // parts nearer the camera than the target look bigger: step back by how far they reach
    const depth = Math.max(0, ext.maxD - dir.dot(target.clone().sub(c)));
    const dist = (this.fitRect(halfW, halfH, cam.fill) + (cam.face && cut ? 0 : depth * 0.5)) / (cam.zoom ?? 1);
    const pos = target.clone().addScaledVector(dir, dist);
    return { target: target.toArray() as CameraState['target'], position: pos.toArray() as CameraState['position'], up: up.toArray() as CameraState['up'] };
  }

  /** True while a view shows every valve closed; the heart driver's rest pose follows it. */
  /** the ghosts' opacity the current view asks for */
  private ghostTarget = 1;
  valvesClosed = false;
  private setValvesClosed(closed: boolean) {
    if (this.valvesClosed === closed) return;
    this.valvesClosed = closed;
    // at rest the AV valves hang open (diastole); the cycle and flow modes drive them themselves
    for (const [id, mesh] of this.model.meshes) {
      if (mesh.morphTargetInfluences?.length && /^heart\.(mitral|tricuspid|chordae)\./.test(id)) mesh.morphTargetInfluences[0] = closed ? 0 : 1;
    }
  }

  /** Model-space position of a label anchor such as ``valve:mitral`` or ``landmark:avNode``. */
  private anchor(at: string): THREE.Vector3 | null {
    const meta = this.model.manifest?.meta;
    const [kind, key] = at.split(':');
    const v = kind === 'valve' ? meta?.valves?.[key]?.center : kind === 'landmark' ? meta?.landmarks?.[key] : null;
    return v ? new THREE.Vector3(...(v as [number, number, number])) : null;
  }

  /** A named anatomical direction (model space). */
  private anatomicalUp(name: string, normal: THREE.Vector3) {
    const meta = this.model.manifest?.meta;
    const crux = meta?.valves?.mitral?.center && meta?.valves?.tricuspid?.center && meta?.chambers?.lv?.apex;
    const v =
      name === 'septum' && crux
        ? // from the apex to the crux between the two atrioventricular valves: the septum stands upright
          new THREE.Vector3(...(meta.valves.mitral.center as [number, number, number]))
            .add(new THREE.Vector3(...(meta.valves.tricuspid.center as [number, number, number])))
            .multiplyScalar(0.5)
            .sub(new THREE.Vector3(...(meta.chambers.lv.apex as [number, number, number])))
        : (name === 'base' || name === 'septum') && meta?.chambers?.lv?.axis
        ? new THREE.Vector3(...(meta.chambers.lv.axis as [number, number, number]))
        : name === 'anterior'
          ? new THREE.Vector3(0, 0, 1)
          : name === 'posterior'
            ? new THREE.Vector3(0, 0, -1)
            : new THREE.Vector3(0, 1, 0);
    const up = v.projectOnPlane(normal);
    if (up.lengthSq() < 1e-4) up.set(0, 1, 0).projectOnPlane(normal);
    if (up.lengthSq() < 1e-4) up.set(0, 0, 1).projectOnPlane(normal);
    return up.normalize();
  }

  /**
   * Look square-on at a cut face from the removed side, ``up`` on screen,
   * centred on the organ's section and fitted to its bounding sphere (~600 ms).
   */
  private faceCut(normal: THREE.Vector3, point: THREE.Vector3, up: THREE.Vector3, frame?: string[]) {
    const sphere = frame ? (this.model.sphereOf(frame) ?? this.model.bounds) : this.model.bounds;
    const c = sphere.center.clone();
    const onPlane = c.sub(normal.clone().multiplyScalar(normal.dot(c) - normal.dot(point)));
    // fit the visible cut: structures still shown, on the kept side of the plane (and inside a slab);
    // with a frame list, only those structures
    const only = frame ? new Set(frame) : null;
    const w = up.clone();
    const u = new THREE.Vector3().crossVectors(w, normal).normalize();
    const ext = this.model.extentOnPlane(onPlane, u, w, (p, id) => (!only || only.has(id)) && this.keptSample(p, id));
    const target = onPlane.clone().addScaledVector(u, (ext.minU + ext.maxU) / 2).addScaledVector(w, (ext.minW + ext.maxW) / 2);
    const dist = this.fitRect((ext.maxU - ext.minU) / 2, (ext.maxW - ext.minW) / 2);
    const pos = target.clone().addScaledVector(normal, dist);
    this.setCamera({ target: target.toArray() as CameraState['target'], position: pos.toArray() as CameraState['position'], up: up.toArray() as CameraState['up'] }, true, 0.8);
  }

  /** Whether structure ``id`` is shown, or about to be: not hidden and not fading out. */
  private onScreen(id: string) {
    const mesh = this.model.meshes.get(id);
    if (!mesh || !mesh.visible) return false;
    if (this.hidden.has(id) || this.planeHidden.has(id) || this.contextHidden.has(id)) return false;
    return this.dissolves.get(id)?.to !== 1;
  }

  /** Whether a sample point of structure ``id`` is on screen under the current cut. */
  private keptSample(p: THREE.Vector3, id: string) {
    if (!this.onScreen(id)) return false;
    const s = U.section.value;
    if (U.sectionOn.value > 0.5 && s.x * p.x + s.y * p.y + s.z * p.z + s.w > 0.002) return false;
    const b = U.slab.value;
    if (U.slabOn.value > 0.5 && b.x * p.x + b.y * p.y + b.z * p.z + b.w > 0.002) return false;
    return true;
  }

  setIdleRotate(on: boolean) {
    this.engine.controls.autoRotate = on && !this.engine.reducedMotion;
  }

  /* ------------------------------------------------------------------ */
  /* Sections                                                           */
  /* ------------------------------------------------------------------ */

  private planeFaced = false;
  private pendingPlane: { planeId: string; opts: { offset?: number; face?: boolean } } | null = null;
  private layerListeners = new Set<(layer: string) => void>();

  /** Called after each layer is added (e.g. to colour newly arrived meshes). */
  onLayerLoaded(fn: (layer: string) => void) {
    this.layerListeners.add(fn);
    return () => {
      this.layerListeners.delete(fn);
    };
  }

  setPlane(planeId: string | null, opts: { offset?: number; face?: boolean } = {}) {
    this.pendingPlane = null;
    if (!planeId) {
      this.plane = null;
      U.sectionOn.value = 0;
      U.slabOn.value = 0;
      this.handle.visible = false;
      this.planeOutline.visible = false;
      if (this.planeHidden.size) {
        this.planeHidden = new Set();
        this.applyStates();
      }
      // back to the view's own cut, if it has one
      this.cutTween = null;
      this.cutShown = null;
      this.writeCut(this.viewCut);
      this.scheduleFragments();
      return;
    }
    const def = config.planes[this.organ].find((p) => p.id === planeId);
    if (!this.model.manifest) {
      // the manifest (with the plane definitions) is still loading
      this.pendingPlane = { planeId, opts };
      return;
    }
    const meta = def && this.model.manifest.meta?.planes?.[def.key];
    if (!meta) return;
    const normal = new THREE.Vector3(...(meta.normal as [number, number, number])).normalize();
    if (def.flip) normal.negate();
    const point = new THREE.Vector3(...(meta.point as [number, number, number]));
    const up = this.anatomicalUp(def.up ?? 'superior', normal);
    this.plane = { id: planeId, normal, point, offset: opts.offset ?? 0, up, slab: def.slab ?? 0 };
    this.planeFaced = opts.face !== false;
    this.cutTween = null;
    this.cutShown = null;
    U.sectionOn.value = 1;
    // a section from the student overrides a view's cut, which also stops exempting structures from it
    this.setUnclipped([]);
    this.planeHidden = new Set(def.hide ?? []);
    this.applyStates();
    this.updatePlane();
    if (opts.face !== false) this.faceCut(normal, point, up);
  }

  setPlaneOffset(offset: number) {
    this.outlineUntil = performance.now() + 900;
    if (!this.plane) return;
    const r = this.model.bounds.radius;
    this.plane.offset = THREE.MathUtils.clamp(offset, -r, r);
    this.updatePlane();
    this.cb.plane?.(this.plane.offset);
  }

  private updatePlane() {
    if (!this.plane) return;
    const { normal, point, offset, up, slab } = this.plane;
    const p = point.clone().addScaledVector(normal, offset);
    U.section.value.set(normal.x, normal.y, normal.z, -normal.dot(p));
    if (slab > 0) {
      // the far face of the slice: everything more than `slab` behind the cut is removed too
      const back = p.clone().addScaledVector(normal, -slab * this.model.bounds.radius);
      U.slab.value.set(-normal.x, -normal.y, -normal.z, normal.dot(back));
      U.slabOn.value = 1;
      this.secondKind = 'slab';
    } else {
      U.slabOn.value = 0;
      this.secondKind = null;
    }
    this.scheduleFragments();
    // a frame on the plane slightly larger than the organ's outline, square to the textbook view
    const w = up.clone();
    const u = new THREE.Vector3().crossVectors(w, normal).normalize();
    const c = this.model.bounds.center.clone();
    const onPlane = c.sub(normal.clone().multiplyScalar(normal.dot(c) - normal.dot(p)));
    const ext = this.model.extentOnPlane(onPlane, u, w, (q, id) => this.keptSample(q, id));
    const r = this.model.bounds.radius;
    const pad = r * 0.06;
    const [x0, x1, y0, y1] = [ext.minU - pad, ext.maxU + pad, ext.minW - pad, ext.maxW + pad];
    const corner = r * 0.06;
    const pts: THREE.Vector3[] = [];
    const at = (x: number, y: number) => onPlane.clone().addScaledVector(u, x).addScaledVector(w, y);
    const arc = (cx: number, cy: number, a0: number) => {
      for (let i = 0; i <= 6; i++) {
        const a = a0 + (i / 6) * (Math.PI / 2);
        pts.push(at(cx + Math.cos(a) * corner, cy + Math.sin(a) * corner));
      }
    };
    arc(x1 - corner, y1 - corner, 0);
    arc(x0 + corner, y1 - corner, Math.PI / 2);
    arc(x0 + corner, y0 + corner, Math.PI);
    arc(x1 - corner, y0 + corner, (3 * Math.PI) / 2);
    pts.push(pts[0].clone());
    this.planeOutline.geometry.dispose();
    this.planeOutline.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    // the frame shows only while the plane moves (see frame())
    this.planeOutline.visible = false;
    // the handle rides the top edge of the frame; frame() keeps it on screen
    this.handleHome.copy(at((x0 + x1) / 2, y1));
    this.handle.position.copy(this.handleHome);
    this.handle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    this.handle.scale.setScalar(r * 0.075);
    this.handle.visible = this.opts.interactive !== false;
  }

  private handleHome = new THREE.Vector3();

  /** Slide the handle along its plane so it stays inside the free part of the screen. */
  private keepHandleOnScreen() {
    if (!this.plane || !this.handle.visible) return;
    const cam = this.engine.camera;
    const ndc = this.handleHome.clone().project(cam);
    const box = this.engine.freeNdc();
    const rect = this.canvas.getBoundingClientRect();
    const mx = (2 * 40) / Math.max(rect.width, 1);
    const my = (2 * 40) / Math.max(rect.height, 1);
    const x = THREE.MathUtils.clamp(ndc.x, box.x0 + mx, box.x1 - mx);
    const y = THREE.MathUtils.clamp(ndc.y, box.y0 + my, box.y1 - my);
    if (x === ndc.x && y === ndc.y) {
      this.handle.position.copy(this.handleHome);
      return;
    }
    // where the ray through the clamped screen point meets the plane
    this.raycaster.setFromCamera(new THREE.Vector2(x, y), cam);
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(this.plane.normal, this.handleHome);
    const hit = this.raycaster.ray.intersectPlane(pl, new THREE.Vector3());
    if (hit) this.handle.position.copy(hit);
  }

  /* ------------------------------------------------------------------ */
  /* Picking                                                            */
  /* ------------------------------------------------------------------ */

  /** Register extra clickable objects (schematic pathways, lesion markers). */
  addPickableGroup(group: THREE.Object3D, id: (o: THREE.Object3D) => string | null) {
    this.extraPickables.push({ group, id });
    return () => {
      this.extraPickables = this.extraPickables.filter((g) => g.group !== group);
    };
  }

  pick(clientX: number, clientY: number): { id: string; point: THREE.Vector3 } | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.engine.camera);
    const ray = this.raycaster.ray;
    let best: { id: string; point: THREE.Vector3; d: number } | null = null;
    for (const g of this.extraPickables) {
      if (!g.group.visible) continue;
      const hits = this.raycaster.intersectObject(g.group, true);
      for (const h of hits) {
        const id = g.id(h.object);
        if (id && h.object.visible && (!best || h.distance < best.d)) {
          best = { id, point: h.point.clone(), d: h.distance };
          break;
        }
      }
    }
    const tmpSphere = new THREE.Sphere();
    for (const p of this.model.pickables.values()) {
      if (this.meshState(p.id) !== 'on') continue;
      if (!ray.intersectsSphere(tmpSphere.set(p.center, p.radius))) continue;
      const hits = p.bvh.raycast(ray, THREE.DoubleSide) as unknown as THREE.Intersection[];
      for (const h of hits) {
        const face = h.face;
        if (face && p.culled && (p.culled[face.a] || p.culled[face.b] || p.culled[face.c])) continue;
        if (U.sectionOn.value > 0.5 && (p.mesh.userData.lw as ObjectState).clip) {
          const s = U.section.value;
          const b = U.slab.value;
          if (s.x * h.point.x + s.y * h.point.y + s.z * h.point.z + s.w > 0) continue;
          if (U.slabOn.value > 0.5 && b.x * h.point.x + b.y * h.point.y + b.z * h.point.z + b.w > 0) continue;
        }
        const d = h.point.distanceTo(ray.origin);
        if (!best || d < best.d) best = { id: p.id, point: h.point.clone(), d };
      }
    }
    return best ? { id: best.id, point: best.point } : null;
  }

  private ndcHitHandle(clientX: number, clientY: number) {
    if (!this.handle.visible) return false;
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.engine.camera);
    return this.raycaster.intersectObject(this.handle, true).length > 0;
  }

  private onDown = (e: PointerEvent) => {
    this.pointer = { x: e.clientX, y: e.clientY, down: true, moved: 0, startX: e.clientX, startY: e.clientY };
    if (this.ndcHitHandle(e.clientX, e.clientY)) {
      this.draggingHandle = true;
      this.engine.controls.enabled = false;
      this.canvas.setPointerCapture(e.pointerId);
    }
  };

  private onMove = (e: PointerEvent) => {
    const dx = e.clientX - this.pointer.x;
    const dy = e.clientY - this.pointer.y;
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    if (this.pointer.down) this.pointer.moved += Math.abs(dx) + Math.abs(dy);
    if (this.draggingHandle && this.plane) {
      // move along the plane normal by the drag projected onto its screen direction
      const cam = this.engine.camera;
      const a = this.handle.position.clone().project(cam);
      const b = this.handle.position.clone().add(this.plane.normal.clone().multiplyScalar(this.model.bounds.radius * 0.3)).project(cam);
      const rect = this.canvas.getBoundingClientRect();
      const sx = ((b.x - a.x) * rect.width) / 2;
      const sy = (-(b.y - a.y) * rect.height) / 2;
      const len2 = sx * sx + sy * sy;
      if (len2 > 400) {
        const along = (dx * sx + dy * sy) / len2;
        this.setPlaneOffset(this.plane.offset + along * this.model.bounds.radius * 0.3);
      } else {
        // seen square-on the normal points at the viewer: dragging up brings the cut towards you
        this.setPlaneOffset(this.plane.offset - (dy / Math.max(rect.height, 1)) * this.model.bounds.radius * 2.2);
      }
      return;
    }
    if (this.pointer.down) return;
    const now = performance.now();
    if (now - this.lastHoverAt < 60) return;
    this.lastHoverAt = now;
    const hit = this.pick(e.clientX, e.clientY);
    const id = hit?.id ?? null;
    this.canvas.style.cursor = this.ndcHitHandle(e.clientX, e.clientY) ? 'grab' : id ? 'pointer' : '';
    if (id !== this.hovered) {
      if (this.hovered && this.model.meshes.has(this.hovered)) this.lw(this.hovered).hover = 0;
      this.hovered = id;
      if (id && this.model.meshes.has(id)) this.lw(id).hover = 1;
    }
    this.cb.hover?.(id, { x: e.clientX, y: e.clientY });
  };

  private onUp = (e: PointerEvent) => {
    if (!this.pointer.down) return;
    this.pointer.down = false;
    if (this.draggingHandle) {
      this.draggingHandle = false;
      this.engine.controls.enabled = true;
      return;
    }
    if (this.pointer.moved > 6 || e.target !== this.canvas) return;
    const hit = this.pick(e.clientX, e.clientY);
    this.cb.click?.(hit?.id ?? null, hit?.point ?? null);
  };

  private onLeave = () => {
    if (this.hovered && this.model.meshes.has(this.hovered)) this.lw(this.hovered).hover = 0;
    this.hovered = null;
    this.cb.hover?.(null);
  };

  private onDouble = (e: MouseEvent) => {
    const hit = this.pick(e.clientX, e.clientY);
    if (hit && this.model.meshes.has(hit.id)) this.flyTo([hit.id], undefined, 1.6);
    else if (!hit) this.frameOrgan();
  };

  /* ------------------------------------------------------------------ */
  /* Frame                                                              */
  /* ------------------------------------------------------------------ */

  private frame(dt: number) {
    if (this.disposed) return;
    if (this.cutTween) {
      const tw = this.cutTween;
      tw.t += dt / tw.dur;
      const k = ease(Math.min(1, tw.t));
      const turn = (a: THREE.Vector3, b: THREE.Vector3) => {
        const n = a.clone().lerp(b, k);
        if (n.lengthSq() < 1e-6) n.copy(b);
        return n.normalize();
      };
      const trim = tw.from.trim && tw.to.trim ? { normal: turn(tw.from.trim.normal, tw.to.trim.normal), point: tw.from.trim.point.clone().lerp(tw.to.trim.point, k) } : null;
      this.writeCut({ normal: turn(tw.from.normal, tw.to.normal), point: tw.from.point.clone().lerp(tw.to.point, k), slab: THREE.MathUtils.lerp(tw.from.slab, tw.to.slab, k), trim });
      if (tw.t >= 1) {
        this.cutTween = null;
        this.writeCut(tw.off ? null : tw.to);
        this.scheduleFragments();
      }
    }
    if (U.conductionGlow.value !== this.glowTarget) {
      const step = dt / (VIEW_SECONDS * 0.8);
      U.conductionGlow.value = this.glowTarget > U.conductionGlow.value ? Math.min(this.glowTarget, U.conductionGlow.value + step) : Math.max(this.glowTarget, U.conductionGlow.value - step);
    }
    if (U.ghostStrength.value !== this.ghostTarget) {
      const step = dt / (VIEW_SECONDS * 0.8);
      U.ghostStrength.value = this.ghostTarget > U.ghostStrength.value ? Math.min(this.ghostTarget, U.ghostStrength.value + step) : Math.max(this.ghostTarget, U.ghostStrength.value - step);
    }
    // the plane's frame: only while the plane is dragged (by its handle or the slider)
    if (this.plane) this.planeOutline.visible = this.opts.interactive !== false && (this.draggingHandle || performance.now() < this.outlineUntil);
    // the conduction halos: while the view lights the system, around each solid structure
    if (this.model) {
      const lit = U.conductionGlow.value > 0.01;
      for (const h of this.model.halos) {
        const parent = h.parent as THREE.Mesh | null;
        const mat = parent?.material as THREE.Material | undefined;
        h.visible = lit && !!mat && !mat.name.includes('|ghost|') && (parent!.userData.lw?.dissolve ?? 0) < 0.5;
      }
    }
    // caps sit on whichever cut is on: the student's section, or the view's own (and its second plane)
    if (U.sectionOn.value > 0.5) {
      const sec = U.section.value;
      this.capPlane.normal.set(sec.x, sec.y, sec.z);
      this.capPlane.point.copy(this.capPlane.normal).multiplyScalar(-sec.w);
      let second: CutPlane | null = null;
      if (U.slabOn.value > 0.5) {
        const b = U.slab.value;
        this.capPlaneB.normal.set(b.x, b.y, b.z);
        this.capPlaneB.point.copy(this.capPlaneB.normal).multiplyScalar(-b.w);
        second = this.capPlaneB;
      }
      this.model.syncCaps(this.capPlane, second);
    } else this.model.syncCaps(null);
    for (const [id, a] of this.dissolves) {
      a.t += dt / a.dur;
      const k = Math.min(1, a.t);
      const lw = this.lw(id);
      lw.dissolve = a.from + (a.to - a.from) * ease(k);
      if (k >= 1) {
        this.dissolves.delete(id);
        if (a.to >= 1) this.model.meshes.get(id)!.visible = false;
        lw.dissolve = a.to >= 1 ? 0 : 0;
        if (a.to >= 1) lw.dissolve = 0;
      }
    }
    if (this.cameraTween) {
      const tw = this.cameraTween;
      tw.t += dt / tw.dur;
      const k = ease(Math.min(1, tw.t));
      const { camera, controls } = this.engine;
      // orbit rather than cut straight through: slerp the viewing direction, lerp target and distance
      const t0 = new THREE.Vector3(...tw.from.target);
      const t1 = new THREE.Vector3(...tw.to.target);
      const o0 = new THREE.Vector3(...tw.from.position).sub(t0);
      const o1 = new THREE.Vector3(...tw.to.position).sub(t1);
      const d = THREE.MathUtils.lerp(o0.length(), o1.length(), k);
      const q = new THREE.Quaternion().setFromUnitVectors(o0.clone().normalize(), o1.clone().normalize());
      const dir = o0.normalize().applyQuaternion(new THREE.Quaternion().slerp(q, k));
      controls.target.copy(t0.lerp(t1, k));
      camera.position.copy(controls.target).addScaledVector(dir, d);
      const u0 = new THREE.Vector3(...(tw.from.up ?? [0, 1, 0]));
      const u1 = new THREE.Vector3(...(tw.to.up ?? [0, 1, 0]));
      this.applyUp(u0.lerp(u1, k).lengthSq() > 1e-6 ? u0 : u1);
      if (tw.t >= 1) {
        this.applyUp(u1);
        this.cameraTween = null;
      }
    }
    this.keepHandleOnScreen();
    this.updateViewLabels();
    this.updateLabel();
  }

  private lastViewLabels = '';
  private capPlane = { normal: new THREE.Vector3(), point: new THREE.Vector3() };
  private capPlaneB = { normal: new THREE.Vector3(), point: new THREE.Vector3() };

  /** Screen positions of the current view's labels (e.g. the four valves seen from above). */
  private updateViewLabels() {
    if (!this.cb.viewLabels) return;
    if (!this.viewLabels.length) {
      if (this.lastViewLabels) this.cb.viewLabels(null);
      this.lastViewLabels = '';
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const out = this.viewLabels.map((l) => {
      const p = l.at.clone().project(this.engine.camera);
      return { text: l.text, x: ((p.x + 1) / 2) * rect.width, y: ((1 - p.y) / 2) * rect.height, visible: p.z < 1 };
    });
    const key = out.map((o) => `${o.text}${o.x.toFixed(0)},${o.y.toFixed(0)}`).join('|');
    if (key === this.lastViewLabels) return;
    this.lastViewLabels = key;
    this.cb.viewLabels(out);
  }

  private updateLabel() {
    if (!this.cb.label) return;
    const id = this.selected;
    const p = id ? this.model.pickables.get(id) : null;
    if (!p || this.meshState(p.id) === 'off') {
      this.cb.label(null);
      return;
    }
    this.cb.label(layoutLabel(p, this.engine.camera, this.canvas, U.sectionOn.value > 0.5 ? U.section.value : null));
  }

  dispose() {
    this.disposed = true;
    if (this.fragTimer) clearTimeout(this.fragTimer);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointerleave', this.onLeave);
    this.canvas.removeEventListener('dblclick', this.onDouble);
    this.model.dispose();
    this.engine.dispose();
  }
}

/**
 * Place a label beside the selected structure. The anchor is the structure's
 * outermost point on the label's side, so the leader runs away from the
 * structure and never crosses it.
 */
function layoutLabel(p: Pickable, camera: THREE.Camera, canvas: HTMLCanvasElement, plane: THREE.Vector4 | null): LabelLayout | null {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const v = new THREE.Vector3();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let left: { x: number; y: number } | null = null;
  let right: { x: number; y: number } | null = null;
  const s = p.samples;
  for (let i = 0; i < s.length; i += 3) {
    if (plane && plane.x * s[i] + plane.y * s[i + 1] + plane.z * s[i + 2] + plane.w > 0) continue;
    v.set(s[i], s[i + 1], s[i + 2]).project(camera);
    if (v.z > 1 || v.z < -1) continue;
    const x = (v.x * 0.5 + 0.5) * w;
    const y = (-v.y * 0.5 + 0.5) * h;
    if (x < minX) {
      minX = x;
      left = { x, y };
    }
    if (x > maxX) {
      maxX = x;
      right = { x, y };
    }
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  if (!left || !right) return null;
  const spaceRight = w - maxX;
  const spaceLeft = minX;
  const side: 'left' | 'right' = spaceRight >= spaceLeft ? 'right' : 'left';
  const anchor = side === 'right' ? right : left;
  const gap = Math.min(56, Math.max(24, w * 0.04));
  const bx = side === 'right' ? Math.min(maxX + gap, w - 12) : Math.max(minX - gap, 12);
  const by = THREE.MathUtils.clamp(anchor.y - 18, 12, h - 40);
  return { visible: true, anchor, box: { x: bx, y: by }, side };
}

function makeHandle(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'section-handle';
  // a thin peach ring with a soft fill: quiet until the pointer finds it
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 12, 48), new THREE.MeshBasicNodeMaterial({ color: 0xe3a679 }));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.93, 40), new THREE.MeshBasicNodeMaterial({ color: 0xe3a679, transparent: true, opacity: 0.14, side: THREE.DoubleSide }));
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 10), new THREE.MeshBasicNodeMaterial({ color: 0xe3a679 }));
  stem.rotation.x = Math.PI / 2;
  stem.position.z = 0.8;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 16), new THREE.MeshBasicNodeMaterial({ color: 0xe3a679 }));
  tip.rotation.x = Math.PI / 2;
  tip.position.z = 1.8;
  g.add(ring, disc, stem, tip);
  g.renderOrder = 10;
  for (const c of g.children) {
    const m = (c as THREE.Mesh).material as THREE.Material;
    m.depthTest = false;
    m.transparent = true;
  }
  return g;
}

let detailRequested = false;
/**
 * The tileable tissue-detail map (KTX2): loaded once, in parallel with the
 * meshes. Until it arrives (or if it fails) a flat grey stands in, so tissue
 * is simply smoother.
 */
async function loadDetailTexture(renderer: THREE.WebGPURenderer) {
  if (detailRequested) return;
  detailRequested = true;
  const loader = new KTX2Loader().setTranscoderPath(config.assets.basisTranscoder);
  try {
    loader.detectSupport(renderer); // the engine has already awaited renderer.init()
    const [tex, na, nb] = await Promise.all([
      loader.loadAsync(config.assets.tissueTexture),
      loader.loadAsync(config.assets.tissueNormals[0]),
      loader.loadAsync(config.assets.tissueNormals[1])
    ]);
    setDetailTexture(tex);
    setNormalTextures(na, nb);
  } catch {
    detailRequested = false;
  } finally {
    loader.dispose();
  }
}
