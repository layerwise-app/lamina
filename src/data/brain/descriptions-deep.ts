import type { StructureContent } from '../content-types';

/** Deep, brainstem, ventricle, meningeal, vascular and visual content, keyed by slug. */
export const deepDescriptions: Record<string, StructureContent> = {
  // ---------------------------------------------------------------------------
  // Meninges
  // ---------------------------------------------------------------------------
  'dura-mater': {
    description:
      'The cranial dura mater is the tough outer meninx, made of an outer periosteal layer adherent to the inner surface of the skull and an inner meningeal layer that continues through the foramen magnum as the spinal dura. The two layers separate to enclose the dural venous sinuses. The meningeal layer also folds inward to form the falx cerebri, tentorium cerebelli, falx cerebelli and diaphragma sellae, which partition the cranial cavity.',
    supply:
      'Meningeal arteries, chiefly the middle meningeal artery from the maxillary artery, which runs between the dura and the skull.',
    innervation:
      'Above the tentorium, meningeal branches of the trigeminal nerve; in the posterior cranial fossa, branches of the upper cervical nerves and the vagus nerve.',
    clinical:
      'A skull fracture at the pterion can tear the middle meningeal artery, producing an epidural hematoma between bone and dura: a biconvex collection that does not usually cross suture lines and may follow a lucid interval.',
    related: ['brain.falx-cerebri', 'brain.tentorium-cerebelli', 'brain.superior-sagittal-sinus', 'brain.arachnoid-mater', 'transverse-sinus']
  },
  'falx-cerebri': {
    description:
      'The falx cerebri is a sickle-shaped fold of meningeal dura that descends vertically into the longitudinal cerebral fissure between the two cerebral hemispheres. It is attached anteriorly to the crista galli and posteriorly to the internal occipital protuberance, and its posterior part blends with the upper surface of the tentorium cerebelli. Its attached upper border encloses the superior sagittal sinus, its free lower border above the corpus callosum encloses the inferior sagittal sinus, and its junction with the tentorium carries the straight sinus.',
    innervation: 'Meningeal branches of the ophthalmic division of the trigeminal nerve.',
    clinical:
      'An expanding supratentorial mass can push the cingulate gyrus under its free edge (subfalcine herniation), which may compress the anterior cerebral artery.',
    related: ['brain.superior-sagittal-sinus', 'brain.inferior-sagittal-sinus', 'brain.straight-sinus', 'brain.tentorium-cerebelli', 'brain.corpus-callosum']
  },
  'tentorium-cerebelli': {
    description:
      'The tentorium cerebelli is a tent-shaped fold of meningeal dura that roofs the posterior cranial fossa, separating the occipital lobes above from the cerebellum below and dividing the cranial cavity into supratentorial and infratentorial compartments. Its attached border runs along the grooves for the transverse sinuses and the superior borders of the petrous temporal bones, while its free concave border bounds the tentorial notch, through which the midbrain passes. The transverse sinuses lie in its attached margin, and the straight sinus runs along its junction with the falx cerebri.',
    innervation: 'Mainly the tentorial branch of the ophthalmic division of the trigeminal nerve.',
    clinical:
      'In transtentorial (uncal) herniation, the medial temporal lobe is forced through the tentorial notch, compressing the oculomotor nerve to produce an ipsilateral dilated pupil and the adjacent cerebral crus to cause contralateral hemiparesis.',
    related: ['brain.falx-cerebri', 'brain.straight-sinus', 'transverse-sinus', 'midbrain-tegmentum', 'parahippocampal-gyrus-anterior']
  },
  'arachnoid-mater': {
    description:
      'The cranial arachnoid mater is the thin, avascular middle meninx, lying against the inner surface of the dura and connected to the pia by delicate trabeculae that cross the subarachnoid space. Unlike the pia, it bridges over the sulci rather than dipping into them. Arachnoid granulations, clusters of arachnoid villi, protrude into the dural venous sinuses, especially the superior sagittal sinus and its lateral lacunae, and are the main route by which cerebrospinal fluid returns to the venous blood.',
    clinical:
      'Tearing of bridging veins as they cross from the brain surface to the dural sinuses produces a subdural hematoma, a crescent-shaped collection that can cross suture lines; brain atrophy in older adults increases the risk.',
    related: ['brain.subarachnoid-space', 'brain.dura-mater', 'brain.pia-mater', 'brain.superior-sagittal-sinus']
  },
  'subarachnoid-space': {
    description:
      'The subarachnoid space lies between the arachnoid and pia mater and contains cerebrospinal fluid, the major cerebral arteries and veins, and the cranial nerve roots near their origins. It widens into cisterns where the arachnoid bridges larger gaps, such as the cerebellomedullary cistern (cisterna magna) and the interpeduncular and chiasmatic cisterns. Cerebrospinal fluid enters it from the fourth ventricle through the median and lateral apertures and is absorbed mainly through arachnoid granulations into the dural venous sinuses, chiefly the superior sagittal sinus.',
    clinical:
      'Nontraumatic subarachnoid hemorrhage is most often caused by rupture of a saccular aneurysm and typically presents with a sudden, severe headache.',
    related: ['brain.arachnoid-mater', 'brain.pia-mater', 'brain.fourth-ventricle', 'brain.superior-sagittal-sinus', 'brain.anterior-communicating-artery']
  },
  'pia-mater': {
    description:
      'The cranial pia mater is the delicate innermost meninx, closely applied to the surface of the brain and following it into every sulcus and fissure. Together with ependyma it forms the tela choroidea, from which the choroid plexuses of the ventricles develop. It accompanies blood vessels for a short distance as they penetrate the brain.',
    clinical:
      'Meningitis is inflammation of the leptomeninges, the pia and arachnoid, and of the cerebrospinal fluid between them, typically presenting with fever, headache and neck stiffness.',
    related: ['brain.arachnoid-mater', 'brain.subarachnoid-space', 'choroid-plexus']
  },

  // ---------------------------------------------------------------------------
  // Dural venous sinuses
  // ---------------------------------------------------------------------------
  'superior-sagittal-sinus': {
    description:
      'The superior sagittal sinus is the unpaired dural venous sinus running in the attached upper border of the falx cerebri, from near the crista galli to the internal occipital protuberance, enlarging as it passes backward. Along its course it communicates with lateral venous lacunae in the dura, into which many arachnoid granulations protrude.',
    supply:
      'Receives the superior cerebral veins, dural and diploic veins, and cerebrospinal fluid through arachnoid granulations; drains into the confluence of sinuses, usually continuing mainly into the right transverse sinus.',
    clinical:
      'Superior sagittal sinus thrombosis, associated with prothrombotic states such as pregnancy, the puerperium and oral contraceptive use, causes headache, raised intracranial pressure, seizures and often hemorrhagic venous infarcts.',
    related: ['brain.falx-cerebri', 'brain.confluence-of-sinuses', 'brain.arachnoid-mater', 'brain.inferior-sagittal-sinus', 'transverse-sinus']
  },
  'inferior-sagittal-sinus': {
    description:
      'The inferior sagittal sinus is a small dural venous sinus running in the posterior part of the free lower margin of the falx cerebri, above the corpus callosum. At the free edge of the tentorium cerebelli it joins the great cerebral vein to form the straight sinus.',
    supply:
      'Receives veins from the falx cerebri and the medial surfaces of the cerebral hemispheres; drains into the straight sinus.',
    related: ['brain.falx-cerebri', 'brain.straight-sinus', 'brain.superior-sagittal-sinus', 'brain.corpus-callosum']
  },
  'straight-sinus': {
    description:
      'The straight sinus runs posteroinferiorly along the junction of the falx cerebri with the tentorium cerebelli, from the free edge of the tentorium to the confluence of sinuses. It is formed by the union of the inferior sagittal sinus and the great cerebral vein, so it carries much of the venous blood from the deep structures of the brain.',
    supply:
      'Receives the inferior sagittal sinus, the great cerebral vein and superior cerebellar veins; drains into the confluence of sinuses, usually continuing mainly into the left transverse sinus.',
    clinical:
      'Thrombosis of the straight sinus and deep cerebral veins can cause bilateral thalamic venous infarction with reduced consciousness.',
    related: ['brain.inferior-sagittal-sinus', 'brain.confluence-of-sinuses', 'brain.falx-cerebri', 'brain.tentorium-cerebelli', 'thalamus']
  },
  'confluence-of-sinuses': {
    description:
      'The confluence of sinuses is the meeting point of the superior sagittal, straight and occipital sinuses beside the internal occipital protuberance, from which the transverse sinuses arise. Its pattern varies: often the superior sagittal sinus drains mainly to the right transverse sinus and the straight sinus mainly to the left, with a variable connection between them.',
    supply:
      'Receives the superior sagittal, straight and occipital sinuses; drains into the right and left transverse sinuses.',
    related: ['brain.superior-sagittal-sinus', 'brain.straight-sinus', 'brain.tentorium-cerebelli', 'transverse-sinus']
  },
  'transverse-sinus': {
    description:
      'The transverse sinus runs laterally from the confluence of sinuses in the attached margin of the tentorium cerebelli, grooving the occipital bone, to the posterior part of the petrous temporal bone, where it turns downward as the sigmoid sinus. The two transverse sinuses are often unequal, the right usually being larger because it typically continues the superior sagittal sinus.',
    supply:
      'Receives blood from the confluence of sinuses, together with inferior cerebral and cerebellar veins and, near its end, the superior petrosal sinus; drains into the sigmoid sinus.',
    related: ['brain.confluence-of-sinuses', 'sigmoid-sinus', 'brain.tentorium-cerebelli', 'brain.superior-sagittal-sinus']
  },
  'sigmoid-sinus': {
    description:
      'The sigmoid sinus is the S-shaped continuation of the transverse sinus, curving downward in a deep groove on the inner surface of the mastoid part of the temporal bone, separated from the mastoid air cells by a thin plate of bone. It ends at the jugular foramen, where it continues as the internal jugular vein.',
    supply:
      'Receives the transverse sinus and communicates with extracranial veins through the mastoid and condylar emissary veins; drains through the jugular foramen into the internal jugular vein.',
    clinical:
      'Infection spreading from otitis media or mastoiditis can cause septic thrombosis of the sigmoid sinus.',
    related: ['transverse-sinus', 'brain.confluence-of-sinuses', 'brain.dura-mater']
  },

  // ---------------------------------------------------------------------------
  // Basal nuclei
  // ---------------------------------------------------------------------------
  'caudate-head': {
    description:
      'The head of the caudate nucleus is the enlarged rostral part of the caudate, bulging into the lateral wall of the frontal horn of the lateral ventricle. It is separated from the putamen by the anterior limb of the internal capsule, although the two remain joined by strands of gray matter crossing the capsule and fuse ventrally in the region of the nucleus accumbens. With the putamen it forms the dorsal striatum, the main input stage of the basal nuclei, receiving glutamatergic afferents from the cerebral cortex, especially association areas, and dopaminergic afferents from the substantia nigra.',
    supply:
      'Recurrent artery of Heubner from the anterior cerebral artery and lenticulostriate branches of the middle cerebral artery.',
    clinical:
      'In Huntington disease, atrophy of the caudate nucleus flattens the normally convex lateral wall of the frontal horn, so the horns appear enlarged on imaging.',
    related: ['caudate-body', 'putamen', 'nucleus-accumbens', 'lateral-ventricle-frontal-horn']
  },
  'caudate-body': {
    description:
      'The body of the caudate nucleus continues backward from the head along the floor of the central part of the lateral ventricle, lying dorsolateral to the thalamus. The groove between the caudate body and the thalamus carries the stria terminalis and the thalamostriate vein, and laterally the caudate body is bordered by fibers of the internal capsule and corona radiata. Posteriorly it tapers into the tail; like the head, it receives cortical and nigral afferents and projects to the globus pallidus and substantia nigra.',
    supply: 'Mainly lenticulostriate branches of the middle cerebral artery.',
    related: ['caudate-head', 'caudate-tail', 'lateral-ventricle-body', 'thalamus']
  },
  'caudate-tail': {
    description:
      'The tail of the caudate nucleus is its slender caudal continuation, which curves down around the posterior thalamus along the wall of the atrium and then runs forward in the roof of the temporal horn of the lateral ventricle. It ends near the amygdaloid body, accompanied along its course by the stria terminalis. The C-shaped course of the caudate nucleus mirrors that of the lateral ventricle, reflecting the curved growth of the cerebral hemisphere during development.',
    related: ['caudate-body', 'lateral-ventricle-atrium', 'lateral-ventricle-temporal-horn', 'amygdaloid-body']
  },
  'putamen': {
    description:
      'The putamen is the larger, lateral part of the lentiform nucleus, lying lateral to the globus pallidus and separated by the external capsule from the claustrum, beyond which lie the extreme capsule and insula. The internal capsule separates the lentiform nucleus from the caudate nucleus and thalamus. With the caudate nucleus it forms the dorsal striatum: it receives glutamatergic input mainly from sensorimotor cortex and dopaminergic input from the substantia nigra pars compacta, and its GABAergic projection neurons send fibers to the globus pallidus and substantia nigra pars reticulata.',
    supply: 'Lenticulostriate branches of the middle cerebral artery.',
    clinical:
      'The putamen is the most common site of hypertensive intracerebral hemorrhage, from rupture of lenticulostriate branches; extension into the adjacent internal capsule produces contralateral hemiparesis.',
    related: ['caudate-head', 'globus-pallidus-external', 'claustrum', 'substantia-nigra']
  },
  'globus-pallidus-external': {
    description:
      'The lateral globus pallidus (GPe) is the outer segment of the pallidum, separated from the putamen by the lateral medullary lamina and from the medial globus pallidus by the medial medullary lamina. It is a key nucleus of the indirect pathway, receiving GABAergic input from the striatum and sending GABAergic projections that include a major projection to the subthalamic nucleus, which in turn projects back to it. Its pale appearance in fresh sections reflects the many myelinated fibers passing through it.',
    supply: 'Lenticulostriate branches of the middle cerebral artery.',
    related: ['putamen', 'globus-pallidus-internal', 'subthalamic-nucleus']
  },
  'globus-pallidus-internal': {
    description:
      'The medial globus pallidus (GPi) is the inner segment of the pallidum, lying between the lateral globus pallidus and the internal capsule. Together with the substantia nigra pars reticulata it is the main output nucleus of the basal nuclei, receiving GABAergic striatal input through the direct pathway and glutamatergic input from the subthalamic nucleus. Its tonically active GABAergic neurons project through the ansa lenticularis and lenticular fasciculus to the ventral anterior and ventral lateral nuclei of the thalamus.',
    supply:
      'Mainly the anterior choroidal artery, with contributions from lenticulostriate branches of the middle cerebral artery.',
    clinical:
      'The medial globus pallidus is an established target for deep brain stimulation in Parkinson disease and dystonia.',
    related: ['globus-pallidus-external', 'subthalamic-nucleus', 'thalamus-ventral-anterior', 'thalamus-ventral-lateral', 'anterior-choroidal-artery']
  },
  'nucleus-accumbens': {
    description:
      'The nucleus accumbens is the main component of the ventral striatum, lying where the head of the caudate nucleus and the putamen fuse ventrally, lateral to the septal nuclei. It receives dopaminergic input from the ventral tegmental area and glutamatergic input from the prefrontal cortex, hippocampus and amygdaloid body, and projects to the ventral pallidum and midbrain. It is a central node of reward and motivation circuits, linking limbic information to goal-directed behavior.',
    clinical:
      'As the main target of the mesolimbic dopamine pathway, it is implicated in the reinforcing effects of addictive drugs.',
    related: ['caudate-head', 'putamen', 'septal-nuclei', 'amygdala-basal-nucleus']
  },
  'claustrum': {
    description:
      'The claustrum is a thin sheet of gray matter lying deep to the insular cortex, between the external capsule medially and the extreme capsule laterally. It is reciprocally connected with widespread areas of the cerebral cortex. Its function remains incompletely understood, with proposed roles in attention and in coordinating activity across cortical regions.',
    related: ['putamen', 'short-insular-gyri', 'long-insular-gyrus']
  },

  // ---------------------------------------------------------------------------
  // Thalamus
  // ---------------------------------------------------------------------------
  'thalamus': {
    description:
      'The thalamus is a large ovoid mass of gray matter forming most of the dorsal diencephalon, lying medial to the posterior limb of the internal capsule; its medial surface forms the upper lateral wall of the third ventricle, and its upper surface contributes to the floor of the central part of the lateral ventricle. A Y-shaped internal medullary lamina divides it into anterior, medial and lateral nuclear groups, and the two thalami are often joined across the third ventricle by the interthalamic adhesion. It relays and modulates sensory signals of every modality except olfaction, together with motor, limbic and arousal-related information, on their way to the cerebral cortex, with which it is reciprocally connected. In this model the named thalamic nuclei are shown separately; this structure represents the remaining thalamic tissue.',
    supply:
      'Mainly thalamoperforating and thalamogeniculate branches of the posterior cerebral artery, with posterior choroidal branches and perforating branches of the posterior communicating artery.',
    clinical:
      'Thalamic infarcts, usually from occlusion of small penetrating branches of the posterior cerebral or posterior communicating artery, produce deficits that depend on the nuclei involved, ranging from contralateral sensory loss to amnesia and reduced arousal.',
    related: ['brain.third-ventricle', 'pulvinar', 'thalamus-mediodorsal', 'thalamus-ventral-lateral', 'hypothalamus']
  },
  'thalamus-anterior-nuclei': {
    description:
      'The anterior nuclei of the thalamus lie in the anterior tubercle of the thalamus, enclosed by the forked rostral end of the internal medullary lamina, just behind the interventricular foramen. They receive the mammillothalamic tract from the mammillary body, as well as fibers from the hippocampal formation through the fornix, and project to the cingulate gyrus. They are a key relay of the Papez circuit and contribute to episodic memory.',
    clinical:
      'The anterior nucleus is an established deep brain stimulation target for drug-resistant focal epilepsy.',
    related: ['mammillothalamic-tract', 'hypothalamus-mammillary-region', 'cingulate-gyrus-anterior', 'fornix', 'thalamus-lateral-dorsal']
  },
  'thalamus-mediodorsal': {
    description:
      'The mediodorsal nucleus (dorsomedial nucleus) is the large principal nucleus of the medial thalamic group, lying between the internal medullary lamina and the midline nuclei beside the third ventricle. It is reciprocally connected with the prefrontal cortex and receives input from limbic and basal forebrain structures, including the amygdaloid body and ventral pallidum. Through these connections it contributes to executive function, working memory and emotional behavior.',
    clinical:
      'Damage to the mediodorsal nucleus, together with the mammillary bodies, is associated with the persistent amnesia of Korsakoff syndrome.',
    related: ['brain.thalamus-midline-nuclei', 'thalamus-anterior-nuclei', 'thalamus-centromedian', 'amygdaloid-body']
  },
  'thalamus-lateral-dorsal': {
    description:
      'The lateral dorsal nucleus is the most rostral nucleus of the dorsal tier of the lateral nuclear group, lying on the dorsal surface of the thalamus just behind the anterior nuclei. Although part of the lateral group, it is functionally allied with the anterior nuclei, being connected chiefly with the cingulate gyrus and receiving input from the hippocampal formation. It is therefore regarded as part of the limbic thalamus.',
    related: ['thalamus-anterior-nuclei', 'thalamus-lateral-posterior', 'cingulate-gyrus-posterior']
  },
  'thalamus-lateral-posterior': {
    description:
      'The lateral posterior nucleus lies in the dorsal tier of the lateral nuclear group, between the lateral dorsal nucleus in front and the pulvinar behind, with which it is often grouped. It is reciprocally connected with the posterior parietal association cortex, especially the superior parietal lobule. It is thought to take part in integrating somatosensory and visual information for spatial processing.',
    related: ['pulvinar', 'thalamus-lateral-dorsal', 'superior-parietal-lobule']
  },
  'thalamus-ventral-anterior': {
    description:
      'The ventral anterior nucleus occupies the rostral part of the ventral tier of the lateral nuclear group, in front of the ventral lateral nucleus. It receives GABAergic output from the medial globus pallidus and substantia nigra pars reticulata and projects to premotor and prefrontal cortex. It is thus a thalamic link through which basal nuclei output influences the planning and initiation of movement.',
    related: ['globus-pallidus-internal', 'substantia-nigra', 'thalamus-ventral-lateral']
  },
  'thalamus-ventral-lateral': {
    description:
      'The ventral lateral nucleus lies in the ventral tier of the lateral nuclear group, between the ventral anterior nucleus in front and the ventral posterior nuclei behind. It is the principal motor relay of the thalamus, receiving the output of the contralateral cerebellar nuclei through the superior cerebellar peduncle and input from the medial globus pallidus, and projecting to the primary motor and premotor cortex.',
    clinical:
      'Its cerebellar-recipient posterior part, the ventral intermediate nucleus, is the standard surgical target for treating essential tremor.',
    related: ['thalamus-ventral-anterior', 'globus-pallidus-internal', 'superior-cerebellar-peduncle', 'cerebellar-nuclei', 'precentral-gyrus']
  },
  'thalamus-vpl': {
    description:
      'The ventral posterolateral nucleus lies in the posterior part of the ventral tier, lateral to the ventral posteromedial nucleus. It receives the medial lemniscus and spinothalamic tract, carrying touch, vibration, position sense, pain and temperature from the contralateral trunk and limbs in a somatotopic arrangement. It projects through the posterior limb of the internal capsule to the primary somatosensory cortex of the postcentral gyrus.',
    supply: 'Thalamogeniculate branches of the posterior cerebral artery.',
    clinical:
      'Infarction of the ventral posterior nuclei causes contralateral hemisensory loss, sometimes followed by severe central pain (thalamic pain syndrome of Dejerine–Roussy).',
    related: ['thalamus-vpm', 'postcentral-gyrus', 'medullary-tegmentum', 'thalamus']
  },
  'thalamus-vpm': {
    description:
      'The ventral posteromedial nucleus lies medial to the ventral posterolateral nucleus in the posterior part of the ventral tier. It receives trigeminothalamic fibers carrying somatic sensation from the face and oral cavity, mainly from the contralateral side, and projects to the face area of the postcentral gyrus. Its small parvocellular part relays taste to the gustatory cortex of the insula and frontoparietal operculum.',
    supply: 'Thalamogeniculate branches of the posterior cerebral artery.',
    related: ['thalamus-vpl', 'postcentral-gyrus', 'pontine-tegmentum', 'thalamus-centromedian']
  },
  'thalamus-centromedian': {
    description:
      'The centromedian nucleus is the largest of the intralaminar nuclei, enclosed within the caudal part of the internal medullary lamina between the mediodorsal nucleus and the ventral posterior nuclei. It receives input from the medial globus pallidus and the motor cortex and projects mainly to the striatum, especially the putamen. It is therefore closely tied to basal nuclei circuitry, and it also receives input from the brainstem reticular formation.',
    related: ['thalamus-parafascicular', 'putamen', 'globus-pallidus-internal', 'thalamus-mediodorsal']
  },
  'thalamus-parafascicular': {
    description:
      'The parafascicular nucleus is an intralaminar nucleus lying medial to the centromedian nucleus in the caudal thalamus, named for its position beside the fasciculus retroflexus. Like the centromedian nucleus, it projects mainly to the striatum, preferentially the caudate nucleus, and receives input from the brainstem reticular formation. This thalamostriatal system is thought to contribute to attention and the selection of behavior.',
    related: ['thalamus-centromedian', 'habenular-nuclei', 'caudate-head']
  },
  'pulvinar': {
    description:
      'The pulvinar is the large posterior nucleus of the thalamus, whose rounded posterior pole overhangs the geniculate bodies and the dorsal midbrain. It is the largest thalamic nucleus in humans and is reciprocally connected with extensive parietal, temporal and occipital association cortex. It also receives input from the superior colliculus and visual cortex and is involved in visual attention and multisensory integration.',
    supply: 'Mainly the posterior choroidal branches of the posterior cerebral artery.',
    related: ['lateral-geniculate-body', 'medial-geniculate-body', 'superior-colliculus', 'thalamus-lateral-posterior']
  },
  'lateral-geniculate-body': {
    description:
      'The lateral geniculate body is a thalamic relay nucleus forming a small swelling on the inferolateral aspect of the posterior thalamus, beneath the pulvinar, at the termination of the optic tract. It receives most optic tract fibers and is organized into six layers: crossed fibers from the contralateral nasal retina end in layers 1, 4 and 6, and uncrossed fibers from the ipsilateral temporal retina in layers 2, 3 and 5. Its neurons project through the optic radiation to the primary visual cortex along the calcarine sulcus.',
    supply:
      'Anterior choroidal artery and lateral posterior choroidal branches of the posterior cerebral artery.',
    clinical: 'A lesion of the lateral geniculate body causes a contralateral homonymous visual field defect.',
    related: ['optic-tract', 'optic-radiation', 'pulvinar', 'retina']
  },
  'medial-geniculate-body': {
    description:
      'The medial geniculate body is the thalamic relay nucleus of the auditory pathway, forming a small swelling on the posterior thalamus beneath the pulvinar, medial to the lateral geniculate body. It receives ascending auditory fibers from the inferior colliculus through the brachium of the inferior colliculus. It projects through the acoustic radiation, in the sublenticular part of the internal capsule, to the primary auditory cortex of the transverse temporal gyri.',
    clinical:
      'Because ascending auditory pathways are bilateral above the level of the cochlear nuclei, a unilateral lesion here does not cause deafness in either ear.',
    related: ['inferior-colliculus', 'transverse-temporal-gyrus', 'lateral-geniculate-body', 'pulvinar']
  },
  'thalamus-midline-nuclei': {
    description:
      'The midline nuclei of the thalamus are small cell groups lying beneath the ependyma of the medial thalamic surface, along the lateral wall of the third ventricle and within the interthalamic adhesion. They are connected with the hypothalamus and with limbic structures such as the hippocampal formation, amygdaloid body, nucleus accumbens and medial prefrontal cortex. They are thought to contribute to arousal and to visceral and emotional behavior; the nucleus reuniens is shown separately in this model.',
    related: ['brain.nucleus-reuniens', 'brain.third-ventricle', 'thalamus-mediodorsal', 'hypothalamus']
  },
  'nucleus-reuniens': {
    description:
      'The nucleus reuniens lies in the ventral part of the midline thalamus, just above the hypothalamus beside the third ventricle. Studied mainly in animals, it is reciprocally connected with the medial prefrontal cortex and the hippocampal formation. It is thought to coordinate interactions between these regions during memory and spatial navigation.',
    related: ['brain.thalamus-midline-nuclei', 'brain.third-ventricle', 'hippocampus-body']
  },

  // ---------------------------------------------------------------------------
  // Hypothalamus
  // ---------------------------------------------------------------------------
  'hypothalamus': {
    description:
      'The hypothalamus forms the ventral part of the diencephalon, lying below the hypothalamic sulcus in the floor and lower lateral walls of the third ventricle, from the lamina terminalis and optic chiasm in front to the mammillary bodies behind. It is the principal regulator of the autonomic nervous system and, through the pituitary gland, of the endocrine system, controlling homeostatic functions such as body temperature, fluid balance, feeding and circadian rhythms. In this model the preoptic area and the supraoptic, tuberal and mammillary regions are shown separately; this structure represents the remaining hypothalamic tissue.',
    supply: 'Small perforating branches from the vessels of the cerebral arterial circle (circle of Willis).',
    related: ['brain.third-ventricle', 'thalamus', 'hypothalamus-tuberal-region', 'brain.optic-chiasm', 'fornix']
  },
  'preoptic-area': {
    description:
      'The preoptic area is the most rostral part of the hypothalamic region, lying beside the anterior part of the third ventricle just behind the lamina terminalis and above the optic chiasm. It contains neurons involved in thermoregulation, the promotion of sleep and reproductive behavior. It is continuous caudally with the anterior hypothalamus of the supraoptic region.',
    related: ['hypothalamus-supraoptic-region', 'brain.optic-chiasm', 'brain.third-ventricle', 'septal-nuclei', 'hypothalamus']
  },
  'hypothalamus-supraoptic-region': {
    description:
      'The supraoptic (chiasmatic) region is the anterior part of the hypothalamus, lying above the optic chiasm. It contains the supraoptic and paraventricular nuclei, whose large neurons synthesize vasopressin and oxytocin and send their axons through the hypothalamohypophysial tract to the posterior pituitary, as well as the suprachiasmatic nucleus, which receives direct retinal input and acts as the master circadian pacemaker. Smaller neurons of the paraventricular nucleus release corticotropin-releasing and thyrotropin-releasing hormones into the hypophysial portal vessels to regulate the anterior pituitary.',
    clinical:
      'Damage to the supraoptic and paraventricular nuclei or their axons, as after pituitary surgery or head trauma, causes central diabetes insipidus.',
    related: ['brain.optic-chiasm', 'preoptic-area', 'hypothalamus-tuberal-region', 'brain.third-ventricle']
  },
  'hypothalamus-tuberal-region': {
    description:
      'The tuberal region is the middle part of the hypothalamus, centered on the tuber cinereum, from which the infundibulum descends to the pituitary gland. It contains the arcuate, ventromedial and dorsomedial nuclei, which are involved in feeding, energy balance and endocrine and autonomic control. At the median eminence, hypothalamic releasing and inhibiting hormones, including dopamine from arcuate neurons that inhibits prolactin secretion, enter the hypophysial portal vessels to reach the anterior pituitary.',
    clinical:
      'Compression or section of the pituitary stalk interrupts dopamine delivery to the anterior pituitary, causing mild hyperprolactinemia (the stalk effect).',
    related: ['hypothalamus-supraoptic-region', 'hypothalamus-mammillary-region', 'brain.third-ventricle', 'brain.optic-chiasm']
  },
  'hypothalamus-mammillary-region': {
    description:
      'The mammillary region is the posterior part of the hypothalamus, comprising the mammillary body, a rounded swelling on the floor of the diencephalon in the interpeduncular fossa, and the posterior hypothalamic nucleus above it. The mammillary body receives the fornix from the hippocampal formation and projects through the mammillothalamic tract to the anterior nuclei of the thalamus, forming part of the Papez circuit for memory. The posterior hypothalamic nucleus is involved in arousal and autonomic regulation.',
    clinical:
      'In Wernicke–Korsakoff syndrome from thiamine deficiency, typically with chronic alcohol use, the mammillary bodies are characteristically damaged and later atrophic, accompanying severe anterograde amnesia.',
    related: ['mammillothalamic-tract', 'fornix', 'thalamus-anterior-nuclei', 'hypothalamus-tuberal-region']
  },

  // ---------------------------------------------------------------------------
  // Epithalamus and subthalamus
  // ---------------------------------------------------------------------------
  'habenular-nuclei': {
    description:
      'The habenular nuclei lie in the habenular trigone on the dorsomedial surface of the posterior thalamus, beside the stalk of the pineal gland, and are connected across the midline by the habenular commissure. They receive input mainly through the stria medullaris of the thalamus from the septal area, lateral hypothalamus and pallidum, and project through the fasciculus retroflexus to the interpeduncular nucleus and midbrain monoaminergic nuclei. The habenula thus links forebrain limbic regions with dopaminergic and serotonergic neurons and has been implicated in reward and aversion.',
    related: ['brain.pineal-gland', 'thalamus-parafascicular', 'septal-nuclei', 'brain.third-ventricle']
  },
  'subthalamic-nucleus': {
    description:
      'The subthalamic nucleus is a lens-shaped nucleus in the subthalamus, lying below the thalamus, medial to the internal capsule and above the rostral part of the substantia nigra. Its glutamatergic neurons receive input from the lateral globus pallidus and the cerebral cortex and excite the medial globus pallidus and substantia nigra pars reticulata. It is a key node of the indirect pathway, increasing the basal nuclei output that inhibits the thalamus.',
    clinical:
      'A lesion, typically a small infarct, causes contralateral hemiballismus, with violent flinging movements of the limbs.',
    related: ['globus-pallidus-external', 'globus-pallidus-internal', 'substantia-nigra', 'zona-incerta']
  },
  'zona-incerta': {
    description:
      'The zona incerta is a thin sheet of gray matter in the subthalamus, lying between the thalamic fasciculus above and the lenticular fasciculus below, and continuous laterally with the reticular nucleus of the thalamus. It has widespread connections with the cerebral cortex, thalamus, brainstem and spinal cord. It is thought to contribute to arousal, attention, posture and locomotion, but its functions in humans remain incompletely understood.',
    related: ['subthalamic-nucleus', 'thalamus', 'hypothalamus']
  },
  'pineal-gland': {
    description:
      'The pineal gland is a small cone-shaped endocrine organ in the midline, attached by its stalk to the posterior wall of the third ventricle and projecting backward above the superior colliculi, beneath the splenium of the corpus callosum. Its pinealocytes secrete melatonin at night under the control of the suprachiasmatic nucleus, relayed through a sympathetic pathway via the superior cervical ganglion. Calcification of the gland is common in adults and makes it a useful midline landmark on imaging.',
    supply: 'Medial posterior choroidal branches of the posterior cerebral artery.',
    clinical:
      'Pineal region tumors can compress the dorsal midbrain, causing Parinaud syndrome with impaired upward gaze, and the cerebral aqueduct, causing obstructive hydrocephalus.',
    related: ['habenular-nuclei', 'superior-colliculus', 'brain.third-ventricle', 'brain.cerebral-aqueduct', 'brain.corpus-callosum']
  },

  // ---------------------------------------------------------------------------
  // Hippocampus
  // ---------------------------------------------------------------------------
  'hippocampus-head': {
    description:
      'The head of the hippocampus (pes hippocampi) is the broad anterior part of the hippocampus, lying in the floor of the temporal horn of the lateral ventricle and marked on its ventricular surface by ridges called hippocampal digitations. It lies just behind and below the amygdaloid body and extends medially into the uncus. Like the rest of the hippocampus, it is essential for forming new declarative memories.',
    supply:
      'Hippocampal branches of the posterior cerebral artery, with a contribution from the anterior choroidal artery.',
    clinical:
      'Hippocampal sclerosis, with neuronal loss and gliosis, is the most common pathological finding in drug-resistant mesial temporal lobe epilepsy.',
    related: ['amygdaloid-body', 'hippocampus-body', 'lateral-ventricle-temporal-horn', 'parahippocampal-gyrus-anterior']
  },
  'hippocampus-body': {
    description:
      'The body of the hippocampus continues backward from the head along the floor of the temporal horn of the lateral ventricle, covered on its ventricular surface by the alveus, whose fibers gather medially into the fimbria. It consists of the cornu ammonis and dentate gyrus, a three-layered archicortex that receives input mainly from the entorhinal cortex and sends output through the subiculum and the fornix. The hippocampus is essential for forming new declarative memories and for spatial memory.',
    supply: 'Hippocampal branches of the posterior cerebral artery.',
    clinical:
      'Bilateral hippocampal damage, as after hypoxic–ischemic injury to which the CA1 field is particularly vulnerable, causes severe anterograde amnesia.',
    related: ['hippocampus-head', 'hippocampus-tail', 'fornix', 'parahippocampal-gyrus-posterior', 'lateral-ventricle-temporal-horn']
  },
  'hippocampus-tail': {
    description:
      'The tail of the hippocampus is its narrow posterior part, curving upward behind the pulvinar of the thalamus toward the splenium of the corpus callosum, near the atrium of the lateral ventricle. Here the fimbria leaves the hippocampus to become the crus of the fornix. The hippocampal gray matter thins out and continues as a vestigial strip, the indusium griseum, over the upper surface of the corpus callosum.',
    supply: 'Hippocampal branches of the posterior cerebral artery.',
    related: ['hippocampus-body', 'fornix', 'lateral-ventricle-atrium', 'pulvinar', 'brain.corpus-callosum']
  },

  // ---------------------------------------------------------------------------
  // Amygdaloid body
  // ---------------------------------------------------------------------------
  'amygdaloid-body': {
    description:
      'The amygdaloid body (amygdala) is an almond-shaped nuclear complex in the anteromedial temporal lobe, lying beneath the uncus, in front of the hippocampal head and anterosuperior to the tip of the temporal horn of the lateral ventricle. Broadly, its basolateral nuclei receive sensory and cortical information, while its central and medial nuclei project through the stria terminalis and the ventral amygdalofugal pathway to the hypothalamus and brainstem. It assigns emotional significance to stimuli and coordinates fear-related learning and the autonomic and endocrine responses to threat. In this model its individual nuclei are shown separately; this structure represents the remaining amygdaloid tissue.',
    clinical:
      'Bilateral damage to the amygdaloid bodies and anterior temporal lobes, as in herpes simplex encephalitis, can cause Klüver–Bucy syndrome, with placidity, hyperorality, hypersexuality and visual agnosia.',
    related: ['hippocampus-head', 'lateral-ventricle-temporal-horn', 'bed-nucleus-stria-terminalis', 'hypothalamus', 'amygdala-central-nucleus']
  },
  'amygdala-lateral-nucleus': {
    description:
      'The lateral nucleus is the most lateral nucleus of the basolateral group of the amygdala, bordering the white matter of the temporal lobe. It is the main entry point for sensory information reaching the amygdala from the thalamus and sensory association cortex, and it projects within the amygdala chiefly to the basal and accessory basal nuclei. In animal studies it is a key site of plasticity in fear conditioning.',
    related: ['amygdala-basal-nucleus', 'amygdala-accessory-basal-nucleus', 'amygdala-central-nucleus', 'amygdaloid-body']
  },
  'amygdala-basal-nucleus': {
    description:
      'The basal nucleus (basolateral nucleus) is the large nucleus of the basolateral group lying medial to the lateral nucleus. It receives input from the lateral nucleus and is reciprocally connected with the orbitofrontal and medial prefrontal cortex and with the hippocampal formation. It projects to the central nucleus and to the ventral striatum, linking emotional value to motivated behavior.',
    related: ['amygdala-lateral-nucleus', 'amygdala-accessory-basal-nucleus', 'amygdala-central-nucleus', 'nucleus-accumbens']
  },
  'amygdala-accessory-basal-nucleus': {
    description:
      'The accessory basal nucleus (basomedial nucleus) is the most medial nucleus of the basolateral group, lying medial to the basal nucleus. Like the other basolateral nuclei, it receives input from the lateral nucleus, is interconnected with cortical areas and the hippocampal formation, and projects to the central nucleus.',
    related: ['amygdala-basal-nucleus', 'amygdala-lateral-nucleus', 'amygdala-central-nucleus', 'amygdala-medial-nucleus']
  },
  'amygdala-central-nucleus': {
    description:
      'The central nucleus lies in the dorsomedial part of the amygdala and is continuous, through the sublenticular basal forebrain, with the bed nucleus of the stria terminalis, the two forming the core of the extended amygdala. It receives input from the basolateral nuclei and is the main output of the amygdala for fear responses. Its projections to the hypothalamus and brainstem drive the autonomic, endocrine and behavioral components of fear, such as changes in heart rate and freezing.',
    related: ['bed-nucleus-stria-terminalis', 'amygdala-basal-nucleus', 'amygdala-lateral-nucleus', 'hypothalamus', 'midbrain-tegmentum']
  },
  'amygdala-medial-nucleus': {
    description:
      'The medial nucleus lies on the dorsomedial surface of the amygdala and belongs to its corticomedial group. It receives olfactory input and projects through the stria terminalis to the bed nucleus of the stria terminalis and the hypothalamus. In animal studies it regulates social and reproductive behavior.',
    related: ['bed-nucleus-stria-terminalis', 'amygdala-central-nucleus', 'hypothalamus', 'amygdaloid-body']
  },
  'amygdala-anterior-cortical-nucleus': {
    description:
      'The anterior cortical nucleus is a superficial, cortex-like nucleus on the medial surface of the amygdala, part of its corticomedial group. It is one of the amygdaloid areas that receive direct input from the olfactory bulb, and it is interconnected with other amygdaloid nuclei.',
    related: ['amygdala-posterior-cortical-nucleus', 'amygdala-medial-nucleus', 'olfactory-tract', 'amygdaloid-body']
  },
  'amygdala-posterior-cortical-nucleus': {
    description:
      'The posterior cortical nucleus is a superficial, cortex-like nucleus on the medial surface of the caudal amygdala, lying behind the anterior cortical nucleus as part of the corticomedial group. Like other parts of this group, it is associated with olfactory input and is interconnected with other amygdaloid nuclei.',
    related: ['amygdala-anterior-cortical-nucleus', 'amygdala-medial-nucleus', 'amygdalohippocampal-area', 'amygdaloid-body']
  },
  'anterior-amygdaloid-area': {
    description:
      'The anterior amygdaloid area is a poorly differentiated zone of gray matter at the rostral end of the amygdaloid complex. There the amygdala blends with the basal forebrain, including the substantia innominata. It is less well characterized than the main amygdaloid nuclei.',
    related: ['amygdaloid-body', 'basal-forebrain', 'amygdala-central-nucleus']
  },
  'amygdalohippocampal-area': {
    description:
      'The amygdalohippocampal area is a transition zone at the caudomedial end of the amygdala, where it abuts the head of the hippocampus within the uncus. It is interconnected with other amygdaloid nuclei and with the hippocampal formation, forming part of the interface between these two structures.',
    related: ['hippocampus-head', 'amygdala-posterior-cortical-nucleus', 'amygdaloid-body']
  },

  // ---------------------------------------------------------------------------
  // Septal area and extended amygdala
  // ---------------------------------------------------------------------------
  'septal-nuclei': {
    description:
      'The septal nuclei lie in the medial wall of the forebrain at the base of the septum pellucidum, below the rostrum of the corpus callosum and in front of the anterior commissure. The medial septal nucleus sends cholinergic and GABAergic fibers through the fornix to the hippocampal formation, which projects back to the septal area. The septal nuclei also connect with the hypothalamus and, through the stria medullaris of the thalamus, with the habenula.',
    related: ['fornix', 'habenular-nuclei', 'nucleus-accumbens', 'hippocampus-body', 'brain.anterior-commissure']
  },
  'bed-nucleus-stria-terminalis': {
    description:
      'The bed nucleus of the stria terminalis is a group of nuclei lying around the anterior commissure, lateral to the column of the fornix and near the interventricular foramen, where the stria terminalis ends. It receives fibers from the amygdaloid body through the stria terminalis and projects to the hypothalamus and brainstem autonomic centers. With the central and medial amygdaloid nuclei it forms the extended amygdala and is implicated in sustained anxiety-like states and stress responses.',
    related: ['amygdala-central-nucleus', 'amygdala-medial-nucleus', 'hypothalamus', 'fornix', 'brain.anterior-commissure']
  },

  // ---------------------------------------------------------------------------
  // Midbrain
  // ---------------------------------------------------------------------------
  'crus-cerebri': {
    description:
      'The cerebral crus (basis pedunculi) is the massive band of descending fibers on the ventral surface of the midbrain; the two crura diverge as they ascend, bounding the interpeduncular fossa. Continuous above with the internal capsule, it carries corticospinal and corticobulbar fibers in its middle part, with frontopontine fibers medially and parietal, temporal and occipital corticopontine fibers laterally. Below, its fibers enter the basilar part of the pons, and the substantia nigra lies immediately behind it.',
    supply: 'Mainly penetrating branches of the posterior cerebral artery.',
    clinical:
      'A ventral midbrain lesion involving the crus and the emerging oculomotor fibers (Weber syndrome) causes ipsilateral oculomotor palsy with contralateral hemiparesis.',
    related: ['substantia-nigra', 'basilar-pons', 'midbrain-tegmentum', 'cerebral-white-matter', 'optic-tract']
  },
  'midbrain-tegmentum': {
    description:
      'The midbrain tegmentum is the central core of the midbrain, lying between the substantia nigra in front and the tectum behind and surrounding the cerebral aqueduct with the periaqueductal gray. It contains the oculomotor and trochlear nuclei, the reticular formation, the dopaminergic ventral tegmental area, the decussation of the superior cerebellar peduncles, and ascending pathways such as the medial lemniscus and spinothalamic tract. In this model the red nucleus and substantia nigra are shown separately; this structure represents the remaining tegmental tissue.',
    related: ['red-nucleus', 'substantia-nigra', 'brain.cerebral-aqueduct', 'crus-cerebri', 'superior-colliculus']
  },
  'substantia-nigra': {
    description:
      'The substantia nigra is a pigmented nuclear mass in the midbrain, lying between the cerebral crus in front and the tegmentum behind and extending rostrally into the subthalamus. Its pars compacta contains neuromelanin-pigmented dopaminergic neurons that project to the striatum through the nigrostriatal pathway. Its pars reticulata, like the medial globus pallidus, is a GABAergic output nucleus of the basal nuclei, projecting to the thalamus and superior colliculus.',
    clinical:
      'Loss of dopaminergic neurons of the pars compacta causes Parkinson disease, with bradykinesia, rigidity and rest tremor; depigmentation of the nigra is visible at autopsy.',
    related: ['crus-cerebri', 'putamen', 'globus-pallidus-internal', 'subthalamic-nucleus', 'red-nucleus']
  },
  'red-nucleus': {
    description:
      'The red nucleus is an oval nucleus in the rostral midbrain tegmentum at the level of the superior colliculus, lying dorsomedial to the substantia nigra, with fibers of the oculomotor nerve passing through and around it. It receives output from the contralateral cerebellar nuclei through the superior cerebellar peduncle and input from the motor cortex. Its parvocellular part projects through the central tegmental tract to the inferior olivary nucleus, while its magnocellular part gives rise to the crossed rubrospinal tract, which is small in humans.',
    clinical:
      'A tegmental lesion involving the red nucleus and oculomotor fascicles (Benedikt syndrome) causes ipsilateral oculomotor palsy with contralateral tremor or involuntary movements.',
    related: ['substantia-nigra', 'superior-cerebellar-peduncle', 'inferior-olivary-nucleus', 'midbrain-tegmentum', 'cerebellar-nuclei']
  },
  'superior-colliculus': {
    description:
      'The superior colliculus is the upper of the two rounded elevations on each side of the tectum, the dorsal part of the midbrain, lying below the pulvinar and beside the pineal gland. It receives input from the retina through the brachium of the superior colliculus and from the visual cortex, and its deeper layers also receive auditory and somatosensory information. It orients the eyes and head toward stimuli and helps generate saccadic eye movements.',
    related: ['inferior-colliculus', 'pretectal-area', 'brain.pineal-gland', 'pulvinar', 'optic-tract']
  },
  'inferior-colliculus': {
    description:
      'The inferior colliculus is the lower of the two rounded elevations on each side of the dorsal midbrain, just above the emergence of the trochlear nerve. It is the main midbrain relay of the ascending auditory pathway, receiving the lateral lemniscus. It projects through the brachium of the inferior colliculus to the medial geniculate body.',
    related: ['medial-geniculate-body', 'superior-colliculus', 'pontine-tegmentum', 'brain.cerebral-aqueduct']
  },
  'pretectal-area': {
    description:
      'The pretectal area is a group of small nuclei at the junction of the midbrain and diencephalon, just rostral to the superior colliculus and near the posterior commissure. It receives retinal fibers through the brachium of the superior colliculus and projects bilaterally to the accessory oculomotor (Edinger–Westphal) nuclei. This bilateral projection mediates the pupillary light reflex and explains why light shone in one eye constricts both pupils.',
    clinical:
      'Compression of the dorsal midbrain and pretectal region, classically by a pineal tumor, causes Parinaud syndrome, with impaired upward gaze and pupils that react poorly to light but constrict with accommodation.',
    related: ['superior-colliculus', 'optic-tract', 'brain.pineal-gland', 'midbrain-tegmentum']
  },

  // ---------------------------------------------------------------------------
  // Pons
  // ---------------------------------------------------------------------------
  'basilar-pons': {
    description:
      'The basilar part of the pons is the large ventral portion of the pons, whose transverse fibers give its anterior surface a bulging, striated appearance; the basilar artery lies in the midline groove on this surface. It contains the pontine nuclei, scattered among longitudinal bundles of corticospinal, corticobulbar and corticopontine fibers. Corticopontine fibers end in the pontine nuclei, whose axons cross the midline and enter the cerebellum through the contralateral middle cerebellar peduncle, forming the main route from the cerebral cortex to the cerebellum.',
    supply: 'Paramedian and short circumferential branches of the basilar artery.',
    clinical:
      'Bilateral infarction of the basilar pons, usually from basilar artery occlusion, can cause locked-in syndrome: quadriplegia and loss of speech with preserved consciousness and vertical eye movements.',
    related: ['pontine-tegmentum', 'middle-cerebellar-peduncle', 'crus-cerebri', 'medullary-pyramid', 'brain.basilar-artery']
  },
  'pontine-tegmentum': {
    description:
      'The pontine tegmentum is the dorsal part of the pons, lying between the basilar pons in front and the floor of the fourth ventricle behind. It contains the trigeminal motor and principal sensory nuclei, the abducens and facial nuclei, parts of the vestibular nuclei, the reticular formation with the locus coeruleus, and the medial longitudinal fasciculus. Ascending pathways including the medial lemniscus, spinothalamic tract and lateral lemniscus pass through it; this structure represents tegmental tissue not segmented separately.',
    clinical:
      'A lesion of the medial longitudinal fasciculus, classically in multiple sclerosis, causes internuclear ophthalmoplegia, with impaired adduction of the eye on the side of the lesion during lateral gaze.',
    related: ['basilar-pons', 'brain.fourth-ventricle', 'midbrain-tegmentum', 'medullary-tegmentum']
  },

  // ---------------------------------------------------------------------------
  // Medulla oblongata
  // ---------------------------------------------------------------------------
  'medullary-pyramid': {
    description:
      'The pyramid is the longitudinal ridge on each side of the anterior median fissure of the medulla oblongata, formed by corticospinal fibers that have descended through the cerebral crus and basilar pons. At the caudal medulla most of these fibers cross in the pyramidal decussation to form the lateral corticospinal tract, while the remainder continue uncrossed as the anterior corticospinal tract. The hypoglossal nerve rootlets emerge in the groove between the pyramid and the olive.',
    supply: 'Anterior spinal artery and paramedian branches of the vertebral artery.',
    clinical:
      'Medial medullary syndrome, from occlusion of the anterior spinal or vertebral artery, causes contralateral hemiparesis, contralateral loss of position and vibration sense, and ipsilateral tongue weakness.',
    related: ['inferior-olivary-nucleus', 'basilar-pons', 'medullary-tegmentum', 'vertebral-artery']
  },
  'inferior-olivary-nucleus': {
    description:
      'The inferior olivary nucleus is a folded, bag-like sheet of gray matter in the rostral medulla oblongata that produces the olive, the oval swelling lateral to the pyramid. It receives input from the spinal cord, cerebral cortex and red nucleus, the last through the central tegmental tract. Its axons cross the midline and enter the contralateral cerebellum through the inferior cerebellar peduncle as climbing fibers, which are important for motor learning and timing.',
    clinical:
      'Lesions of the dentato-rubro-olivary pathway (Guillain–Mollaret triangle) can lead to hypertrophic olivary degeneration with palatal tremor.',
    related: ['medullary-pyramid', 'inferior-cerebellar-peduncle', 'red-nucleus', 'cerebellar-hemisphere', 'medullary-tegmentum']
  },
  'medullary-tegmentum': {
    description:
      'The medullary tegmentum is the dorsal part of the medulla oblongata, behind the pyramids and inferior olivary nuclei; in the open part of the medulla it forms the lower part of the floor of the fourth ventricle. It contains the hypoglossal and dorsal vagal nuclei, the nucleus ambiguus, the solitary nucleus, the spinal trigeminal nucleus and tract, the vestibular and cochlear nuclei, the gracile and cuneate nuclei, and the reticular formation with cardiovascular and respiratory centers. Ascending pathways such as the medial lemniscus and spinothalamic tract pass through it; this structure represents tegmental tissue not segmented separately.',
    supply:
      'Branches of the vertebral arteries, including the posterior inferior cerebellar and anterior spinal arteries.',
    clinical:
      'Lateral medullary (Wallenberg) syndrome, from vertebral or posterior inferior cerebellar artery occlusion, causes loss of pain and temperature sensation on the ipsilateral face and contralateral body, dysphagia and hoarseness, ipsilateral Horner syndrome, vertigo and ataxia.',
    related: ['medullary-pyramid', 'inferior-olivary-nucleus', 'brain.fourth-ventricle', 'pontine-tegmentum', 'inferior-cerebellar-peduncle']
  },

  // ---------------------------------------------------------------------------
  // Ventricles and CSF
  // ---------------------------------------------------------------------------
  'lateral-ventricle-frontal-horn': {
    description:
      'The frontal horn (anterior horn) is the part of the lateral ventricle in front of the interventricular foramen, extending into the frontal lobe. Its roof and anterior wall are formed by the corpus callosum, its medial wall by the septum pellucidum, and its lateral wall by the bulging head of the caudate nucleus. It contains no choroid plexus.',
    clinical:
      'The frontal horn of the nondominant hemisphere is the usual target for an external ventricular drain, inserted through a burr hole at Kocher’s point.',
    related: ['caudate-head', 'lateral-ventricle-body', 'brain.corpus-callosum', 'brain.third-ventricle']
  },
  'lateral-ventricle-body': {
    description:
      'The central part (body) of the lateral ventricle extends from the interventricular foramen back to the splenium of the corpus callosum. Its roof is the corpus callosum and its medial wall the septum pellucidum, while its floor is formed laterally by the body of the caudate nucleus and medially by the thalamus, with the stria terminalis and thalamostriate vein in the groove between them. The choroid plexus lies along the choroid fissure between the fornix and the thalamus.',
    related: ['lateral-ventricle-frontal-horn', 'lateral-ventricle-atrium', 'caudate-body', 'thalamus', 'choroid-plexus']
  },
  'lateral-ventricle-atrium': {
    description:
      'The atrium (trigone) is the wide junctional region of the lateral ventricle where the central part, occipital horn and temporal horn meet, lying behind the pulvinar of the thalamus. Its roof is formed by the corpus callosum, and its medial wall bears the bulb of the occipital horn, raised by the forceps major, above the calcar avis. It contains the glomus, the largest tuft of the choroid plexus, which commonly calcifies in adults.',
    clinical: 'The atrium is the most common site of intraventricular meningioma.',
    related: ['lateral-ventricle-body', 'lateral-ventricle-occipital-horn', 'lateral-ventricle-temporal-horn', 'choroid-plexus', 'pulvinar']
  },
  'lateral-ventricle-occipital-horn': {
    description:
      'The occipital horn (posterior horn) extends backward from the atrium into the occipital lobe and varies considerably in size, often differing between the two sides. Its roof and lateral wall are formed by the tapetum of the corpus callosum, outside which lies the optic radiation. Its medial wall bears two elevations, the bulb of the occipital horn produced by the forceps major above and the calcar avis produced by the calcarine sulcus below; it contains no choroid plexus.',
    related: ['lateral-ventricle-atrium', 'optic-radiation', 'brain.corpus-callosum', 'lateral-ventricle-temporal-horn']
  },
  'lateral-ventricle-temporal-horn': {
    description:
      'The temporal horn (inferior horn) curves downward and forward from the atrium into the temporal lobe, ending just behind the amygdaloid body. Its floor and medial wall are formed by the hippocampus, with the collateral eminence laterally, while its roof contains the tail of the caudate nucleus and the stria terminalis. The choroid plexus enters it through the choroid fissure, above the fimbria.',
    clinical: 'Dilatation of the temporal horns is an early imaging sign of hydrocephalus.',
    related: ['hippocampus-body', 'hippocampus-head', 'caudate-tail', 'amygdaloid-body', 'lateral-ventricle-atrium']
  },
  'choroid-plexus': {
    description:
      'The choroid plexus of the lateral ventricle is a fringe of tufted capillaries covered by a specialized cuboidal epithelium, invaginating into the ventricle along the choroid fissure. It runs from the interventricular foramen, where it is continuous with the choroid plexus of the third ventricle, through the central part and atrium, where it enlarges as the glomus, into the temporal horn; the frontal and occipital horns contain none. Tight junctions between its epithelial cells form the blood–CSF barrier. Together with the plexuses of the third and fourth ventricles it secretes most of the cerebrospinal fluid, roughly 500 mL per day against a total volume of about 150 mL, so the fluid is renewed several times daily.',
    supply:
      'Anterior choroidal artery from the internal carotid artery and posterior choroidal branches of the posterior cerebral artery.',
    clinical:
      'Choroid plexus papilloma, a tumor mainly of children, in whom it usually arises in the lateral ventricle, can cause hydrocephalus partly through overproduction of cerebrospinal fluid.',
    related: ['lateral-ventricle-atrium', 'lateral-ventricle-body', 'lateral-ventricle-temporal-horn', 'anterior-choroidal-artery', 'fornix']
  },
  'third-ventricle': {
    description:
      'The third ventricle is the narrow, slit-like midline cavity of the diencephalon, bounded on each side by the thalamus above and the hypothalamus below and often crossed by the interthalamic adhesion. It communicates with each lateral ventricle through an interventricular foramen and with the fourth ventricle through the cerebral aqueduct. Its anterior wall is the lamina terminalis, its floor includes the optic chiasm, infundibulum, tuber cinereum and mammillary bodies, and its roof is the tela choroidea, from which its choroid plexus hangs.',
    clinical:
      'A colloid cyst in the anterior third ventricle can block both interventricular foramina, causing acute obstructive hydrocephalus of the lateral ventricles.',
    related: ['thalamus', 'hypothalamus', 'brain.cerebral-aqueduct', 'brain.optic-chiasm', 'brain.pineal-gland']
  },
  'cerebral-aqueduct': {
    description:
      'The cerebral aqueduct is the narrow channel through the midbrain connecting the third ventricle with the fourth ventricle. It lies between the tectum behind and the tegmentum in front and is surrounded by the periaqueductal gray. It contains no choroid plexus.',
    clinical:
      'Aqueductal stenosis, congenital or caused by compression from tectal or pineal region masses, produces obstructive hydrocephalus with enlarged lateral and third ventricles but a normal-sized fourth ventricle.',
    related: ['brain.third-ventricle', 'brain.fourth-ventricle', 'midbrain-tegmentum', 'superior-colliculus']
  },
  'fourth-ventricle': {
    description:
      'The fourth ventricle is the tent-shaped cavity of the hindbrain, lying behind the pons and upper medulla oblongata and in front of the cerebellum. Its diamond-shaped floor, the rhomboid fossa, overlies cranial nerve nuclei and shows landmarks such as the facial colliculus and the hypoglossal and vagal trigones, while its roof is formed by the superior and inferior medullary vela. Cerebrospinal fluid leaves it for the subarachnoid space through the median aperture and two lateral apertures, and it continues caudally as the central canal.',
    clinical:
      'Posterior fossa tumors of childhood, such as medulloblastoma and ependymoma, often fill or compress the fourth ventricle and cause obstructive hydrocephalus.',
    related: ['brain.cerebral-aqueduct', 'brain.central-canal', 'brain.cerebellar-vermis', 'pontine-tegmentum', 'medullary-tegmentum']
  },
  'central-canal': {
    description:
      'The central canal is the narrow, ependyma-lined channel that continues caudally from the fourth ventricle through the closed part of the medulla oblongata into the spinal cord. In adults it is often partly obliterated.',
    clinical:
      'Syringomyelia, a fluid-filled cavity in or near the central canal of the cervical cord, typically damages decussating spinothalamic fibers, causing cape-like loss of pain and temperature sensation with preserved touch.',
    related: ['brain.fourth-ventricle', 'medullary-tegmentum']
  },

  // ---------------------------------------------------------------------------
  // Arteries
  // ---------------------------------------------------------------------------
  'internal-carotid-artery': {
    description:
      'The internal carotid artery enters the cranial cavity through the carotid canal, runs forward through the cavernous sinus in an S-shaped curve (carotid siphon), and pierces the dura medial to the anterior clinoid process. Intracranially it gives off the ophthalmic, posterior communicating and anterior choroidal arteries before dividing beside the optic chiasm into the anterior and middle cerebral arteries.',
    supply:
      'Supplies the anterior circulation: the eye and orbit through the ophthalmic artery and, through its anterior and middle cerebral branches, the frontal and parietal lobes, much of the temporal lobe and most of the basal nuclei and internal capsule.',
    clinical:
      'Atherosclerotic stenosis at its origin can shed emboli into the ophthalmic artery, causing transient monocular blindness (amaurosis fugax), a warning sign of stroke.',
    related: ['middle-cerebral-artery', 'anterior-cerebral-artery', 'posterior-communicating-artery', 'anterior-choroidal-artery', 'optic-nerve']
  },
  'vertebral-artery': {
    description:
      'The vertebral artery arises from the subclavian artery, ascends through the transverse foramina of the upper six cervical vertebrae, and enters the skull through the foramen magnum. Intracranially it curves forward around the medulla oblongata and unites with its fellow at the lower border of the pons to form the basilar artery. Its intracranial branches include the posterior inferior cerebellar artery and a contribution to the anterior spinal artery.',
    supply:
      'Supplies the medulla oblongata, the inferior surface of the cerebellum through the posterior inferior cerebellar artery, and the upper cervical spinal cord, and through the basilar artery the rest of the posterior circulation.',
    clinical:
      'Vertebral artery dissection, sometimes after neck trauma or manipulation, is an important cause of posterior circulation stroke in young adults.',
    related: ['brain.basilar-artery', 'medullary-tegmentum', 'medullary-pyramid', 'cerebellar-hemisphere']
  },
  'basilar-artery': {
    description:
      'The basilar artery is formed by the union of the two vertebral arteries at the lower border of the pons and ascends in the midline on the ventral surface of the pons, between it and the clivus. At the upper border of the pons it divides into the two posterior cerebral arteries. Along its course it gives pontine branches and the anterior inferior cerebellar and superior cerebellar arteries.',
    supply:
      'Supplies the pons, parts of the midbrain and much of the cerebellum through its cerebellar branches, and through the posterior cerebral arteries the occipital lobes, inferomedial temporal lobes and much of the thalamus.',
    clinical:
      'Embolic occlusion of its upper end (top of the basilar syndrome) can infarct the rostral midbrain, thalami and posterior cerebral territories, causing reduced consciousness, eye movement abnormalities and visual field loss.',
    related: ['vertebral-artery', 'posterior-cerebral-artery', 'superior-cerebellar-artery', 'anterior-inferior-cerebellar-artery', 'basilar-pons']
  },
  'anterior-cerebral-artery': {
    description:
      'The anterior cerebral artery is the smaller terminal branch of the internal carotid artery, running medially above the optic nerve to the longitudinal cerebral fissure, where it is linked to its fellow by the anterior communicating artery. It then curves around the genu of the corpus callosum, continuing as the pericallosal artery on the corpus callosum and giving the callosomarginal artery, which runs in the cingulate sulcus. Near the anterior communicating artery it gives the recurrent artery of Heubner to the head of the caudate nucleus and the anterior limb of the internal capsule.',
    supply:
      'Supplies the medial surface of the frontal and parietal lobes back to the parieto-occipital sulcus, a strip of the adjacent superolateral surface, and most of the corpus callosum.',
    clinical:
      'Occlusion causes contralateral weakness and sensory loss affecting mainly the lower limb, because the leg area of the motor and sensory cortex lies on the medial surface.',
    related: ['brain.anterior-communicating-artery', 'internal-carotid-artery', 'brain.corpus-callosum', 'paracentral-lobule-anterior', 'cingulate-gyrus-anterior']
  },
  'anterior-communicating-artery': {
    description:
      'The anterior communicating artery is a short vessel joining the two anterior cerebral arteries above and in front of the optic chiasm, at the start of the longitudinal cerebral fissure. It completes the anterior part of the cerebral arterial circle (circle of Willis), allowing blood to cross between the two carotid territories when one is narrowed.',
    supply:
      'Small perforating branches to structures near the lamina terminalis, including the anterior hypothalamus and optic chiasm.',
    clinical:
      'It is the most common site of saccular (berry) aneurysm, whose rupture causes subarachnoid hemorrhage.',
    related: ['anterior-cerebral-artery', 'internal-carotid-artery', 'brain.optic-chiasm', 'hypothalamus-supraoptic-region']
  },
  'middle-cerebral-artery': {
    description:
      'The middle cerebral artery is the larger terminal branch of the internal carotid artery and its most direct continuation, running laterally into the lateral sulcus, where its branches spread over the insula and emerge onto the lateral surface of the hemisphere. From its first part arise the lenticulostriate arteries, which enter the anterior perforated substance to supply deep structures.',
    supply:
      'Supplies most of the lateral surface of the hemisphere, including the motor and sensory cortex for the face and upper limb and the language areas of the dominant hemisphere, and through the lenticulostriate arteries the putamen, lateral globus pallidus, much of the caudate nucleus and much of the internal capsule.',
    clinical:
      'Occlusion causes contralateral hemiparesis and sensory loss affecting the face and arm more than the leg, often with contralateral homonymous hemianopia, plus aphasia when the dominant hemisphere is involved or neglect when the nondominant hemisphere is involved.',
    related: ['internal-carotid-artery', 'anterior-cerebral-artery', 'putamen', 'short-insular-gyri', 'precentral-gyrus']
  },
  'posterior-communicating-artery': {
    description:
      'The posterior communicating artery arises from the internal carotid artery and runs backward to join the posterior cerebral artery, forming the lateral part of the cerebral arterial circle and linking the carotid and vertebrobasilar systems. The oculomotor nerve runs closely alongside it. Its size varies widely, and when it is large the posterior cerebral artery territory may be supplied mainly from the internal carotid artery (fetal-type origin).',
    supply: 'Small perforating branches to the hypothalamus and anterior thalamus.',
    clinical:
      'An aneurysm at its junction with the internal carotid artery can compress the oculomotor nerve, causing oculomotor palsy with a dilated pupil because the superficially placed pupillomotor fibers are affected early.',
    related: ['internal-carotid-artery', 'posterior-cerebral-artery', 'thalamus', 'hypothalamus-mammillary-region']
  },
  'posterior-cerebral-artery': {
    description:
      'The posterior cerebral artery arises from the terminal division of the basilar artery at the upper border of the pons, receives the posterior communicating artery, and curves around the cerebral crus to reach the medial and inferior surfaces of the temporal and occipital lobes. Near its origin it gives thalamoperforating, thalamogeniculate and posterior choroidal branches, and its terminal branches include the calcarine and parieto-occipital arteries.',
    supply:
      'Supplies the occipital lobe including the primary visual cortex, the inferomedial temporal lobe including the hippocampus, the splenium of the corpus callosum, much of the thalamus and parts of the midbrain.',
    clinical:
      'Occlusion causes contralateral homonymous hemianopia, often with macular sparing because the occipital pole may receive collateral supply from the middle cerebral artery.',
    related: ['brain.basilar-artery', 'posterior-communicating-artery', 'crus-cerebri', 'thalamus', 'hippocampus-body']
  },
  'superior-cerebellar-artery': {
    description:
      'The superior cerebellar artery arises from the basilar artery just below its terminal division, separated from the posterior cerebral artery by the oculomotor nerve. It winds around the brainstem near the junction of the pons and midbrain to reach the upper surface of the cerebellum.',
    supply:
      'Supplies the superior surface of the cerebellar hemisphere and vermis, much of the cerebellar nuclei, the superior cerebellar peduncle and parts of the upper pons and lower midbrain.',
    clinical:
      'Compression of the trigeminal nerve root by a loop of this artery is the most common cause of classic trigeminal neuralgia and can be treated by microvascular decompression.',
    related: ['brain.basilar-artery', 'posterior-cerebral-artery', 'cerebellar-hemisphere', 'superior-cerebellar-peduncle', 'cerebellar-nuclei']
  },
  'anterior-inferior-cerebellar-artery': {
    description:
      'The anterior inferior cerebellar artery arises from the lower part of the basilar artery and runs backward toward the cerebellopontine angle, where it is closely related to the facial and vestibulocochlear nerves. In most people it gives rise to the labyrinthine artery to the inner ear.',
    supply:
      'Supplies the anterior part of the inferior surface of the cerebellum including the flocculus, the middle cerebellar peduncle, the lateral part of the lower pons and usually, through the labyrinthine artery, the inner ear.',
    clinical:
      'Occlusion causes a lateral inferior pontine syndrome in which ipsilateral facial weakness and hearing loss help distinguish it from the lateral medullary syndrome.',
    related: ['brain.basilar-artery', 'middle-cerebellar-peduncle', 'cerebellar-hemisphere', 'pontine-tegmentum']
  },
  'anterior-choroidal-artery': {
    description:
      'The anterior choroidal artery arises from the internal carotid artery just beyond the origin of the posterior communicating artery. It runs backward along the optic tract and enters the temporal horn of the lateral ventricle through the choroid fissure to supply the choroid plexus.',
    supply:
      'Supplies the choroid plexus of the temporal horn and atrium, the optic tract, part of the lateral geniculate body, the medial globus pallidus, the inferior part of the posterior limb of the internal capsule, and medial temporal structures such as the uncus.',
    clinical:
      'Occlusion can produce contralateral hemiparesis, hemisensory loss and homonymous hemianopia (anterior choroidal artery syndrome).',
    related: ['internal-carotid-artery', 'optic-tract', 'globus-pallidus-internal', 'choroid-plexus', 'lateral-geniculate-body']
  },

  // ---------------------------------------------------------------------------
  // Cranial nerves and visual apparatus
  // ---------------------------------------------------------------------------
  'olfactory-bulb': {
    description:
      'The olfactory bulb is the ovoid rostral end of the olfactory pathway, resting on the cribriform plate of the ethmoid bone beneath the orbital surface of the frontal lobe. It receives the olfactory nerve fibers, axons of olfactory receptor neurons in the nasal mucosa that pass through the cribriform plate and synapse in glomeruli with mitral and tufted cells. The axons of these cells form the olfactory tract.',
    clinical:
      'Head trauma can shear the olfactory nerve fibers as they pass through the cribriform plate, causing anosmia.',
    related: ['olfactory-tract', 'gyrus-rectus', 'anterior-olfactory-nucleus']
  },
  'olfactory-tract': {
    description:
      'The olfactory tract runs backward from the olfactory bulb in the olfactory sulcus on the orbital surface of the frontal lobe, lateral to the straight gyrus, and contains neurons of the anterior olfactory nucleus. Near the anterior perforated substance it widens into the olfactory trigone and divides into medial and lateral olfactory striae. The lateral stria carries fibers to the primary olfactory cortex, including the piriform cortex and nearby parts of the amygdala and entorhinal cortex, without a prior relay in the thalamus.',
    clinical:
      'An olfactory groove meningioma can compress the olfactory bulb and tract, causing anosmia, which may go unnoticed when unilateral.',
    related: ['olfactory-bulb', 'anterior-olfactory-nucleus', 'lateral-olfactory-gyrus', 'piriform-cortex', 'gyrus-rectus']
  },
  'retina': {
    description:
      'The optic part of the retina is the light-sensitive inner layer of the posterior eyeball, extending forward from the optic disc to the ora serrata. Rod and cone photoreceptors signal through bipolar cells to retinal ganglion cells, whose axons converge at the optic disc to form the optic nerve. The macula, with its cone-rich central fovea, provides high-acuity central vision, whereas the optic disc lacks photoreceptors and forms the physiological blind spot. Developmentally an outgrowth of the diencephalon, the retina is part of the central nervous system.',
    supply:
      'Central retinal artery from the ophthalmic artery for the inner retina; the choroidal circulation for the outer retina, including the photoreceptors.',
    clinical:
      'Central retinal artery occlusion causes sudden, painless monocular vision loss with a pale retina and a cherry-red spot at the fovea.',
    related: ['optic-nerve', 'brain.optic-chiasm', 'lateral-geniculate-body']
  },
  'eyeball': {
    description:
      'The eyeball is a sphere about 24 mm across lying in the front of the orbit. Its tough white outer coat, the sclera, covers the posterior five sixths and is continuous in front with the clear cornea at the limbus. Inside lie the uveal tract (choroid, ciliary body and iris) and, innermost, the retina. The optic nerve leaves the back of the globe about 3 mm to the nasal side of the posterior pole, so the optic disc, the blind spot, lies medial to the fovea.',
    supply: 'Ophthalmic artery, through the central retinal artery and the short and long posterior ciliary arteries.',
    innervation: 'Sensory: nasociliary branch of the ophthalmic nerve (CN V1); autonomic fibres through the ciliary ganglion.',
    clinical: 'An axial length well above 24 mm usually means myopia, and a short eye hyperopia; high myopia stretches the posterior sclera and retina and predisposes to retinal detachment.',
    related: ['cornea', 'iris', 'retina', 'optic-nerve']
  },
  'cornea': {
    description:
      'The cornea is the clear, avascular front sixth of the outer coat of the eye, about 11.5 mm across and 0.5 mm thick at its centre. Its curved air–tear interface provides about two thirds of the eye’s focusing power. It is nourished by the tear film and aqueous humour and is among the most densely innervated tissues in the body, which is why the corneal (blink) reflex is so brisk.',
    innervation: 'Long ciliary nerves from the nasociliary nerve (CN V1).',
    clinical: 'The corneal reflex tests the trigeminal (afferent) and facial (efferent) nerves; loss of it on one side points to a lesion of either.',
    related: ['eyeball', 'iris']
  },
  'iris': {
    description:
      'The iris is the pigmented diaphragm behind the cornea that surrounds the pupil and divides the anterior from the posterior chamber. The sphincter pupillae, supplied by parasympathetic fibres from the Edinger–Westphal nucleus through the oculomotor nerve and ciliary ganglion, constricts the pupil; the dilator pupillae, supplied by sympathetic fibres from the superior cervical ganglion, widens it.',
    supply: 'Long posterior and anterior ciliary arteries, forming the major arterial circle of the iris.',
    innervation: 'Parasympathetic (CN III, via the ciliary ganglion) to the sphincter; sympathetic to the dilator.',
    clinical: 'A fixed, dilated pupil can be the first sign of oculomotor nerve compression by uncal herniation or a posterior communicating artery aneurysm; a small pupil with ptosis suggests Horner syndrome.',
    related: ['cornea', 'eyeball', 'optic-nerve']
  },
  'optic-nerve': {
    description:
      'The optic nerve is formed by the axons of retinal ganglion cells, which leave the eyeball at the optic disc and pass through the orbit and the optic canal to join the optic chiasm. Developmentally a central nervous system tract rather than a true peripheral nerve, it is myelinated by oligodendrocytes and ensheathed by dura, arachnoid and pia mater. The subarachnoid space therefore extends along the nerve to the back of the eyeball.',
    clinical:
      'Raised intracranial pressure is transmitted along this sheath to the optic nerve head, causing papilledema, swelling of the optic disc.',
    related: ['retina', 'brain.optic-chiasm', 'optic-tract', 'internal-carotid-artery']
  },
  'optic-chiasm': {
    description:
      'The optic chiasm is the X-shaped junction of the two optic nerves, lying above the diaphragma sellae and pituitary gland at the junction of the anterior wall and floor of the third ventricle, with an internal carotid artery on each side. Here fibers from the nasal half of each retina, which view the temporal visual field, cross to the opposite optic tract, while temporal retinal fibers continue uncrossed. As a result, each optic tract carries information from the contralateral visual field.',
    clinical:
      'Compression from below by a pituitary adenoma affects the crossing nasal fibers first, causing bitemporal hemianopia.',
    related: ['optic-nerve', 'optic-tract', 'brain.third-ventricle', 'hypothalamus-supraoptic-region', 'brain.anterior-communicating-artery']
  },
  'optic-tract': {
    description:
      'The optic tract runs backward from the optic chiasm, winding around the cerebral crus along the base of the brain to the lateral geniculate body. Each tract carries crossed fibers from the contralateral nasal retina and uncrossed fibers from the ipsilateral temporal retina, thus representing the contralateral visual hemifield. Most fibers end in the lateral geniculate body, while others reach the pretectal area and superior colliculus through the brachium of the superior colliculus.',
    supply: 'Mainly the anterior choroidal artery.',
    clinical: 'A lesion causes contralateral homonymous hemianopia, which is often incongruous.',
    related: ['brain.optic-chiasm', 'lateral-geniculate-body', 'pretectal-area', 'crus-cerebri', 'anterior-choroidal-artery']
  }
};
