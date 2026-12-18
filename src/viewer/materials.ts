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
  positionViewDirection,
  modelNormalMatrix,
  normalLocal,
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
  /**
   * a second cut, same convention as ``section``: the back face of a slab (a short-axis slice) or a
   * trim across the first cut (the atrial roofs above a four-chamber cut); both faces get caps
   */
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
  terrColor: uniformArray([0, 1, 2, 3, 4].map(() => new THREE.Color(0.5, 0.5, 0.5)), 'color'),
  /** centre of the cerebellar folia (roof of the fourth ventricle), world space */
  foliaCenter: uniform(new THREE.Vector3(0, -0.03, -0.04)),
  /** the conduction system lit from within (Electrical system view) */
  conductionGlow: uniform(0),
  /** scales the soft wrap and rim terms (the share renders and tests may turn them off) */
  softLight: uniform(1)
};

/** Camera-relative light directions (view space), shared with engine.ts. */
export const LIGHTS = {
  key: { dir: [-0.62, 0.78, 1.05] as const, color: '#ffe6d2', intensity: 3.3 },
  fill: { dir: [1.3, -0.05, 0.75] as const, color: '#f2dcd6', intensity: 0.35 },
  rim: { dir: [0.75, 0.6, -1.4] as const, color: '#ffe0cc', intensity: 2.1 }
};
const keyDirView = vec3(...new THREE.Vector3(...LIGHTS.key.dir).normalize().toArray());
const rimDirView = vec3(...new THREE.Vector3(...LIGHTS.rim.dir).normalize().toArray());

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
  /**
   * wrap lighting: light that scatters through soft tissue past the terminator, tinted by the
   * tissue, so it reads soft and slightly translucent instead of plastic
   */
  wrap?: number;
  /** fine surface vessels drawn procedurally (cortex, brainstem; the vasa vasorum of the great arteries) */
  vessels?: number;
  /** size of those vessels relative to the pial ones (2.5 draws them 2.5 times finer) */
  vesselScale?: number;
  /** small patches (about 1 cm) of lighter and darker tissue over the broad mottle */
  blotch?: number;
  /** broad, soft patches of lighter and darker tissue (1–3 cm), as in a specimen */
  mottle?: number;
  /** cerebellar folia: fine transverse ridges, drawn procedurally */
  folia?: number;
  /** a clear wet film: only its specular coat and rim show (epicardium) */
  film?: boolean;
}

const MUSCLE: Look = { roughness: 0.6, sss: 0.5, detail: 0.2, mottle: 0.5, blotch: 0.75, fibers: true, sheen: 0.3, clearcoat: 0.32, clearcoatRoughness: 0.3, striation: 0.28, wrap: 0.45, bump: { map: 'grain', strength: 0.35, scale: 110 } };
const VESSEL: Look = { roughness: 0.34, sss: 0.45, detail: 0.06, mottle: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.14, core: 0.45, wrap: 0.45, bump: { map: 'grain', strength: 0.3, scale: 90 } };
const BRAIN: Look = { roughness: 0.55, sss: 0.55, detail: 0.08, mottle: 0.12, detailScale: 70, sheen: 0.22, clearcoat: 0.3, clearcoatRoughness: 0.28, wrap: 0.55, bump: { map: 'soft', strength: 0.6, scale: 45 } };

const looks: Record<string, Look> = {
  // muscle under a wet epicardium: fibre striation along the baked helix angle, fine grain
  myocardium: MUSCLE,
  papillary: MUSCLE,
  'atrial-wall': { ...MUSCLE, striation: 0.25, sss: 0.6, detailScale: 90 },
  // adipose tissue under the visceral pericardium: pale, softly lobulated, wet like the muscle beside it
  fat: { roughness: 0.55, sss: 0.75, detail: 0.05, mottle: 0.12, detailScale: 60, sheen: 0.2, clearcoat: 0.32, clearcoatRoughness: 0.3, wrap: 0.5, bump: { map: 'lobule', strength: 0.45, scale: 55 } },
  artery: VESSEL,
  // the thick elastic wall of the aorta: pale, smooth, glossy
  'great-artery': { ...VESSEL, roughness: 0.44, clearcoat: 0.5, clearcoatRoughness: 0.22, mottle: 0.3, blotch: 0.25, core: 0.18, sss: 0.35, wrap: 0.35, vessels: 0.4, vesselScale: 2.2, bump: { map: 'grain', strength: 0.18, scale: 70 } },
  vein: { ...VESSEL, core: 0.5 },
  'pulmonary-artery': { ...VESSEL, roughness: 0.44, clearcoat: 0.5, clearcoatRoughness: 0.22, mottle: 0.3, blotch: 0.25, core: 0.18, sss: 0.35, wrap: 0.35, vessels: 0.36, vesselScale: 2.2, bump: { map: 'grain', strength: 0.18, scale: 70 } },
  'pulmonary-vein': { ...VESSEL, core: 0.45 },
  sinus: { ...VESSEL, core: 0.4, bump: { map: 'wrinkle', strength: 0.4, scale: 40 } },
  conduction: { roughness: 0.38, sss: 0.7, detail: 0.04, emissive: 0.1, clearcoat: 0.5, clearcoatRoughness: 0.2, wrap: 0.6 },
  nerve: { roughness: 0.42, sss: 0.6, detail: 0.1, detailScale: 260, clearcoat: 0.35, clearcoatRoughness: 0.25, wrap: 0.5, bump: { map: 'grain', strength: 0.3, scale: 160 } },
  retina: { roughness: 0.6, sss: 0, detail: 0.06 },
  // the eye: a wet white sclera, a clear glossy cornea and a fibrous, pigmented iris
  sclera: { roughness: 0.32, sss: 0.3, detail: 0.05, detailScale: 300, clearcoat: 0.85, clearcoatRoughness: 0.08, rim: 0.08 },
  cornea: { roughness: 0.04, sss: 0.1, detail: 0, clearcoat: 1, clearcoatRoughness: 0.03, transparent: 0.12, rim: 0.4 },
  iris: { roughness: 0.55, sss: 0.3, detail: 0.3, detailScale: 1400, bump: { map: 'grain', strength: 0.6, scale: 700 } },
  // valve leaflets: thin, moist, slightly translucent collagen sheets with a fine grain
  valve: { roughness: 0.5, sss: 0.6, detail: 0.08, clearcoat: 0.38, clearcoatRoughness: 0.24, thin: true, fill: 0.55, wrap: 0.55, bump: { map: 'grain', strength: 0.4, scale: 110 } },
  chordae: { roughness: 0.46, sss: 0.5, detail: 0.02, clearcoat: 0.35, clearcoatRoughness: 0.2, thin: true, fill: 0.4 },
  fibrous: { roughness: 0.4, sss: 0.5, detail: 0.06, clearcoat: 0.4, clearcoatRoughness: 0.18, wrap: 0.4, bump: { map: 'grain', strength: 0.4, scale: 90 } },
  'pericardium-fibrous': { roughness: 0.48, sss: 0.35, detail: 0.1, detailScale: 140, clearcoat: 0.35, clearcoatRoughness: 0.25, wrap: 0.35, bump: { map: 'wrinkle', strength: 1.0, scale: 32 } },
  serous: { roughness: 0.25, sss: 0.3, detail: 0.04, clearcoat: 0.9, clearcoatRoughness: 0.06, rim: 0.3 },
  // visceral serous pericardium: a thin wet film over fat and muscle (only its gloss shows)
  epicardium: { roughness: 0.2, sss: 0, detail: 0.02, clearcoat: 1, clearcoatRoughness: 0.04, transparent: 0.015, rim: 0.22, film: true },
  // a thin glistening lining: the trabeculated muscle shows through
  endocardium: { roughness: 0.2, sss: 0.4, detail: 0.04, clearcoat: 1, clearcoatRoughness: 0.05, transparent: 0.24, rim: 0.24 },
  'blood-arterial': { roughness: 0.2, sss: 0.6, detail: 0.02, clearcoat: 0.4, clearcoatRoughness: 0.1 },
  'blood-venous': { roughness: 0.2, sss: 0.6, detail: 0.02, clearcoat: 0.4, clearcoatRoughness: 0.1 },
  // cortex: pink-beige with a fine wrinkle and its surface vessels, soft and slightly translucent
  cortex: { ...BRAIN, mottle: 0.22, blotch: 0.45, vessels: 1 },
  'cerebellar-cortex': { ...BRAIN, detailScale: 90, folia: 1, vessels: 0.5, bump: { map: 'soft', strength: 0.35, scale: 70 } },
  'white-matter': { ...BRAIN, sss: 0.65, clearcoat: 0.25, bump: { map: 'soft', strength: 0.3, scale: 45 } },
  nucleus: { ...BRAIN, sss: 0.65, clearcoat: 0.25, bump: { map: 'soft', strength: 0.3, scale: 60 } },
  brainstem: { ...BRAIN, sss: 0.65, clearcoat: 0.28, vessels: 0.5, bump: { map: 'soft', strength: 0.35, scale: 60 } },
  csf: { roughness: 0.12, sss: 0.2, detail: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.05, transparent: 0.5 },
  choroid: { roughness: 0.35, sss: 0.6, detail: 0.2, detailScale: 400, clearcoat: 0.5, clearcoatRoughness: 0.15, bump: { map: 'lobule', strength: 0.8, scale: 160 } },
  dura: { roughness: 0.45, sss: 0.35, detail: 0.1, detailScale: 120, clearcoat: 0.35, clearcoatRoughness: 0.22, wrap: 0.35, bump: { map: 'wrinkle', strength: 0.9, scale: 32 } },
  arachnoid: { roughness: 0.3, sss: 0.2, detail: 0.06, detailScale: 200, transparent: 0.5, bump: { map: 'wrinkle', strength: 0.4, scale: 60 } },
  pia: { roughness: 0.3, sss: 0.4, detail: 0.06, detailScale: 200, transparent: 0.6, clearcoat: 0.9, clearcoatRoughness: 0.07, rim: 0.3, bump: { map: 'soft', strength: 0.4, scale: 45 } }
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
/** A pure node expression (no variables), so one instance can feed both the colour and the normal. */
function fiberWaves(p: any, across: any) {
  const g = p.mul(CELL);
  const i = TSL.floor(g);
  const f = g.sub(i);
  const u = f.mul(f).mul(f.mul(-2).add(3));
  let h: any = null;
  for (let k = 0; k < 8; k++) {
    const o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    const c = i.add(o);
    const rnd = fract(sin(dot(c, vec3(127.1, 311.7, 74.7))).mul(43758.5453));
    const ph = dot(g.sub(c), across).mul((Math.PI * 2 * FIBER_FREQ) / CELL).add(rnd.mul(Math.PI * 2));
    const wx = k & 1 ? u.x : float(1).sub(u.x);
    const wy = (k >> 1) & 1 ? u.y : float(1).sub(u.y);
    const wz = (k >> 2) & 1 ? u.z : float(1).sub(u.z);
    const term = vec3(cos(ph), sin(ph), 0).mul(wx.mul(wy).mul(wz));
    h = h ? h.add(term) : term;
  }
  // metres per pixel → wave period in pixels; fade below ~5 px
  const px = length(fwidth(p));
  const aa = smoothstep(3, 6, float(1 / FIBER_FREQ).div(max(px, 1e-7)));
  return h.xy.mul(aa);
}

/**
 * Fine surface vessels: the zero crossings of two octaves of 3D noise make a
 * net of thin meandering lines, broken up by a third, coarse noise so that
 * they come and go like the pial vessels over the gyri. Returns 0..1 coverage.
 */
function vesselNet(p: any) {
  // the noise spans about ±0.3, so line widths are in those units
  const mask = smoothstep(-0.12, 0.14, mx_noise_float(p.mul(12).add(vec3(7.3, 2.1, 0.4))));
  const n1 = mx_noise_float(p.mul(30));
  const n2 = mx_noise_float(p.mul(78).add(vec3(3.1, 1.7, 5.3)));
  const l1 = float(1).sub(smoothstep(0, fwidth(n1).mul(0.9).add(mask.mul(0.022).add(0.006)), abs(n1)));
  const l2 = float(1).sub(smoothstep(0, fwidth(n2).mul(0.9).add(mask.mul(0.014).add(0.004)), abs(n2)));
  return max(l1, l2.mul(0.75)).mul(mask.mul(0.75).add(0.25));
}

/** Fat thickness (mm, baked as _fath) over which its colour fades in from the muscle's. */
const FAT_EDGE = [0.1, 1.1] as const;

/** How much the Electrical system view darkens the tissue around the conduction system. */
const DIM_AROUND_CONDUCTION = 0.3;
const CONDUCTION_GLOW = vec3(1.0, 0.62, 0.14);

/**
 * The Purkinje network on the ventricular muscle: two interlaced meandering line sets (noise
 * zero-crossings, about 6 and 3 mm apart), only within a millimetre or two of a ventricular
 * cavity and below the upper septum. Returns its glow (emissive).
 */
function purkinjeNet(p: any) {
  const dc = attribute('_dcav', 'vec4');
  const axial = attribute('_elec', 'vec4').y;
  // _dcav is negative on the trabeculae standing into the cavity
  const near = float(1).sub(smoothstep(0.6, 2.2, min(dc.x, dc.y)));
  const zone = smoothstep(0.1, 0.32, axial);
  const n1 = mx_noise_float(p.mul(170).add(vec3(2.7, 0.3, 5.1)));
  const n2 = mx_noise_float(p.mul(330).add(vec3(8.2, 4.4, 1.9)));
  const l1 = float(1).sub(smoothstep(0, fwidth(n1).mul(1.0).add(0.009), abs(n1)));
  const l2 = float(1).sub(smoothstep(0, fwidth(n2).mul(1.0).add(0.006), abs(n2)));
  // the finer set thins out towards the base
  const net = max(l1, l2.mul(smoothstep(0.25, 0.6, axial)).mul(0.55));
  return CONDUCTION_GLOW.mul(net.mul(near).mul(zone).mul(0.8));
}

const haloCache = new Map<string, THREE.Material>();

/**
 * The glow around a lit conduction structure: a shell pushed out along the normals, added to the
 * image, brightest where it is seen face-on and fading to nothing at its outline. It follows its
 * structure's cut (``clip``) and the Electrical system view's glow.
 */
export function conductionHaloMaterial(beating: boolean, width = 0.0011): THREE.Material {
  const key = `${beating ? 'b' : 's'}${width}`;
  const hit = haloCache.get(key);
  if (hit) return hit;
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.transparent = true;
  mat.depthWrite = false;
  mat.blending = THREE.AdditiveBlending;
  mat.side = THREE.FrontSide;
  mat.positionNode = Fn(() => {
    const local = beating ? beatingPosition(positionLocal) : positionLocal;
    const pw = modelWorldMatrix.mul(vec4(local, 1)).xyz;
    const nw = normalize(modelNormalMatrix.mul(normalLocal));
    return modelWorldMatrixInverse.mul(vec4(pw.add(nw.mul(width)), 1)).xyz;
  })();
  mat.colorNode = Fn(() => {
    const side = dot(U.section.xyz, positionWorld).add(U.section.w);
    If(U.sectionOn.greaterThan(0.5).and(side.greaterThan(0)).and(objClip.greaterThan(0.5)), () => {
      Discard();
    });
    const back = dot(U.slab.xyz, positionWorld).add(U.slab.w);
    If(U.slabOn.greaterThan(0.5).and(back.greaterThan(0)).and(objClip.greaterThan(0.5)), () => {
      Discard();
    });
    const facing = abs(dot(normalView, positionViewDirection));
    return vec4(CONDUCTION_GLOW.mul(pow(facing, 1.8).mul(U.conductionGlow).mul(0.55)), 1);
  })();
  haloCache.set(key, mat);
  return mat;
}

/**
 * Cerebellar folia: fine ridges on shells around the roof of the fourth
 * ventricle (U.foliaCenter), warped a little so they do not look turned.
 * Returns the height (x) and its anti-aliased amplitude (y).
 */
const FOLIA_FREQ = 380; // ridges per metre, ~2.6 mm
function foliaWaves(p: any) {
  // shells squeezed from side to side, so the ridges run transversely across both hemispheres
  const rel = p.sub(U.foliaCenter).mul(vec3(0.3, 1, 1));
  const d = length(rel).add(mx_noise_float(p.mul(45)).mul(0.0026));
  const ph = d.mul(Math.PI * 2 * FOLIA_FREQ);
  const aa = smoothstep(2.5, 5, float(1 / FOLIA_FREQ).div(max(fwidth(d), 1e-7)));
  return vec3(cos(ph), sin(ph), aa);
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
  /** epicardial fat with its baked thickness (_fath, mm), so its edges fade into the muscle */
  fatEdge?: boolean;
}

export function tissueMaterial(tissue: string, variant: Variant, opts: MaterialOptions = {}): THREE.Material {
  // leaflets and chordae blend between their closed and open shapes in the shader (see morphedLocal)
  const morph = !!opts.morph;
  const key = `${tissue}|${variant}|${opts.beating ? 1 : 0}|${opts.electrical ? 1 : 0}|${opts.perfusion ? 1 : 0}|${opts.cortex ? 1 : 0}|${opts.morph ? 1 : 0}|${opts.fatEdge ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const look = lookFor(tissue);
  const base = tissueColor(tissue);
  const baseNode = uniform(base);
  const ghost = variant === 'ghost';
  const mat = new THREE.MeshSSSNodeMaterial();
  mat.name = key;
  mat.roughness = look.roughness;
  mat.metalness = 0;
  if (look.clearcoat) {
    mat.clearcoat = look.clearcoat;
    mat.clearcoatRoughness = look.clearcoatRoughness ?? 0.2;
  }
  if (look.sheen && !ghost) {
    mat.sheen = look.sheen;
    mat.sheenRoughness = 0.75;
    mat.sheenColor = base.clone().lerp(new THREE.Color('#ffe9dc'), 0.45);
  }

  const sss = look.sss ?? 0.4;
  // light passing through thin parts, reddened by the tissue it crosses
  mat.thicknessDistortionNode = float(0.25);
  mat.thicknessAmbientNode = float(0.04);
  mat.thicknessAttenuationNode = float(0.85);
  mat.thicknessPowerNode = float(2.4);
  mat.thicknessScaleNode = float(1.8);

  // Shared expressions, built once per material: the rest-pose position (so tiling detail stays on
  // the tissue while it moves), the geometric normal, and the fibre waves used by both colour and normal.
  const P = restWorld();
  const geoN = morph ? normalize(modelWorldMatrix.mul(vec4(morphedNormal(), 0)).xyz) : normalWorldGeometry;
  const viewDir = normalize(cameraPosition.sub(positionWorld));
  const fresnel = float(1).sub(abs(dot(normalWorld, viewDir)));
  const scale = look.detailScale ?? 120;
  const detail = ghost ? vec4(0.5) : triplanar(detailNode, scale, P, geoN);
  const across = look.fibers || look.striation ? normalize(cross(fiberWorld(), geoN)) : null;
  const fib = across && !ghost ? fiberWaves(P, across) : null;
  const folia = look.folia && !ghost ? foliaWaves(P) : null;
  const vessels = look.vessels && !ghost ? vesselNet(look.vesselScale ? P.mul(look.vesselScale) : P) : null;
  // smaller patches over the broad mottle, a little bluer where darker (as in a specimen)
  const blotch = look.blotch && !ghost ? mx_noise_float(P.mul(110).add(vec3(4.1, 7.7, 2.3))).add(mx_noise_float(P.mul(260)).mul(0.35)) : null;
  const patches = look.mottle && !ghost ? smoothstep(-0.26, 0.26, mx_noise_float(P.mul(36)).add(mx_noise_float(P.mul(90)).mul(0.45))).mul(look.mottle * 2).add(0.5 - look.mottle) : null;
  // an opened organ: the deeper a surface lies behind the cut, the more it sits in the cavity's shade
  // (albedo, scattering and wrap light alike), so the cut face reads first and the chambers fall away
  const behind = dot(U.section.xyz, positionWorld).add(U.section.w).negate();
  const inside = smoothstep(0.0008, 0.016, behind).mul(U.sectionOn).mul(objClip);
  const cavity = float(1).sub(inside.mul(0.62));
  // Epicardial fat: where it thins out towards its edges the muscle shows through, so it fades into
  // the myocardium instead of ending in a hard line (the edge wanders a little, as real fat does);
  // even where thickest a little of the muscle's colour comes through the translucent fat
  let own: any = vec3(baseNode);
  if (opts.fatEdge) {
    const h = attribute('_fath', 'float').add(mx_noise_float(P.mul(220)).mul(0.25));
    const muscle = tissueColor('myocardium');
    own = mix(vec3(muscle.r, muscle.g, muscle.b).mul(1.3), own, smoothstep(FAT_EDGE[0], FAT_EDGE[1], h).mul(0.8));
  }
  // the colour light picks up in the tissue: its own, or the view's tint / map colour over it
  const tinted = mix(own, objOverride.xyz, objOverride.w);
  // light scattered in muscle comes out redder; in fat it stays a warm yellow
  const scatterTint = tissue === 'fat' ? vec3(1.05, 0.95, 0.7) : vec3(1.15, 0.75, 0.65);
  mat.thicknessColorNode = tinted.mul(scatterTint).mul(sss).mul(cavity);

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

  mat.colorNode = Fn(() => {
    clipping();
    const col = vec3(own).toVar();
    // tissue detail: soft mottling and grain
    const mottle = detail.g.sub(0.5).mul(look.detail * 1.4);
    const grain = detail.b.sub(0.5).mul(look.detail * 0.6);
    col.mulAssign(float(1).add(mottle).add(grain));
    if (patches) col.mulAssign(mix(vec3(0.5, 0.4, 0.5), vec3(1.22, 1.14, 1.1), patches));
    if (blotch) col.mulAssign(mix(vec3(0.8, 0.76, 0.84), vec3(1.14, 1.1, 1.04), smoothstep(-0.32, 0.32, blotch)).sub(1).mul(look.blotch ?? 0).add(1));
    // bundles along the local fibre direction (baked helix angle): grooves darker, crowns a little paler
    if (fib) col.mulAssign(float(1).add(fib.x.mul(0.16)));
    if (look.bump?.map === 'lobule' && !ghost) {
      // fat lobules: faintly paler crowns, slightly warmer creases between them
      const lob = triplanar(detailNode, look.bump.scale, P, geoN).r;
      col.mulAssign(mix(vec3(0.93, 0.9, 0.84), vec3(1.02, 1.02, 1.0), smoothstep(0.15, 0.75, lob)));
    }

    if (look.core) {
      // a glossy vessel wall over a darker, saturated core: face-on the blood shows through
      const facing = pow(float(1).sub(fresnel), 1.4);
      const lum = luminance(col);
      const saturated = mix(vec3(lum), col, 1.35).mul(0.62);
      col.assign(mix(col.mul(1.08), max(saturated, vec3(0)), facing.mul(look.core)));
    }
    if (folia) {
      // folia: the fissures between them are shadowed and a little redder
      const groove = folia.x.mul(0.5).add(0.5);
      col.mulAssign(mix(vec3(1), mix(vec3(0.62, 0.5, 0.48), vec3(1.06, 1.04, 1.02), groove), folia.z.mul(look.folia ?? 1)));
    }
    // colour overrides (cortex maps) with optional diagonal stripes
    const o = objOverride;
    col.assign(mix(col, o.xyz.mul(float(0.88).add(detail.g.mul(0.24))), o.w));
    const o2 = objOverride2;
    const stripe = step(0.5, fract(dot(positionWorld, vec3(0.7, 0.7, 0.2)).mul(260)));
    col.assign(mix(col, o2.xyz, o2.w.mul(stripe)));
    if (opts.cortex) {
      const ctx = attribute('_ctx', 'vec3');
      // sulci darker and a little redder, gyral crowns lighter
      const sulc = smoothstep(0.15, 3.2, ctx.x);
      col.mulAssign(mix(vec3(1.1, 1.08, 1.06), vec3(0.56, 0.44, 0.43), sulc));
      // arterial border zones: a fine hatch in the neighbouring territory's colour, only within
      // a few millimetres of where the territory changes
      If(U.hatchOn.greaterThan(0.5), () => {
        const nbrT = U.terrOf.element(int(TSL.floor(ctx.y.add(0.5)).max(0)));
        const differs = step(0.5, abs(nbrT.sub(objTerr))).mul(step(0.5, nbrT)).mul(step(0.5, objTerr)).mul(step(-0.5, ctx.y));
        const band = float(1).sub(smoothstep(2.0, 6.0, ctx.z));
        // ~1.6 mm hatch, lines a third of the period wide
        const lines = smoothstep(0.55, 0.72, abs(fract(dot(P, vec3(0.62, 0.62, 0.48)).mul(620)).sub(0.5)).mul(2));
        col.assign(mix(col, U.terrColor.element(int(nbrT)), band.mul(differs).mul(lines).mul(0.9)));
      });
    }
    if (vessels) {
      // pial vessels, over any colouring (they lie on top of the cortex): most run along the sulci,
      // where a gyrus turns down into its sulcus (a meandering iso-line of the baked sulcal depth);
      // the rest cross the gyri
      let v = vessels;
      if (opts.cortex) {
        const depth = attribute('_ctx', 'vec3').x;
        const level = depth.sub(float(1.1).add(mx_noise_float(P.mul(60)).mul(1.6)));
        const along = float(1).sub(smoothstep(0, fwidth(depth).mul(1.4).add(0.5), abs(level)));
        const some = smoothstep(-0.12, 0.12, mx_noise_float(P.mul(16).add(vec3(1.3, 9.1, 4.4))));
        v = max(v, along.mul(some));
      }
      col.assign(mix(col, vec3(0.3, 0.035, 0.03), v.mul(0.88 * (look.vessels ?? 1))));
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
    // trabeculae: the inner muscle surface is ridged and shadowed between its columns
    if (fib) col.mulAssign(float(1).add(fib.x.mul(0.22).mul(inside)));
    col.mulAssign(cavity);
    // the Electrical system view lights the conduction system and dims everything around it
    if (tissue !== 'conduction') col.mulAssign(float(1).sub(U.conductionGlow.mul(DIM_AROUND_CONDUCTION)));
    if (look.thin) return col;
    // the inside of a cut shell seen through the section (where no cap covers it): darker tissue
    const cap = col.mul(0.72);
    return select(frontFacing, col, cap);
  })();

  const toView = (n: any) => normalize(cameraViewMatrix.mul(vec4(n, 0)).xyz);
  /** world-space shading normal: fibre striation, folia and the tiling detail normal map */
  const surfaceNormal = (n: any) => {
    let out = n;
    if (fib && across) out = normalize(out.add(across.mul(fib.y.mul((look.striation ?? 1) * 0.5))));
    if (folia) {
      const radial = normalize(P.sub(U.foliaCenter));
      const tangent = normalize(radial.sub(out.mul(dot(radial, out))));
      out = normalize(out.add(tangent.mul(folia.y.mul(folia.z).mul(0.55 * (look.folia ?? 1)))));
    }
    if (look.bump && !ghost) out = bumpNormal(out, P, look.bump);
    return out;
  };
  const detailed = !ghost && (fib || folia || look.bump);
  if (!look.thin) {
    const shading = Fn(() => {
      const capN = normalize(cameraViewMatrix.mul(vec4(U.section.xyz.negate(), 0)).xyz);
      const front = detailed ? toView(surfaceNormal(geoN)) : normalView;
      return select(frontFacing, front, capN);
    })();
    mat.normalNode = shading;
    // the wet coat follows the tissue relief, so highlights break up instead of mirroring a smooth shell
    if (detailed && look.clearcoat) mat.clearcoatNormalNode = shading;
  } else if (look.bump || morph) {
    // thin sheets and cords; when they morph, lit with the blended normal of their current shape
    mat.normalNode = Fn(() => {
      const n = select(frontFacing, geoN, geoN.negate());
      return toView(surfaceNormal(n));
    })();
  }

  const emissiveTerm = Fn(() => {
    const rimEdge = fresnel.pow(2.2);
    const hoverRim = rimEdge.mul(objHover.mul(0.45).add(objSelected.mul(0.3)));
    const e = vec3(U.accent).mul(hoverRim).toVar();
    e.addAssign(vec3(U.accent).mul(objGlow.mul(0.4).mul(rimEdge.add(0.3))));
    if (look.emissive) e.addAssign(vec3(baseNode).mul(look.emissive));
    if (tissue === 'conduction') {
      // lit from within: a hot core and a bright rim (the halo shell adds the glow around it)
      e.addAssign(vec3(baseNode).mul(vec3(1.25, 0.82, 0.22)).mul(U.conductionGlow.mul(rimEdge.mul(0.6).add(0.95))));
    }
    if ((tissue === 'myocardium' || tissue === 'papillary') && opts.electrical && !ghost) {
      // the Purkinje network: a fine glowing mesh just under the ventricular endocardium, over the
      // lower two thirds of both ventricles (the strands of the model's own Purkinje tree run in it)
      If(U.conductionGlow.greaterThan(0.01), () => {
        e.addAssign(purkinjeNet(P).mul(U.conductionGlow));
      });
    }
    if (!ghost && !look.thin && look.wrap) {
      // wrap lighting: the key light reaches past the terminator, reddened by scattering
      const nV = normalView;
      const ndl = dot(nV, keyDirView);
      const w = look.wrap;
      const wrapped = clamp(ndl.add(w).div(1 + w), 0, 1);
      const extra = max(wrapped.sub(max(ndl, 0)), 0);
      e.addAssign(tinted.mul(tissue === 'fat' ? vec3(1.0, 0.85, 0.55) : vec3(1.0, 0.5, 0.4)).mul(extra.mul(w * 0.55)).mul(U.softLight).mul(cavity));
      // a warm rim from the light behind, only on the silhouette it faces
      const rimFacing = clamp(dot(normalize(vec3(nV.x, nV.y, 0).add(vec3(0, 0, 0.0001))), normalize(vec3(rimDirView.x, rimDirView.y, 0))), 0, 1);
      e.addAssign(mix(tinted, vec3(1, 0.88, 0.8), 0.45).mul(pow(fresnel, 2.6).mul(rimFacing).mul(0.28)).mul(U.softLight).mul(cavity));
    }
    if (look.fill) {
      // the camera-relative key light sits above, left and in front of the viewer (see engine.ts)
      const nV = toView(select(frontFacing, geoN, geoN.negate()));
      const facing = mix(float(0.68), float(1), abs(nV.z));
      const lit = clamp(dot(nV, keyDirView), 0, 1);
      e.addAssign(tinted.mul(facing.mul(pow(float(1).sub(lit), 1.5)).mul(look.fill)).mul(cavity));
    }
    // moist serous film: a warm sky-lit fresnel rim
    if (look.rim) e.addAssign(vec3(0.95, 0.9, 0.86).mul(pow(fresnel, 3.5).mul(look.rim)));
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
  const emissive: any = emissiveTerm();
  // the tissue around a lit conduction system is dimmed (its own glow too)
  mat.emissiveNode = tissue === 'conduction' ? emissive : emissive.mul(float(1).sub(U.conductionGlow.mul(DIM_AROUND_CONDUCTION * 0.6)));

  if (opts.beating || morph) mat.positionNode = opts.beating ? beatingPosition(morph ? morphedLocal() : positionLocal) : morphedLocal();

  if (ghost) {
    mat.transparent = true;
    mat.depthWrite = false;
    mat.side = THREE.FrontSide;
    // a coloured ghost of cortex (a lobe ghosted over the insula) keeps a veil of its colour, so it still reads
    const veil = opts.cortex ? objOverride.w.mul(0.3) : float(0);
    mat.opacityNode = fresnel.pow(1.6).mul(0.5).add(0.035).add(veil).mul(U.ghostStrength);
  } else if (look.transparent) {
    mat.transparent = true;
    mat.depthWrite = false;
    // the serous films are seen from their free side only: the epicardium from outside (its far side
    // would double the haze in the grooves) and the endocardium from the cavity (its other face lies
    // on the muscle and would z-fight with it)
    mat.side = tissue === 'epicardium' || tissue === 'endocardium' ? THREE.FrontSide : THREE.DoubleSide;
    mat.opacityNode = tissue === 'epicardium' ? float(look.transparent).add(pow(fresnel, 3).mul(0.16)) : float(look.transparent).add(fresnel.mul(0.25));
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
  // CSF fills the ventricles and subarachnoid space, so its cut shows as fluid. Leaflets are under a
  // millimetre thick: a cap would only outline their cut edge in a bright rim.
  return !look.thin && (!look.transparent || tissue === 'csf');
}

const stencilCache = new Map<string, THREE.Material>();

/** Which cut a cap belongs to: the main section (``a``) or the second cut (``b``, slab back or trim). */
export type CapPlane = 'a' | 'b';

/**
 * Invisible pass over a structure's kept half that flips one stencil bit per
 * surface crossed: where the bit ends up set, the section plane lies inside
 * the structure. ``beating`` applies the same wall motion as the tissue.
 * Each cut counts the structure clipped by itself alone: whether a point of a
 * plane lies inside a solid does not depend on the other cut.
 */
export function capStencilMaterial(beating: boolean, morph = false, which: CapPlane = 'a'): THREE.Material {
  const key = `${beating ? 'b' : 's'}${morph ? 'm' : ''}${which}`;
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
  const plane = which === 'a' ? U.section : U.slab;
  mat.colorNode = Fn(() => {
    const side = dot(plane.xyz, positionWorld).add(plane.w);
    If(side.greaterThan(0), () => {
      Discard();
    });
    return vec4(0, 0, 0, 1);
  })();
  stencilCache.set(key, mat);
  return mat;
}

/**
 * Clears the cap stencil bit over the whole screen between the two cuts' caps: a cap that the
 * other cut clips leaves its stencil bits behind where it was discarded.
 */
export function stencilClearMaterial(): THREE.Material {
  const mat = new THREE.MeshBasicNodeMaterial();
  mat.colorWrite = false;
  mat.depthWrite = false;
  mat.depthTest = false;
  mat.side = THREE.DoubleSide;
  mat.stencilWrite = true;
  mat.stencilRef = 0;
  mat.stencilFunc = THREE.AlwaysStencilFunc;
  mat.stencilWriteMask = 1;
  mat.stencilFail = THREE.ReplaceStencilOp;
  mat.stencilZFail = THREE.ReplaceStencilOp;
  mat.stencilZPass = THREE.ReplaceStencilOp;
  mat.vertexNode = vec4(positionGeometry.xy, 0, 1);
  mat.colorNode = vec4(0, 0, 0, 1);
  return mat;
}

/**
 * Colour of tissue where it is cut. Grey matter on a cut is darker and greyer than the pial
 * surface; the muscle is a deeper, wetter red than its epicardial face.
 */
const CUT_COLOR: Record<string, string> = {
  myocardium: '#a3423a',
  papillary: '#a3423a',
  'atrial-wall': '#a64a3e',
  fat: '#e3cd98',
  cortex: '#b48f84',
  'cerebellar-cortex': '#b0887d',
  'white-matter': '#eee5d4',
  nucleus: '#b99389',
  brainstem: '#e2d3c1',
  'great-artery': '#dcb0a2',
  'pulmonary-artery': '#d6aa9d'
};
const MUSCLE_CUT = new Set(['myocardium', 'papillary', 'atrial-wall']);
const GREY_CUT = new Set(['cortex', 'cerebellar-cortex', 'nucleus']);

/**
 * The cap itself: a plane drawn only where the stencil bit is set, then cleared for the next group.
 * It is shaded as cut tissue: muscle shows its fibres (circumferential round the left-ventricular
 * axis in a short-axis cut, running along the wall in a long-axis cut), grey matter a fine stipple,
 * white matter faint tracts, fat its lobules, all under a wet, slightly glossy surface.
 */
export function capPlaneMaterial(tissue: string, which: CapPlane = 'a'): THREE.Material {
  const base = new THREE.Color(CUT_COLOR[tissue] ?? config.tissue[tissue] ?? '#b0a0a0').lerp(new THREE.Color('#ffffff'), CUT_COLOR[tissue] ? 0 : 0.08);
  const mat = new THREE.MeshPhysicalNodeMaterial({ color: base, roughness: 0.66, metalness: 0, clearcoat: 0.16, clearcoatRoughness: 0.3 });
  mat.side = THREE.DoubleSide;
  mat.stencilWrite = true;
  mat.stencilRef = 0;
  mat.stencilFunc = THREE.NotEqualStencilFunc;
  mat.stencilFuncMask = 1;
  mat.stencilWriteMask = 1;
  mat.stencilFail = THREE.KeepStencilOp;
  mat.stencilZFail = THREE.ZeroStencilOp;
  mat.stencilZPass = THREE.ZeroStencilOp;
  const p = positionWorld;
  const own = which === 'a' ? U.section : U.slab;
  const other = which === 'a' ? U.slab : U.section;
  const otherOn = which === 'a' ? U.slabOn : U.sectionOn;
  const n = own.xyz;
  const detail = triplanar(detailNode, 120, p, normalWorld);
  let col: any = vec3(base.r, base.g, base.b).mul(float(1).add(detail.g.sub(0.5).mul(0.2)));
  if (MUSCLE_CUT.has(tissue)) {
    // a frame in the cut: the fibre direction (circumferential tilted towards the long axis by the
    // helix) projected onto the plane, and the in-plane direction across it
    const rel = p.sub(U.lvApex);
    const axis = U.lvAxis;
    const radial = normalize(rel.sub(axis.mul(dot(rel, axis))).add(vec3(0.0001, 0, 0)));
    const circ = normalize(cross(axis, radial));
    const fibre = circ.mul(0.8).add(axis.mul(0.6));
    const along = normalize(fibre.sub(n.mul(dot(fibre, n))).add(vec3(0, 0.0001, 0)));
    const acrossDir = normalize(cross(n, along));
    const warp = mx_noise_float(p.mul(140)).mul(0.0012);
    const q = vec3(dot(rel, along).mul(70), dot(rel, acrossDir).add(warp).mul(760), 0.5);
    const streak = mx_noise_float(q).mul(0.5).add(0.5);
    const fine = mx_noise_float(q.mul(vec3(2.3, 2.6, 1)).add(vec3(1.7, 4.2, 0))).mul(0.5).add(0.5);
    col = col.mul(mix(vec3(0.6, 0.52, 0.52), vec3(1.16, 1.1, 1.08), streak.mul(0.7).add(fine.mul(0.3))));
  } else if (GREY_CUT.has(tissue)) {
    // grey matter: a fine stipple of cell bodies and capillaries
    const speck = mx_noise_float(p.mul(2400)).mul(0.5).add(0.5);
    const soft = mx_noise_float(p.mul(260)).mul(0.5).add(0.5);
    col = col.mul(float(0.9).add(speck.mul(0.12)).add(soft.mul(0.08)));
  } else if (tissue === 'white-matter' || tissue === 'brainstem') {
    const tract = mx_noise_float(p.mul(vec3(90, 420, 160))).mul(0.5).add(0.5);
    col = col.mul(float(0.95).add(tract.mul(0.07)));
  } else if (tissue === 'fat') {
    const lob = triplanar(detailNode, 30, p, normalWorld).r;
    col = col.mul(mix(vec3(0.84, 0.76, 0.6), vec3(1.04, 1.03, 1.0), smoothstep(0.15, 0.75, lob)));
  }
  const shaded = col;
  // a cap ends where the other cut begins
  mat.colorNode = Fn(() => {
    If(otherOn.greaterThan(0.5).and(dot(other.xyz, p).add(other.w).greaterThan(0)), () => {
      Discard();
    });
    return shaded.mul(float(1).sub(U.conductionGlow.mul(DIM_AROUND_CONDUCTION)));
  })();
  return mat;
}

/** The surface of a structure seen only where it is cut: not drawn at all (its caps still are). */
let sectionOnlyMat: THREE.Material | null = null;
export function sectionOnlyMaterial(): THREE.Material {
  if (sectionOnlyMat) return sectionOnlyMat;
  const m = new THREE.MeshBasicNodeMaterial();
  m.colorWrite = false;
  m.depthWrite = false;
  m.depthTest = true;
  m.name = 'section-only';
  sectionOnlyMat = m;
  return m;
}

/** Plain unlit material for schematic tubes, particles and handles. */
export function flatMaterial(color: string, opacity = 1): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(color), transparent: opacity < 1, opacity });
  return m;
}
