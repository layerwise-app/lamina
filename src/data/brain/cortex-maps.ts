/**
 * Cortex surface maps: lobe, arterial territory, watershed and primary
 * functional areas for every brain structure in the `cortex` layer, keyed by
 * slug (the same entry serves `brain.l.<slug>` and `brain.r.<slug>`).
 *
 * Assignments follow the standard textbook maps and agree with the `supply`
 * text in `descriptions-cortex.ts`. Where a gyrus has no single well-established
 * territory (or lobe), the field is left out and `note` explains why, rather
 * than guessing; the map should show such gyri as unassigned.
 */

export type Lobe = 'frontal' | 'parietal' | 'temporal' | 'occipital' | 'limbic' | 'insular' | 'cerebellum';
export type FunctionalArea = 'primary-motor' | 'primary-somatosensory' | 'broca' | 'wernicke' | 'primary-visual' | 'primary-auditory';
export type ArterialTerritory = 'aca' | 'mca' | 'pca' | 'cerebellar';

export interface CortexMapEntry {
  slug: string;
  /** Omitted only for the primary olfactory cortex, which is not assigned to one lobe. */
  lobe?: Lobe;
  /** Predominant arterial territory. Omitted where supply is split or variable (see `sharedTerritories` and `note`). */
  territory?: ArterialTerritory;
  /** Territories that each supply a substantial part of a gyrus with no single predominant territory. */
  sharedTerritories?: ArterialTerritory[];
  /** The two territories whose cortical border zone (watershed) crosses this gyrus, only where well established. */
  watershed?: ArterialTerritory[];
  functional?: FunctionalArea;
  /** Which part of the structure carries `functional`, when it is not the whole structure. */
  functionalPart?: string;
  note?: string;
}

export interface LegendItem<T extends string> {
  id: T;
  label: string;
  description: string;
}

/** Functional areas that are language areas only in the language-dominant hemisphere. */
export const languageAreas: FunctionalArea[] = ['broca', 'wernicke'];

const LANGUAGE_NOTE =
  'Language is lateralized to the left hemisphere in most people, including the large majority of right-handers; in them the right-hemisphere counterpart is not a language area. Both sides are marked structurally.';

const entries: CortexMapEntry[] = [
  // ---------------------------------------------------------------- Frontal lobe
  {
    slug: 'superior-frontal-gyrus',
    lobe: 'frontal',
    territory: 'aca',
    watershed: ['aca', 'mca'],
    note: 'Mainly ACA; its lateral margin on the convexity lies in the ACA–MCA border zone.'
  },
  { slug: 'middle-frontal-gyrus', lobe: 'frontal', territory: 'mca' },
  { slug: 'ifg-opercular', lobe: 'frontal', territory: 'mca', functional: 'broca', note: LANGUAGE_NOTE },
  { slug: 'ifg-triangular', lobe: 'frontal', territory: 'mca', functional: 'broca', note: LANGUAGE_NOTE },
  {
    slug: 'precentral-gyrus',
    lobe: 'frontal',
    territory: 'mca',
    watershed: ['aca', 'mca'],
    functional: 'primary-motor',
    functionalPart: 'mainly its posterior part, in the anterior wall of the central sulcus (Brodmann area 4)',
    note: 'Mainly MCA (face, hand and arm areas); the uppermost part near the superior margin is supplied by the ACA. The leg and foot are represented on the medial surface, in the anterior paracentral lobule.'
  },
  {
    slug: 'paracentral-lobule-anterior',
    lobe: 'frontal',
    territory: 'aca',
    functional: 'primary-motor',
    note: 'Medial continuation of the primary motor cortex: the contralateral leg and foot.'
  },
  {
    slug: 'frontal-pole',
    lobe: 'frontal',
    sharedTerritories: ['aca', 'mca'],
    note: 'Frontopolar branch of the ACA medially and prefrontal branches of the MCA laterally; no single territory is assigned.'
  },
  { slug: 'paracingulate-gyrus', lobe: 'frontal', territory: 'aca' },
  { slug: 'gyrus-rectus', lobe: 'frontal', territory: 'aca' },
  { slug: 'medial-orbital-gyrus', lobe: 'frontal', territory: 'aca' },
  { slug: 'lateral-orbital-gyrus', lobe: 'frontal', territory: 'mca' },
  {
    slug: 'anterior-orbital-gyrus',
    lobe: 'frontal',
    sharedTerritories: ['aca', 'mca'],
    note: 'Orbitofrontal branches of both the ACA (medial orbital surface) and the MCA (lateral orbital surface); no single territory is assigned.'
  },
  {
    slug: 'posterior-orbital-gyrus',
    lobe: 'frontal',
    sharedTerritories: ['aca', 'mca'],
    note: 'Orbitofrontal branches of both the ACA (medial orbital surface) and the MCA (lateral orbital surface); no single territory is assigned.'
  },
  {
    slug: 'subcallosal-area',
    lobe: 'frontal',
    territory: 'aca',
    note: 'Grouped with the frontal lobe, as in the structure tree; functionally it is limbic cortex (subgenual cingulate area 25).'
  },

  // --------------------------------------------------------------- Parietal lobe
  {
    slug: 'postcentral-gyrus',
    lobe: 'parietal',
    territory: 'mca',
    watershed: ['aca', 'mca'],
    functional: 'primary-somatosensory',
    note: 'Mainly MCA; the uppermost part near the superior margin is supplied by the ACA. The leg and foot are represented on the medial surface, in the posterior paracentral lobule.'
  },
  {
    slug: 'paracentral-lobule-posterior',
    lobe: 'parietal',
    territory: 'aca',
    functional: 'primary-somatosensory',
    note: 'Medial continuation of the primary somatosensory cortex: the contralateral leg and foot.'
  },
  {
    slug: 'superior-parietal-lobule',
    lobe: 'parietal',
    territory: 'mca',
    watershed: ['aca', 'mca'],
    note: 'Mainly MCA on the lateral surface; the strip along the superior margin is supplied by the ACA.'
  },
  { slug: 'supramarginal-gyrus', lobe: 'parietal', territory: 'mca' },
  {
    slug: 'angular-gyrus',
    lobe: 'parietal',
    territory: 'mca',
    watershed: ['mca', 'pca'],
    note: 'Supplied by the angular branch of the MCA; the posterior MCA–PCA border zone lies at the parieto-temporo-occipital junction.'
  },
  {
    slug: 'precuneus',
    lobe: 'parietal',
    territory: 'aca',
    note: 'Mainly precuneal branches of the ACA; its posterior part is supplied by the parieto-occipital branch of the PCA.'
  },
  { slug: 'parietal-operculum', lobe: 'parietal', territory: 'mca' },

  // --------------------------------------------------------------- Temporal lobe
  {
    slug: 'superior-temporal-gyrus',
    lobe: 'temporal',
    territory: 'mca',
    functional: 'wernicke',
    functionalPart: 'its posterior part only',
    note: LANGUAGE_NOTE
  },
  { slug: 'middle-temporal-gyrus', lobe: 'temporal', territory: 'mca' },
  {
    slug: 'inferior-temporal-gyrus',
    lobe: 'temporal',
    sharedTerritories: ['mca', 'pca'],
    note: 'Temporal branches of the MCA on its lateral surface and inferior temporal branches of the PCA on its basal surface; no single territory is assigned.'
  },
  {
    slug: 'transverse-temporal-gyrus',
    lobe: 'temporal',
    territory: 'mca',
    functional: 'primary-auditory',
    functionalPart: 'the first (most anterior) transverse gyrus (Brodmann area 41)',
    note: 'Each ear projects to the auditory cortex of both hemispheres, so a unilateral lesion does not cause deafness.'
  },
  { slug: 'planum-temporale', lobe: 'temporal', territory: 'mca', functional: 'wernicke', note: LANGUAGE_NOTE },
  { slug: 'planum-polare', lobe: 'temporal', territory: 'mca' },
  { slug: 'temporal-pole', lobe: 'temporal', territory: 'mca' },
  { slug: 'fusiform-gyrus-temporal', lobe: 'temporal', territory: 'pca' },

  // -------------------------------------------------------------- Occipital lobe
  { slug: 'fusiform-gyrus-occipital', lobe: 'occipital', territory: 'pca' },
  {
    slug: 'superior-occipital-gyrus',
    lobe: 'occipital',
    sharedTerritories: ['mca', 'pca'],
    watershed: ['mca', 'pca'],
    note: 'Lateral occipital convexity: branches of both the MCA and the PCA reach it, and the position of the border between them varies between individuals.'
  },
  {
    slug: 'inferior-occipital-gyrus',
    lobe: 'occipital',
    sharedTerritories: ['mca', 'pca'],
    watershed: ['mca', 'pca'],
    note: 'Lateral occipital convexity: branches of both the MCA and the PCA reach it, and the position of the border between them varies between individuals.'
  },
  {
    slug: 'cuneus',
    lobe: 'occipital',
    territory: 'pca',
    functional: 'primary-visual',
    functionalPart: 'the cortex lining the upper bank of the calcarine sulcus, which represents the contralateral lower visual field'
  },
  {
    slug: 'lingual-gyrus',
    lobe: 'occipital',
    territory: 'pca',
    functional: 'primary-visual',
    functionalPart: 'the cortex lining the lower bank of the calcarine sulcus, which represents the contralateral upper visual field'
  },
  {
    slug: 'occipital-pole',
    lobe: 'occipital',
    territory: 'pca',
    functional: 'primary-visual',
    functionalPart: 'the calcarine cortex at the pole, which represents central (macular) vision',
    note: 'Mainly the calcarine branch of the PCA, with a variable contribution from terminal MCA branches; this dual supply is the usual explanation of macular sparing after PCA occlusion.'
  },

  // ----------------------------------------------------------------- Limbic lobe
  { slug: 'cingulate-gyrus-anterior', lobe: 'limbic', territory: 'aca' },
  { slug: 'cingulate-gyrus-posterior', lobe: 'limbic', territory: 'aca' },
  {
    slug: 'cingulate-isthmus',
    lobe: 'limbic',
    note: 'Lies behind the splenium, near the junction of the ACA (pericallosal) and PCA (posterior pericallosal and parieto-occipital) territories; no single territory is assigned.'
  },
  {
    slug: 'parahippocampal-gyrus-anterior',
    lobe: 'limbic',
    territory: 'pca',
    note: 'Mainly PCA; the uncus also receives branches of the anterior choroidal artery.'
  },
  { slug: 'parahippocampal-gyrus-posterior', lobe: 'limbic', territory: 'pca' },
  {
    slug: 'ambient-gyrus',
    lobe: 'limbic',
    note: 'A small eminence on the uncus, whose supply comes from several small arteries; no single territory is assigned.'
  },

  // --------------------------------------------------------------------- Insula
  { slug: 'short-insular-gyri', lobe: 'insular', territory: 'mca' },
  { slug: 'long-insular-gyrus', lobe: 'insular', territory: 'mca' },
  { slug: 'limen-insulae', lobe: 'insular', territory: 'mca' },
  { slug: 'frontal-agranular-insula', lobe: 'insular', territory: 'mca' },
  { slug: 'temporal-agranular-insula', lobe: 'insular', territory: 'mca' },

  // ------------------------------------------------------------ Olfactory cortex
  {
    slug: 'lateral-olfactory-gyrus',
    note: 'Primary olfactory cortex on the lateral olfactory stria at the base of the hemisphere; not assigned to a single lobe or arterial territory.'
  },
  {
    slug: 'piriform-cortex',
    note: 'Primary olfactory cortex spanning the junction of the frontal and temporal lobes; not assigned to a single lobe or arterial territory.'
  },

  // ------------------------------------------------------------------ Cerebellum
  {
    slug: 'cerebellar-hemisphere',
    lobe: 'cerebellum',
    territory: 'cerebellar',
    note: 'Superior cerebellar artery (superior surface), anterior inferior cerebellar artery (anterior inferior surface) and posterior inferior cerebellar artery (posteroinferior surface).'
  },
  {
    slug: 'paravermis',
    lobe: 'cerebellum',
    territory: 'cerebellar',
    note: 'Superior cerebellar artery on the superior surface and posterior inferior cerebellar artery on the inferior surface.'
  },
  {
    slug: 'cerebellar-vermis',
    lobe: 'cerebellum',
    territory: 'cerebellar',
    note: 'Superior cerebellar artery for the superior vermis and posterior inferior cerebellar artery for the inferior vermis.'
  }
];

export const cortexMap: Record<string, CortexMapEntry> = Object.fromEntries(entries.map((e) => [e.slug, e]));

/** Look up the cortex map entry for a full structure ID (`brain.l.cuneus`, `brain.cerebellar-vermis`). */
export function cortexEntryFor(structureId: string): CortexMapEntry | undefined {
  const m = /^brain\.(?:[lr]\.)?(.+)$/.exec(structureId);
  if (!m || !Object.hasOwn(cortexMap, m[1])) return undefined;
  return cortexMap[m[1]];
}

export const lobeLegend: LegendItem<Lobe>[] = [
  {
    id: 'frontal',
    label: 'Frontal lobe',
    description:
      'In front of the central sulcus and above the lateral sulcus: primary motor, premotor and prefrontal cortex, the orbital surface and, on the dominant side, Broca’s area.'
  },
  {
    id: 'parietal',
    label: 'Parietal lobe',
    description:
      'Behind the central sulcus and in front of the parieto-occipital sulcus: primary somatosensory cortex and the superior and inferior parietal lobules.'
  },
  {
    id: 'temporal',
    label: 'Temporal lobe',
    description:
      'Below the lateral sulcus: auditory cortex, Wernicke’s area on the dominant side and, on the basal surface, visual association cortex.'
  },
  {
    id: 'occipital',
    label: 'Occipital lobe',
    description: 'Behind the parieto-occipital sulcus: primary visual cortex around the calcarine sulcus and visual association cortex.'
  },
  {
    id: 'limbic',
    label: 'Limbic lobe',
    description:
      'The ring of cortex on the medial surface around the corpus callosum and upper brainstem: cingulate gyrus, isthmus and parahippocampal gyrus.'
  },
  {
    id: 'insular',
    label: 'Insula',
    description: 'Cortex hidden deep in the lateral sulcus, covered by the frontal, parietal and temporal opercula.'
  },
  {
    id: 'cerebellum',
    label: 'Cerebellum',
    description: 'Not a cerebral lobe: the cerebellar hemispheres and vermis in the posterior cranial fossa, below the tentorium.'
  }
];

export const territoryLegend: LegendItem<ArterialTerritory>[] = [
  {
    id: 'aca',
    label: 'Anterior cerebral artery',
    description:
      'Medial surface of the frontal and parietal lobes back to the parieto-occipital sulcus, including the paracentral lobule (leg area), cingulate gyrus and precuneus; the medial orbital surface; and a strip along the superior margin of the convexity.'
  },
  {
    id: 'mca',
    label: 'Middle cerebral artery',
    description:
      'Most of the lateral convexity, including the face and arm areas of the motor and sensory cortex and the language areas; the insula, the lateral orbital surface and the lateral temporal lobe.'
  },
  {
    id: 'pca',
    label: 'Posterior cerebral artery',
    description:
      'The occipital lobe, including the primary visual cortex, and the inferior and medial surface of the temporal lobe: fusiform, lingual and parahippocampal gyri.'
  },
  {
    id: 'cerebellar',
    label: 'Cerebellar arteries',
    description:
      'Superior cerebellar (SCA) and anterior inferior cerebellar (AICA) arteries from the basilar artery, and the posterior inferior cerebellar artery (PICA), usually from the vertebral artery.'
  }
];

export const functionalLegend: LegendItem<FunctionalArea>[] = [
  {
    id: 'primary-motor',
    label: 'Primary motor cortex',
    description:
      'Brodmann area 4 in the precentral gyrus and anterior paracentral lobule. The contralateral body is mapped with the face near the lateral sulcus, the hand and arm above it and the leg on the medial surface.'
  },
  {
    id: 'primary-somatosensory',
    label: 'Primary somatosensory cortex',
    description:
      'Brodmann areas 3, 1 and 2 in the postcentral gyrus and posterior paracentral lobule, with a contralateral body map that parallels the motor map.'
  },
  {
    id: 'broca',
    label: 'Broca’s area',
    description:
      'The opercular and triangular parts of the inferior frontal gyrus (areas 44 and 45) of the language-dominant hemisphere, usually the left; essential for speech production.'
  },
  {
    id: 'wernicke',
    label: 'Wernicke’s area',
    description:
      'The posterior superior temporal gyrus and planum temporale of the language-dominant hemisphere, usually the left; important for language comprehension.'
  },
  {
    id: 'primary-visual',
    label: 'Primary visual cortex',
    description:
      'V1 (area 17) on the banks of the calcarine sulcus, reaching the occipital pole, where central vision is represented. Each side receives the contralateral half of the visual field from both eyes.'
  },
  {
    id: 'primary-auditory',
    label: 'Primary auditory cortex',
    description:
      'Area 41 on the transverse temporal (Heschl’s) gyrus, hidden in the lateral sulcus. Each ear projects to both hemispheres.'
  }
];
