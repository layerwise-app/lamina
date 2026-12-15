import type { StructureContent } from '../content-types';

/**
 * Cortex, cerebellum and white matter content, keyed by slug.
 *
 * Paired entries describe both sides; their bare `related` slugs resolve to the
 * same side. Midline entries (corpus callosum, anterior commissure, vermis) use
 * full structure IDs in `related`.
 */
export const cortexDescriptions: Record<string, StructureContent> = {
  // ---------------------------------------------------------------- Frontal lobe
  'superior-frontal-gyrus': {
    description:
      'The superior frontal gyrus is the uppermost of the three longitudinal frontal gyri, lying above the superior frontal sulcus and continuing over the superior margin onto the medial surface, where the cingulate sulcus (or the paracingulate sulcus, when present) bounds it inferiorly. Posteriorly it ends at the precentral sulcus on the lateral surface and at the paracentral lobule on the medial surface. Its posterior part contains premotor cortex and, on the medial surface, the supplementary motor area (Brodmann area 6); its anterior part is prefrontal cortex.',
    supply:
      'Mainly the anterior cerebral artery (ACA); its lateral margin lies in the border zone between the ACA and middle cerebral artery (MCA) territories.',
    clinical:
      'Resection or infarction of the supplementary motor area causes a transient contralateral akinesia, with reduced initiation of speech when the dominant side is affected (SMA syndrome).',
    related: ['middle-frontal-gyrus', 'precentral-gyrus', 'paracentral-lobule-anterior', 'paracingulate-gyrus', 'cingulate-gyrus-anterior']
  },
  'middle-frontal-gyrus': {
    description:
      'The middle frontal gyrus lies on the lateral surface of the frontal lobe between the superior and inferior frontal sulci, extending from the precentral sulcus forward toward the frontal pole. Much of it is dorsolateral prefrontal cortex, which is involved in working memory and executive control. The frontal eye field, which generates voluntary saccades toward the contralateral side, lies at its posterior end near the precentral sulcus.',
    supply: 'Mainly the superior division of the middle cerebral artery (MCA).',
    clinical:
      'An acute lesion involving the frontal eye field causes conjugate deviation of the eyes toward the side of the lesion, away from the hemiparesis.',
    related: ['superior-frontal-gyrus', 'ifg-triangular', 'precentral-gyrus', 'frontal-pole']
  },
  'ifg-opercular': {
    description:
      'The opercular part (pars opercularis) is the posterior part of the inferior frontal gyrus, lying between the inferior precentral sulcus behind and the anterior ascending ramus of the lateral sulcus in front. It forms part of the frontal operculum covering the insula and corresponds largely to Brodmann area 44. In the language-dominant (usually left) hemisphere it forms, with the triangular part, Broca’s area, which is essential for speech production.',
    supply: 'Superior division of the middle cerebral artery (MCA).',
    clinical:
      'Damage to Broca’s area and adjacent frontal cortex and white matter in the dominant hemisphere produces Broca (expressive) aphasia: nonfluent, effortful speech with impaired repetition and relatively preserved comprehension.',
    related: ['ifg-triangular', 'precentral-gyrus', 'middle-frontal-gyrus', 'short-insular-gyri']
  },
  'ifg-triangular': {
    description:
      'The triangular part (pars triangularis) is the middle part of the inferior frontal gyrus, a wedge of cortex between the anterior horizontal and anterior ascending rami of the lateral sulcus. It lies in front of the opercular part and behind the orbital part, and corresponds largely to Brodmann area 45. In the language-dominant hemisphere it forms, with the opercular part, Broca’s area.',
    supply: 'Superior division of the middle cerebral artery (MCA).',
    clinical:
      'Damage to the dominant triangular and opercular parts with adjacent cortex and white matter produces Broca (expressive) aphasia, with nonfluent, agrammatic speech and relatively preserved comprehension.',
    related: ['ifg-opercular', 'middle-frontal-gyrus', 'lateral-orbital-gyrus', 'short-insular-gyri']
  },
  'precentral-gyrus': {
    description:
      'The precentral gyrus lies on the lateral surface between the precentral sulcus in front and the central sulcus behind, and continues over the superior margin into the anterior part of the paracentral lobule. It contains the primary motor cortex (Brodmann area 4), whose pyramidal neurons, including the giant Betz cells, give rise to corticospinal and corticonuclear fibers. The contralateral body is represented somatotopically, with the face lowest near the lateral sulcus, the hand and arm above it, and the trunk near the superior margin; the leg and foot are represented on the medial surface.',
    supply:
      'Mainly the middle cerebral artery (MCA); the uppermost part near the superior margin is supplied by the anterior cerebral artery (ACA).',
    clinical:
      'A lesion causes contralateral upper motor neuron weakness of the represented body parts; MCA territory infarcts therefore typically weaken the face and arm more than the leg.',
    related: ['postcentral-gyrus', 'paracentral-lobule-anterior', 'middle-frontal-gyrus', 'ifg-opercular', 'superior-frontal-gyrus']
  },
  'paracentral-lobule-anterior': {
    description:
      'The anterior part of the paracentral lobule is the medial-surface continuation of the precentral gyrus, lying above the cingulate sulcus, behind the paracentral sulcus and in front of the medial end of the central sulcus. It contains the primary motor representation of the contralateral leg and foot.',
    supply: 'Anterior cerebral artery (ACA).',
    clinical:
      'Anterior cerebral artery infarction involving this region causes contralateral weakness of the leg and foot with relative sparing of the face and arm.',
    related: ['precentral-gyrus', 'paracentral-lobule-posterior', 'superior-frontal-gyrus']
  },
  'frontal-pole': {
    description:
      'The frontal pole is the most anterior part of the frontal lobe, where the superior and middle frontal gyri converge above the front of the orbital surface. It lies just behind the squamous part of the frontal bone and consists largely of anterior prefrontal cortex (Brodmann area 10).',
    supply:
      'The frontopolar branch of the anterior cerebral artery (ACA) medially and prefrontal branches of the middle cerebral artery (MCA) laterally.',
    clinical:
      'With the orbital surface of the frontal lobe, the frontal pole is a common site of cerebral contusion in acceleration–deceleration head injury.',
    related: ['superior-frontal-gyrus', 'middle-frontal-gyrus', 'anterior-orbital-gyrus', 'gyrus-rectus']
  },
  'paracingulate-gyrus': {
    description:
      'The paracingulate gyrus is a variably present gyrus on the medial surface of the frontal lobe, lying between the cingulate sulcus below and the paracingulate sulcus above, immediately superior to the anterior cingulate gyrus. It exists only where a paracingulate sulcus runs parallel to and above the cingulate sulcus; this sulcus is absent or poorly developed in many hemispheres. Above the paracingulate sulcus lies the medial part of the superior frontal gyrus.',
    supply: 'Anterior cerebral artery (ACA).',
    related: ['cingulate-gyrus-anterior', 'superior-frontal-gyrus']
  },
  'gyrus-rectus': {
    description:
      'The straight gyrus (gyrus rectus) is the most medial gyrus on the orbital surface of the frontal lobe, running anteroposteriorly between the inferomedial margin of the hemisphere and the olfactory sulcus. The olfactory bulb and tract lie in the olfactory sulcus along its lateral edge, and the medial orbital gyrus lies lateral to that sulcus. It forms part of the ventromedial prefrontal cortex.',
    supply: 'Medial orbitofrontal branch of the anterior cerebral artery (ACA).',
    clinical:
      'A ruptured anterior communicating artery aneurysm characteristically bleeds into the adjacent gyrus rectus and the interhemispheric fissure.',
    related: ['medial-orbital-gyrus', 'olfactory-tract', 'olfactory-bulb', 'subcallosal-area']
  },
  'medial-orbital-gyrus': {
    description:
      'The medial orbital gyrus lies on the orbital surface of the frontal lobe between the olfactory sulcus medially and the medial limb of the H-shaped orbital sulcus laterally. The straight gyrus lies medial to it, and the anterior and posterior orbital gyri lie lateral to it, in front of and behind the transverse limb of the orbital sulcus. It forms part of the orbitofrontal cortex, which is involved in reward-related decision making and the regulation of social behavior.',
    supply: 'Medial orbitofrontal branch of the anterior cerebral artery (ACA).',
    clinical:
      'Bilateral orbitofrontal damage, as after head trauma or from a large frontal meningioma, causes disinhibition, impulsivity and impaired social judgment despite relatively preserved general intelligence.',
    related: ['gyrus-rectus', 'anterior-orbital-gyrus', 'posterior-orbital-gyrus']
  },
  'lateral-orbital-gyrus': {
    description:
      'The lateral orbital gyrus is the most lateral of the orbital gyri, lying lateral to the lateral limb of the H-shaped orbital sulcus. Laterally it is continuous with the orbital part of the inferior frontal gyrus, and medially it borders the anterior and posterior orbital gyri. It forms part of the orbitofrontal cortex.',
    supply: 'Lateral orbitofrontal branch of the middle cerebral artery (MCA).',
    related: ['anterior-orbital-gyrus', 'posterior-orbital-gyrus', 'ifg-triangular']
  },
  'anterior-orbital-gyrus': {
    description:
      'The anterior orbital gyrus lies on the orbital surface of the frontal lobe in front of the transverse limb of the H-shaped orbital sulcus, between its medial and lateral limbs. It is bordered by the medial orbital gyrus medially, the lateral orbital gyrus laterally and the posterior orbital gyrus behind, and anteriorly it approaches the frontal pole. It forms part of the orbitofrontal cortex.',
    supply:
      'Orbitofrontal branches of the anterior cerebral artery (ACA) and middle cerebral artery (MCA).',
    related: ['posterior-orbital-gyrus', 'medial-orbital-gyrus', 'lateral-orbital-gyrus', 'frontal-pole']
  },
  'posterior-orbital-gyrus': {
    description:
      'The posterior orbital gyrus lies on the orbital surface of the frontal lobe behind the transverse limb of the H-shaped orbital sulcus, between its medial and lateral limbs. Posteriorly it approaches the anterior perforated substance and the limen insulae. It forms part of the orbitofrontal cortex.',
    supply:
      'Orbitofrontal branches of the anterior cerebral artery (ACA) and middle cerebral artery (MCA).',
    related: ['anterior-orbital-gyrus', 'medial-orbital-gyrus', 'lateral-orbital-gyrus', 'limen-insulae']
  },
  'subcallosal-area': {
    description:
      'The subcallosal area (parolfactory area) is a small region of cortex on the medial surface of the frontal lobe, below the rostrum of the corpus callosum and in front of the lamina terminalis. It is continuous above with the anterior cingulate gyrus and lies in front of the septal region. It is part of the limbic cortex and contains the subgenual cingulate area (Brodmann area 25).',
    supply: 'Anterior cerebral artery (ACA).',
    related: ['cingulate-gyrus-anterior', 'gyrus-rectus', 'septal-nuclei', 'brain.corpus-callosum']
  },

  // --------------------------------------------------------------- Parietal lobe
  'postcentral-gyrus': {
    description:
      'The postcentral gyrus lies between the central sulcus in front and the postcentral sulcus behind, and continues over the superior margin into the posterior part of the paracentral lobule. It contains the primary somatosensory cortex (Brodmann areas 3, 1 and 2), which receives thalamocortical fibers from the ventral posterolateral and ventral posteromedial nuclei. Its somatotopic map parallels that of the precentral gyrus, with the face near the lateral sulcus and the leg and foot on the medial surface.',
    supply:
      'Mainly the middle cerebral artery (MCA); the uppermost part near the superior margin is supplied by the anterior cerebral artery (ACA).',
    clinical:
      'A lesion impairs discriminative touch and position sense on the contralateral side, such as two-point discrimination and stereognosis, while pain and temperature sensation are relatively spared.',
    related: ['precentral-gyrus', 'paracentral-lobule-posterior', 'superior-parietal-lobule', 'supramarginal-gyrus', 'thalamus-vpl']
  },
  'paracentral-lobule-posterior': {
    description:
      'The posterior part of the paracentral lobule is the medial-surface continuation of the postcentral gyrus, lying above the cingulate sulcus, behind the medial end of the central sulcus and in front of the marginal ramus of the cingulate sulcus. It contains the primary somatosensory representation of the contralateral leg and foot, and the precuneus lies behind it.',
    supply: 'Anterior cerebral artery (ACA).',
    clinical:
      'Anterior cerebral artery infarction involving this region causes sensory loss in the contralateral leg and foot.',
    related: ['paracentral-lobule-anterior', 'postcentral-gyrus', 'precuneus']
  },
  'superior-parietal-lobule': {
    description:
      'The superior parietal lobule lies on the lateral surface above the intraparietal sulcus and behind the postcentral sulcus, extending to the superior margin, where it is continuous with the precuneus on the medial surface. Posteriorly it borders the superior occipital gyrus. It is association cortex that integrates somatosensory and visual information to guide reaching and other movements in space.',
    supply:
      'Mainly the middle cerebral artery (MCA); the strip along the superior margin is supplied by the anterior cerebral artery (ACA).',
    clinical:
      'Lesions of the superior parietal lobule and adjacent intraparietal cortex cause optic ataxia, an inability to reach accurately for visual targets.',
    related: ['postcentral-gyrus', 'supramarginal-gyrus', 'angular-gyrus', 'precuneus', 'superior-occipital-gyrus']
  },
  'supramarginal-gyrus': {
    description:
      'The supramarginal gyrus forms the anterior part of the inferior parietal lobule, arching over the upturned posterior end of the lateral sulcus. It lies below the intraparietal sulcus, behind the postcentral gyrus and in front of the angular gyrus, and its lower part continues into the parietal operculum. In the language-dominant hemisphere it is involved in phonological processing and praxis.',
    supply: 'Parietal branches of the middle cerebral artery (MCA).',
    clinical:
      'Damage to the dominant supramarginal gyrus and the underlying white matter, including the arcuate fasciculus, is a classic cause of conduction aphasia: fluent speech and good comprehension but impaired repetition with phonemic paraphasias.',
    related: ['angular-gyrus', 'postcentral-gyrus', 'parietal-operculum', 'superior-temporal-gyrus', 'superior-parietal-lobule']
  },
  'angular-gyrus': {
    description:
      'The angular gyrus forms the posterior part of the inferior parietal lobule, arching around the upturned posterior end of the superior temporal sulcus. It lies below the intraparietal sulcus and behind the supramarginal gyrus, and merges posteriorly with the lateral occipital cortex and inferiorly with the middle temporal gyrus. In the language-dominant hemisphere it is involved in reading, writing and calculation.',
    supply: 'Angular branch of the middle cerebral artery (MCA).',
    clinical:
      'A lesion of the dominant angular gyrus can produce Gerstmann syndrome: agraphia, acalculia, finger agnosia and left–right disorientation.',
    related: ['supramarginal-gyrus', 'middle-temporal-gyrus', 'superior-temporal-gyrus', 'superior-parietal-lobule']
  },
  precuneus: {
    description:
      'The precuneus is the medial surface of the parietal lobe, bounded in front by the marginal ramus of the cingulate sulcus, behind by the parieto-occipital sulcus and below by the subparietal sulcus. The paracentral lobule lies in front of it, the cuneus behind it and the posterior cingulate gyrus below it. It is association cortex closely connected with the superior parietal lobule and posterior cingulate cortex, and is one of the regions of the default mode network.',
    supply:
      'Mainly precuneal branches of the anterior cerebral artery (ACA), with the parieto-occipital branch of the posterior cerebral artery (PCA) supplying its posterior part.',
    related: ['cuneus', 'paracentral-lobule-posterior', 'cingulate-gyrus-posterior', 'superior-parietal-lobule', 'cingulate-isthmus']
  },
  'parietal-operculum': {
    description:
      'The parietal operculum is the part of the parietal lobe that overhangs the posterior part of the lateral sulcus, forming its upper bank and covering the posterior insula. It lies below the postcentral and supramarginal gyri and faces the transverse temporal gyrus and planum temporale across the lateral sulcus. It contains the secondary somatosensory cortex (S2).',
    supply: 'Middle cerebral artery (MCA).',
    related: ['postcentral-gyrus', 'supramarginal-gyrus', 'long-insular-gyrus', 'transverse-temporal-gyrus', 'planum-temporale']
  },

  // --------------------------------------------------------------- Temporal lobe
  'superior-temporal-gyrus': {
    description:
      'The superior temporal gyrus runs along the upper lateral temporal lobe between the lateral sulcus above and the superior temporal sulcus below, from the temporal pole back to the supramarginal and angular gyri. Its upper surface, hidden in the lateral sulcus, forms the superior temporal plane, which carries the planum polare, the transverse temporal gyri and the planum temporale. Its lateral surface is auditory association cortex, and in the language-dominant hemisphere its posterior part forms part of Wernicke’s area, important for language comprehension.',
    supply: 'Temporal branches of the middle cerebral artery (MCA).',
    clinical:
      'Damage to the dominant posterior superior temporal gyrus produces Wernicke (receptive) aphasia: fluent but paraphasic speech with impaired comprehension and repetition.',
    related: ['middle-temporal-gyrus', 'transverse-temporal-gyrus', 'planum-temporale', 'planum-polare', 'supramarginal-gyrus']
  },
  'middle-temporal-gyrus': {
    description:
      'The middle temporal gyrus lies on the lateral temporal surface between the superior and inferior temporal sulci, extending from the temporal pole back toward the angular gyrus and the occipital lobe. It is association cortex; in the language-dominant hemisphere it contributes to the comprehension of word meaning. The motion-sensitive visual area V5 (MT) lies near its posterior end, at the temporo-occipital junction.',
    supply: 'Temporal branches of the middle cerebral artery (MCA).',
    related: ['superior-temporal-gyrus', 'inferior-temporal-gyrus', 'angular-gyrus', 'temporal-pole']
  },
  'inferior-temporal-gyrus': {
    description:
      'The inferior temporal gyrus lies below the inferior temporal sulcus and wraps around the inferolateral margin of the temporal lobe onto its basal surface, where the occipitotemporal sulcus separates it from the fusiform gyrus. Posteriorly it continues into the inferior occipital gyrus. It is visual association cortex of the ventral visual stream, involved in object recognition.',
    supply:
      'Temporal branches of the middle cerebral artery (MCA) on its lateral surface and inferior temporal branches of the posterior cerebral artery (PCA) on its basal surface.',
    related: ['middle-temporal-gyrus', 'fusiform-gyrus-temporal', 'inferior-occipital-gyrus', 'temporal-pole']
  },
  'transverse-temporal-gyrus': {
    description:
      'The transverse temporal gyri (Heschl’s gyri), one or more in number, run obliquely across the superior temporal plane, hidden in the lateral sulcus, from the posterior insula toward the lateral surface of the superior temporal gyrus. The first (most anterior) gyrus contains the primary auditory cortex (Brodmann area 41), which is tonotopically organized and receives input from the medial geniculate body via the acoustic radiation. The planum polare lies in front of it and the planum temporale behind it.',
    supply: 'Temporal branches of the middle cerebral artery (MCA).',
    clinical:
      'Because each ear is represented in the auditory cortex of both hemispheres, a unilateral lesion does not cause deafness, whereas bilateral lesions can cause cortical deafness.',
    related: ['planum-temporale', 'planum-polare', 'superior-temporal-gyrus', 'medial-geniculate-body', 'parietal-operculum']
  },
  'planum-temporale': {
    description:
      'The planum temporale is the triangular area of the superior temporal plane posterior to the transverse temporal gyrus, hidden within the lateral sulcus beneath the parietal operculum. It is auditory association cortex and is larger on the left in most right-handed people, one of the best-known anatomical asymmetries of the human brain. In the language-dominant hemisphere it forms part of Wernicke’s area.',
    supply: 'Temporal branches of the middle cerebral artery (MCA).',
    clinical:
      'Damage to the dominant planum temporale and adjacent posterior superior temporal gyrus produces Wernicke aphasia, with fluent, paraphasic speech and impaired comprehension.',
    related: ['transverse-temporal-gyrus', 'superior-temporal-gyrus', 'supramarginal-gyrus', 'parietal-operculum']
  },
  'planum-polare': {
    description:
      'The planum polare is the part of the superior temporal plane anterior to the transverse temporal gyrus, extending forward within the lateral sulcus toward the temporal pole. Medially it borders the inferior circular sulcus of the insula. It is regarded as auditory association cortex.',
    supply: 'Middle cerebral artery (MCA).',
    related: ['transverse-temporal-gyrus', 'temporal-pole', 'superior-temporal-gyrus']
  },
  'temporal-pole': {
    description:
      'The temporal pole is the rounded anterior end of the temporal lobe, where the superior, middle and inferior temporal gyri converge; it lies in the anterior part of the middle cranial fossa. Its medial part lies in front of the uncus and the amygdaloid body. It is association cortex (Brodmann area 38) with strong connections to limbic structures.',
    supply: 'Mainly the temporopolar branch of the middle cerebral artery (MCA).',
    clinical:
      'Anterior temporal atrophy, usually asymmetric and often greater on the left, is the imaging hallmark of the semantic variant of primary progressive aphasia (semantic dementia).',
    related: ['superior-temporal-gyrus', 'middle-temporal-gyrus', 'inferior-temporal-gyrus', 'planum-polare', 'parahippocampal-gyrus-anterior']
  },
  'fusiform-gyrus-temporal': {
    description:
      'The fusiform gyrus (lateral occipitotemporal gyrus) lies on the basal surface of the temporal and occipital lobes, between the occipitotemporal sulcus laterally and the collateral sulcus medially. Its temporal part lies lateral to the parahippocampal gyrus and medial to the inferior temporal gyrus. It is visual association cortex of the ventral visual stream, and its middle portion contains face-selective cortex (the fusiform face area).',
    supply: 'Inferior temporal branches of the posterior cerebral artery (PCA).',
    clinical:
      'Bilateral, or sometimes right-sided, lesions of the fusiform gyrus cause prosopagnosia, an inability to recognize familiar faces.',
    related: ['inferior-temporal-gyrus', 'parahippocampal-gyrus-posterior', 'fusiform-gyrus-occipital', 'lingual-gyrus']
  },

  // -------------------------------------------------------------- Occipital lobe
  'fusiform-gyrus-occipital': {
    description:
      'The occipital part of the fusiform gyrus (lateral occipitotemporal gyrus) continues the gyrus onto the basal surface of the occipital lobe, between the occipitotemporal sulcus laterally and the collateral sulcus medially. The lingual gyrus lies medial to it across the collateral sulcus, and the inferior occipital gyrus lies lateral to it. It is ventral visual association cortex involved in object and color processing.',
    supply: 'Posterior cerebral artery (PCA).',
    clinical:
      'Bilateral ventral occipital lesions involving the fusiform and lingual gyri can cause cerebral achromatopsia, a loss of color perception.',
    related: ['fusiform-gyrus-temporal', 'lingual-gyrus', 'inferior-occipital-gyrus']
  },
  'superior-occipital-gyrus': {
    description:
      'The superior occipital gyrus lies on the dorsolateral surface of the occipital lobe, above the lateral occipital sulcus. Anteriorly it is continuous with the superior parietal lobule, and over the superior margin it adjoins the cuneus on the medial surface. It consists of extrastriate visual association cortex.',
    related: ['inferior-occipital-gyrus', 'superior-parietal-lobule', 'cuneus', 'occipital-pole', 'angular-gyrus']
  },
  'inferior-occipital-gyrus': {
    description:
      'The inferior occipital gyrus lies on the inferolateral surface of the occipital lobe, below the lateral occipital sulcus. Anteriorly it is continuous with the inferior temporal gyrus, inferomedially it borders the occipital part of the fusiform gyrus across the occipitotemporal sulcus, and posteriorly it reaches the occipital pole. It consists of extrastriate visual association cortex of the ventral visual stream.',
    related: ['superior-occipital-gyrus', 'fusiform-gyrus-occipital', 'inferior-temporal-gyrus', 'occipital-pole']
  },
  cuneus: {
    description:
      'The cuneus is the wedge-shaped region on the medial surface of the occipital lobe between the parieto-occipital sulcus in front and the calcarine sulcus below. The precuneus lies in front of it across the parieto-occipital sulcus, and the lingual gyrus lies below it across the calcarine sulcus. The cortex of the cuneus lining the upper bank of the calcarine sulcus is primary visual (striate) cortex (V1, Brodmann area 17), representing the contralateral lower visual field; the rest is visual association cortex.',
    supply: 'Calcarine and parieto-occipital branches of the posterior cerebral artery (PCA).',
    clinical:
      'A lesion of the upper (cuneal) bank of the calcarine sulcus causes a contralateral inferior homonymous quadrantanopia.',
    related: ['lingual-gyrus', 'precuneus', 'occipital-pole', 'optic-radiation', 'superior-occipital-gyrus']
  },
  'lingual-gyrus': {
    description:
      'The lingual gyrus (medial occipitotemporal gyrus) lies on the medial and basal surfaces of the occipital lobe, between the calcarine sulcus above and the collateral sulcus below and laterally. Anteriorly it continues into the parahippocampal gyrus, and the fusiform gyrus lies lateral to it across the collateral sulcus. The cortex lining the lower bank of the calcarine sulcus is primary visual cortex (V1), representing the contralateral upper visual field; the rest is visual association cortex.',
    supply: 'Posterior cerebral artery (PCA).',
    clinical:
      'A lesion of the lower (lingual) bank of the calcarine sulcus causes a contralateral superior homonymous quadrantanopia.',
    related: ['cuneus', 'fusiform-gyrus-occipital', 'parahippocampal-gyrus-posterior', 'occipital-pole', 'optic-radiation']
  },
  'occipital-pole': {
    description:
      'The occipital pole is the posterior tip of the cerebral hemisphere, where the medial, lateral and inferior surfaces of the occipital lobe converge. The posterior end of the calcarine sulcus usually reaches it, and the primary visual cortex here represents the central (macular) visual field, which occupies a disproportionately large cortical area.',
    supply:
      'Mainly the calcarine branch of the posterior cerebral artery (PCA), with a variable contribution from terminal branches of the middle cerebral artery (MCA).',
    clinical:
      'A lesion confined to the occipital pole causes contralateral homonymous central scotomas with preserved peripheral vision.',
    related: ['cuneus', 'lingual-gyrus', 'superior-occipital-gyrus', 'inferior-occipital-gyrus']
  },

  // ----------------------------------------------------------------- Limbic lobe
  'cingulate-gyrus-anterior': {
    description:
      'The anterior part of the cingulate gyrus curves around the genu of the corpus callosum on the medial surface, between the callosal sulcus below and the cingulate sulcus above. Below the genu it is continuous with the subcallosal area, and above it is bordered by the medial part of the superior frontal gyrus or, where present, the paracingulate gyrus. The anterior cingulate cortex is involved in emotional and autonomic responses, the affective component of pain, and the initiation and monitoring of goal-directed behavior.',
    supply: 'Pericallosal and callosomarginal branches of the anterior cerebral artery (ACA).',
    clinical:
      'Bilateral anterior cingulate damage, as in bilateral anterior cerebral artery infarction, can cause akinetic mutism, a profound lack of spontaneous movement and speech.',
    related: ['cingulate-gyrus-posterior', 'paracingulate-gyrus', 'subcallosal-area', 'superior-frontal-gyrus', 'brain.corpus-callosum']
  },
  'cingulate-gyrus-posterior': {
    description:
      'The posterior part of the cingulate gyrus lies above the posterior part of the body of the corpus callosum, between the callosal sulcus below and the cingulate and subparietal sulci above. The paracentral lobule and precuneus lie above it, and behind the splenium it narrows into the isthmus. The posterior cingulate cortex is closely connected with the precuneus and medial temporal lobe and is a core region of the default mode network.',
    supply: 'Mainly the pericallosal branches of the anterior cerebral artery (ACA).',
    clinical:
      'Reduced glucose metabolism in the posterior cingulate cortex and precuneus is an early FDG-PET finding in Alzheimer disease.',
    related: ['cingulate-gyrus-anterior', 'cingulate-isthmus', 'precuneus', 'paracentral-lobule-posterior', 'brain.corpus-callosum']
  },
  'cingulate-isthmus': {
    description:
      'The isthmus of the cingulate gyrus is the narrow posterior part of the gyrus that curves behind and below the splenium of the corpus callosum. It connects the posterior cingulate gyrus with the parahippocampal gyrus, completing the C-shaped limbic lobe, and lies just in front of the junction of the calcarine and parieto-occipital sulci. It includes the retrosplenial cortex, which is strongly connected with the hippocampal formation.',
    related: ['cingulate-gyrus-posterior', 'parahippocampal-gyrus-posterior', 'lingual-gyrus', 'precuneus', 'brain.corpus-callosum']
  },
  'parahippocampal-gyrus-anterior': {
    description:
      'The anterior part of the parahippocampal gyrus lies on the medial temporal lobe, separated from the hippocampal formation by the hippocampal sulcus and from the lateral temporal cortex by the rhinal and collateral sulci; its anteromedial end hooks backward as the uncus. Much of its cortex is entorhinal cortex (Brodmann area 28), the main gateway between the neocortex and the hippocampus through the perforant path. The amygdaloid body lies deep to the uncus.',
    supply:
      'Mainly temporal and hippocampal branches of the posterior cerebral artery (PCA); the uncus also receives branches of the anterior choroidal artery.',
    clinical:
      'In uncal (transtentorial) herniation, the uncus is pushed medially over the free edge of the tentorium cerebelli, compressing the ipsilateral oculomotor nerve, which produces a fixed, dilated pupil, and the midbrain.',
    related: ['parahippocampal-gyrus-posterior', 'ambient-gyrus', 'hippocampus-head', 'amygdaloid-body', 'temporal-pole']
  },
  'parahippocampal-gyrus-posterior': {
    description:
      'The posterior part of the parahippocampal gyrus lies on the medial and basal temporal surface between the hippocampal formation medially and the collateral sulcus laterally, with the fusiform gyrus beyond the sulcus. Posteriorly it joins the isthmus of the cingulate gyrus and continues into the lingual gyrus. Its cortex (parahippocampal cortex) projects to the hippocampus through the entorhinal cortex and contributes to memory for scenes and spatial context.',
    supply: 'Posterior cerebral artery (PCA).',
    related: ['parahippocampal-gyrus-anterior', 'cingulate-isthmus', 'fusiform-gyrus-temporal', 'lingual-gyrus', 'hippocampus-body']
  },
  'ambient-gyrus': {
    description:
      'The ambient gyrus (gyrus ambiens) is a small rounded eminence on the uncus, the medially hooked anterior end of the parahippocampal gyrus. It lies on the medial aspect of the uncus below the semilunar gyrus, close to the amygdaloid body and the entorhinal cortex.',
    related: ['parahippocampal-gyrus-anterior', 'amygdaloid-body', 'piriform-cortex', 'hippocampus-head']
  },

  // --------------------------------------------------------------------- Insula
  'short-insular-gyri': {
    description:
      'The short insular gyri, usually three, form the anterior part of the insula, the cortex hidden deep in the lateral sulcus beneath the frontal, parietal and temporal opercula. They lie in front of the central sulcus of the insula, which separates them from the long gyrus, and converge anteroinferiorly toward the insular pole near the limen insulae. The anterior insula is involved in interoception, visceral and autonomic function, and taste.',
    supply: 'Insular branches of the middle cerebral artery (MCA).',
    clinical:
      'Loss of the gray–white matter distinction over the insula (the insular ribbon sign) is an early CT sign of middle cerebral artery infarction.',
    related: ['long-insular-gyrus', 'limen-insulae', 'frontal-agranular-insula', 'ifg-opercular', 'claustrum']
  },
  'long-insular-gyrus': {
    description:
      'The long gyrus of the insula, often divided into two, forms the posterior part of the insula behind the central sulcus of the insula. It is covered by the parietal and temporal opercula and lies medial to the transverse temporal gyri. The posterior insula receives thalamic input related to pain, temperature and visceral sensation.',
    supply: 'Insular branches of the middle cerebral artery (MCA).',
    related: ['short-insular-gyri', 'parietal-operculum', 'transverse-temporal-gyrus', 'claustrum']
  },
  'limen-insulae': {
    description:
      'The limen insulae (insular threshold) is the slightly raised ridge at the anteroinferior angle of the insula, where the insular cortex becomes continuous with the cortex of the anterior perforated substance and the posterior orbital surface. The middle cerebral artery turns here, at its genu, to run posterosuperiorly over the insula as its insular segment. The lateral olfactory stria passes to the limen insulae before turning medially toward the uncus.',
    supply: 'Middle cerebral artery (MCA).',
    related: ['short-insular-gyri', 'lateral-olfactory-gyrus', 'frontal-agranular-insula', 'temporal-agranular-insula', 'posterior-orbital-gyrus']
  },
  'frontal-agranular-insula': {
    description:
      'The frontal agranular insular cortex is the part of the agranular anteroventral insula that adjoins the posterior orbitofrontal cortex near the limen insulae. Agranular insular cortex lacks an internal granular layer (layer IV) and forms a transition between the olfactory (piriform) cortex and the granular cortex of the posterior insula. It is involved in visceral, autonomic and interoceptive processing.',
    supply: 'Insular branches of the middle cerebral artery (MCA).',
    related: ['temporal-agranular-insula', 'limen-insulae', 'posterior-orbital-gyrus', 'short-insular-gyri', 'piriform-cortex']
  },
  'temporal-agranular-insula': {
    description:
      'The temporal agranular insular cortex is the part of the agranular anteroventral insula that lies on the temporal side of the limen insulae, toward the temporal pole. Like the frontal agranular insula, it lacks an internal granular layer (layer IV) and forms a transition between the piriform (olfactory) cortex and the granular cortex of the posterior insula.',
    supply: 'Insular branches of the middle cerebral artery (MCA).',
    related: ['frontal-agranular-insula', 'limen-insulae', 'temporal-pole', 'piriform-cortex', 'planum-polare']
  },

  // ------------------------------------------------------ Olfactory and basal cortex
  'lateral-olfactory-gyrus': {
    description:
      'The lateral olfactory gyrus is the thin strip of gray matter covering the lateral olfactory stria, which carries olfactory tract fibers from the olfactory trigone along the lateral edge of the anterior perforated substance toward the limen insulae and then medially to the uncus. It forms part of the primary olfactory cortex and is continuous with the piriform cortex.',
    related: ['piriform-cortex', 'olfactory-tract', 'limen-insulae', 'anterior-olfactory-nucleus']
  },
  'piriform-cortex': {
    description:
      'The piriform cortex is the main part of the primary olfactory cortex, lying at the junction of the frontal and temporal lobes along the course of the lateral olfactory stria, from the posterior orbital surface across the limen insulae to the anteromedial temporal lobe. It is three-layered paleocortex that receives direct input from the olfactory bulb through the lateral olfactory stria, without a thalamic relay. It projects to the orbitofrontal cortex, the amygdaloid body and the entorhinal cortex.',
    clinical:
      'Seizures arising in the mesial temporal lobe that involve the uncus and piriform cortex may begin with an olfactory aura, typically an unpleasant smell (uncinate fit).',
    related: ['lateral-olfactory-gyrus', 'olfactory-tract', 'amygdaloid-body', 'parahippocampal-gyrus-anterior', 'limen-insulae']
  },
  'anterior-olfactory-nucleus': {
    description:
      'The anterior olfactory nucleus is a group of neurons scattered along the olfactory tract, at the base of the frontal lobe. It receives input from the mitral and tufted cells of the olfactory bulb and projects to the olfactory bulbs of both sides, with crossing fibers passing through the anterior commissure.',
    clinical:
      'The olfactory bulb and anterior olfactory nucleus are among the earliest sites of Lewy pathology in Parkinson disease, consistent with hyposmia often preceding the motor signs.',
    related: ['olfactory-bulb', 'olfactory-tract', 'lateral-olfactory-gyrus', 'piriform-cortex', 'brain.anterior-commissure']
  },
  'basal-forebrain': {
    description:
      'The basal forebrain is the region at the base of the cerebral hemisphere that lies above the anterior perforated substance, below the globus pallidus and anterior commissure, and lateral to the hypothalamus; it includes the substantia innominata. Its nucleus basalis (of Meynert), together with the medial septal nucleus and the nuclei of the diagonal band, contains large cholinergic neurons that provide most of the cholinergic innervation of the cerebral cortex, hippocampus and amygdaloid body. These projections support attention and memory.',
    clinical:
      'Cholinergic neurons of the nucleus basalis are lost early in Alzheimer disease, which is the rationale for treatment with cholinesterase inhibitors.',
    related: ['septal-nuclei', 'nucleus-accumbens', 'globus-pallidus-external', 'brain.anterior-commissure']
  },

  // ------------------------------------------------------------------ Cerebellum
  'cerebellar-hemisphere': {
    description:
      'The cerebellar hemisphere is the large lateral part of the cerebellum on each side of the vermis and paravermal zone, lying in the posterior cranial fossa beneath the tentorium cerebelli and behind the pons and medulla oblongata. Its lateral zone receives input from the contralateral cerebral cortex through the pontine nuclei and middle cerebellar peduncle, and projects through the dentate nucleus and superior cerebellar peduncle to the contralateral thalamus and from there to the motor cortex. It is concerned with the planning and coordination of skilled limb movements.',
    supply:
      'Superior cerebellar artery (SCA) on the superior surface, anterior inferior cerebellar artery (AICA) on the anterior inferior surface and posterior inferior cerebellar artery (PICA) on the posteroinferior surface.',
    clinical:
      'A hemispheric lesion causes ipsilateral limb ataxia, with dysmetria, intention tremor and dysdiadochokinesia.',
    related: ['paravermis', 'brain.cerebellar-vermis', 'cerebellar-nuclei', 'middle-cerebellar-peduncle', 'superior-cerebellar-peduncle']
  },
  paravermis: {
    description:
      'The paravermal (intermediate) zone is the strip of cerebellar cortex on each side of the vermis, between it and the lateral part of the hemisphere, with no sharp surface boundary. It receives spinocerebellar and corticopontine input and projects through the interposed (emboliform and globose) nuclei to the contralateral red nucleus and thalamus. It is involved in adjusting ongoing limb movements.',
    supply:
      'Superior cerebellar artery (SCA) on the superior surface and posterior inferior cerebellar artery (PICA) on the inferior surface.',
    related: ['brain.cerebellar-vermis', 'cerebellar-hemisphere', 'cerebellar-nuclei', 'red-nucleus']
  },
  'cerebellar-nuclei': {
    description:
      'The cerebellar nuclei are masses of gray matter embedded in the white matter of each half of the cerebellum, near the roof of the fourth ventricle; from lateral to medial they are the dentate, emboliform, globose and fastigial nuclei. They give rise to almost all cerebellar output: the dentate and interposed (emboliform and globose) nuclei project mainly through the superior cerebellar peduncle to the contralateral red nucleus and thalamus, and the fastigial nucleus projects to the vestibular nuclei and reticular formation. The dentate nucleus is by far the largest, a folded sheet of gray matter open medially at its hilum.',
    supply: 'Mainly the superior cerebellar artery (SCA).',
    related: ['superior-cerebellar-peduncle', 'cerebellar-hemisphere', 'paravermis', 'red-nucleus', 'brain.fourth-ventricle']
  },
  'superior-cerebellar-peduncle': {
    description:
      'The superior cerebellar peduncle connects the cerebellum with the midbrain and forms the lateral wall of the upper part of the fourth ventricle, with the superior medullary velum stretched between the two peduncles. It carries most cerebellar efferent fibers, from the dentate and interposed nuclei, which decussate in the caudal midbrain tegmentum at the level of the inferior colliculus before reaching the contralateral red nucleus and ventral lateral nucleus of the thalamus. Its main afferent component is the ventral spinocerebellar tract.',
    supply: 'Superior cerebellar artery (SCA).',
    clinical:
      'A lesion of the peduncle below its decussation causes ipsilateral limb ataxia, whereas a lesion of the crossed fibers above the decussation, in the midbrain, causes contralateral ataxia.',
    related: ['cerebellar-nuclei', 'red-nucleus', 'midbrain-tegmentum', 'thalamus-ventral-lateral', 'brain.fourth-ventricle']
  },
  'middle-cerebellar-peduncle': {
    description:
      'The middle cerebellar peduncle is the largest cerebellar peduncle, passing backward from the basilar part of the pons into the cerebellar hemisphere. It consists almost entirely of pontocerebellar fibers, which arise mainly in the contralateral pontine nuclei and relay input from the cerebral cortex (the corticopontocerebellar pathway). The trigeminal nerve emerges at the junction of the pons and the middle cerebellar peduncle.',
    supply:
      'Mainly the anterior inferior cerebellar artery (AICA), with a contribution from the superior cerebellar artery (SCA).',
    clinical:
      'Infarction in the anterior inferior cerebellar artery territory often involves the middle cerebellar peduncle, contributing ipsilateral limb ataxia.',
    related: ['basilar-pons', 'cerebellar-hemisphere', 'inferior-cerebellar-peduncle', 'superior-cerebellar-peduncle']
  },
  'inferior-cerebellar-peduncle': {
    description:
      'The inferior cerebellar peduncle connects the dorsolateral medulla oblongata with the cerebellum, ascending along the lateral margin of the lower fourth ventricle before turning back into the cerebellum medial to the middle cerebellar peduncle. Its larger lateral part (restiform body) carries mainly afferent fibers, including the dorsal spinocerebellar, cuneocerebellar and olivocerebellar tracts. Its smaller medial part (juxtarestiform body) carries reciprocal connections between the cerebellum and the vestibular nuclei.',
    supply: 'Posterior inferior cerebellar artery (PICA).',
    clinical:
      'It is affected in lateral medullary (Wallenberg) syndrome from vertebral or posterior inferior cerebellar artery occlusion, contributing ipsilateral limb ataxia.',
    related: ['medullary-tegmentum', 'inferior-olivary-nucleus', 'middle-cerebellar-peduncle', 'cerebellar-hemisphere', 'brain.cerebellar-vermis']
  },
  'cerebellar-vermis': {
    description:
      'The vermis is the narrow midline part of the cerebellum between the two hemispheres; it lies behind the fourth ventricle, and on the inferior surface it sits in the vallecula between the hemispheres. From front to back its lobules are the lingula, central lobule and culmen of the anterior lobe; the declive, folium, tuber, pyramid and uvula of the posterior lobe; and the nodulus of the flocculonodular lobe. Through the fastigial nucleus it controls axial and proximal muscles for posture and gait, and the nodulus, with the flocculus, forms the vestibulocerebellum.',
    supply:
      'Superior cerebellar artery (SCA) for the superior vermis and posterior inferior cerebellar artery (PICA) for the inferior vermis.',
    clinical:
      'Vermian lesions, such as the anterior superior vermis degeneration of chronic alcohol use, cause truncal and gait ataxia with relatively preserved limb coordination.',
    related: ['brain.fourth-ventricle', 'brain.tentorium-cerebelli', 'brain.l.paravermis', 'brain.r.paravermis']
  },

  // ---------------------------------------------------------------- White matter
  'cerebral-white-matter': {
    description:
      'In this model, cerebral white matter includes all hemispheric white matter not shown as a separate structure: the centrum semiovale beneath the cortex, the corona radiata, and the internal and external capsules. It contains association fibers linking cortical areas within a hemisphere, commissural fibers crossing to the other hemisphere, and projection fibers running between the cortex and the thalamus, basal nuclei, brainstem and spinal cord. The internal capsule, between the caudate nucleus and thalamus medially and the lentiform nucleus laterally, carries corticospinal, corticonuclear and thalamocortical fibers.',
    supply:
      'Long medullary branches of the cortical ACA, MCA and PCA supply the centrum semiovale, while the internal capsule is supplied mainly by the lenticulostriate branches of the MCA, the recurrent artery of Heubner and the anterior choroidal artery.',
    clinical:
      'A small lacunar infarct in the posterior limb of the internal capsule, where descending motor fibers are tightly packed, can cause pure motor hemiparesis of the contralateral face, arm and leg.',
    related: ['brain.corpus-callosum', 'thalamus', 'putamen', 'caudate-body', 'optic-radiation']
  },
  'hindbrain-white-matter': {
    description:
      'This structure represents the white matter of the cerebellum and brainstem that is not shown as a separate structure. In the cerebellum, the central white matter and its branching extensions into the folia form the arbor vitae, which carries afferent fibers to the cerebellar cortex and Purkinje cell axons to the cerebellar nuclei. In the brainstem it includes fiber tracts not segmented individually.',
    supply:
      'Branches of the vertebrobasilar system: the cerebellar arteries (SCA, AICA and PICA) and perforating branches to the brainstem.',
    related: ['cerebellar-hemisphere', 'cerebellar-nuclei', 'middle-cerebellar-peduncle', 'brain.cerebellar-vermis']
  },
  fornix: {
    description:
      'The fornix is the main efferent fiber bundle of the hippocampal formation, arching from the hippocampus beneath the corpus callosum to the hypothalamus. Its fibers gather in the alveus and fimbria, form the crus behind the thalamus, run beside their counterpart beneath the corpus callosum as the body, where the hippocampal commissure crosses, and descend as the column in front of the interventricular foramen and behind the anterior commissure. Most of its postcommissural fibers end in the mammillary body, linking the hippocampus to the Papez circuit.',
    clinical:
      'Bilateral damage to the fornix, for example during removal of a colloid cyst of the third ventricle, can cause severe anterograde amnesia.',
    related: ['hippocampus-body', 'hypothalamus-mammillary-region', 'mammillothalamic-tract', 'septal-nuclei', 'brain.corpus-callosum']
  },
  'mammillothalamic-tract': {
    description:
      'The mammillothalamic tract (bundle of Vicq d’Azyr) is a compact fiber bundle that ascends from the mammillary body through the hypothalamus to the anterior nuclei of the thalamus. It is a link in the Papez circuit, which runs from the hippocampus through the fornix, mammillary body, anterior thalamic nuclei and cingulate gyrus back to the hippocampal formation and is important for episodic memory.',
    supply:
      'Within the thalamus, mainly the tuberothalamic (polar) artery, a branch of the posterior communicating artery.',
    clinical:
      'Interruption of the tract, as in anterior (tuberothalamic) thalamic infarction, is associated with anterograde amnesia.',
    related: ['hypothalamus-mammillary-region', 'thalamus-anterior-nuclei', 'fornix', 'cingulate-gyrus-anterior']
  },
  'optic-radiation': {
    description:
      'The optic radiation (geniculocalcarine tract) carries visual fibers from the lateral geniculate body to the primary visual cortex on the banks of the calcarine sulcus. It leaves the lateral geniculate body through the retrolenticular part of the internal capsule and runs backward lateral to the temporal horn, atrium and occipital horn of the lateral ventricle; its inferior fibers, which carry the upper visual field, first loop forward around the temporal horn into the temporal lobe (Meyer’s loop) before ending in the lingual bank. Fibers for the lower visual field run more directly through the parietal white matter to the cuneal bank.',
    supply:
      'The anterior choroidal artery and deep branches of the middle cerebral artery (MCA) supply its anterior part, and the posterior cerebral artery (PCA) its posterior part near the occipital lobe.',
    clinical:
      'A lesion of Meyer’s loop, for example after anterior temporal lobectomy, causes a contralateral superior homonymous quadrantanopia (“pie in the sky”).',
    related: ['lateral-geniculate-body', 'cuneus', 'lingual-gyrus', 'lateral-ventricle-temporal-horn', 'optic-tract']
  },
  'corpus-callosum': {
    description:
      'The corpus callosum is the largest commissure of the brain, an arched plate of fibers connecting corresponding regions of the two cerebral hemispheres at the floor of the longitudinal cerebral fissure, and it forms much of the roof of the lateral ventricles. From front to back it consists of the rostrum, genu, body and splenium; fibers radiating from the genu into the frontal lobes form the forceps minor, and those from the splenium into the occipital lobes form the forceps major. The cingulate gyrus lies above it across the callosal sulcus, and the septum pellucidum and fornix lie beneath it.',
    supply:
      'Mainly pericallosal branches of the anterior cerebral artery (ACA); the splenium is supplied by branches of the posterior cerebral artery (PCA).',
    clinical:
      'Callosotomy for drug-resistant epilepsy causes a disconnection syndrome in which, for example, objects felt only with the left hand or seen only in the left visual field cannot be named, because the information cannot reach the language areas of the left hemisphere.',
    related: ['brain.anterior-commissure', 'brain.l.cingulate-gyrus-anterior', 'brain.r.cingulate-gyrus-anterior', 'brain.l.fornix', 'brain.r.fornix']
  },
  'anterior-commissure': {
    description:
      'The anterior commissure is a compact bundle of fibers that crosses the midline in the upper part of the lamina terminalis, in the anterior wall of the third ventricle, just in front of the columns of the fornix. Laterally it divides into a small anterior limb carrying olfactory fibers and a larger posterior limb that runs beneath the lentiform nucleus to connect parts of the two temporal lobes. The line joining the anterior and posterior commissures (AC–PC line) is a standard reference for aligning brain images and stereotactic coordinates.',
    related: ['brain.corpus-callosum', 'brain.third-ventricle', 'brain.l.fornix', 'brain.r.fornix']
  }
};
