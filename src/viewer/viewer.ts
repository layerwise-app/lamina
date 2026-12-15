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
import { setDetailTexture, U, type ObjectState } from './materials';
import { OrganModel, type LoadProgress, type Pickable } from './organ';

export interface CameraState {
  target: [number, number, number];
  position: [number, number, number];
}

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
}

export interface ViewerOptions {
  forceWebGL?: boolean;
  reducedMotion?: boolean;
  idleRotate?: boolean;
  interactive?: boolean;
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
  plane: { id: string; normal: THREE.Vector3; point: THREE.Vector3; offset: number } | null = null;
  private cb: ViewerCallbacks;
  private dissolves = new Map<string, { from: number; to: number; t: number; dur: number }>();
  private cameraTween: { from: CameraState; to: CameraState; t: number; dur: number } | null = null;
  private raycaster = new THREE.Raycaster();
  private pointer = { x: 0, y: 0, down: false, moved: 0, startX: 0, startY: 0 };
  private handle: THREE.Group;
  private planeOutline: THREE.Line;
  private draggingHandle = false;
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
    this.planeOutline = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicNodeMaterial({ color: 0xe9c46a, transparent: true, opacity: 0.35 }));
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
        this.applyStates();
        if (first) {
          first = false;
          this.frameOrgan(false);
          if (this.pendingPlane) this.setPlane(this.pendingPlane.planeId, this.pendingPlane.opts);
        }
        for (const l of this.layerListeners) l(layer);
        this.cb.layerLoaded?.(layer);
      },
      signal
    );
    this.model.updateBounds();
    this.applyStates();
    // refit once everything is in, unless the camera was set by a link or moved by the student
    if (!this.cameraTouched) {
      if (this.plane && this.planeFaced) this.setPlane(this.plane.id, { offset: this.plane.offset });
      else this.frameOrgan(true);
    }
    this.cb.ready?.();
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
      if (this.hidden.has(id)) state = 'off';
      if (state === 'on' && this.ghosted.has(id)) state = 'ghost';
      if (this.isolate && this.selected && state !== 'off') state = id === this.selected ? 'on' : 'ghost';
      const lw = mesh.userData.lw as ObjectState;
      const tissue = mesh.userData.tissue as string;
      if (state === 'off') {
        const anim = this.dissolves.get(id);
        if (mesh.visible && !anim && !this.engine.reducedMotion && lw.dissolve < 1 && frac === 0) {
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
        mesh.material = this.model.materialFor(tissue, state === 'ghost' ? 'ghost' : 'solid', mesh);
        mesh.userData.state = state;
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

  setGlow(ids: string[], amount = 1) {
    for (const m of this.model.meshes.values()) (m.userData.lw as ObjectState).glow = 0;
    for (const id of ids) if (this.model.meshes.has(id)) this.lw(id).glow = amount;
  }

  lw(id: string): ObjectState {
    return this.model.meshes.get(id)!.userData.lw as ObjectState;
  }

  /* ------------------------------------------------------------------ */
  /* Camera                                                             */
  /* ------------------------------------------------------------------ */

  cameraState(): CameraState {
    const { camera, controls } = this.engine;
    return { target: controls.target.toArray() as CameraState['target'], position: camera.position.toArray() as CameraState['position'] };
  }

  /** set when a link or the student has placed the camera */
  cameraTouched = false;

  setCamera(to: CameraState, animate = true) {
    if (!animate || this.engine.reducedMotion) {
      this.engine.controls.target.fromArray(to.target);
      this.engine.camera.position.fromArray(to.position);
      this.cameraTween = null;
      return;
    }
    this.cameraTween = { from: this.cameraState(), to, t: 0, dur: 0.85 };
  }

  /** Frame structures (or the whole organ), keeping the current viewing direction unless one is given. */
  flyTo(ids: string[] | null, direction?: THREE.Vector3, distanceScale = 1.25, animate = true) {
    const sphere = ids ? this.model.sphereOf(ids) : this.model.bounds.clone();
    if (!sphere) return;
    const { camera, controls } = this.engine;
    const dir = direction ? direction.clone().normalize() : camera.position.clone().sub(controls.target).normalize();
    if (!Number.isFinite(dir.x) || dir.lengthSq() < 0.5) dir.set(0, 0, 1);
    const pos = sphere.center.clone().add(dir.multiplyScalar(this.fitDistance(sphere.radius) * distanceScale));
    this.setCamera({ target: sphere.center.toArray() as CameraState['target'], position: pos.toArray() as CameraState['position'] }, animate);
  }

  /** Camera distance at which a sphere of this radius fills the visible viewport. */
  private fitDistance(radius: number) {
    const camera = this.engine.camera;
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(fov / 2) * this.engine.fitAspect());
    return Math.max(radius, 0.004) / Math.sin(Math.min(fov, hfov) / 2);
  }

  frameOrgan(animate = true) {
    const view = config.views[this.organ][0];
    this.flyTo(null, new THREE.Vector3(...view.direction), view.distance / 2, animate);
  }

  setView(viewId: string) {
    const view = config.views[this.organ].find((v) => v.id === viewId);
    if (!view) return;
    this.flyTo(view.frame ?? null, new THREE.Vector3(...view.direction), view.distance / 2);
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
      this.handle.visible = false;
      this.planeOutline.visible = false;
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
    const point = new THREE.Vector3(...(meta.point as [number, number, number]));
    this.plane = { id: planeId, normal, point, offset: opts.offset ?? 0 };
    this.planeFaced = opts.face !== false;
    U.sectionOn.value = 1;
    this.updatePlane();
    if (opts.face !== false) {
      const target = point.clone();
      const dist = this.fitDistance(this.model.bounds.radius) * 0.95;
      const up = Math.abs(normal.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      const dir = normal.clone().add(up.multiplyScalar(0.12)).normalize();
      this.setCamera({ target: target.toArray() as CameraState['target'], position: target.clone().add(dir.multiplyScalar(dist)).toArray() as CameraState['position'] });
    }
  }

  setPlaneOffset(offset: number) {
    if (!this.plane) return;
    const r = this.model.bounds.radius;
    this.plane.offset = THREE.MathUtils.clamp(offset, -r, r);
    this.updatePlane();
    this.cb.plane?.(this.plane.offset);
  }

  private updatePlane() {
    if (!this.plane) return;
    const { normal, point, offset } = this.plane;
    const p = point.clone().addScaledVector(normal, offset);
    U.section.value.set(normal.x, normal.y, normal.z, -normal.dot(p));
    // handle sits on the plane at the organ's centre projected onto it
    const c = this.model.bounds.center.clone();
    const onPlane = c.sub(normal.clone().multiplyScalar(normal.dot(c) - normal.dot(p)));
    // the handle sits at the rim of the plane, clear of the anatomy
    const rimDir = new THREE.Vector3(0, 1, 0).projectOnPlane(normal);
    if (rimDir.lengthSq() < 1e-4) rimDir.set(0, 0, 1).projectOnPlane(normal);
    rimDir.normalize();
    this.handle.position.copy(onPlane).addScaledVector(rimDir, this.model.bounds.radius * 1.02);
    this.handle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    const s = this.model.bounds.radius;
    this.handle.scale.setScalar(s * 0.09);
    this.handle.visible = this.opts.interactive !== false;
    // outline
    const u = new THREE.Vector3().crossVectors(normal, Math.abs(normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
    const w = new THREE.Vector3().crossVectors(normal, u).normalize();
    const R = s * 1.02;
    const pts = [
      onPlane.clone().addScaledVector(u, R).addScaledVector(w, R),
      onPlane.clone().addScaledVector(u, -R).addScaledVector(w, R),
      onPlane.clone().addScaledVector(u, -R).addScaledVector(w, -R),
      onPlane.clone().addScaledVector(u, R).addScaledVector(w, -R),
      onPlane.clone().addScaledVector(u, R).addScaledVector(w, R)
    ];
    this.planeOutline.geometry.setFromPoints(pts);
    this.planeOutline.visible = this.opts.interactive !== false;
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
        if (this.plane && U.sectionOn.value > 0.5) {
          const s = U.section.value;
          if (s.x * h.point.x + s.y * h.point.y + s.z * h.point.z + s.w > 0) continue;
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
      if (len2 > 1) {
        const along = (dx * sx + dy * sy) / len2;
        this.setPlaneOffset(this.plane.offset + along * this.model.bounds.radius * 0.3);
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
    const pl = this.plane;
    this.model.syncCaps(pl ? { normal: pl.normal, point: pl.point.clone().addScaledVector(pl.normal, pl.offset) } : null);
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
      controls.target.fromArray(tw.from.target).lerp(new THREE.Vector3(...tw.to.target), k);
      camera.position.fromArray(tw.from.position).lerp(new THREE.Vector3(...tw.to.position), k);
      if (tw.t >= 1) this.cameraTween = null;
    }
    this.updateLabel();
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
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 12, 48), new THREE.MeshBasicNodeMaterial({ color: 0xe9c46a }));
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.9, 40), new THREE.MeshBasicNodeMaterial({ color: 0xe9c46a, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 10), new THREE.MeshBasicNodeMaterial({ color: 0xe9c46a }));
  stem.rotation.x = Math.PI / 2;
  stem.position.z = 0.8;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 16), new THREE.MeshBasicNodeMaterial({ color: 0xe9c46a }));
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
    const tex = await loader.loadAsync(config.assets.tissueTexture);
    setDetailTexture(tex);
  } catch {
    detailRequested = false;
  } finally {
    loader.dispose();
  }
}
