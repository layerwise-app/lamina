/**
 * Loads an organ's layer files (outer layers first, with byte-level progress),
 * assigns tissue materials, and keeps lookups and picking structures.
 */
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MeshBVH } from 'three-mesh-bvh';
import { config, type OrganKey } from '~/config/lamina.config';
import type { Structure } from '~/data/types';
import { bakeMorphTargets, capPlaneMaterial, capStencilMaterial, capsTissue, conductionHaloMaterial, defaultObjectState, stencilClearMaterial, tissueMaterial, type CapPlane, type ObjectState } from './materials';

/** A cut as a plane: the side its normal points to is removed. */
export interface CutPlane {
  normal: THREE.Vector3;
  point: THREE.Vector3;
}

export interface LayerManifest {
  id: string;
  file: string;
  bytes: number;
  triangles: number;
  meshes: string[];
}

export interface OrganManifest {
  organ: OrganKey;
  layers: LayerManifest[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  meta: any;
}

export interface Pickable {
  id: string;
  mesh: THREE.Mesh;
  bvh: MeshBVH;
  /** Vertices of fragments excluded by the current cut. */
  culled?: Uint8Array;
  /** world-space positions of a few hundred surface points (for label anchors) */
  samples: Float32Array;
  center: THREE.Vector3;
  radius: number;
}

export interface LoadProgress {
  loaded: number;
  total: number;
  layer?: string;
}

const REGION: Record<string, number> = { ra: 0, la: 1, septum: 2, lv: 3, rv: 4, conduction: 5 };

function heartRegion(id: string): number {
  if (id.startsWith('heart.conduction.') || id === 'heart.septomarginal-trabecula') return REGION.conduction;
  if (id === 'heart.ra.wall') return REGION.ra;
  if (id === 'heart.la.wall') return REGION.la;
  if (id === 'heart.septum.muscular') return REGION.septum;
  if (id === 'heart.lv.myocardium' || id.startsWith('heart.lv.papillary')) return REGION.lv;
  if (id === 'heart.rv.myocardium' || id.startsWith('heart.rv.papillary')) return REGION.rv;
  return -1;
}

export class OrganModel {
  readonly root = new THREE.Group();
  readonly meshes = new Map<string, THREE.Mesh>();
  readonly pickables = new Map<string, Pickable>();
  readonly layerOf = new Map<string, string>();
  readonly loadedLayers = new Set<string>();
  readonly bounds = new THREE.Sphere();
  manifest!: OrganManifest;

  constructor(
    readonly organ: OrganKey,
    readonly structures: Map<string, Structure>
  ) {
    this.root.name = organ;
  }

  async load(onProgress: (p: LoadProgress) => void, onLayer: (layer: string) => void, signal?: AbortSignal, only?: string[]) {
    const base = config.assets.models;
    const res = await fetch(`${base}/${this.organ}/manifest.json`, { signal });
    if (!res.ok) throw new Error(`Could not load the ${this.organ} model manifest (${res.status}).`);
    this.manifest = (await res.json()) as OrganManifest;
    const order = config.layers[this.organ].map((l) => l.id);
    const layers = [...this.manifest.layers].filter((l) => !only || only.includes(l.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    const total = layers.reduce((s, l) => s + l.bytes, 0);
    let loaded = 0;
    onProgress({ loaded, total });
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    for (const layer of layers) {
      const buf = await fetchWithProgress(`${base}/${layer.file}`, (n) => onProgress({ loaded: loaded + n, total, layer: layer.id }), signal);
      loaded += layer.bytes;
      const gltf = await loader.parseAsync(buf, '');
      this.addLayer(layer.id, gltf.scene);
      onProgress({ loaded, total, layer: layer.id });
      onLayer(layer.id);
      // let a frame render between layers
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  private addLayer(layer: string, scene: THREE.Object3D) {
    scene.updateMatrixWorld(true);
    const found: THREE.Mesh[] = [];
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) found.push(o as THREE.Mesh);
    });
    for (const mesh of found) {
      // GLTFLoader strips dots from object names; the original glTF node name is kept in userData
      const id: string = mesh.userData.name ?? mesh.parent?.userData?.name ?? mesh.name ?? '';
      const s = this.structures.get(id);
      if (!s) continue;
      // keep the node transform (quantisation) when re-parenting
      const world = mesh.matrixWorld.clone();
      mesh.removeFromParent();
      world.decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.name = id;
      const state: ObjectState = defaultObjectState();
      if (this.organ === 'heart') {
        state.region = heartRegion(id);
        state.beats = mesh.geometry.getAttribute('_dcav') ? 1 : 0;
      }
      mesh.userData.lw = state;
      mesh.userData.id = id;
      mesh.userData.tissue = s.tissue;
      mesh.userData.layer = layer;
      // leaflets and chordae: the open shape becomes plain attributes, blended in the shader
      bakeMorphTargets(mesh.geometry);
      mesh.material = this.materialFor(s.tissue, 'solid', mesh);
      this.addCap(mesh, layer, s.tissue);
      if (s.tissue === 'conduction') this.addHalo(mesh, id);
      // rest pose is diastole: atrioventricular leaflets and their chordae open (the heart driver takes over when beating)
      if (this.organ === 'heart' && mesh.morphTargetInfluences?.length && /^heart\.(mitral|tricuspid|chordae)\./.test(id)) mesh.morphTargetInfluences[0] = 1;
      mesh.frustumCulled = true;
      mesh.renderOrder = s.tissue === 'csf' || s.tissue === 'arachnoid' || s.tissue === 'pia' ? 2 : 0;
      this.root.add(mesh);
      mesh.updateMatrixWorld(true);
      this.meshes.set(id, mesh);
      this.layerOf.set(id, layer);
      this.pickables.set(id, buildPickable(id, mesh));
    }
    this.loadedLayers.add(layer);
    this.updateBounds();
  }

  /** Glow shells of the conduction structures (shown while the Electrical system view lights them). */
  readonly halos: THREE.Mesh[] = [];

  private addHalo(mesh: THREE.Mesh, id: string) {
    // nodes get a wide glow, the bundles a clear one, the fine Purkinje strands a thin one
    const width = /(sa|av)-node$/.test(id) ? 0.0016 : id.endsWith('purkinje') ? 0.0006 : 0.0011;
    const beating = !!mesh.geometry.getAttribute('_dcav');
    const halo = new THREE.Mesh(mesh.geometry, conductionHaloMaterial(beating, width));
    halo.name = `halo:${id}`;
    // shares its structure's state, so it follows the same cut
    halo.userData.lw = mesh.userData.lw;
    halo.raycast = () => {};
    halo.renderOrder = 6;
    halo.visible = false;
    mesh.add(halo);
    this.halos.push(halo);
  }

  materialFor(tissue: string, variant: 'solid' | 'ghost', mesh: THREE.Mesh) {
    const morph = !!mesh.geometry.getAttribute('_open');
    const beating = this.organ === 'heart' && !!mesh.geometry.getAttribute('_dcav');
    const electrical = this.organ === 'heart' && !!mesh.geometry.getAttribute('_elec');
    const perfusion = this.organ === 'heart' && !!mesh.geometry.getAttribute('_path') && String(mesh.userData.id ?? mesh.name).startsWith('heart.coronary.');
    const cortex = this.organ === 'brain' && !!mesh.geometry.getAttribute('_ctx');
    const fatEdge = tissue === 'fat' && !!mesh.geometry.getAttribute('_fath');
    return tissueMaterial(tissue, variant, { beating, electrical, perfusion, cortex, morph, fatEdge });
  }

  /* ---------------------------------------------------------------- */
  /* Section caps                                                      */
  /* ---------------------------------------------------------------- */

  /**
   * One cap group per (layer, tissue) and cut: an invisible stencil pass over
   * each structure, then a plane in the tissue's colour drawn where the
   * stencil says the cut lies inside it. Groups draw outer layer first, so
   * nested structures (white matter in cortex, nuclei in white matter) cap
   * cleanly. The second cut (a slab's back face or a trim) has its own set,
   * drawn after the first behind a full-screen stencil clear.
   */
  private capGroups = new Map<string, { which: CapPlane; plane: THREE.Mesh; clones: THREE.Mesh[] }>();
  private stencilClear: THREE.Mesh | null = null;

  private addCap(mesh: THREE.Mesh, layer: string, tissue: string) {
    if (!capsTissue(tissue)) return;
    const layerIdx = Math.max(0, config.layers[this.organ].findIndex((l) => l.id === layer));
    if (!this.stencilClear) {
      this.stencilClear = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), stencilClearMaterial());
      this.stencilClear.name = 'cap:stencil-clear';
      this.stencilClear.renderOrder = 2999;
      this.stencilClear.frustumCulled = false;
      this.stencilClear.visible = false;
      this.stencilClear.raycast = () => {};
      this.root.add(this.stencilClear);
    }
    for (const which of ['a', 'b'] as const) {
      const key = `${which}|${layer}|${tissue}`;
      let group = this.capGroups.get(key);
      if (!group) {
        const inLayer = [...this.capGroups.keys()].filter((k) => k.startsWith(`${which}|${layer}|`)).length;
        const base = (which === 'a' ? 1000 : 3000) + layerIdx * 40 + Math.min(inLayer, 19) * 2;
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), capPlaneMaterial(tissue, which));
        plane.name = `cap:${key}`;
        plane.renderOrder = base + 1;
        plane.visible = false;
        plane.frustumCulled = false;
        plane.userData.base = base;
        plane.raycast = () => {};
        this.root.add(plane);
        group = { which, plane, clones: [] };
        this.capGroups.set(key, group);
      }
      const clone = new THREE.Mesh(mesh.geometry, capStencilMaterial(!!mesh.geometry.getAttribute('_dcav') && this.organ === 'heart', !!mesh.geometry.getAttribute('_open'), which));
      clone.name = `stencil-${which}:${mesh.name}`;
      clone.renderOrder = group.plane.userData.base as number;
      clone.userData.lw = mesh.userData.lw;
      // share the open/closed weight, so the stencil follows the leaflets as they open and close
      if (mesh.morphTargetInfluences) clone.morphTargetInfluences = mesh.morphTargetInfluences;
      clone.raycast = () => {};
      clone.visible = false;
      mesh.add(clone);
      group.clones.push(clone);
    }
  }

  /**
   * Place the cap planes on the cuts (or hide them) and show stencil passes
   * only for structures drawn solid (not ghosted, hidden or dissolving).
   */
  syncCaps(a: CutPlane | null, b: CutPlane | null = null) {
    let anyB = false;
    for (const g of this.capGroups.values()) {
      const plane = g.which === 'a' ? a : b;
      const planeD = plane ? plane.normal.dot(plane.point) : 0;
      let any = false;
      for (const c of g.clones) {
        const parent = c.parent as THREE.Mesh | null;
        const lw = c.userData.lw as ObjectState;
        // only a structure the plane passes through can put a cap on it (one wholly behind the
        // plane crosses a ray behind the cap twice): skipping the rest saves most of the passes;
        // structures exempt from the cut get none
        const crosses = !!plane && !!parent && lw.clip > 0 && this.crossesPlane(parent, plane.normal, planeD);
        const on = crosses && parent!.visible && parent!.userData.state !== 'ghost' && lw.dissolve < 0.5;
        c.visible = on;
        any ||= on;
      }
      g.plane.visible = !!plane && any;
      if (g.which === 'b') anyB ||= g.plane.visible;
      if (plane && any) {
        const r = this.bounds.radius * 3;
        const c = this.bounds.center.clone();
        const centre = c.sub(plane.normal.clone().multiplyScalar(plane.normal.dot(c) - plane.normal.dot(plane.point)));
        g.plane.position.copy(centre);
        g.plane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), plane.normal);
        g.plane.scale.set(r, r, 1);
        g.plane.updateMatrixWorld();
      }
    }
    if (this.stencilClear) this.stencilClear.visible = anyB;
  }

  private worldSpheres = new WeakMap<THREE.Object3D, THREE.Sphere>();

  /** Whether a mesh's bounding sphere (with a margin for the beat) reaches the plane. */
  private crossesPlane(mesh: THREE.Mesh, n: THREE.Vector3, d: number) {
    let sp = this.worldSpheres.get(mesh);
    if (!sp) {
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      sp = mesh.geometry.boundingSphere!.clone().applyMatrix4(mesh.matrixWorld);
      sp.radius = sp.radius * 1.12 + 0.002;
      this.worldSpheres.set(mesh, sp);
    }
    return Math.abs(n.dot(sp.center) - d) <= sp.radius;
  }

  /** a subsample of the organ's surface points (world space), for framing */
  private samples: THREE.Vector3[] = [];
  private sampleIds: string[] = [];

  /**
   * Bounding sphere of the organ itself: every mesh except the outer wrappings
   * (pericardium, meninges) and the cranial nerves with the eyes in front.
   */
  updateBounds() {
    const skip = new Set(['pericardium', 'dura', 'arachnoid', 'nerves']);
    const pts: THREE.Vector3[] = [];
    const ids: string[] = [];
    const v = new THREE.Vector3();
    for (const [id, mesh] of this.meshes) {
      if (skip.has(this.layerOf.get(id) ?? '')) continue;
      const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const step = Math.max(1, Math.floor(pos.count / 1500));
      for (let i = 0; i < pos.count; i += step) {
        pts.push(v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).clone());
        ids.push(id);
      }
    }
    if (!pts.length) {
      for (const p of this.pickables.values()) pts.push(p.center.clone());
      if (!pts.length) return;
    }
    const box = new THREE.Box3().setFromPoints(pts);
    const c = box.getCenter(new THREE.Vector3());
    let r = 0;
    for (const p of pts) r = Math.max(r, p.distanceToSquared(c));
    this.bounds.set(c, Math.sqrt(r));
    this.samples = pts;
    this.sampleIds = ids;
  }

  /**
   * Extent of the organ projected onto a plane through ``o`` spanned by unit
   * vectors ``u`` and ``w``, counting only samples that ``keep`` accepts
   * (visible structures on the kept side of a cut).
   */
  extentOnPlane(o: THREE.Vector3, u: THREE.Vector3, w: THREE.Vector3, keep?: (p: THREE.Vector3, id: string) => boolean, toward?: THREE.Vector3) {
    let minU = Infinity;
    let maxU = -Infinity;
    let minW = Infinity;
    let maxW = -Infinity;
    /** how far the kept points reach towards the camera (along ``toward``) */
    let maxD = 0;
    const d = new THREE.Vector3();
    for (let i = 0; i < this.samples.length; i++) {
      const p = this.samples[i];
      if (keep && !keep(p, this.sampleIds[i])) continue;
      d.subVectors(p, o);
      const a = d.dot(u);
      const b = d.dot(w);
      if (a < minU) minU = a;
      if (a > maxU) maxU = a;
      if (b < minW) minW = b;
      if (b > maxW) maxW = b;
      if (toward) maxD = Math.max(maxD, d.dot(toward));
    }
    if (!Number.isFinite(minU)) {
      const r = this.bounds.radius;
      return { minU: -r, maxU: r, minW: -r, maxW: r, maxD: r };
    }
    return { minU, maxU, minW, maxW, maxD };
  }

  /** Original triangle order of the meshes whose cut-off fragments are hidden. */
  private fragOrder = new Map<string, Uint16Array | Uint32Array>();
  /** Per mesh, one vertex index per position: seams split vertices that are one point of the surface. */
  private weldMap = new Map<string, Int32Array>();

  private welded(id: string, world: Float32Array) {
    let w = this.weldMap.get(id);
    if (w) return w;
    const n = world.length / 3;
    w = new Int32Array(n);
    const seen = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const key = `${world[i * 3].toFixed(6)},${world[i * 3 + 1].toFixed(6)},${world[i * 3 + 2].toFixed(6)}`;
      const j = seen.get(key);
      if (j === undefined) {
        seen.set(key, i);
        w[i] = i;
      } else w[i] = j;
    }
    this.weldMap.set(id, w);
    return w;
  }

  /**
   * Find connected components on the kept side of a section. Measure their
   * footprint in the section plane so a vessel pointing into the screen
   * counts as a dot, even when it extends quite far behind the cut.
   * Keep the back of each component intact for stencil parity in slab views.
   */
  cullFragments(plane: THREE.Vector4 | null, slab: THREE.Vector4 | null, threshold: (id: string) => number) {
    const normal = plane && new THREE.Vector3(plane.x, plane.y, plane.z);
    const point = new THREE.Vector3();
    for (const [id, pick] of this.pickables) {
      const { mesh, bvh } = pick;
      const geo = mesh.geometry;
      const index = geo.index;
      if (!index) continue;
      const arr = index.array as Uint16Array | Uint32Array;
      const order = this.fragOrder.get(id) ?? arr;
      const minSize = threshold(id);
      if (!plane || !normal || !minSize || !(mesh.userData.lw as ObjectState).clip) {
        if (pick.culled) {
          arr.set(order);
          index.needsUpdate = true;
          geo.setDrawRange(0, Infinity);
          pick.culled = undefined;
        }
        continue;
      }
      const world = bvh.geometry.getAttribute('position').array as Float32Array;
      const n = world.length / 3;
      const kept = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        point.fromArray(world, 3 * i);
        const depth = point.dot(normal);
        if (depth + plane.w <= 0) kept[i] = slab && depth < slab.w ? 2 : 1;
      }
      const clipped = kept.includes(0) || kept.includes(2);
      if (!clipped && !pick.culled) continue;
      const parent = this.welded(id, world).slice();
      const find = (v: number) => {
        while (parent[v] !== v) {
          parent[v] = parent[parent[v]];
          v = parent[v];
        }
        return v;
      };
      for (let t = 0; t < order.length; t += 3) {
        let root = -1;
        for (let k = 0; k < 3; k++) {
          const v = order[t + k];
          if (!kept[v]) continue;
          if (root < 0) root = find(v);
          else parent[find(v)] = root;
        }
      }

      // Some branches already have disconnected tips in the source mesh.
      // Include those islands when their parent vessel is cut, but never
      // suppress an entire uncut structure just because it is small.
      const bounds = new Map<number, THREE.Box3>();
      for (let i = 0; i < n; i++) {
        if (!clipped || kept[i] !== 1) continue;
        const root = find(i);
        let box = bounds.get(root);
        if (!box) bounds.set(root, (box = new THREE.Box3()));
        box.expandByPoint(point.fromArray(world, i * 3).projectOnPlane(normal));
      }
      const small = new Set<number>();
      for (const [root, box] of bounds) {
        if (box.getSize(point).length() < minSize) small.add(root);
      }
      if (!small.size && !pick.culled) continue;
      if (!this.fragOrder.has(id)) this.fragOrder.set(id, arr.slice());
      // The surface and stencil share an index. Picking has a separate BVH
      // with reordered faces, but the same vertex IDs.
      const culled = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        if (kept[i] && small.has(find(i))) culled[i] = 1;
      }
      pick.culled = small.size ? culled : undefined;
      let count = 0;
      for (let t = 0; t < order.length; t += 3) {
        const a = order[t], b = order[t + 1], c = order[t + 2];
        if (culled[a] || culled[b] || culled[c]) continue;
        arr[count++] = a;
        arr[count++] = b;
        arr[count++] = c;
      }
      index.needsUpdate = true;
      geo.setDrawRange(0, count === order.length ? Infinity : count);
    }
  }

  /** Bounding sphere of a set of structures. */
  sphereOf(ids: string[]): THREE.Sphere | null {
    const box = new THREE.Box3();
    let any = false;
    for (const id of ids) {
      const p = this.pickables.get(id);
      if (!p) continue;
      box.expandByPoint(p.center.clone().addScalar(p.radius * 0.8));
      box.expandByPoint(p.center.clone().subScalar(p.radius * 0.8));
      any = true;
    }
    if (!any) return null;
    return box.getBoundingSphere(new THREE.Sphere());
  }

  dispose() {
    for (const m of this.meshes.values()) m.geometry.dispose();
    this.root.removeFromParent();
  }
}

/** Fetch a file and report bytes as they arrive. */
async function fetchWithProgress(url: string, onBytes: (n: number) => void, signal?: AbortSignal): Promise<ArrayBuffer> {
  const res = await fetch(url, { signal });
  if (!res.ok || !res.body) throw new Error(`Could not load ${url} (${res.status}).`);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    n += value.byteLength;
    onBytes(n);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.byteLength;
  }
  return out.buffer;
}

/** World-space float copy of a mesh's geometry with a BVH for fast raycasts. */
function buildPickable(id: string, mesh: THREE.Mesh): Pickable {
  const src = mesh.geometry;
  const pos = src.getAttribute('position');
  const world = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    world[i * 3] = v.x;
    world[i * 3 + 1] = v.y;
    world[i * 3 + 2] = v.z;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(world, 3));
  if (src.index) geo.setIndex(new THREE.BufferAttribute(new Uint32Array(src.index.array as ArrayLike<number>), 1));
  const bvh = new MeshBVH(geo as unknown as ConstructorParameters<typeof MeshBVH>[0]);
  geo.computeBoundingSphere();
  const sphere = geo.boundingSphere!;
  const count = Math.min(pos.count, 360);
  const samples = new Float32Array(count * 3);
  const stride = pos.count / count;
  for (let i = 0; i < count; i++) {
    const k = Math.floor(i * stride) * 3;
    samples[i * 3] = world[k];
    samples[i * 3 + 1] = world[k + 1];
    samples[i * 3 + 2] = world[k + 2];
  }
  return { id, mesh, bvh, samples, center: sphere.center.clone(), radius: sphere.radius };
}
