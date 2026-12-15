/**
 * Tissue materials (TSL node materials, shared by WebGPU and WebGL 2).
 *
 * One material per tissue and variant ('solid' | 'ghost'); everything that
 * differs per structure (hover, selection, dissolve, colour overrides, heart
 * region) is a per-object uniform read from `mesh.userData.lw`.
 */
import * as THREE from 'three/webgpu';
/* eslint-disable @typescript-eslint/no-explicit-any */
import * as TSLTyped from 'three/tsl';

// The TSL typings are too narrow for generic shader helpers; nodes are loosely typed in this module.
const TSL = TSLTyped as any;
const {
  Fn,
  If,
  Discard,
  abs,
  attribute,
  cameraPosition,
  clamp,
  cross,
  dot,
  exp,
  float,
  fract,
  frontFacing,
  max,
  min,
  mix,
  modelWorldMatrix,
  modelWorldMatrixInverse,
  mx_noise_float,
  normalize,
  normalView,
  normalWorld,
  positionLocal,
  positionWorld,
  select,
  sin,
  smoothstep,
  sqrt,
  step,
  texture,
  triplanarTexture,
  uniform,
  vec3,
  vec4,
  cameraViewMatrix,
  length
} = TSL;
import { config } from '~/config/lamina.config';

export type Variant = 'solid' | 'ghost';

/** Per-structure render state, kept on `mesh.userData.lw`. */
export interface ObjectState {
  hover: number;
  selected: number;
  dissolve: number;
  /** rgb + mix amount of a flat colour override (cortex maps, territories) */
  override: [number, number, number, number];
  /** rgb + stripe amount: diagonal stripes of a second colour (watershed zones) */
  override2: [number, number, number, number];
  /** heart region for the activation map: 0 ra, 1 la, 2 septum, 3 lv, 4 rv, 5 conduction, -1 none */
  region: number;
  /** 1 where the cardiac wall deforms with the chamber volumes */
  beats: number;
  /** extra emphasis for pathway / lesion highlighting */
  glow: number;
}

export function defaultObjectState(): ObjectState {
  return { hover: 0, selected: 0, dissolve: 0, override: [0, 0, 0, 0], override2: [0, 0, 0, 0], region: -1, beats: 0, glow: 0 };
}

const st = (o: THREE.Object3D | null): ObjectState => (o?.userData.lw as ObjectState | undefined) ?? defaultObjectState();

const objHover = uniform(0).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).hover);
const objSelected = uniform(0).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).selected);
const objDissolve = uniform(0).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).dissolve);
const objGlow = uniform(0).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).glow);
const objRegion = uniform(-1).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).region);
const objBeats = uniform(0).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).beats);
const objOverride = uniform(new THREE.Vector4()).onObjectUpdate(({ object }: { object: THREE.Object3D | null }, self: any) => {
  const v = st(object).override;
  (self.value as THREE.Vector4).set(v[0], v[1], v[2], v[3]);
  return self.value;
});
const objOverride2 = uniform(new THREE.Vector4()).onObjectUpdate(({ object }: { object: THREE.Object3D | null }, self: any) => {
  const v = st(object).override2;
  (self.value as THREE.Vector4).set(v[0], v[1], v[2], v[3]);
  return self.value;
});

/* -------------------------------------------------------------------------- */
/* Global uniforms                                                             */
/* -------------------------------------------------------------------------- */

export const U = {
  time: uniform(0),
  accent: uniform(new THREE.Color('#e9c46a')),
  /** world-space plane: dot(n, p) + d > 0 is cut away */
  section: uniform(new THREE.Vector4(0, 1, 0, 0)),
  sectionOn: uniform(0),
  /** heart deformation */
  motionOn: uniform(0),
  lvApex: uniform(new THREE.Vector3()),
  lvAxis: uniform(new THREE.Vector3(0, 1, 0)),
  rvApex: uniform(new THREE.Vector3()),
  rvAxis: uniform(new THREE.Vector3(0, 1, 0)),
  laCenter: uniform(new THREE.Vector3()),
  raCenter: uniform(new THREE.Vector3()),
  /** x = radial scale, y = longitudinal scale (LV, RV); isotropic scale (LA, RA) */
  lvScale: uniform(new THREE.Vector2(1, 1)),
  rvScale: uniform(new THREE.Vector2(1, 1)),
  laScale: uniform(1),
  raScale: uniform(1),
  /** activation map */
  elecOn: uniform(0),
  tNow: uniform(0),
  tMax: uniform(260),
  af: uniform(0),
  pOnset: uniform(0),
  atrialVelocity: uniform(1),
  qrsOnset: uniform(160),
  hvInterval: uniform(45),
  splitAxial: uniform(-0.15),
  splitWidth: uniform(0.1),
  earliestAxial: uniform(0.45),
  apicalSlope: uniform(20),
  basalSlope: uniform(88),
  septumDelay: uniform(0),
  lvDelay: uniform(4),
  rvDelay: uniform(6),
  septumWall: uniform(10),
  lvWall: uniform(10),
  rvWall: uniform(4),
  transmuralVelocity: uniform(0.4),
  lvSeptalSlope: uniform(0),
  dSeptumCap: uniform(11),
  /** coronary perfusion: filling front (mm along the arteries from the aortic root) and flow level (0..1) */
  corOn: uniform(0),
  corFront: uniform(0),
  corLevel: uniform(0),
  /** blood oxygenation colour for blood pool meshes is per tissue; nothing global */
  ghostStrength: uniform(1)
};

const placeholder = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
placeholder.needsUpdate = true;
const detailNode = texture(placeholder);

export function setDetailTexture(tex: THREE.Texture) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  detailNode.value = tex;
}

/* -------------------------------------------------------------------------- */
/* Tissue looks                                                                */
/* -------------------------------------------------------------------------- */

interface Look {
  roughness: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  sss?: number;
  sheen?: number;
  detail: number;
  fibers?: boolean;
  /** world-space scale of the triplanar detail texture (repeats per metre) */
  detailScale?: number;
  emissive?: number;
  transparent?: number;
  /** thin open sheets and strands (leaflets, chordae): both sides shaded, no cut cap */
  thin?: boolean;
}

const looks: Record<string, Look> = {
  myocardium: { roughness: 0.5, sss: 0.4, detail: 0.08, fibers: true, sheen: 0.25 },
  papillary: { roughness: 0.5, sss: 0.4, detail: 0.08, fibers: true, sheen: 0.25 },
  'atrial-wall': { roughness: 0.52, sss: 0.4, detail: 0.08, fibers: true, sheen: 0.2 },
  fat: { roughness: 0.42, sss: 0.7, detail: 0.16, detailScale: 90, sheen: 0.15 },
  artery: { roughness: 0.42, sss: 0.35, detail: 0.05, clearcoat: 0.18, clearcoatRoughness: 0.4 },
  vein: { roughness: 0.42, sss: 0.35, detail: 0.05, clearcoat: 0.18, clearcoatRoughness: 0.4 },
  'pulmonary-artery': { roughness: 0.42, sss: 0.35, detail: 0.05, clearcoat: 0.18, clearcoatRoughness: 0.4 },
  'pulmonary-vein': { roughness: 0.42, sss: 0.35, detail: 0.05, clearcoat: 0.18, clearcoatRoughness: 0.4 },
  sinus: { roughness: 0.4, sss: 0.3, detail: 0.05, clearcoat: 0.2, clearcoatRoughness: 0.4 },
  conduction: { roughness: 0.45, sss: 0.45, detail: 0.04, emissive: 0.12 },
  nerve: { roughness: 0.5, sss: 0.45, detail: 0.1, detailScale: 260 },
  retina: { roughness: 0.4, sss: 0.4, detail: 0.06 },
  valve: { roughness: 0.28, sss: 0.6, detail: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.12, thin: true },
  chordae: { roughness: 0.3, sss: 0.5, detail: 0.02, clearcoat: 0.5, clearcoatRoughness: 0.15, thin: true },
  fibrous: { roughness: 0.45, sss: 0.35, detail: 0.08 },
  'pericardium-fibrous': { roughness: 0.55, sss: 0.3, detail: 0.12, detailScale: 140 },
  serous: { roughness: 0.25, sss: 0.3, detail: 0.04, clearcoat: 0.6, clearcoatRoughness: 0.15 },
  // visceral serous pericardium: a thin wet film over fat and muscle
  epicardium: { roughness: 0.3, sss: 0.3, detail: 0.04, clearcoat: 0.45, clearcoatRoughness: 0.3, transparent: 0.16 },
  // a thin glistening lining: the trabeculated muscle shows through
  endocardium: { roughness: 0.24, sss: 0.4, detail: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.1, transparent: 0.3 },
  'blood-arterial': { roughness: 0.2, sss: 0.6, detail: 0.02, clearcoat: 0.4, clearcoatRoughness: 0.1 },
  'blood-venous': { roughness: 0.2, sss: 0.6, detail: 0.02, clearcoat: 0.4, clearcoatRoughness: 0.1 },
  cortex: { roughness: 0.62, sss: 0.6, detail: 0.07, detailScale: 70, sheen: 0.2 },
  'cerebellar-cortex': { roughness: 0.62, sss: 0.6, detail: 0.07, detailScale: 90, sheen: 0.2 },
  'white-matter': { roughness: 0.6, sss: 0.55, detail: 0.05, detailScale: 60 },
  nucleus: { roughness: 0.6, sss: 0.55, detail: 0.06 },
  brainstem: { roughness: 0.6, sss: 0.55, detail: 0.06 },
  csf: { roughness: 0.12, sss: 0.2, detail: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.05, transparent: 0.55 },
  choroid: { roughness: 0.35, sss: 0.6, detail: 0.2, detailScale: 400, clearcoat: 0.4, clearcoatRoughness: 0.2 },
  dura: { roughness: 0.5, sss: 0.3, detail: 0.12, detailScale: 120 },
  arachnoid: { roughness: 0.3, sss: 0.2, detail: 0.06, detailScale: 200, transparent: 0.55 },
  pia: { roughness: 0.35, sss: 0.4, detail: 0.08, detailScale: 200, transparent: 0.7 }
};

const lookFor = (tissue: string): Look => looks[tissue] ?? { roughness: 0.5, sss: 0.4, detail: 0.05 };

export function tissueColor(tissue: string): THREE.Color {
  return new THREE.Color(config.tissue[tissue] ?? '#b0a0a0');
}

/* -------------------------------------------------------------------------- */
/* Shared shader pieces                                                        */
/* -------------------------------------------------------------------------- */

/** Wall deformation of the beating heart, applied in world space. */
const beatingPosition = Fn(() => {
  const local = positionLocal;
  const pw = modelWorldMatrix.mul(vec4(local, 1)).xyz.toVar();
  const out = pw.toVar();
  If(objBeats.mul(U.motionOn).greaterThan(0.5), () => {
    const dc = attribute('_dcav', 'vec4');
    const wLV = exp(max(dc.x, 0).negate().div(12));
    const wRV = exp(max(dc.y, 0).negate().div(10));
    const wLA = exp(max(dc.z, 0).negate().div(9));
    const wRA = exp(max(dc.w, 0).negate().div(9));
    const wSum = max(wLV.add(wRV).add(wLA).add(wRA), 1);

    const ventricle = (apex: any, axis: any, scale: any, d: any) => {
      const rel = pw.sub(apex);
      const h = dot(rel, axis);
      const q = rel.sub(axis.mul(h));
      const r = max(length(q), 0.0005);
      const rCav = max(r.sub(max(d, 0).mul(0.001)), 0.0005);
      const sr = scale.x;
      const sl = scale.y;
      const r2 = sqrt(max(rCav.mul(rCav).mul(sr).mul(sr).add(max(r.mul(r).sub(rCav.mul(rCav)), 0).div(sl)), 0));
      return apex.add(axis.mul(h.mul(sl))).add(q.div(r).mul(r2)).sub(pw);
    };
    const dLV = ventricle(U.lvApex, U.lvAxis, U.lvScale, dc.x);
    const dRV = ventricle(U.rvApex, U.rvAxis, U.rvScale, dc.y);
    const dLA = U.laCenter.add(pw.sub(U.laCenter).mul(U.laScale)).sub(pw);
    const dRA = U.raCenter.add(pw.sub(U.raCenter).mul(U.raScale)).sub(pw);
    const disp = dLV.mul(wLV).add(dRV.mul(wRV)).add(dLA.mul(wLA)).add(dRA.mul(wRA)).div(wSum);
    out.assign(pw.add(disp));
  });
  return modelWorldMatrixInverse.mul(vec4(out, 1)).xyz;
});

/** Activation time (ms) of the current fragment; ports src/sim/electrical.ts `activationTime`. */
const activationTime = Fn(() => {
  const e = attribute('_elec', 'vec4');
  const dSA = e.x;
  const axial = e.y;
  const depth = clamp(e.z, 0, 1);
  const dSep = max(e.w, 0);
  const tAtrial = U.pOnset.add(dSA.div(U.atrialVelocity));
  const tV = U.qrsOnset
    .sub(U.hvInterval.mul(clamp(float(1).sub(axial.div(U.earliestAxial)), 0, 1)))
    .add(U.apicalSlope.mul(max(axial.sub(U.earliestAxial), 0)));
  const s = clamp(axial.sub(U.splitAxial).div(U.splitWidth), 0, 1);
  const tCond = tAtrial.add(s.mul(tV.sub(tAtrial)));
  const isLV = step(2.5, objRegion).mul(step(objRegion, 3.5));
  const isRV = step(3.5, objRegion).mul(step(objRegion, 4.5));
  const isSep = float(1).sub(isLV).sub(isRV);
  const delay = U.lvDelay.mul(isLV).add(U.rvDelay.mul(isRV)).add(U.septumDelay.mul(isSep));
  const wall = U.lvWall.mul(isLV).add(U.rvWall.mul(isRV)).add(U.septumWall.mul(isSep));
  const tVent = U.qrsOnset
    .add(delay)
    .add(U.apicalSlope.mul(max(axial.sub(U.earliestAxial), 0)))
    .add(U.basalSlope.mul(max(U.earliestAxial.sub(axial), 0)))
    .add(depth.mul(wall).div(U.transmuralVelocity))
    .add(isLV.mul(U.lvSeptalSlope).mul(min(dSep, U.dSeptumCap)));
  const atrial = step(objRegion, 1.5);
  const cond = step(4.5, objRegion);
  return mix(mix(tVent, tCond, cond), tAtrial, atrial);
});

/** Perceptual colour ramp for activation time: early = pale gold, late = deep violet. */
const ramp = Fn(([x]: [any]) => {
  const t = clamp(x, 0, 1);
  const c0 = vec3(0.98, 0.9, 0.55);
  const c1 = vec3(0.93, 0.45, 0.25);
  const c2 = vec3(0.62, 0.14, 0.35);
  const c3 = vec3(0.24, 0.12, 0.42);
  const a = mix(c0, c1, smoothstep(0, 0.35, t));
  const b = mix(a, c2, smoothstep(0.35, 0.7, t));
  return mix(b, c3, smoothstep(0.7, 1, t));
});

/* -------------------------------------------------------------------------- */
/* Factory                                                                     */
/* -------------------------------------------------------------------------- */

const cache = new Map<string, THREE.Material>();

export interface MaterialOptions {
  beating?: boolean;
  electrical?: boolean;
  perfusion?: boolean;
}

export function tissueMaterial(tissue: string, variant: Variant, opts: MaterialOptions = {}): THREE.Material {
  const key = `${tissue}|${variant}|${opts.beating ? 1 : 0}|${opts.electrical ? 1 : 0}|${opts.perfusion ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const look = lookFor(tissue);
  const base = tissueColor(tissue);
  const baseNode = uniform(base);
  const mat = new THREE.MeshSSSNodeMaterial();
  mat.name = key;
  mat.roughness = look.roughness;
  mat.metalness = 0;
  if (look.clearcoat) {
    mat.clearcoat = look.clearcoat;
    mat.clearcoatRoughness = look.clearcoatRoughness ?? 0.2;
  }
  if (look.sheen) {
    mat.sheen = look.sheen;
    mat.sheenRoughness = 0.8;
    mat.sheenColor = base.clone().lerp(new THREE.Color('#ffffff'), 0.4);
  }

  const sss = look.sss ?? 0.4;
  mat.thicknessColorNode = vec3(baseNode).mul(sss * 0.9);
  mat.thicknessDistortionNode = float(0.2);
  mat.thicknessAmbientNode = float(0.05);
  mat.thicknessAttenuationNode = float(0.8);
  mat.thicknessPowerNode = float(2.0);
  mat.thicknessScaleNode = float(1.6);

  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const fresnel = float(1).sub(abs(dot(normalWorld, viewDir))).toVar();

  // Section plane, dissolve: discard
  // a plain JS helper, so its statements are inlined into the calling Fn's stack
  const clipping = () => {
    const side = dot(U.section.xyz, positionWorld).add(U.section.w);
    If(U.sectionOn.greaterThan(0.5).and(side.greaterThan(0)), () => {
      Discard();
    });
    If(objDissolve.greaterThan(0.001), () => {
      const n = mx_noise_float(positionWorld.mul(90)).mul(0.5).add(0.5);
      If(n.lessThan(objDissolve.mul(1.08).sub(0.04)), () => {
        Discard();
      });
    });
  };

  const scale = look.detailScale ?? 120;
  const detail = triplanarTexture(detailNode, null, null, float(scale), positionWorld, normalWorld);

  mat.colorNode = Fn(() => {
    clipping();
    const col = vec3(baseNode).toVar();
    // tissue detail: soft mottling and grain
    const mottle = detail.g.sub(0.5).mul(look.detail * 1.4);
    const grain = detail.b.sub(0.5).mul(look.detail * 0.6);
    col.mulAssign(float(1).add(mottle).add(grain));
    if (look.fibers) {
      // striation across the local fibre direction (baked helix angle)
      const fRaw = attribute('_fiber', 'vec3');
      const fiber = normalize(vec3(fRaw.x, fRaw.z, fRaw.y.negate()));
      const across = normalize(cross(fiber, normalWorld));
      const stripes = sin(dot(positionWorld, across).mul(Math.PI * 2 * 850)).mul(0.5).add(0.5);
      col.mulAssign(float(0.95).add(stripes.mul(0.09)));
    }
    // colour overrides (cortex maps) with optional diagonal stripes
    const o = objOverride;
    col.assign(mix(col, o.xyz.mul(float(0.85).add(detail.g.mul(0.3))), o.w));
    const o2 = objOverride2;
    const stripe = step(0.5, fract(dot(positionWorld, vec3(0.7, 0.7, 0.2)).mul(260)));
    col.assign(mix(col, o2.xyz, o2.w.mul(stripe)));
    if (opts.electrical) {
      const tAct = activationTime();
      const elec = U.elecOn.mul(step(-0.5, objRegion));
      // piecewise time scale: beat start → QRS onset fills the first 30% of the ramp,
      // the ventricular activation (≈ 90 ms) the remaining 70%, so the QRS isochrones separate
      const q = U.qrsOnset;
      const x = select(tAct.lessThan(q), tAct.div(q).mul(0.3), tAct.sub(q).div(max(U.tMax.sub(q), 1)).mul(0.7).add(0.3));
      const mapped = ramp(x);
      // atria in AF: a shimmering, unmapped surface
      const afFlicker = mx_noise_float(positionWorld.mul(160).add(vec3(0, U.time.mul(4), 0))).mul(0.5).add(0.5);
      const atrialAF = U.af.mul(step(objRegion, 1.5));
      const mappedAF = mix(mapped, mix(vec3(0.55, 0.5, 0.75), vec3(0.95, 0.9, 0.65), afFlicker), atrialAF);
      // isochrones fill in as the wave passes: faint before activation, full after
      const reached = max(step(tAct, U.tNow), atrialAF);
      col.assign(mix(col, mappedAF, elec.mul(mix(float(0.2), float(0.88), reached))));
    }
    if (look.thin) return col;
    // cut surface (back faces seen through the section) is flat and lighter
    const cap = mix(vec3(baseNode), vec3(1, 1, 1), 0.12).mul(float(1).add(detail.g.sub(0.5).mul(0.25)));
    return select(frontFacing, col, cap);
  })();

  if (!look.thin) {
    mat.normalNode = Fn(() => {
      const capN = normalize(cameraViewMatrix.mul(vec4(U.section.xyz.negate(), 0)).xyz);
      return select(frontFacing, normalView, capN);
    })();
  }

  const emissiveTerm = Fn(() => {
    const rim = fresnel.pow(2.2);
    const hoverRim = rim.mul(objHover.mul(0.45).add(objSelected.mul(0.25)));
    const e = vec3(U.accent).mul(hoverRim).toVar();
    e.addAssign(vec3(U.accent).mul(objGlow.mul(0.35).mul(rim.add(0.35))));
    if (look.emissive) e.addAssign(vec3(baseNode).mul(look.emissive));
    // dissolve edge
    If(objDissolve.greaterThan(0.001), () => {
      const n = mx_noise_float(positionWorld.mul(90)).mul(0.5).add(0.5);
      const edge = smoothstep(0.07, 0, n.sub(objDissolve.mul(1.08).sub(0.04)));
      e.addAssign(vec3(U.accent).mul(edge.mul(0.9)));
    });
    if (opts.electrical) {
      const tAct = activationTime();
      const dtA = U.tNow.sub(tAct);
      const wave = exp(dtA.mul(dtA).div(-60)).mul(U.elecOn).mul(step(-0.5, objRegion));
      e.addAssign(vec3(1, 0.95, 0.75).mul(wave.mul(0.9)));
    }
    if (opts.perfusion) {
      // coronary filling: arteries brighten from the aortic root outwards, mostly in diastole
      const path = attribute('_path', 'float');
      const fill = float(1).sub(smoothstep(U.corFront.sub(8), U.corFront.add(4), path));
      e.addAssign(vec3(1, 0.3, 0.26).mul(fill.mul(U.corLevel.mul(0.8).add(0.2)).mul(U.corOn).mul(0.6)));
    }
    return look.thin ? e : select(frontFacing, e, vec3(0));
  });
  mat.emissiveNode = emissiveTerm();

  if (opts.beating) mat.positionNode = beatingPosition();


  if (variant === 'ghost') {
    mat.transparent = true;
    mat.depthWrite = false;
    mat.side = THREE.FrontSide;
    mat.opacityNode = fresnel.pow(1.6).mul(0.5).add(0.035).mul(U.ghostStrength);
  } else if (look.transparent) {
    mat.transparent = true;
    mat.depthWrite = false;
    mat.side = THREE.DoubleSide;
    mat.opacityNode = float(look.transparent).add(fresnel.mul(0.25));
  } else {
    mat.side = THREE.DoubleSide;
  }
  cache.set(key, mat);
  return mat;
}

/* -------------------------------------------------------------------------- */
/* Section caps (stencil)                                                      */
/* -------------------------------------------------------------------------- */

/** Closed solid tissue gets a stencil cap; thin sheets and see-through layers do not. */
export function capsTissue(tissue: string): boolean {
  const look = lookFor(tissue);
  // CSF fills the ventricles and subarachnoid space, so its cut shows as fluid
  return !look.thin && (!look.transparent || tissue === 'csf');
}

const stencilCache = new Map<string, THREE.Material>();

/**
 * Invisible pass over a structure's kept half that flips one stencil bit per
 * surface crossed: where the bit ends up set, the section plane lies inside
 * the structure. ``beating`` applies the same wall motion as the tissue.
 */
export function capStencilMaterial(beating: boolean): THREE.Material {
  const key = beating ? 'b' : 's';
  const hit = stencilCache.get(key);
  if (hit) return hit;
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.colorWrite = false;
  mat.depthWrite = false;
  mat.depthTest = false;
  mat.side = THREE.DoubleSide;
  mat.stencilWrite = true;
  mat.stencilFunc = THREE.AlwaysStencilFunc;
  mat.stencilWriteMask = 1;
  mat.stencilFail = THREE.KeepStencilOp;
  mat.stencilZFail = THREE.InvertStencilOp;
  mat.stencilZPass = THREE.InvertStencilOp;
  if (beating) mat.positionNode = beatingPosition();
  mat.colorNode = Fn(() => {
    const side = dot(U.section.xyz, positionWorld).add(U.section.w);
    If(side.greaterThan(0), () => {
      Discard();
    });
    return vec4(0, 0, 0, 1);
  })();
  stencilCache.set(key, mat);
  return mat;
}

/** The cap itself: a plane drawn only where the stencil bit is set, then cleared for the next group. */
export function capPlaneMaterial(tissue: string): THREE.Material {
  const base = tissueColor(tissue).clone().lerp(new THREE.Color('#ffffff'), 0.1);
  const mat = new THREE.MeshStandardNodeMaterial({ color: base, roughness: 0.62, metalness: 0 });
  mat.side = THREE.DoubleSide;
  mat.stencilWrite = true;
  mat.stencilRef = 0;
  mat.stencilFunc = THREE.NotEqualStencilFunc;
  mat.stencilFuncMask = 1;
  mat.stencilWriteMask = 1;
  mat.stencilFail = THREE.KeepStencilOp;
  mat.stencilZFail = THREE.ZeroStencilOp;
  mat.stencilZPass = THREE.ZeroStencilOp;
  const detail = triplanarTexture(detailNode, null, null, float(120), positionWorld, normalWorld);
  mat.colorNode = vec3(base.r, base.g, base.b).mul(float(1).add(detail.g.sub(0.5).mul(0.18)));
  return mat;
}

/** Plain unlit material for schematic tubes, particles and handles. */
export function flatMaterial(color: string, opacity = 1): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(color), transparent: opacity < 1, opacity });
  return m;
}
