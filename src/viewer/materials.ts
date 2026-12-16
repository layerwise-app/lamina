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
  uniform,
  vec3,
  vec4,
  cameraViewMatrix,
  length,
  cos,
  fwidth,
  normalWorldGeometry,
  positionGeometry,
  pow,
  luminance,
  uniformArray,
  int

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
  /** 0 exempts the structure from the section plane (valves stay whole in the view from above) */
  clip: number;
  /** arterial territory code of a cortex patch (0 none, 1 ACA, 2 MCA, 3 PCA, 4 cerebellar), for border zones */
  terr: number;
}

export function defaultObjectState(): ObjectState {
  return { hover: 0, selected: 0, dissolve: 0, override: [0, 0, 0, 0], override2: [0, 0, 0, 0], region: -1, beats: 0, glow: 0, clip: 1, terr: 0 };
}

const st = (o: THREE.Object3D | null): ObjectState => (o?.userData.lw as ObjectState | undefined) ?? defaultObjectState();

const objHover = uniform(0).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).hover);
const objSelected = uniform(0).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).selected);
const objDissolve = uniform(0).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).dissolve);
const objGlow = uniform(0).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).glow);
const objRegion = uniform(-1).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).region);
const objTerr = uniform(0).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).terr);
const objClip = uniform(1).onObjectUpdate(({ object }: { object: THREE.Object3D | null }) => st(object).clip);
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
  /** back face of a slab cut (a short-axis slice): the far side of this plane is cut away too */
  slab: uniform(new THREE.Vector4(0, 1, 0, 0)),
  slabOn: uniform(0),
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
  ghostStrength: uniform(1),
  /** arterial border zones on the cortex: on/off, territory code per cortex patch index (meta.cortexIds), colour per code */
  hatchOn: uniform(0),
  terrOf: uniformArray(new Array(256).fill(0), 'float'),
  terrColor: uniformArray([0, 1, 2, 3, 4].map(() => new THREE.Color(0.5, 0.5, 0.5)), 'color')
};

/**
 * The maps arrive after the shaders are built, and the sampler is made for the
 * placeholder, so the placeholders carry the wrap and filtering the real maps need.
 */
function tilingPlaceholder(data: number[]) {
  const t = new THREE.DataTexture(new Uint8Array(data), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
const placeholder = tilingPlaceholder([128, 128, 128, 255]);
const detailNode = texture(placeholder);

export function setDetailTexture(tex: THREE.Texture) {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  detailNode.value = tex;
}

// tiling tangent-space normal maps, two patterns per texture (xy in RG and in BA)
const flatNormal = tilingPlaceholder([128, 128, 128, 128]);
const normalA = texture(flatNormal);
const normalB = texture(flatNormal);

export function setNormalTextures(a: THREE.Texture, b: THREE.Texture) {
  for (const t of [a, b]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 4;
  }
  normalA.value = a;
  normalB.value = b;
}

type BumpMap = 'wrinkle' | 'lobule' | 'grain' | 'soft';
interface Bump {
  map: BumpMap;
  strength: number;
  /** repeats per metre */
  scale: number;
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
  /**
   * light carried through a thin translucent sheet: faces turned to the viewer but away from the
   * key light keep a share of the tissue colour instead of going dark grey (a leaflet's ventricular
   * face seen through a cut)
   */
  fill?: number;
  /** tiling detail normal map */
  bump?: Bump;
  /** relief of the muscle-fibre striation, following the baked fibre direction */
  striation?: number;
  /** moist fresnel rim on serous surfaces */
  rim?: number;
  /** vessels: darker, saturated core seen face-on under a glossy wall */
  core?: number;
}

const looks: Record<string, Look> = {
  // muscle under the epicardium: fibre striation, faint grain, a wet coat
  myocardium: { roughness: 0.5, sss: 0.45, detail: 0.07, fibers: true, sheen: 0.2, clearcoat: 0.3, clearcoatRoughness: 0.3, striation: 1 },
  // papillary muscles are ventricular myocardium
  papillary: { roughness: 0.5, sss: 0.45, detail: 0.07, fibers: true, sheen: 0.2, clearcoat: 0.3, clearcoatRoughness: 0.3, striation: 1 },
  'atrial-wall': { roughness: 0.5, sss: 0.5, detail: 0.07, fibers: true, sheen: 0.2, clearcoat: 0.3, clearcoatRoughness: 0.3, striation: 0.7 },
  // adipose tissue under the visceral pericardium: smooth and wet like the epicardium over it, with
  // only a gentle lobulation
  fat: { roughness: 0.34, sss: 0.45, detail: 0.04, detailScale: 60, sheen: 0.12, clearcoat: 1, clearcoatRoughness: 0.06, bump: { map: 'lobule', strength: 0.3, scale: 18 } },
  artery: { roughness: 0.32, sss: 0.35, detail: 0.04, clearcoat: 0.85, clearcoatRoughness: 0.09, core: 0.6, bump: { map: 'grain', strength: 0.18, scale: 90 } },
  vein: { roughness: 0.32, sss: 0.35, detail: 0.04, clearcoat: 0.85, clearcoatRoughness: 0.09, core: 0.55, bump: { map: 'grain', strength: 0.18, scale: 90 } },
  'pulmonary-artery': { roughness: 0.32, sss: 0.35, detail: 0.04, clearcoat: 0.85, clearcoatRoughness: 0.09, core: 0.55, bump: { map: 'grain', strength: 0.18, scale: 90 } },
  'pulmonary-vein': { roughness: 0.32, sss: 0.35, detail: 0.04, clearcoat: 0.85, clearcoatRoughness: 0.09, core: 0.55, bump: { map: 'grain', strength: 0.18, scale: 90 } },
  sinus: { roughness: 0.32, sss: 0.3, detail: 0.04, clearcoat: 0.8, clearcoatRoughness: 0.1, core: 0.5, bump: { map: 'wrinkle', strength: 0.4, scale: 40 } },
  conduction: { roughness: 0.4, sss: 0.5, detail: 0.04, emissive: 0.12, clearcoat: 0.4, clearcoatRoughness: 0.2 },
  nerve: { roughness: 0.45, sss: 0.5, detail: 0.1, detailScale: 260, clearcoat: 0.3, clearcoatRoughness: 0.25, bump: { map: 'grain', strength: 0.3, scale: 160 } },
  retina: { roughness: 0.6, sss: 0, detail: 0.06 },
  // the eye: a wet white sclera, a clear glossy cornea and a fibrous, pigmented iris
  sclera: { roughness: 0.32, sss: 0.3, detail: 0.05, detailScale: 300, clearcoat: 0.85, clearcoatRoughness: 0.08, rim: 0.08 },
  cornea: { roughness: 0.04, sss: 0.1, detail: 0, clearcoat: 1, clearcoatRoughness: 0.03, transparent: 0.12, rim: 0.4 },
  iris: { roughness: 0.55, sss: 0.3, detail: 0.3, detailScale: 1400, bump: { map: 'grain', strength: 0.6, scale: 700 } },
  // valve leaflets: thin, glossy, slightly translucent collagen sheets with a fine grain
  valve: { roughness: 0.3, sss: 0.75, detail: 0.04, clearcoat: 0.75, clearcoatRoughness: 0.1, thin: true, fill: 0.95, bump: { map: 'grain', strength: 0.45, scale: 110 } },
  chordae: { roughness: 0.3, sss: 0.6, detail: 0.02, clearcoat: 0.6, clearcoatRoughness: 0.12, thin: true },
  fibrous: { roughness: 0.42, sss: 0.4, detail: 0.06, clearcoat: 0.3, clearcoatRoughness: 0.2, bump: { map: 'grain', strength: 0.4, scale: 90 } },
  'pericardium-fibrous': { roughness: 0.5, sss: 0.3, detail: 0.1, detailScale: 140, clearcoat: 0.25, clearcoatRoughness: 0.3, bump: { map: 'wrinkle', strength: 1.0, scale: 32 } },
  serous: { roughness: 0.25, sss: 0.3, detail: 0.04, clearcoat: 0.9, clearcoatRoughness: 0.06, rim: 0.3 },
  // visceral serous pericardium: a thin wet film over fat and muscle
  epicardium: { roughness: 0.22, sss: 0.3, detail: 0.03, clearcoat: 1, clearcoatRoughness: 0.05, transparent: 0.02, rim: 0.32 },
  // a thin glistening lining: the trabeculated muscle shows through
  endocardium: { roughness: 0.2, sss: 0.4, detail: 0.04, clearcoat: 1, clearcoatRoughness: 0.05, transparent: 0.26, rim: 0.28 },
  'blood-arterial': { roughness: 0.2, sss: 0.6, detail: 0.02, clearcoat: 0.4, clearcoatRoughness: 0.1 },
  'blood-venous': { roughness: 0.2, sss: 0.6, detail: 0.02, clearcoat: 0.4, clearcoatRoughness: 0.1 },
  cortex: { roughness: 0.55, sss: 0.45, detail: 0.06, detailScale: 70, sheen: 0.2, clearcoat: 0.22, clearcoatRoughness: 0.3, bump: { map: 'soft', strength: 0.5, scale: 45 } },
  'cerebellar-cortex': { roughness: 0.55, sss: 0.45, detail: 0.06, detailScale: 90, sheen: 0.2, clearcoat: 0.22, clearcoatRoughness: 0.3, bump: { map: 'soft', strength: 0.5, scale: 60 } },
  'white-matter': { roughness: 0.55, sss: 0.6, detail: 0.05, detailScale: 60, clearcoat: 0.15, clearcoatRoughness: 0.35, bump: { map: 'soft', strength: 0.3, scale: 45 } },
  nucleus: { roughness: 0.55, sss: 0.6, detail: 0.06, clearcoat: 0.15, clearcoatRoughness: 0.35, bump: { map: 'soft', strength: 0.3, scale: 60 } },
  brainstem: { roughness: 0.55, sss: 0.6, detail: 0.06, clearcoat: 0.18, clearcoatRoughness: 0.3, bump: { map: 'soft', strength: 0.35, scale: 60 } },
  csf: { roughness: 0.12, sss: 0.2, detail: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.05, transparent: 0.55 },
  choroid: { roughness: 0.35, sss: 0.6, detail: 0.2, detailScale: 400, clearcoat: 0.5, clearcoatRoughness: 0.15, bump: { map: 'lobule', strength: 0.8, scale: 160 } },
  dura: { roughness: 0.48, sss: 0.3, detail: 0.1, detailScale: 120, clearcoat: 0.3, clearcoatRoughness: 0.25, bump: { map: 'wrinkle', strength: 0.9, scale: 32 } },
  arachnoid: { roughness: 0.3, sss: 0.2, detail: 0.06, detailScale: 200, transparent: 0.55, bump: { map: 'wrinkle', strength: 0.4, scale: 60 } },
  pia: { roughness: 0.3, sss: 0.4, detail: 0.06, detailScale: 200, transparent: 0.7, clearcoat: 0.9, clearcoatRoughness: 0.07, rim: 0.3, bump: { map: 'soft', strength: 0.4, scale: 45 } }
};

const lookFor = (tissue: string): Look => looks[tissue] ?? { roughness: 0.5, sss: 0.4, detail: 0.05 };

export function tissueColor(tissue: string): THREE.Color {
  return new THREE.Color(config.tissue[tissue] ?? '#b0a0a0');
}

/* -------------------------------------------------------------------------- */
/* Shared shader pieces                                                        */
/* -------------------------------------------------------------------------- */

/** Wall deformation of the beating heart, applied in world space. */
const beatingPosition = Fn(([local]: [any]) => {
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

/**
 * Valve leaflets and chordae open and close between two baked shapes. three's own morph targets
 * scramble the vertices of these meshes in r187 when combined with our node materials, so the
 * open shape is stored as plain vertex attributes (see bakeMorphTargets) and blended here, by the
 * mesh's first morph influence.
 */
const objMorph = uniform(0).onObjectUpdate(({ object }: { object: THREE.Mesh | null }) => object?.morphTargetInfluences?.[0] ?? 0);
const morphedLocal = () => mix(positionGeometry, attribute('_open', 'vec3'), objMorph);
const morphedNormal = () => normalize(mix(attribute('normal', 'vec3'), attribute('_onrm', 'vec3'), objMorph));

/** Move a mesh's first morph target into `_open`/`_onrm` attributes and drop three's morph data. */
export function bakeMorphTargets(geometry: THREE.BufferGeometry) {
  const dp = geometry.morphAttributes.position?.[0];
  if (!dp) return false;
  const P = geometry.getAttribute('position');
  const N = geometry.getAttribute('normal');
  const dn = geometry.morphAttributes.normal?.[0];
  const rel = geometry.morphTargetsRelative;
  const open = new Float32Array(P.count * 3);
  const onrm = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    for (let k = 0; k < 3; k++) {
      const base = P.getComponent(i, k);
      const d = dp.getComponent(i, k);
      open[i * 3 + k] = rel ? base + d : d;
      const nb = N ? N.getComponent(i, k) : 0;
      const nd = dn ? dn.getComponent(i, k) : rel ? 0 : nb;
      onrm[i * 3 + k] = rel ? nb + nd : nd;
    }
  }
  geometry.setAttribute('_open', new THREE.BufferAttribute(open, 3));
  geometry.setAttribute('_onrm', new THREE.BufferAttribute(onrm, 3));
  geometry.morphAttributes = {};
  return true;
}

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

/** Perceptual colour ramp for activation time: early = gold, late = deep violet. */
const ramp = Fn(([x]: [any]) => {
  const t = clamp(x, 0, 1);
  const c0 = vec3(0.97, 0.78, 0.3);
  const c1 = vec3(0.93, 0.45, 0.25);
  const c2 = vec3(0.62, 0.14, 0.35);
  const c3 = vec3(0.24, 0.12, 0.42);
  const a = mix(c0, c1, smoothstep(0, 0.35, t));
  const b = mix(a, c2, smoothstep(0.35, 0.7, t));
  return mix(b, c3, smoothstep(0.7, 1, t));
});

/** World position of the undeformed (rest) surface, so tiling detail stays fixed to the tissue while the heart beats. */
const restWorld = () => modelWorldMatrix.mul(vec4(positionGeometry, 1)).xyz;

/**
 * Triplanar sample of a texture node. (three's `triplanarTexture` binds the
 * texture present when the shader is built, so a map that arrives later would
 * never show; `sample()` keeps following the node.)
 */
function triplanar(tex: any, scale: number, p: any, n: any) {
  const w0 = pow(abs(n), vec3(4));
  const w = w0.div(w0.x.add(w0.y).add(w0.z));
  const q = p.mul(scale);
  return tex.sample(q.zy).mul(w.x).add(tex.sample(q.xz).mul(w.y)).add(tex.sample(q.xy).mul(w.z));
}

/** Baked fibre direction (Blender axes) in glTF/world axes. */
const fiberWorld = () => {
  const f = attribute('_fiber', 'vec3');
  return normalize(vec3(f.x, f.z, f.y.negate()));
};

/**
 * Triplanar detail normal (whiteout blend of the three projections) around
 * the world-space geometric normal `n`.
 */
function bumpNormal(n: any, p: any, bump: Bump) {
  const tex = bump.map === 'wrinkle' || bump.map === 'lobule' ? normalA : normalB;
  const hi = bump.map === 'lobule' || bump.map === 'soft';
  const q = p.mul(bump.scale);
  const w0 = pow(abs(n), vec3(4));
  const w = w0.div(w0.x.add(w0.y).add(w0.z));
  const tap = (uv: any) => {
    const t = tex.sample(uv);
    return (hi ? t.zw : t.xy).mul(2).sub(1).mul(bump.strength);
  };
  const tx = tap(q.zy);
  const ty = tap(q.xz);
  const tz = tap(q.xy);
  return normalize(
    n
      .add(vec3(0, tx.y, tx.x).mul(w.x))
      .add(vec3(ty.x, 0, ty.y).mul(w.y))
      .add(vec3(tz.x, tz.y, 0).mul(w.z))
  );
}

/**
 * Muscle-bundle striation following the baked fibre direction: a sparse
 * oriented (Gabor-like) noise. Each corner of a 4 mm lattice cell holds a
 * cosine wave across the fibres with its own phase; blending the eight keeps
 * the waves local, so the pattern stays stable however the fibre field turns.
 * Returns the height (x) and its slope across the fibres (y), faded where the
 * waves would alias.
 */
const FIBER_FREQ = 620; // waves per metre, ~1.6 mm bundles
const CELL = 250; // lattice cells per metre
function fiberWaves(p: any, across: any) {
  const g = p.mul(CELL);
  const i = TSL.floor(g);
  const f = g.sub(i);
  const u = f.mul(f).mul(f.mul(-2).add(3));
  const h = vec3(0).toVar();
  for (let k = 0; k < 8; k++) {
    const o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    const c = i.add(o);
    const rnd = fract(sin(dot(c, vec3(127.1, 311.7, 74.7))).mul(43758.5453));
    const ph = dot(g.sub(c), across).mul((Math.PI * 2 * FIBER_FREQ) / CELL).add(rnd.mul(Math.PI * 2));
    const wx = k & 1 ? u.x : float(1).sub(u.x);
    const wy = (k >> 1) & 1 ? u.y : float(1).sub(u.y);
    const wz = (k >> 2) & 1 ? u.z : float(1).sub(u.z);
    const w = wx.mul(wy).mul(wz);
    h.addAssign(vec3(cos(ph), sin(ph), 0).mul(w));
  }
  // metres per pixel → wave period in pixels; fade below ~5 px
  const px = length(fwidth(p));
  const aa = smoothstep(3, 6, float(1 / FIBER_FREQ).div(max(px, 1e-7)));
  return h.xy.mul(aa);
}

function striationNormal(n: any, p: any, amount: number) {
  const across = normalize(cross(fiberWorld(), n));
  const w = fiberWaves(p, across);
  return normalize(n.add(across.mul(w.y.mul(amount * 0.28))));
}

/* -------------------------------------------------------------------------- */
/* Factory                                                                     */
/* -------------------------------------------------------------------------- */

const cache = new Map<string, THREE.Material>();

export interface MaterialOptions {
  beating?: boolean;
  electrical?: boolean;
  perfusion?: boolean;
  /** cortex with baked sulcal depth and neighbour data (_ctx) */
  cortex?: boolean;
  /** has morph targets (valve leaflets, chordae) */
  morph?: boolean;
}

export function tissueMaterial(tissue: string, variant: Variant, opts: MaterialOptions = {}): THREE.Material {
  // leaflets and chordae blend between their closed and open shapes in the shader (see morphedLocal)
  const morph = !!opts.morph;
  const restP = () => restWorld();
  const geoN = morph ? normalize(modelWorldMatrix.mul(vec4(morphedNormal(), 0)).xyz) : normalWorldGeometry;
  const key = `${tissue}|${variant}|${opts.beating ? 1 : 0}|${opts.electrical ? 1 : 0}|${opts.perfusion ? 1 : 0}|${opts.cortex ? 1 : 0}|${opts.morph ? 1 : 0}`;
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
    If(U.sectionOn.greaterThan(0.5).and(side.greaterThan(0)).and(objClip.greaterThan(0.5)), () => {
      Discard();
    });
    const back = dot(U.slab.xyz, positionWorld).add(U.slab.w);
    If(U.slabOn.greaterThan(0.5).and(back.greaterThan(0)).and(objClip.greaterThan(0.5)), () => {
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
  const detail = triplanar(detailNode, scale, restP(), geoN);

  mat.colorNode = Fn(() => {
    clipping();
    const col = vec3(baseNode).toVar();
    // tissue detail: soft mottling and grain
    const mottle = detail.g.sub(0.5).mul(look.detail * 1.4);
    const grain = detail.b.sub(0.5).mul(look.detail * 0.6);
    col.mulAssign(float(1).add(mottle).add(grain));
    if (look.fibers) {
      // bundles along the local fibre direction (baked helix angle): grooves slightly darker
      const across = normalize(cross(fiberWorld(), geoN));
      const w = fiberWaves(restP(), across);
      col.mulAssign(float(1).add(w.x.mul(0.05)));
    }
    if (look.bump?.map === 'lobule') {
      // fat lobules: pale crowns, darker creases between them
      const lob = triplanar(detailNode, look.bump.scale, restP(), geoN).r;
      const contrast = tissue === 'fat' ? [0.93, 1.03] : [0.8, 1.05];
      col.mulAssign(mix(float(contrast[0]), float(contrast[1]), smoothstep(0.15, 0.75, lob)));
    }
    if (look.core) {
      // a glossy vessel wall over a darker, saturated core: face-on the blood shows through
      const facing = pow(float(1).sub(fresnel), 1.4);
      const lum = luminance(col);
      const saturated = mix(vec3(lum), col, 1.45).mul(0.55);
      col.assign(mix(col.mul(1.12), max(saturated, vec3(0)), facing.mul(look.core)));
    }
    // colour overrides (cortex maps) with optional diagonal stripes
    const o = objOverride;
    col.assign(mix(col, o.xyz.mul(float(0.85).add(detail.g.mul(0.3))), o.w));
    const o2 = objOverride2;
    const stripe = step(0.5, fract(dot(positionWorld, vec3(0.7, 0.7, 0.2)).mul(260)));
    col.assign(mix(col, o2.xyz, o2.w.mul(stripe)));
    if (opts.cortex) {
      const ctx = attribute('_ctx', 'vec3');
      // sulci darker and a little redder, gyral crowns lighter
      const sulc = smoothstep(0.15, 3.2, ctx.x);
      col.mulAssign(mix(vec3(1.14, 1.12, 1.1), vec3(0.5, 0.4, 0.4), sulc));
      // arterial border zones: a fine hatch in the neighbouring territory's colour, only within
      // a few millimetres of where the territory changes
      If(U.hatchOn.greaterThan(0.5), () => {
        const nbrT = U.terrOf.element(int(TSL.floor(ctx.y.add(0.5)).max(0)));
        const differs = step(0.5, abs(nbrT.sub(objTerr))).mul(step(0.5, nbrT)).mul(step(0.5, objTerr)).mul(step(-0.5, ctx.y));
        const band = float(1).sub(smoothstep(2.0, 6.0, ctx.z));
        // ~1.6 mm hatch, lines a third of the period wide
        const lines = smoothstep(0.55, 0.72, abs(fract(dot(restP(), vec3(0.62, 0.62, 0.48)).mul(620)).sub(0.5)).mul(2));
        col.assign(mix(col, U.terrColor.element(int(nbrT)), band.mul(differs).mul(lines).mul(0.9)));
      });
    }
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
      // isochrones fill in as the wave passes: a faint tint before activation, the full map after.
      // The map is an albedo under the same lights (scaled to a mid tone, keeping the tissue's
      // mottle), so the form of the heart stays readable through it.
      const reached = max(step(tAct, U.tNow), atrialAF);
      const albedo = mappedAF.mul(0.62).mul(float(0.9).add(detail.g.sub(0.5).mul(0.3)));
      col.assign(mix(col, albedo, elec.mul(mix(float(0.22), float(0.92), reached))));
    }
    if (look.thin) return col;
    // cut surface (back faces seen through the section) is flat and lighter
    const cap = mix(vec3(baseNode), vec3(1, 1, 1), 0.12).mul(float(1).add(detail.g.sub(0.5).mul(0.25)));
    return select(frontFacing, col, cap);
  })();

  const surfaceNormal = (n: any) => {
    const p = restP();
    let out = n;
    if (look.striation) out = striationNormal(out, p, look.striation);
    if (look.bump) out = bumpNormal(out, p, look.bump);
    return out;
  };
  const toView = (n: any) => normalize(cameraViewMatrix.mul(vec4(n, 0)).xyz);
  if (!look.thin) {
    mat.normalNode = Fn(() => {
      const capN = normalize(cameraViewMatrix.mul(vec4(U.section.xyz.negate(), 0)).xyz);
      const front = look.striation || look.bump ? toView(surfaceNormal(geoN)) : normalView;
      return select(frontFacing, front, capN);
    })();
  } else if (look.bump || morph) {
    // thin sheets and cords; when they morph, lit with the blended normal of their current shape
    mat.normalNode = Fn(() => {
      const n = select(frontFacing, geoN, geoN.negate());
      return toView(surfaceNormal(n));
    })();
  }

  const emissiveTerm = Fn(() => {
    const rim = fresnel.pow(2.2);
    const hoverRim = rim.mul(objHover.mul(0.45).add(objSelected.mul(0.25)));
    const e = vec3(U.accent).mul(hoverRim).toVar();
    e.addAssign(vec3(U.accent).mul(objGlow.mul(0.35).mul(rim.add(0.35))));
    if (look.emissive) e.addAssign(vec3(baseNode).mul(look.emissive));
    if (look.fill) {
      // the camera-relative key light sits above, left and in front of the viewer (see engine.ts)
      const nV = toView(select(frontFacing, geoN, geoN.negate()));
      const facing = mix(float(0.68), float(1), abs(nV.z));
      const lit = clamp(dot(nV, normalize(vec3(-0.7, 1.0, 1.2))), 0, 1);
      e.addAssign(vec3(baseNode).mul(facing.mul(pow(float(1).sub(lit), 1.5)).mul(look.fill)));
    }
    // moist serous film: a cool sky-lit fresnel rim
    if (look.rim) e.addAssign(vec3(0.82, 0.88, 0.95).mul(pow(fresnel, 3.5).mul(look.rim)));
    // dissolve edge
    If(objDissolve.greaterThan(0.001), () => {
      const n = mx_noise_float(positionWorld.mul(90)).mul(0.5).add(0.5);
      const edge = smoothstep(0.07, 0, n.sub(objDissolve.mul(1.08).sub(0.04)));
      e.addAssign(vec3(U.accent).mul(edge.mul(0.9)));
    });
    if (opts.electrical) {
      const tAct = activationTime();
      // the wavefront: a bright band on the isochrone of the current time, with a short glowing wake
      const dtA = U.tNow.sub(tAct);
      const on = U.elecOn.mul(step(-0.5, objRegion));
      const band = exp(dtA.mul(dtA).div(-18));
      const wake = exp(max(dtA, 0).negate().div(14)).mul(step(0, dtA)).mul(0.35);
      e.addAssign(vec3(1, 0.93, 0.72).mul(band.mul(1.5).add(wake).mul(on)));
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

  if (opts.beating || morph) mat.positionNode = opts.beating ? beatingPosition(morph ? morphedLocal() : positionLocal) : morphedLocal();


  if (variant === 'ghost') {
    mat.transparent = true;
    mat.depthWrite = false;
    mat.side = THREE.FrontSide;
    mat.opacityNode = fresnel.pow(1.6).mul(0.5).add(0.035).mul(U.ghostStrength);
  } else if (look.transparent) {
    mat.transparent = true;
    mat.depthWrite = false;
    // the serous films are seen from their free side only: the epicardium from outside (its far side
    // would double the haze in the grooves) and the endocardium from the cavity (its other face lies
    // on the muscle and would z-fight with it)
    mat.side = tissue === 'epicardium' || tissue === 'endocardium' ? THREE.FrontSide : THREE.DoubleSide;
    mat.opacityNode = tissue === 'epicardium' ? float(look.transparent).add(pow(fresnel, 3).mul(0.2)) : float(look.transparent).add(fresnel.mul(0.25));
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
  // CSF fills the ventricles and subarachnoid space, so its cut shows as fluid; valve leaflets are
  // thin but closed solids, so a cut through one shows solid leaflet tissue rather than its hollow inside
  return (!look.thin || tissue === 'valve') && (!look.transparent || tissue === 'csf');
}

const stencilCache = new Map<string, THREE.Material>();

/**
 * Invisible pass over a structure's kept half that flips one stencil bit per
 * surface crossed: where the bit ends up set, the section plane lies inside
 * the structure. ``beating`` applies the same wall motion as the tissue.
 */
export function capStencilMaterial(beating: boolean, morph = false): THREE.Material {
  const key = `${beating ? 'b' : 's'}${morph ? 'm' : ''}`;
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
  if (beating || morph) mat.positionNode = beating ? beatingPosition(morph ? morphedLocal() : positionLocal) : morphedLocal();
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
  const detail = triplanar(detailNode, 120, positionWorld, normalWorld);
  mat.colorNode = vec3(base.r, base.g, base.b).mul(float(1).add(detail.g.sub(0.5).mul(0.18)));
  return mat;
}

/** Plain unlit material for schematic tubes, particles and handles. */
export function flatMaterial(color: string, opacity = 1): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(color), transparent: opacity < 1, opacity });
  return m;
}
