/**
 * Guided tours. Each step sets the organ, mode, camera view, highlighted
 * structures, layer states and section plane; fields left out keep their
 * current value, and `plane: null` clears the section plane.
 */

export type TourMode = 'explore' | 'cycle' | 'flow' | 'electrical' | 'csf' | 'neuron' | 'pathways';
export type CyclePhase = 'atrial-systole' | 'isovolumic-contraction' | 'ejection' | 'isovolumic-relaxation' | 'rapid-filling' | 'diastasis';

export interface TourStep {
  title: string;
  /** 2–4 sentences. */
  body: string;
  organ: 'heart' | 'brain';
  mode: TourMode;
  /** View ID from the config. */
  view?: string;
  /** Structure IDs to frame and highlight. */
  focus?: string[];
  layers?: Record<string, 'on' | 'off' | 'ghost'>;
  /** Section plane ID from the config; null clears it. */
  plane?: string | null;
  cyclePhase?: CyclePhase;
  pathway?: 'visual' | 'motor';
}

export interface Tour {
  id: string;
  title: string;
  summary: string;
  organ: 'heart' | 'brain';
  steps: TourStep[];
}

const MITRAL = ['heart.mitral.anterior-cusp', 'heart.mitral.posterior-cusp'];
const AORTIC = ['heart.aortic.right-cusp', 'heart.aortic.left-cusp', 'heart.aortic.posterior-cusp'];

const heartWall: Tour = {
  id: 'heart-wall-layers',
  title: 'Layers of the heart wall',
  summary:
    'From the fibrous pericardium to the endocardium: the pericardial sac and cavity, the epicardium and its fat, the myocardium and its fiber architecture, and the lining of the chambers.',
  organ: 'heart',
  steps: [
    {
      title: 'Fibrous pericardium',
      body: 'The heart lies in the middle mediastinum inside a double-layered sac. Its tough outer layer, the fibrous pericardium, is fused below with the central tendon of the diaphragm and blends above with the outer coat (adventitia) of the great vessels. Because it stretches little, it anchors the heart and limits sudden overfilling.',
      organ: 'heart',
      mode: 'explore',
      view: 'anterior',
      focus: ['heart.pericardium.fibrous'],
      layers: { pericardium: 'on', 'great-vessels': 'on', epicardium: 'on' },
      plane: null
    },
    {
      title: 'Serous pericardium and the pericardial cavity',
      body: 'The fibrous sac is lined by the parietal layer of serous pericardium, which reflects around the roots of the great vessels to become the visceral layer, or epicardium, on the surface of the heart. The narrow space between the two serous layers is the pericardial cavity, which normally holds only a thin film of serous fluid that lets the beating heart move with little friction. Fluid or blood accumulating rapidly in this space compresses the heart (cardiac tamponade).',
      organ: 'heart',
      mode: 'explore',
      view: 'anterior',
      focus: ['heart.pericardium.serous-parietal', 'heart.epicardium'],
      layers: { pericardium: 'on', epicardium: 'on' },
      plane: 'four-chamber'
    },
    {
      title: 'Epicardium and subepicardial fat',
      body: 'The epicardium is a single layer of mesothelial cells on a thin layer of connective tissue, adherent to the outer surface of the myocardium. Beneath it, fat collects mainly in the coronary (atrioventricular) and interventricular grooves, around the main coronary arteries and cardiac veins.',
      organ: 'heart',
      mode: 'explore',
      view: 'anterior',
      focus: ['heart.epicardium', 'heart.epicardial-fat'],
      layers: { pericardium: 'off', epicardium: 'on', coronary: 'on' },
      plane: null
    },
    {
      title: 'Coronary vessels in the grooves',
      body: 'The main coronary arteries and veins run on the surface of the heart, embedded in the subepicardial fat: the right coronary artery and the circumflex branch in the coronary groove, and the interventricular branches in the interventricular grooves. Their branches penetrate the myocardium from the outside in, so the innermost, subendocardial layer is the part of the wall most vulnerable to ischemia.',
      organ: 'heart',
      mode: 'explore',
      view: 'coronary',
      focus: ['heart.coronary.rca', 'heart.coronary.circumflex', 'heart.coronary.lad', 'heart.vein.great-cardiac'],
      layers: { pericardium: 'off', epicardium: 'ghost', coronary: 'on', myocardium: 'on' },
      plane: null
    },
    {
      title: 'Myocardium',
      body: 'The myocardium is the thick middle layer of cardiac muscle. In this short-axis section the left ventricular wall is roughly two to three times as thick as the right, because the left ventricle pumps against the much higher systemic pressure. The interventricular septum is curved, convex toward the right ventricle, so the left ventricle is round in cross-section and the right ventricle crescent-shaped.',
      organ: 'heart',
      mode: 'explore',
      focus: ['heart.lv.myocardium', 'heart.rv.myocardium', 'heart.septum.muscular'],
      layers: { pericardium: 'off', epicardium: 'off', coronary: 'off', myocardium: 'on' },
      plane: 'sax-papillary'
    },
    {
      title: 'Fiber orientation in the ventricular wall',
      body: 'The direction of the muscle fibers changes gradually across the left ventricular wall: they form a left-handed helix beneath the epicardium, run roughly circumferentially in the mid-wall and form a right-handed helix beneath the endocardium. Because of this arrangement the ventricle shortens, narrows and twists as it contracts, and its untwisting in early diastole helps it fill.',
      organ: 'heart',
      mode: 'explore',
      view: 'anterior',
      focus: ['heart.lv.myocardium'],
      layers: { pericardium: 'off', epicardium: 'off', coronary: 'off', myocardium: 'on' },
      plane: null
    },
    {
      title: 'Endocardium',
      body: 'The endocardium lines the chambers and covers the valves: an endothelium continuous with that of the great vessels, on a thin layer of connective tissue. Between it and the myocardium, the subendocardial layer of the ventricles carries the terminal branches of the conduction system (Purkinje fibers). Inflammation of the endocardium, usually infective and on the valves, is endocarditis.',
      organ: 'heart',
      mode: 'explore',
      focus: ['heart.endocardium'],
      layers: { pericardium: 'off', epicardium: 'off', coronary: 'off', myocardium: 'ghost', endocardium: 'on', valves: 'on' },
      plane: 'four-chamber'
    }
  ]
};

const cardiacCycle: Tour = {
  id: 'cardiac-cycle',
  title: 'One cardiac cycle',
  summary:
    'Follow one heartbeat through its six phases, with the valve movements, the first and second heart sounds and the matching ECG waves.',
  organ: 'heart',
  steps: [
    {
      title: 'Atrial systole',
      body: 'The cycle is easiest to follow from the end of diastole. The sinuatrial node fires, the atria depolarize (P wave) and contract, pushing a final volume of blood through the open mitral and tricuspid valves while the aortic and pulmonary valves stay closed. At rest this atrial contribution is a minority of ventricular filling, but it matters more at fast heart rates and when the ventricle is stiff, and it is lost in atrial fibrillation.',
      organ: 'heart',
      mode: 'cycle',
      cyclePhase: 'atrial-systole',
      focus: ['heart.la.wall', ...MITRAL],
      layers: { pericardium: 'off' },
      plane: 'plax'
    },
    {
      title: 'Isovolumic contraction',
      body: 'The ventricles depolarize (QRS complex) and begin to contract. As soon as ventricular pressure exceeds atrial pressure the mitral and tricuspid valves close, producing the first heart sound (S1). Until ventricular pressure exceeds the pressure in the aorta and pulmonary trunk all four valves are closed, so pressure rises steeply while volume stays constant.',
      organ: 'heart',
      mode: 'cycle',
      cyclePhase: 'isovolumic-contraction',
      focus: [...MITRAL, 'heart.lv.myocardium'],
      plane: 'plax'
    },
    {
      title: 'Ejection',
      body: 'When left ventricular pressure exceeds aortic diastolic pressure, about 80 mmHg at rest, the aortic valve opens; on the right the pulmonary valve opens at a much lower pressure. Ejection is rapid at first and then slows, and ventricular repolarization (T wave) occurs during this phase. A healthy left ventricle ejects more than half of its end-diastolic volume (the ejection fraction).',
      organ: 'heart',
      mode: 'cycle',
      cyclePhase: 'ejection',
      focus: [...AORTIC, 'heart.aorta.ascending'],
      plane: 'plax'
    },
    {
      title: 'Isovolumic relaxation',
      body: 'As the ventricles relax, their pressure falls below that in the aorta and pulmonary trunk and the semilunar valves close, producing the second heart sound (S2). In a patient the aortic trace shows a brief notch here, the incisura; this simplified model leaves it out. Aortic closure normally comes slightly before pulmonary closure, and the gap widens on inspiration (physiological splitting). With all four valves closed again, ventricular pressure falls steeply at constant volume.',
      organ: 'heart',
      mode: 'cycle',
      cyclePhase: 'isovolumic-relaxation',
      focus: [...AORTIC, 'heart.pulmonary-valve'],
      plane: 'plax'
    },
    {
      title: 'Rapid filling',
      body: 'When ventricular pressure falls below atrial pressure the mitral and tricuspid valves open, and the blood that collected in the atria during systole flows rapidly into the relaxing ventricles. Most ventricular filling normally occurs in this early phase. A third heart sound (S3) at this time can be normal in children and young adults, but in older adults it usually indicates a dilated or volume-overloaded ventricle.',
      organ: 'heart',
      mode: 'cycle',
      cyclePhase: 'rapid-filling',
      focus: [...MITRAL, 'heart.lv.myocardium'],
      plane: 'plax'
    },
    {
      title: 'Diastasis (slow filling)',
      body: 'As atrial and ventricular pressures equalize, filling slows to a small passive flow from the veins through the atria into the ventricles. Diastasis is the phase that shortens most when the heart rate rises, so at fast rates filling depends more on the rapid-filling phase and on atrial contraction. The next P wave begins a new cycle.',
      organ: 'heart',
      mode: 'cycle',
      cyclePhase: 'diastasis',
      focus: ['heart.lv.myocardium', 'heart.la.wall'],
      plane: 'plax'
    }
  ]
};

const meningesCsf: Tour = {
  id: 'meninges-csf',
  title: 'Meninges and cerebrospinal fluid',
  summary:
    'Peel the three meninges, see the dural folds and venous sinuses, and follow cerebrospinal fluid from the choroid plexus through the ventricles to the arachnoid granulations.',
  organ: 'brain',
  steps: [
    {
      title: 'Dura mater',
      body: 'The dura mater is the thick, tough outermost meninx. In the skull it has two layers: an outer periosteal layer attached to the inner surface of the bones and an inner meningeal layer. The two layers are fused except where they separate to enclose the dural venous sinuses.',
      organ: 'brain',
      mode: 'explore',
      view: 'lateral',
      focus: ['brain.dura-mater'],
      layers: { dura: 'on', arachnoid: 'off', pia: 'off' },
      plane: null
    },
    {
      title: 'Falx cerebri and tentorium cerebelli',
      body: 'The meningeal layer folds inward to form rigid partitions. The sickle-shaped falx cerebri descends into the longitudinal fissure between the cerebral hemispheres, and the tentorium cerebelli roofs over the cerebellum, separating it from the occipital lobes. The free edge of the tentorium bounds the tentorial notch, through which the midbrain passes; a mass that pushes the uncus through this notch compresses the oculomotor nerve and the midbrain.',
      organ: 'brain',
      mode: 'explore',
      view: 'medial',
      focus: ['brain.falx-cerebri', 'brain.tentorium-cerebelli'],
      layers: { dura: 'on', arachnoid: 'off', pia: 'off', cortex: 'ghost' },
      plane: 'sagittal'
    },
    {
      title: 'Dural venous sinuses',
      body: 'Venous blood from the brain drains into sinuses enclosed by the dura. The superior sagittal sinus runs in the attached upper border of the falx and the inferior sagittal sinus in its free lower edge; the inferior sagittal sinus joins the great cerebral vein to form the straight sinus. The sinuses meet at the confluence and drain through the transverse and sigmoid sinuses into the internal jugular vein.',
      organ: 'brain',
      mode: 'explore',
      view: 'medial',
      focus: [
        'brain.superior-sagittal-sinus',
        'brain.inferior-sagittal-sinus',
        'brain.straight-sinus',
        'brain.confluence-of-sinuses',
        'brain.r.transverse-sinus',
        'brain.r.sigmoid-sinus'
      ],
      layers: { dura: 'on', arachnoid: 'off', pia: 'off', cortex: 'ghost' },
      plane: 'sagittal'
    },
    {
      title: 'Arachnoid mater and the subarachnoid space',
      body: 'Beneath the dura lies the thin, avascular arachnoid mater, which bridges over the sulci rather than following them. Between it and the pia is the subarachnoid space, filled with cerebrospinal fluid (CSF) and crossed by fine trabeculae; it widens into cisterns at the base of the brain. The major cerebral arteries run in this space, so a ruptured aneurysm causes subarachnoid hemorrhage.',
      organ: 'brain',
      mode: 'explore',
      view: 'lateral',
      focus: ['brain.arachnoid-mater', 'brain.subarachnoid-space'],
      layers: { dura: 'off', arachnoid: 'on', pia: 'off', cortex: 'on' },
      plane: null
    },
    {
      title: 'Pia mater',
      body: 'The pia mater is the delicate innermost meninx, closely applied to the surface of the brain and following it into every sulcus. Vessels entering the brain carry a short sleeve of pia with them. The arachnoid and pia together form the leptomeninges, the layers inflamed in meningitis.',
      organ: 'brain',
      mode: 'explore',
      view: 'lateral',
      focus: ['brain.pia-mater'],
      layers: { dura: 'off', arachnoid: 'off', pia: 'on', cortex: 'on' },
      plane: null
    },
    {
      title: 'CSF production: the choroid plexus',
      body: 'Most CSF is secreted by the choroid plexuses, fringes of capillaries covered by a specialized epithelium that project into the lateral, third and fourth ventricles. Tight junctions between the epithelial cells form the blood–CSF barrier. An adult produces roughly 500 mL of CSF a day, while only about 150 mL is present at any one time, so the fluid is renewed several times daily.',
      organ: 'brain',
      mode: 'csf',
      view: 'lateral',
      focus: ['brain.l.choroid-plexus', 'brain.r.choroid-plexus'],
      layers: { dura: 'off', arachnoid: 'off', pia: 'off', cortex: 'ghost', 'white-matter': 'ghost', deep: 'ghost', ventricles: 'on' },
      plane: null
    },
    {
      title: 'Through the ventricles',
      body: 'From each lateral ventricle, CSF passes through an interventricular foramen (of Monro) into the third ventricle, and then through the narrow cerebral aqueduct into the fourth ventricle. It leaves the fourth ventricle through the median aperture (foramen of Magendie) and the two lateral apertures (foramina of Luschka) to enter the subarachnoid space. Obstruction along this route, classically at the aqueduct, causes obstructive (non-communicating) hydrocephalus, with enlargement of the ventricles above the block.',
      organ: 'brain',
      mode: 'csf',
      view: 'lateral',
      focus: ['brain.l.lateral-ventricle-body', 'brain.third-ventricle', 'brain.cerebral-aqueduct', 'brain.fourth-ventricle'],
      layers: { dura: 'off', arachnoid: 'off', pia: 'off', cortex: 'ghost', 'white-matter': 'ghost', deep: 'ghost', ventricles: 'on' },
      plane: null
    },
    {
      title: 'Absorption into the venous sinuses',
      body: 'CSF circulates through the subarachnoid space around the brain and spinal cord and returns to the venous blood mainly through arachnoid granulations, tufts of arachnoid that protrude into the dural venous sinuses, especially the superior sagittal sinus. Flow through them depends on CSF pressure exceeding the pressure in the sinus. Impaired absorption, for example after subarachnoid hemorrhage or meningitis, causes communicating hydrocephalus.',
      organ: 'brain',
      mode: 'csf',
      view: 'superior',
      focus: ['brain.superior-sagittal-sinus', 'brain.arachnoid-mater'],
      layers: { dura: 'ghost', arachnoid: 'on', pia: 'off', cortex: 'on', ventricles: 'on' },
      plane: null
    }
  ]
};

const VISUAL_DEEP = { dura: 'off', arachnoid: 'off', pia: 'off', cortex: 'ghost', 'white-matter': 'ghost', deep: 'on', arteries: 'off', nerves: 'on' } as const;

const visualPathway: Tour = {
  id: 'visual-pathway',
  title: 'The visual pathway',
  summary:
    'Follow visual signals from the retina through the optic nerve, chiasm and tract to the lateral geniculate body, then through the optic radiation, including Meyer’s loop, to the primary visual cortex.',
  organ: 'brain',
  steps: [
    {
      title: 'Retina',
      body: 'Photoreceptors in the retina signal through bipolar cells to retinal ganglion cells, whose axons form the optic nerve. The optics of the eye invert the image, so the nasal half of each retina sees the temporal visual field and the upper retina sees the lower field. The macula, with the fovea at its center, serves sharp central vision.',
      organ: 'brain',
      mode: 'pathways',
      pathway: 'visual',
      view: 'inferior',
      focus: ['brain.l.retina', 'brain.r.retina'],
      layers: { dura: 'off', arachnoid: 'off', pia: 'off', cortex: 'on', arteries: 'off', nerves: 'on' },
      plane: null
    },
    {
      title: 'Optic nerve',
      body: 'Ganglion cell axons leave the eye at the optic disc, which has no photoreceptors and forms the blind spot. The optic nerve runs through the orbit and the optic canal to the chiasm; developmentally it is a tract of the central nervous system, myelinated by oligodendrocytes and sheathed by the meninges. Because it carries every fiber from one eye, a complete lesion blinds that eye.',
      organ: 'brain',
      mode: 'pathways',
      pathway: 'visual',
      view: 'inferior',
      focus: ['brain.l.optic-nerve', 'brain.r.optic-nerve'],
      layers: { dura: 'off', arachnoid: 'off', pia: 'off', cortex: 'on', arteries: 'off', nerves: 'on' },
      plane: null
    },
    {
      title: 'Optic chiasm',
      body: 'At the optic chiasm, which lies above the pituitary gland, fibers from the nasal half of each retina cross to the opposite side, while fibers from the temporal halves stay on the same side. The crossing fibers serve the temporal visual fields, so a pituitary adenoma pressing on the chiasm from below typically causes a bitemporal hemianopia.',
      organ: 'brain',
      mode: 'pathways',
      pathway: 'visual',
      view: 'inferior',
      focus: ['brain.optic-chiasm'],
      layers: { dura: 'off', arachnoid: 'off', pia: 'off', cortex: 'on', arteries: 'off', nerves: 'on' },
      plane: null
    },
    {
      title: 'Optic tract',
      body: 'Each optic tract carries uncrossed fibers from the temporal retina of the eye on the same side and crossed fibers from the nasal retina of the other eye, so it represents the whole opposite half of the visual field. The tract winds around the cerebral crus to the lateral geniculate body. A smaller group of fibers leaves it for the pretectal area, which mediates the pupillary light reflex, and the superior colliculus.',
      organ: 'brain',
      mode: 'pathways',
      pathway: 'visual',
      view: 'inferior',
      focus: ['brain.l.optic-tract', 'brain.r.optic-tract'],
      layers: { ...VISUAL_DEEP },
      plane: null
    },
    {
      title: 'Lateral geniculate body',
      body: 'Most optic tract fibers end in the lateral geniculate body of the thalamus, which has six layers: crossed fibers end in layers 1, 4 and 6 and uncrossed fibers in layers 2, 3 and 5. Inputs from the two eyes stay segregated here and are first combined in the primary visual cortex.',
      organ: 'brain',
      mode: 'pathways',
      pathway: 'visual',
      view: 'inferior',
      focus: ['brain.l.lateral-geniculate-body', 'brain.r.lateral-geniculate-body'],
      layers: { ...VISUAL_DEEP },
      plane: null
    },
    {
      title: 'Optic radiation and Meyer’s loop',
      body: 'The optic radiation fans out from the lateral geniculate body to the primary visual cortex, running lateral to the temporal and occipital horns of the lateral ventricle. Fibers for the upper visual field, from the inferior retina, first loop forward into the temporal lobe around the temporal horn (Meyer’s loop), while fibers for the lower field run more directly through the parietal white matter. A temporal lobe lesion therefore causes a contralateral superior homonymous quadrantanopia, and a deep parietal lesion an inferior one.',
      organ: 'brain',
      mode: 'pathways',
      pathway: 'visual',
      view: 'lateral',
      focus: ['brain.l.optic-radiation', 'brain.r.optic-radiation'],
      layers: { ...VISUAL_DEEP, deep: 'ghost', ventricles: 'on' },
      plane: null
    },
    {
      title: 'Primary visual cortex',
      body: 'The radiation ends in the primary visual cortex (V1, striate cortex) on the banks of the calcarine sulcus. The upper bank, in the cuneus, represents the contralateral lower visual field and the lower bank, in the lingual gyrus, the upper field; central vision is represented at the occipital pole by a disproportionately large area. Each hemisphere therefore sees the opposite half of the visual field through both eyes.',
      organ: 'brain',
      mode: 'pathways',
      pathway: 'visual',
      view: 'medial',
      focus: ['brain.r.cuneus', 'brain.r.lingual-gyrus', 'brain.r.occipital-pole'],
      layers: { dura: 'off', arachnoid: 'off', pia: 'off', cortex: 'on', 'white-matter': 'on', deep: 'on' },
      plane: 'sagittal'
    }
  ]
};

export const tours: Tour[] = [heartWall, cardiacCycle, meningesCsf, visualPathway];
