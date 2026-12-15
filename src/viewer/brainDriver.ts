/**
 * Brain modes on the real model: CSF circulation (with an aqueduct block
 * that enlarges the ventricles upstream of it) and the schematic visual and
 * corticospinal pathways with clickable lesion sites and travelling signals.
 */
import * as THREE from 'three/webgpu';
import { config } from '~/config/lamina.config';
import { motorLesions, visualLesions, type MotorLesion, type VisualLesion } from '~/data/brain/lesions';
import { RouteParticles, type RouteSegment } from './routeParticles';
import type { Viewer } from './viewer';

type V3 = [number, number, number];
type Lesion = VisualLesion | MotorLesion;

/* -------------------------------------------------------------------------- */
/* CSF                                                                        */
/* -------------------------------------------------------------------------- */

const UPSTREAM = [/^brain\.[lr]\.lateral-ventricle/, /^brain\.[lr]\.choroid-plexus/, /^brain\.third-ventricle$/];

export class CsfFlow {
  private particles: RouteParticles | null = null;
  private inflation = 0;
  private target = 0;
  private groups: { meshes: { mesh: THREE.Mesh; pos: THREE.Vector3; scale: THREE.Vector3 }[]; center: THREE.Vector3 }[] = [];
  private off: () => void;
  private active = false;

  constructor(private viewer: Viewer) {
    this.off = viewer.engine.onFrame((dt) => this.frame(dt));
  }

  private build() {
    const meta = this.viewer.model.manifest?.meta;
    if (!meta?.csf) return;
    const c = meta.csf as Record<string, V3[]>;
    const exits = ['magendie', 'luschka_l', 'luschka_r'];
    const routes: RouteSegment[][] = [];
    for (let j = 0; j < 6; j++) {
      const side = j < 3 ? 'l' : 'r';
      const exit = exits[j % 3];
      const sas = c[`sas_${j}`];
      const segs: RouteSegment[] = [
        { points: c[`lateral_${side}`], spread: 0.0035, speed: 0.004 },
        { points: c[`foramen_${side}`], spread: 0.0011, speed: 0.005 },
        { points: c.third, spread: 0.0016, speed: 0.004 },
        // gate 0: the aqueduct
        { points: c.aqueduct, spread: 0.0006, speed: 0.008, gate: 0 },
        { points: c.fourth, spread: 0.0025, speed: 0.005 },
        { points: c[exit], spread: 0.001, speed: 0.005 }
      ];
      if (exit !== 'magendie') segs.push({ points: [c[exit][c[exit].length - 1], sas[0]], spread: 0, speed: 0.05, hidden: true });
      segs.push({ points: sas, spread: 0.0018, speed: 0.012 });
      // absorbed into the venous blood at the arachnoid granulations, then made again by the choroid plexus
      segs.push({ points: [sas[sas.length - 1], c[`lateral_${side}`][0]], spread: 0, speed: 0.08, hidden: true });
      routes.push(segs);
    }
    const counts = config.simulation.particles[this.viewer.backend];
    this.particles = new RouteParticles(this.viewer.engine.renderer, routes, counts.csf, { color: config.tissue.csf, size: 0.00045, opacity: 0.85 });
    this.viewer.engine.scene.add(this.particles.mesh);

    // ventricles upstream of the aqueduct, grouped per side so the horns stay joined
    const groupOf = (id: string) => (id.startsWith('brain.l.') ? 0 : id.startsWith('brain.r.') ? 1 : 2);
    const groups: { meshes: THREE.Mesh[] }[] = [{ meshes: [] }, { meshes: [] }, { meshes: [] }];
    for (const [id, mesh] of this.viewer.model.meshes) if (UPSTREAM.some((re) => re.test(id))) groups[groupOf(id)].meshes.push(mesh);
    this.groups = groups
      .filter((g) => g.meshes.length)
      .map((g) => {
        const box = new THREE.Box3();
        for (const m of g.meshes) box.expandByObject(m);
        return { meshes: g.meshes.map((mesh) => ({ mesh, pos: mesh.position.clone(), scale: mesh.scale.clone() })), center: box.getCenter(new THREE.Vector3()) };
      });
  }

  setActive(on: boolean) {
    this.active = on;
    if (on && !this.particles) this.build();
    if (this.particles) this.particles.mesh.visible = on;
    if (!on) this.setBlocked(false, true);
  }

  setBlocked(blocked: boolean, instant = false) {
    this.target = blocked ? 1 : 0;
    this.particles?.setGate(0, blocked ? 0 : 1);
    if (instant || this.viewer.engine.reducedMotion) {
      this.inflation = this.target;
      this.applyInflation();
    }
  }

  private applyInflation() {
    // up to ~1.3× linear (about 2.2× volume): the ventricles balloon upstream of the block
    const k = 1 + 0.3 * this.inflation;
    for (const g of this.groups)
      for (const m of g.meshes) {
        m.mesh.scale.copy(m.scale).multiplyScalar(k);
        m.mesh.position.copy(g.center).addScaledVector(m.pos.clone().sub(g.center), k);
        m.mesh.updateMatrixWorld();
      }
  }

  private frame(dt: number) {
    if (!this.active) return;
    this.particles?.update(dt);
    if (Math.abs(this.inflation - this.target) > 1e-3) {
      // the ventricles enlarge over several seconds (hours to days in a patient)
      const rate = this.target > this.inflation ? 0.18 : 0.5;
      this.inflation += Math.sign(this.target - this.inflation) * Math.min(Math.abs(this.target - this.inflation), rate * dt);
      this.applyInflation();
    }
  }

  get enlargement() {
    return this.inflation;
  }

  dispose() {
    this.off();
    this.setBlocked(false, true);
    this.particles?.dispose();
  }
}

/* -------------------------------------------------------------------------- */
/* Pathways                                                                   */
/* -------------------------------------------------------------------------- */

interface Fiber {
  points: THREE.Vector3[];
  cum: number[];
  length: number;
  /** labels used to decide whether a lesion interrupts this fibre */
  eye?: 'l' | 'r';
  hemi: 'l' | 'r';
  bundle?: 'meyer' | 'central' | 'dorsal';
  crosses?: boolean;
}

const v = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);

function polyline(points: THREE.Vector3[]): Pick<Fiber, 'points' | 'cum' | 'length'> {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + points[i].distanceTo(points[i - 1]));
  return { points, cum, length: cum[cum.length - 1] };
}

function pointAt(f: Fiber, s: number, out: THREE.Vector3) {
  let i = 1;
  while (i < f.cum.length - 1 && f.cum[i] < s) i++;
  const d = f.cum[i] - f.cum[i - 1];
  const t = d > 0 ? Math.min(1, Math.max(0, (s - f.cum[i - 1]) / d)) : 0;
  return out.copy(f.points[i - 1]).lerp(f.points[i], t);
}

/** Arc length along a fibre closest to a point. */
function nearestS(f: Fiber, p: THREE.Vector3) {
  let best = Infinity;
  let bestS = 0;
  const seg = new THREE.Line3();
  const q = new THREE.Vector3();
  for (let i = 1; i < f.points.length; i++) {
    seg.set(f.points[i - 1], f.points[i]);
    const t = seg.closestPointToPointParameter(p, true);
    seg.at(t, q);
    const d = q.distanceToSquared(p);
    if (d < best) {
      best = d;
      bestS = f.cum[i - 1] + t * (f.cum[i] - f.cum[i - 1]);
    }
  }
  return { s: bestS, d: Math.sqrt(best) };
}

export class PathwayView {
  readonly group = new THREE.Group();
  private fibers: Record<'visual' | 'motor', Fiber[]> = { visual: [], motor: [] };
  private tubes: Record<'visual' | 'motor', THREE.Group> = { visual: new THREE.Group(), motor: new THREE.Group() };
  private markers: Record<'visual' | 'motor', THREE.Group> = { visual: new THREE.Group(), motor: new THREE.Group() };
  private pulses: THREE.InstancedMesh;
  private markPoint = new Map<string, THREE.Vector3>();
  private pathway: 'visual' | 'motor' = 'visual';
  private lesion: Lesion | null = null;
  /** arc length where each fibre is cut (Infinity = intact) */
  private stops: number[] = [];
  private clock = 0;
  private off: () => void;
  private offPick: () => void;
  active = false;

  constructor(private viewer: Viewer) {
    const meta = viewer.model.manifest?.meta;
    this.build(meta);
    this.pulses = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicNodeMaterial({ color: new THREE.Color('#fff2b8'), transparent: true, opacity: 0.95, depthTest: false }), 64);
    this.pulses.frustumCulled = false;
    this.pulses.renderOrder = 6;
    this.group.add(this.tubes.visual, this.tubes.motor, this.markers.visual, this.markers.motor, this.pulses);
    this.group.visible = false;
    viewer.engine.scene.add(this.group);
    this.offPick = viewer.addPickableGroup(this.group, (o) => (o.userData.lesion ? `lesion:${o.userData.lesion}` : null));
    this.off = viewer.engine.onFrame((dt) => this.frame(dt));
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private build(meta: any) {
    if (!meta?.visual || !meta?.motor) return;
    const vis = meta.visual as Record<'l' | 'r', Record<string, V3 | V3[]>>;
    const chiasm = v(meta.chiasm as V3);
    const poly = (side: 'l' | 'r', key: string) => (vis[side][key] as V3[]).map(v);
    // visual fibres: each eye's temporal half stays on its side; the nasal half crosses at the chiasm
    for (const eye of ['l', 'r'] as const)
      for (const crosses of [false, true]) {
        const hemi = (crosses ? (eye === 'l' ? 'r' : 'l') : eye) as 'l' | 'r';
        for (const bundle of ['meyer', 'central', 'dorsal'] as const) {
          const pts = [v(vis[eye].eye as V3), ...poly(eye, 'nerve'), chiasm, ...poly(hemi, 'tract'), v(vis[hemi].lgn as V3), ...poly(hemi, bundle).slice(1)];
          this.fibers.visual.push({ ...polyline(pts), eye, hemi, bundle, crosses });
        }
      }
    for (const side of ['l', 'r'] as const) {
      const pts = (meta.motor[side].points as V3[]).map(v);
      this.fibers.motor.push({ ...polyline(pts), hemi: side });
    }

    // tubes (schematic)
    const tubeMat = (color: string) => new THREE.MeshStandardNodeMaterial({ color: new THREE.Color(color), roughness: 0.5, transparent: true, opacity: 0.8, depthWrite: false });
    const visualMat = tubeMat(config.tissue.nerve);
    const motorMat = tubeMat('#e9a46a');
    const addTube = (group: THREE.Group, pts: THREE.Vector3[], r: number, mat: THREE.Material) => {
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, pts.length * 2), r, 8, false), mat);
      mesh.renderOrder = 4;
      group.add(mesh);
    };
    for (const side of ['l', 'r'] as const) {
      addTube(this.tubes.visual, [v(vis[side].eye as V3), ...poly(side, 'nerve'), chiasm], 0.0011, visualMat);
      addTube(this.tubes.visual, [chiasm, ...poly(side, 'tract'), v(vis[side].lgn as V3)], 0.0011, visualMat);
      for (const b of ['meyer', 'central', 'dorsal']) addTube(this.tubes.visual, poly(side, b), 0.0007, visualMat);
      addTube(this.tubes.motor, (meta.motor[side].points as V3[]).map(v), 0.0012, motorMat);
    }

    // lesion sites
    const markerGeo = new THREE.SphereGeometry(1, 16, 12);
    const place = (lesion: Lesion, p: THREE.Vector3, group: THREE.Group) => {
      const m = new THREE.Mesh(markerGeo, new THREE.MeshBasicNodeMaterial({ color: new THREE.Color('#e9c46a'), transparent: true, opacity: 0.85, depthTest: false }));
      m.scale.setScalar(0.0021);
      m.position.copy(p);
      m.userData.lesion = lesion.id;
      m.renderOrder = 7;
      group.add(m);
      this.markPoint.set(lesion.id, p.clone());
    };
    const sideKey = (s?: string) => (s === 'left' ? 'l' : 'r') as 'l' | 'r';
    const used = new Map<string, number>();
    for (const l of visualLesions) {
      const r = l.region;
      let p: THREE.Vector3;
      if (r.mark === 'chiasm') p = chiasm.clone();
      else if (r.mark === 'nerve' || r.mark === 'tract' || r.mark === 'meyer' || r.mark === 'central' || r.mark === 'dorsal') {
        const pts = poly(sideKey(r.side), r.mark);
        p = pts[Math.floor(pts.length * (r.mark === 'nerve' ? 0.55 : r.mark === 'tract' ? 0.5 : 0.42))].clone();
      } else p = v(vis[sideKey(r.side)][r.mark] as V3);
      place(l, p, this.markers.visual);
    }
    for (const l of motorLesions) {
      const r = l.region;
      // the motor path is keyed by its side of origin
      const pathSide = l.aboveDecussation ? sideKey(l.side) : sideKey(r.side);
      const key = `${pathSide}:${r.mark}`;
      const n = used.get(key) ?? 0;
      used.set(key, n + 1);
      const p = v(meta.motor[pathSide].marks[r.mark] as V3);
      // two cortex sites share a mark: nudge the second one along the path
      if (n > 0) p.add(new THREE.Vector3(0, 0.006 * n, -0.004 * n));
      place(l, p, this.markers.motor);
    }
  }

  setPathway(p: 'visual' | 'motor') {
    this.pathway = p;
    this.tubes.visual.visible = this.markers.visual.visible = p === 'visual';
    this.tubes.motor.visible = this.markers.motor.visible = p === 'motor';
    this.updateStops();
  }

  setActive(on: boolean) {
    this.active = on;
    this.group.visible = on;
  }

  setLesion(l: Lesion | null) {
    this.lesion = l;
    for (const g of [this.markers.visual, this.markers.motor])
      for (const m of g.children) {
        const mat = (m as THREE.Mesh).material as THREE.MeshBasicNodeMaterial;
        const on = l && m.userData.lesion === l.id;
        mat.color.set(on ? '#ef5a5f' : '#e9c46a');
        m.scale.setScalar(on ? 0.0029 : 0.0021);
      }
    this.updateStops();
  }

  /** Where each fibre is interrupted by the current lesion. */
  private updateStops() {
    const fibers = this.fibers[this.pathway];
    this.stops = fibers.map(() => Infinity);
    const l = this.lesion;
    if (!l || l.region.pathway !== this.pathway) return;
    const p = this.markPoint.get(l.id);
    if (!p) return;
    const s = (x?: string) => (x === 'left' ? 'l' : x === 'right' ? 'r' : undefined);
    fibers.forEach((f, i) => {
      let cut = false;
      if (l.region.pathway === 'visual') {
        const r = l.region;
        const side = s(r.side);
        if (r.mark === 'nerve') cut = f.eye === side;
        else if (r.mark === 'chiasm') cut = !!f.crosses;
        else if (r.mark === 'tract' || r.mark === 'lgn') cut = f.hemi === side;
        else if (r.mark === 'meyer' || r.mark === 'dorsal') cut = f.hemi === side && f.bundle === r.mark;
        else if (r.mark === 'central') cut = f.hemi === side;
        else if (r.mark === 'calcarine') {
          const spared = Object.values((l as VisualLesion).deficit.leftEye).includes('spared-macula') || Object.values((l as VisualLesion).deficit.rightEye).includes('spared-macula');
          cut = f.hemi === side && !(spared && f.bundle === 'central');
        }
      } else {
        const ml = l as MotorLesion;
        const origin = ml.aboveDecussation ? s(ml.side) : s(ml.region.side);
        cut = f.hemi === origin;
      }
      if (cut) this.stops[i] = nearestS(f, p).s;
    });
  }

  private frame(dt: number) {
    if (!this.active) return;
    const reduced = this.viewer.engine.reducedMotion;
    this.clock += dt;
    const fibers = this.fibers[this.pathway];
    // one volley every 2.4 s; each signal takes ~1.6 s from retina (or cortex) to the end
    const period = 2.4;
    const travel = 1.6;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    let n = 0;
    const waves = reduced ? [0.5] : [((this.clock % period) / travel), ((this.clock % period) + period) / travel - 1];
    for (let i = 0; i < fibers.length; i++) {
      const f = fibers[i];
      for (const u of waves) {
        if (u < 0 || u > 1.15 || n >= 64) continue;
        let s = Math.min(u, 1) * f.length;
        const stop = this.stops[i] ?? Infinity;
        let scale = 0.0016;
        if (s >= stop) {
          // the signal dies at the lesion
          const past = (s - stop) / (0.12 * f.length);
          if (past > 1) continue;
          s = stop;
          scale *= 1 - past;
        } else if (u > 1) continue;
        pointAt(f, s, p);
        m.makeScale(scale, scale, scale).setPosition(p);
        this.pulses.setMatrixAt(n++, m);
      }
    }
    this.pulses.count = n;
    this.pulses.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.off();
    this.offPick();
    this.group.removeFromParent();
  }
}
