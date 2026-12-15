import type { Side } from '../types';

/**
 * Lesion tables for the Pathways mode: where a lesion can be placed on the
 * visual or corticospinal pathway and the deficit it produces.
 *
 * Each site lists the structure IDs where a click places it (`structures`)
 * and the pathway landmark it sits on (`region`). The landmarks are the
 * points in the brain manifest (`meta.visual.l|r`, `meta.chiasm`,
 * `meta.motor.l|r`). `region.side` picks the `l` or `r` path, which is keyed
 * by the side of origin: the eye/hemisphere for the visual path and the
 * hemisphere for the motor path. Below the pyramidal decussation the
 * right-hemisphere motor path runs in the left half of the spinal cord, so a
 * left lateral corticospinal tract lesion sits on the `r` path.
 *
 * Sides are the patient's. Visual fields are described as the patient sees
 * them: the nasal field of the left eye lies in the right half of the visual
 * field, and the temporal field of the left eye in the left half.
 */

export type Pathway = 'visual' | 'motor';
export type VisualMark = 'nerve' | 'chiasm' | 'tract' | 'lgn' | 'meyer' | 'dorsal' | 'central' | 'calcarine';
export type MotorMark = 'cortex' | 'corona' | 'plic' | 'crus' | 'pons' | 'pyramid' | 'decussation' | 'lateralCST';

/** One quadrant of one eye's visual field. `spared-macula`: lost except for the central (macular) field. */
export type FieldStatus = 'seen' | 'lost' | 'spared-macula';

export interface EyeField {
  temporalSuperior: FieldStatus;
  temporalInferior: FieldStatus;
  nasalSuperior: FieldStatus;
  nasalInferior: FieldStatus;
}

export interface VisualDeficit {
  name: string;
  leftEye: EyeField;
  rightEye: EyeField;
}

export interface VisualLesion {
  id: string;
  label: string;
  /** Side of the lesion; null for the chiasm. */
  side: Side | null;
  /** Structure IDs where a click places this lesion (several sites can share one mesh). */
  structures: string[];
  region: { pathway: 'visual'; mark: VisualMark; side?: Side };
  explanation: string;
  deficit: VisualDeficit;
}

/**
 * Distribution of weakness. `face` always means the lower face: the part of
 * the facial nucleus that supplies the upper face receives corticobulbar
 * input from both hemispheres, so a unilateral upper motor neuron lesion
 * spares the forehead.
 * - `face-arm-leg`: face, arm and leg
 * - `arm-face`: face and arm, leg spared or much less affected
 * - `leg`: leg only
 * - `arm-leg`: arm and leg, face spared
 */
export type WeaknessDistribution = 'face-arm-leg' | 'arm-face' | 'leg' | 'arm-leg';

export interface MotorDeficit {
  name: string;
  weakSide: Side;
  /** Weak side relative to the lesion. */
  relation: 'contralateral' | 'ipsilateral';
  distribution: WeaknessDistribution;
  /** Upper motor neuron signs expected on the weak side once the acute phase has passed. */
  umnSigns: string[];
}

export interface MotorLesion {
  id: string;
  label: string;
  side: Side;
  /** Above the pyramidal decussation: weakness is contralateral. */
  aboveDecussation: boolean;
  /** Structure IDs where a click places this lesion; empty where the model has no mesh (spinal cord). */
  structures: string[];
  region: { pathway: 'motor'; mark: MotorMark; side: Side };
  explanation: string;
  deficit: MotorDeficit;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

const opposite = (side: Side): Side => (side === 'left' ? 'right' : 'left');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ab = (side: Side) => (side === 'left' ? 'l' : 'r');

function eye(temporalSuperior: FieldStatus, temporalInferior: FieldStatus, nasalSuperior: FieldStatus, nasalInferior: FieldStatus): EyeField {
  return { temporalSuperior, temporalInferior, nasalSuperior, nasalInferior };
}

const NORMAL = eye('seen', 'seen', 'seen', 'seen');
const BLIND = eye('lost', 'lost', 'lost', 'lost');

/**
 * Homonymous defect in one half of the visual field. The right half of the
 * visual field is the left eye's nasal field plus the right eye's temporal
 * field; the left half is the left eye's temporal field plus the right eye's
 * nasal field.
 */
function homonymous(
  fieldSide: Side,
  part: 'whole' | 'superior' | 'inferior',
  status: Exclude<FieldStatus, 'seen'>
): Pick<VisualDeficit, 'leftEye' | 'rightEye'> {
  const sup: FieldStatus = part === 'inferior' ? 'seen' : status;
  const inf: FieldStatus = part === 'superior' ? 'seen' : status;
  const affected = (temporal: boolean) => (temporal ? eye(sup, inf, 'seen', 'seen') : eye('seen', 'seen', sup, inf));
  return fieldSide === 'right'
    ? { leftEye: affected(false), rightEye: affected(true) }
    : { leftEye: affected(true), rightEye: affected(false) };
}

/* -------------------------------------------------------------------------- */
/* Visual pathway                                                              */
/* -------------------------------------------------------------------------- */

function opticNerve(side: Side): VisualLesion {
  return {
    id: `${side}-optic-nerve`,
    label: `${cap(side)} optic nerve`,
    side,
    structures: [`brain.${ab(side)}.optic-nerve`],
    region: { pathway: 'visual', mark: 'nerve', side },
    explanation: `Every fiber from the ${side} eye runs in the ${side} optic nerve, so a complete lesion in front of the chiasm blinds that eye and leaves the other eye's field intact. Light shone into the blind eye produces no pupillary constriction in either eye, while light shone into the other eye still constricts both pupils (an afferent pupillary defect).`,
    deficit: {
      name: `${cap(side)} monocular blindness`,
      leftEye: side === 'left' ? BLIND : NORMAL,
      rightEye: side === 'right' ? BLIND : NORMAL
    }
  };
}

const chiasm: VisualLesion = {
  id: 'optic-chiasm',
  label: 'Optic chiasm (central)',
  side: null,
  structures: ['brain.optic-chiasm'],
  region: { pathway: 'visual', mark: 'chiasm' },
  explanation:
    'A lesion of the center of the chiasm interrupts the crossing fibers from the nasal half of each retina, which see the temporal visual fields, while the uncrossed temporal fibers at the sides are spared. A pituitary adenoma compressing the chiasm from below affects the inferior crossing fibers first, so the defect typically begins in the upper temporal fields.',
  deficit: {
    name: 'Bitemporal hemianopia',
    leftEye: eye('lost', 'lost', 'seen', 'seen'),
    rightEye: eye('lost', 'lost', 'seen', 'seen')
  }
};

function opticTract(side: Side): VisualLesion {
  const field = opposite(side);
  return {
    id: `${side}-optic-tract`,
    label: `${cap(side)} optic tract`,
    side,
    structures: [`brain.${ab(side)}.optic-tract`],
    region: { pathway: 'visual', mark: 'tract', side },
    explanation: `The ${side} optic tract carries uncrossed fibers from the temporal retina of the ${side} eye and crossed fibers from the nasal retina of the ${field} eye, which together see the ${field} half of the visual field. A complete lesion therefore causes a ${field} homonymous hemianopia; tract lesions are often incomplete and incongruous.`,
    deficit: { name: `${cap(field)} homonymous hemianopia`, ...homonymous(field, 'whole', 'lost') }
  };
}

function lateralGeniculate(side: Side): VisualLesion {
  const field = opposite(side);
  return {
    id: `${side}-lateral-geniculate-body`,
    label: `${cap(side)} lateral geniculate body`,
    side,
    structures: [`brain.${ab(side)}.lateral-geniculate-body`],
    region: { pathway: 'visual', mark: 'lgn', side },
    explanation: `The ${side} lateral geniculate body receives the ${side} optic tract, which represents the ${field} half of the visual field from both eyes. Destruction of the whole nucleus causes a ${field} homonymous hemianopia; partial infarcts, in the territory of the anterior choroidal or lateral posterior choroidal artery, can instead produce sector-shaped homonymous defects.`,
    deficit: { name: `${cap(field)} homonymous hemianopia`, ...homonymous(field, 'whole', 'lost') }
  };
}

function meyerLoop(side: Side): VisualLesion {
  const field = opposite(side);
  return {
    id: `${side}-meyer-loop`,
    label: `${cap(side)} Meyer’s loop (temporal optic radiation)`,
    side,
    structures: [`brain.${ab(side)}.optic-radiation`],
    region: { pathway: 'visual', mark: 'meyer', side },
    explanation: `Fibers from the inferior retina, which see the upper visual field, loop forward around the temporal horn of the lateral ventricle into the temporal lobe (Meyer’s loop) before running back to the lower bank of the calcarine sulcus. A lesion of the ${side} temporal lobe, for example after anterior temporal lobectomy, therefore causes a ${field} superior homonymous quadrantanopia.`,
    deficit: { name: `${cap(field)} superior homonymous quadrantanopia (“pie in the sky”)`, ...homonymous(field, 'superior', 'lost') }
  };
}

function parietalRadiation(side: Side): VisualLesion {
  const field = opposite(side);
  return {
    id: `${side}-parietal-optic-radiation`,
    label: `${cap(side)} parietal (dorsal) optic radiation`,
    side,
    structures: [`brain.${ab(side)}.optic-radiation`],
    region: { pathway: 'visual', mark: 'dorsal', side },
    explanation: `Fibers from the superior retina, which see the lower visual field, run more directly back through the deep parietal white matter to the upper bank of the calcarine sulcus. A deep lesion of the ${side} parietal lobe therefore causes a ${field} inferior homonymous quadrantanopia.`,
    deficit: { name: `${cap(field)} inferior homonymous quadrantanopia (“pie on the floor”)`, ...homonymous(field, 'inferior', 'lost') }
  };
}

function wholeRadiation(side: Side): VisualLesion {
  const field = opposite(side);
  return {
    id: `${side}-optic-radiation`,
    label: `${cap(side)} optic radiation (whole)`,
    side,
    structures: [`brain.${ab(side)}.optic-radiation`],
    region: { pathway: 'visual', mark: 'central', side },
    explanation: `A lesion interrupting the whole ${side} optic radiation, such as a large tumor or hemorrhage in the deep temporoparietal white matter, causes a ${field} homonymous hemianopia. The further back along the pathway a lesion lies, the more congruous (alike in the two eyes) the defect tends to be.`,
    deficit: { name: `${cap(field)} homonymous hemianopia`, ...homonymous(field, 'whole', 'lost') }
  };
}

function primaryVisualCortex(side: Side): VisualLesion {
  const field = opposite(side);
  return {
    id: `${side}-primary-visual-cortex`,
    label: `${cap(side)} primary visual cortex (PCA infarct)`,
    side,
    structures: [`brain.${ab(side)}.cuneus`, `brain.${ab(side)}.lingual-gyrus`],
    region: { pathway: 'visual', mark: 'calcarine', side },
    explanation: `Occlusion of the ${side} posterior cerebral artery infarcts the calcarine cortex and causes a congruous ${field} homonymous hemianopia. Central vision is often spared. The usual explanation is that the occipital pole, where the macula is represented, also receives collateral supply from branches of the middle cerebral artery, although the mechanism is debated.`,
    deficit: { name: `${cap(field)} homonymous hemianopia with macular sparing`, ...homonymous(field, 'whole', 'spared-macula') }
  };
}

const SIDES: Side[] = ['left', 'right'];
const bothSides = (make: (side: Side) => VisualLesion) => SIDES.map(make);

/** Visual pathway lesion sites, from the eye to the cortex. */
export const visualLesions: VisualLesion[] = [
  ...bothSides(opticNerve),
  chiasm,
  ...bothSides(opticTract),
  ...bothSides(lateralGeniculate),
  ...bothSides(meyerLoop),
  ...bothSides(parietalRadiation),
  ...bothSides(wholeRadiation),
  ...bothSides(primaryVisualCortex)
];

/* -------------------------------------------------------------------------- */
/* Motor pathway (corticospinal tract)                                         */
/* -------------------------------------------------------------------------- */

const UMN = {
  spasticity: 'Spasticity (velocity-dependent increase in tone), developing over days to weeks, often after an initial flaccid phase',
  hyperreflexia: 'Hyperreflexia',
  babinski: 'Extensor plantar response (Babinski sign)',
  drift: 'Pronator drift of the outstretched arm',
  noLmn: 'No early muscle wasting or fasciculations'
} as const;

/** The usual upper motor neuron signs; pronator drift only where the arm is weak. */
function umnSigns(armWeak: boolean): string[] {
  return [UMN.spasticity, UMN.hyperreflexia, UMN.babinski, ...(armWeak ? [UMN.drift] : []), UMN.noLmn];
}

function contralateral(side: Side, distribution: WeaknessDistribution, name: (weak: string) => string, signs: string[]): MotorDeficit {
  const weakSide = opposite(side);
  return { name: name(cap(weakSide)), weakSide, relation: 'contralateral', distribution, umnSigns: signs };
}

function motorCortexArm(side: Side): MotorLesion {
  const weak = opposite(side);
  return {
    id: `${side}-motor-cortex-arm`,
    label: `${cap(side)} primary motor cortex, lateral convexity (face and arm areas)`,
    side,
    aboveDecussation: true,
    structures: [`brain.${ab(side)}.precentral-gyrus`],
    region: { pathway: 'motor', mark: 'cortex', side },
    explanation: `The lateral part of the precentral gyrus represents the ${weak} face (lowest, near the lateral sulcus), hand and arm; the leg is represented on the medial surface. A lesion here, typically an infarct of the superior division of the ${side} middle cerebral artery, weakens the ${weak} lower face and arm and spares the leg or affects it much less. A small lesion of the hand area can weaken the ${weak} hand alone.`,
    deficit: contralateral(side, 'arm-face', (w) => `${w} face and arm weakness (leg spared)`, umnSigns(true))
  };
}

function motorCortexLeg(side: Side): MotorLesion {
  const weak = opposite(side);
  return {
    id: `${side}-motor-cortex-leg`,
    label: `${cap(side)} primary motor cortex, medial surface (leg area)`,
    side,
    aboveDecussation: true,
    structures: [`brain.${ab(side)}.paracentral-lobule-anterior`],
    region: { pathway: 'motor', mark: 'cortex', side },
    explanation: `The anterior part of the paracentral lobule, on the medial surface, represents the ${weak} leg and foot. A lesion here, classically an infarct in the territory of the ${side} anterior cerebral artery, weakens the ${weak} leg with relative sparing of the face and arm.`,
    deficit: contralateral(side, 'leg', (w) => `${w} leg weakness (monoparesis)`, umnSigns(false))
  };
}

function coronaRadiata(side: Side): MotorLesion {
  const weak = opposite(side);
  return {
    id: `${side}-corona-radiata`,
    label: `${cap(side)} corona radiata`,
    side,
    aboveDecussation: true,
    structures: [`brain.${ab(side)}.cerebral-white-matter`],
    region: { pathway: 'motor', mark: 'corona', side },
    explanation: `In the corona radiata the descending corticospinal and corticobulbar fibers converge from the cortex toward the internal capsule but are still spread over a wide area. A lesion interrupting all of them causes weakness of the ${weak} lower face, arm and leg; because the fibers are spread out, smaller lesions here can weaken only part of the body.`,
    deficit: contralateral(side, 'face-arm-leg', (w) => `${w} hemiparesis (face, arm and leg)`, umnSigns(true))
  };
}

function internalCapsule(side: Side): MotorLesion {
  const weak = opposite(side);
  return {
    id: `${side}-internal-capsule`,
    label: `${cap(side)} internal capsule, posterior limb`,
    side,
    aboveDecussation: true,
    structures: [`brain.${ab(side)}.cerebral-white-matter`],
    region: { pathway: 'motor', mark: 'plic', side },
    explanation: `In the posterior limb of the internal capsule, between the thalamus and the lentiform nucleus, the descending motor fibers for the whole ${weak} side of the body are tightly packed. A small lacunar infarct here, from occlusion of a perforating artery such as a lenticulostriate branch of the middle cerebral artery or the anterior choroidal artery, can cause pure motor hemiparesis of the ${weak} lower face, arm and leg.`,
    deficit: contralateral(side, 'face-arm-leg', (w) => `${w} hemiparesis (face, arm and leg)`, umnSigns(true))
  };
}

function crusCerebri(side: Side): MotorLesion {
  const weak = opposite(side);
  return {
    id: `${side}-crus-cerebri`,
    label: `${cap(side)} cerebral crus (midbrain)`,
    side,
    aboveDecussation: true,
    structures: [`brain.${ab(side)}.crus-cerebri`],
    region: { pathway: 'motor', mark: 'crus', side },
    explanation: `The corticospinal and corticobulbar fibers run in the middle part of the cerebral crus, above both the pyramidal decussation and the crossing of the corticobulbar fibers to the facial nucleus, so a lesion causes ${weak} hemiparesis including the lower face. A ventral midbrain lesion that also involves the emerging oculomotor nerve fibers adds a ${side} oculomotor palsy (Weber syndrome).`,
    deficit: contralateral(side, 'face-arm-leg', (w) => `${w} hemiparesis (face, arm and leg)`, umnSigns(true))
  };
}

function basilarPons(side: Side): MotorLesion {
  const weak = opposite(side);
  return {
    id: `${side}-basilar-pons`,
    label: `${cap(side)} basilar pons (above the facial nucleus)`,
    side,
    aboveDecussation: true,
    structures: [`brain.${ab(side)}.basilar-pons`],
    region: { pathway: 'motor', mark: 'pons', side },
    explanation: `In the basilar pons the corticospinal fibers are broken into bundles by the pontine nuclei and the crossing pontocerebellar fibers. A lesion of the ${side} basilar pons in its upper or middle part, above the facial nucleus, causes ${weak} hemiparesis that includes the lower face. Lower in the pons a lesion can also involve the fibers of the abducens or facial nerve, adding a ${side} cranial nerve palsy to the ${weak} hemiparesis.`,
    deficit: contralateral(side, 'face-arm-leg', (w) => `${w} hemiparesis (face, arm and leg)`, umnSigns(true))
  };
}

function medullaryPyramid(side: Side): MotorLesion {
  const weak = opposite(side);
  return {
    id: `${side}-medullary-pyramid`,
    label: `${cap(side)} medullary pyramid (above the decussation)`,
    side,
    aboveDecussation: true,
    structures: [`brain.${ab(side)}.medullary-pyramid`],
    region: { pathway: 'motor', mark: 'pyramid', side },
    explanation: `The pyramid carries the corticospinal fibers just before most of them cross in the pyramidal decussation, so a lesion weakens the ${weak} arm and leg; the face is spared because the corticobulbar fibers to the facial nucleus have already left the pathway in the pons. In the rare lesions confined to the pyramid, weakness and an extensor plantar response are prominent, while spasticity and hyperreflexia are usually less marked than after lesions higher up, which also interrupt other descending fibers. In medial medullary syndrome the lesion also involves the ${side} hypoglossal fibers (${side} tongue weakness) and medial lemniscus (${weak} loss of position and vibration sense).`,
    deficit: contralateral(side, 'arm-leg', (w) => `${w} hemiparesis sparing the face`, [UMN.babinski, UMN.drift, UMN.noLmn])
  };
}

function lateralCorticospinal(side: Side): MotorLesion {
  return {
    id: `${side}-lateral-corticospinal-tract`,
    label: `${cap(side)} lateral corticospinal tract, upper cervical cord (below the decussation)`,
    side,
    aboveDecussation: false,
    structures: [],
    // The tract in the left half of the cord comes from the right hemisphere.
    region: { pathway: 'motor', mark: 'lateralCST', side: opposite(side) },
    explanation: `Below the pyramidal decussation the lateral corticospinal tract descends on the same side as the muscles it controls, so a lesion of the ${side} tract causes ${side} weakness below the level of the lesion. In the upper cervical cord, above C5, this includes the arm and the leg; the face is spared. A hemisection of the cord (Brown-Séquard syndrome) adds ${side} loss of position and vibration sense and ${opposite(side)} loss of pain and temperature sensation below the lesion.`,
    deficit: {
      name: `${cap(side)} hemiparesis sparing the face (ipsilateral)`,
      weakSide: side,
      relation: 'ipsilateral',
      distribution: 'arm-leg',
      umnSigns: umnSigns(true)
    }
  };
}

/** Corticospinal pathway lesion sites, from the cortex to the spinal cord. */
export const motorLesions: MotorLesion[] = [
  motorCortexArm,
  motorCortexLeg,
  coronaRadiata,
  internalCapsule,
  crusCerebri,
  basilarPons,
  medullaryPyramid,
  lateralCorticospinal
].flatMap((make) => SIDES.map(make));

/* -------------------------------------------------------------------------- */
/* Lookups                                                                     */
/* -------------------------------------------------------------------------- */

const visualById = new Map(visualLesions.map((l) => [l.id, l]));
const motorById = new Map(motorLesions.map((l) => [l.id, l]));

export function visualLesionById(id: string): VisualLesion | undefined {
  return visualById.get(id);
}

export function motorLesionById(id: string): MotorLesion | undefined {
  return motorById.get(id);
}

/** Lesion sites placed by clicking a structure (several sites can share one mesh, e.g. the optic radiation). */
export function lesionAt(structureId: string, pathway: 'visual'): VisualLesion[];
export function lesionAt(structureId: string, pathway: 'motor'): MotorLesion[];
export function lesionAt(structureId: string, pathway: Pathway): VisualLesion[] | MotorLesion[];
export function lesionAt(structureId: string, pathway: Pathway): VisualLesion[] | MotorLesion[] {
  return pathway === 'visual'
    ? visualLesions.filter((l) => l.structures.includes(structureId))
    : motorLesions.filter((l) => l.structures.includes(structureId));
}
