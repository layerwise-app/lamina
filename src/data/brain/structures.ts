import type { PairedStructure, Structure, StructureGroup } from '../types';
import { brainDescriptions } from './descriptions.ts';

/**
 * Brain structures. Paired structures are written once and expanded into
 * `brain.l.<slug>` and `brain.r.<slug>`; midline structures use `brain.<slug>`.
 * Descriptions, supply, innervation and clinical notes live in
 * `descriptions.ts`, keyed by slug.
 */

export const brainGroups: StructureGroup[] = [
  { id: 'meninges', label: 'Meninges and venous sinuses' },
  { id: 'sinuses', label: 'Dural venous sinuses', parent: 'meninges' },
  { id: 'cortex', label: 'Cerebral cortex' },
  { id: 'frontal', label: 'Frontal lobe', parent: 'cortex' },
  { id: 'parietal', label: 'Parietal lobe', parent: 'cortex' },
  { id: 'temporal', label: 'Temporal lobe', parent: 'cortex' },
  { id: 'occipital', label: 'Occipital lobe', parent: 'cortex' },
  { id: 'limbic', label: 'Limbic lobe', parent: 'cortex' },
  { id: 'insula', label: 'Insula', parent: 'cortex' },
  { id: 'olfactory-cortex', label: 'Olfactory and basal cortex', parent: 'cortex' },
  { id: 'white-matter', label: 'White matter' },
  { id: 'basal-nuclei', label: 'Basal nuclei' },
  { id: 'diencephalon', label: 'Diencephalon' },
  { id: 'thalamus', label: 'Thalamus', parent: 'diencephalon' },
  { id: 'hypothalamus', label: 'Hypothalamus', parent: 'diencephalon' },
  { id: 'epithalamus', label: 'Epithalamus and subthalamus', parent: 'diencephalon' },
  { id: 'limbic-deep', label: 'Hippocampus, amygdala and septum' },
  { id: 'amygdala', label: 'Amygdaloid body', parent: 'limbic-deep' },
  { id: 'hippocampus', label: 'Hippocampus', parent: 'limbic-deep' },
  { id: 'brainstem', label: 'Brainstem' },
  { id: 'midbrain', label: 'Midbrain', parent: 'brainstem' },
  { id: 'pons', label: 'Pons', parent: 'brainstem' },
  { id: 'medulla', label: 'Medulla oblongata', parent: 'brainstem' },
  { id: 'cerebellum', label: 'Cerebellum' },
  { id: 'ventricles', label: 'Ventricles and CSF' },
  { id: 'arteries', label: 'Arteries' },
  { id: 'nerves', label: 'Cranial nerves and visual apparatus' }
];

type P = Omit<PairedStructure, 'organ' | 'description'>;
type M = Omit<Structure, 'organ' | 'description' | 'id'> & { slug: string };

/** Paired structure definitions (left and right). */
const paired: P[] = [
  // Frontal lobe
  { slug: 'superior-frontal-gyrus', name: 'Superior frontal gyrus', latin: 'Gyrus frontalis superior', layer: 'cortex', group: 'frontal', tissue: 'cortex' },
  { slug: 'middle-frontal-gyrus', name: 'Middle frontal gyrus', latin: 'Gyrus frontalis medius', layer: 'cortex', group: 'frontal', tissue: 'cortex' },
  { slug: 'ifg-opercular', name: 'Opercular part of inferior frontal gyrus', latin: 'Pars opercularis gyri frontalis inferioris', layer: 'cortex', group: 'frontal', tissue: 'cortex', synonyms: ["Broca's area", 'Brodmann area 44'] },
  { slug: 'ifg-triangular', name: 'Triangular part of inferior frontal gyrus', latin: 'Pars triangularis gyri frontalis inferioris', layer: 'cortex', group: 'frontal', tissue: 'cortex', synonyms: ["Broca's area", 'Brodmann area 45'] },
  { slug: 'precentral-gyrus', name: 'Precentral gyrus', latin: 'Gyrus precentralis', layer: 'cortex', group: 'frontal', tissue: 'cortex', synonyms: ['primary motor cortex', 'M1', 'Brodmann area 4'] },
  { slug: 'paracentral-lobule-anterior', name: 'Paracentral lobule, anterior part', latin: 'Lobulus paracentralis', layer: 'cortex', group: 'frontal', tissue: 'cortex' },
  { slug: 'frontal-pole', name: 'Frontal pole', latin: 'Polus frontalis', layer: 'cortex', group: 'frontal', tissue: 'cortex' },
  { slug: 'paracingulate-gyrus', name: 'Paracingulate gyrus', layer: 'cortex', group: 'frontal', tissue: 'cortex' },
  { slug: 'gyrus-rectus', name: 'Straight gyrus', latin: 'Gyrus rectus', layer: 'cortex', group: 'frontal', tissue: 'cortex', synonyms: ['gyrus rectus'] },
  { slug: 'medial-orbital-gyrus', name: 'Medial orbital gyrus', layer: 'cortex', group: 'frontal', tissue: 'cortex' },
  { slug: 'lateral-orbital-gyrus', name: 'Lateral orbital gyrus', layer: 'cortex', group: 'frontal', tissue: 'cortex' },
  { slug: 'anterior-orbital-gyrus', name: 'Anterior orbital gyrus', layer: 'cortex', group: 'frontal', tissue: 'cortex' },
  { slug: 'posterior-orbital-gyrus', name: 'Posterior orbital gyrus', layer: 'cortex', group: 'frontal', tissue: 'cortex' },
  { slug: 'subcallosal-area', name: 'Subcallosal area', latin: 'Area subcallosa', layer: 'cortex', group: 'frontal', tissue: 'cortex', synonyms: ['parolfactory gyrus'] },
  // Parietal lobe
  { slug: 'postcentral-gyrus', name: 'Postcentral gyrus', latin: 'Gyrus postcentralis', layer: 'cortex', group: 'parietal', tissue: 'cortex', synonyms: ['primary somatosensory cortex', 'S1'] },
  { slug: 'paracentral-lobule-posterior', name: 'Paracentral lobule, posterior part', latin: 'Lobulus paracentralis', layer: 'cortex', group: 'parietal', tissue: 'cortex' },
  { slug: 'superior-parietal-lobule', name: 'Superior parietal lobule', latin: 'Lobulus parietalis superior', layer: 'cortex', group: 'parietal', tissue: 'cortex' },
  { slug: 'supramarginal-gyrus', name: 'Supramarginal gyrus', latin: 'Gyrus supramarginalis', layer: 'cortex', group: 'parietal', tissue: 'cortex' },
  { slug: 'angular-gyrus', name: 'Angular gyrus', latin: 'Gyrus angularis', layer: 'cortex', group: 'parietal', tissue: 'cortex' },
  { slug: 'precuneus', name: 'Precuneus', latin: 'Precuneus', layer: 'cortex', group: 'parietal', tissue: 'cortex' },
  { slug: 'parietal-operculum', name: 'Parietal operculum', latin: 'Operculum parietale', layer: 'cortex', group: 'parietal', tissue: 'cortex' },
  // Temporal lobe
  { slug: 'superior-temporal-gyrus', name: 'Superior temporal gyrus', latin: 'Gyrus temporalis superior', layer: 'cortex', group: 'temporal', tissue: 'cortex' },
  { slug: 'middle-temporal-gyrus', name: 'Middle temporal gyrus', latin: 'Gyrus temporalis medius', layer: 'cortex', group: 'temporal', tissue: 'cortex' },
  { slug: 'inferior-temporal-gyrus', name: 'Inferior temporal gyrus', latin: 'Gyrus temporalis inferior', layer: 'cortex', group: 'temporal', tissue: 'cortex' },
  { slug: 'transverse-temporal-gyrus', name: 'Transverse temporal gyrus', latin: 'Gyri temporales transversi', layer: 'cortex', group: 'temporal', tissue: 'cortex', synonyms: ["Heschl's gyrus", 'primary auditory cortex'] },
  { slug: 'planum-temporale', name: 'Planum temporale', latin: 'Planum temporale', layer: 'cortex', group: 'temporal', tissue: 'cortex', synonyms: ["Wernicke's area"] },
  { slug: 'planum-polare', name: 'Planum polare', latin: 'Planum polare', layer: 'cortex', group: 'temporal', tissue: 'cortex' },
  { slug: 'temporal-pole', name: 'Temporal pole', latin: 'Polus temporalis', layer: 'cortex', group: 'temporal', tissue: 'cortex' },
  { slug: 'fusiform-gyrus-temporal', name: 'Fusiform gyrus, temporal part', latin: 'Gyrus occipitotemporalis lateralis', layer: 'cortex', group: 'temporal', tissue: 'cortex', synonyms: ['lateral occipitotemporal gyrus'] },
  // Occipital lobe
  { slug: 'fusiform-gyrus-occipital', name: 'Fusiform gyrus, occipital part', latin: 'Gyrus occipitotemporalis lateralis', layer: 'cortex', group: 'occipital', tissue: 'cortex' },
  { slug: 'superior-occipital-gyrus', name: 'Superior occipital gyrus', layer: 'cortex', group: 'occipital', tissue: 'cortex' },
  { slug: 'inferior-occipital-gyrus', name: 'Inferior occipital gyrus', layer: 'cortex', group: 'occipital', tissue: 'cortex' },
  { slug: 'cuneus', name: 'Cuneus', latin: 'Cuneus', layer: 'cortex', group: 'occipital', tissue: 'cortex' },
  { slug: 'lingual-gyrus', name: 'Lingual gyrus', latin: 'Gyrus lingualis', layer: 'cortex', group: 'occipital', tissue: 'cortex', synonyms: ['medial occipitotemporal gyrus'] },
  { slug: 'occipital-pole', name: 'Occipital pole', latin: 'Polus occipitalis', layer: 'cortex', group: 'occipital', tissue: 'cortex' },
  // Limbic lobe
  { slug: 'cingulate-gyrus-anterior', name: 'Cingulate gyrus, anterior part', latin: 'Gyrus cinguli', layer: 'cortex', group: 'limbic', tissue: 'cortex', synonyms: ['anterior cingulate cortex'] },
  { slug: 'cingulate-gyrus-posterior', name: 'Cingulate gyrus, posterior part', latin: 'Gyrus cinguli', layer: 'cortex', group: 'limbic', tissue: 'cortex', synonyms: ['posterior cingulate cortex'] },
  { slug: 'cingulate-isthmus', name: 'Isthmus of cingulate gyrus', latin: 'Isthmus gyri cinguli', layer: 'cortex', group: 'limbic', tissue: 'cortex' },
  { slug: 'parahippocampal-gyrus-anterior', name: 'Parahippocampal gyrus, anterior part', latin: 'Gyrus parahippocampalis', layer: 'cortex', group: 'limbic', tissue: 'cortex', synonyms: ['entorhinal cortex', 'uncus'] },
  { slug: 'parahippocampal-gyrus-posterior', name: 'Parahippocampal gyrus, posterior part', latin: 'Gyrus parahippocampalis', layer: 'cortex', group: 'limbic', tissue: 'cortex' },
  { slug: 'ambient-gyrus', name: 'Ambient gyrus', latin: 'Gyrus ambiens', layer: 'cortex', group: 'limbic', tissue: 'cortex' },
  // Insula and opercular / basal cortex
  { slug: 'short-insular-gyri', name: 'Short gyri of insula', latin: 'Gyri breves insulae', layer: 'cortex', group: 'insula', tissue: 'cortex' },
  { slug: 'long-insular-gyrus', name: 'Long gyrus of insula', latin: 'Gyrus longus insulae', layer: 'cortex', group: 'insula', tissue: 'cortex' },
  { slug: 'limen-insulae', name: 'Limen insulae', latin: 'Limen insulae', layer: 'cortex', group: 'insula', tissue: 'cortex' },
  { slug: 'frontal-agranular-insula', name: 'Frontal agranular insular cortex', layer: 'cortex', group: 'insula', tissue: 'cortex' },
  { slug: 'temporal-agranular-insula', name: 'Temporal agranular insular cortex', layer: 'cortex', group: 'insula', tissue: 'cortex' },
  { slug: 'lateral-olfactory-gyrus', name: 'Lateral olfactory gyrus', latin: 'Gyrus olfactorius lateralis', layer: 'cortex', group: 'olfactory-cortex', tissue: 'cortex' },
  { slug: 'piriform-cortex', name: 'Piriform cortex', layer: 'cortex', group: 'olfactory-cortex', tissue: 'cortex', synonyms: ['primary olfactory cortex'] },
  { slug: 'anterior-olfactory-nucleus', name: 'Anterior olfactory nucleus', latin: 'Nucleus olfactorius anterior', layer: 'deep', group: 'olfactory-cortex', tissue: 'nucleus' },
  { slug: 'basal-forebrain', name: 'Basal forebrain', layer: 'deep', group: 'olfactory-cortex', tissue: 'nucleus', synonyms: ['nucleus basalis of Meynert', 'substantia innominata'] },
  // Cerebellum
  { slug: 'cerebellar-hemisphere', name: 'Cerebellar hemisphere', latin: 'Hemispherium cerebelli', layer: 'cortex', group: 'cerebellum', tissue: 'cerebellar-cortex' },
  { slug: 'paravermis', name: 'Paravermal zone of cerebellum', layer: 'cortex', group: 'cerebellum', tissue: 'cerebellar-cortex', synonyms: ['intermediate zone', 'paravermis'] },
  { slug: 'cerebellar-nuclei', name: 'Cerebellar nuclei', latin: 'Nuclei cerebelli', layer: 'deep', group: 'cerebellum', tissue: 'nucleus', synonyms: ['dentate nucleus', 'deep cerebellar nuclei'] },
  { slug: 'superior-cerebellar-peduncle', name: 'Superior cerebellar peduncle', latin: 'Pedunculus cerebellaris superior', layer: 'white-matter', group: 'cerebellum', tissue: 'white-matter' },
  { slug: 'middle-cerebellar-peduncle', name: 'Middle cerebellar peduncle', latin: 'Pedunculus cerebellaris medius', layer: 'white-matter', group: 'cerebellum', tissue: 'white-matter' },
  { slug: 'inferior-cerebellar-peduncle', name: 'Inferior cerebellar peduncle', latin: 'Pedunculus cerebellaris inferior', layer: 'white-matter', group: 'cerebellum', tissue: 'white-matter' },
  // White matter
  { slug: 'cerebral-white-matter', name: 'Cerebral white matter', latin: 'Substantia alba', layer: 'white-matter', group: 'white-matter', tissue: 'white-matter', synonyms: ['centrum semiovale', 'corona radiata', 'internal capsule'] },
  { slug: 'hindbrain-white-matter', name: 'White matter of cerebellum and brainstem', layer: 'white-matter', group: 'white-matter', tissue: 'white-matter', synonyms: ['arbor vitae'] },
  { slug: 'fornix', name: 'Fornix', latin: 'Fornix', layer: 'white-matter', group: 'white-matter', tissue: 'white-matter' },
  { slug: 'mammillothalamic-tract', name: 'Mammillothalamic tract', latin: 'Fasciculus mammillothalamicus', layer: 'white-matter', group: 'white-matter', tissue: 'white-matter' },
  { slug: 'optic-radiation', name: 'Optic radiation', latin: 'Radiatio optica', layer: 'white-matter', group: 'white-matter', tissue: 'white-matter', synonyms: ["Meyer's loop", 'geniculocalcarine tract'] },
  // Basal nuclei
  { slug: 'caudate-head', name: 'Head of caudate nucleus', latin: 'Caput nuclei caudati', layer: 'deep', group: 'basal-nuclei', tissue: 'nucleus' },
  { slug: 'caudate-body', name: 'Body of caudate nucleus', latin: 'Corpus nuclei caudati', layer: 'deep', group: 'basal-nuclei', tissue: 'nucleus' },
  { slug: 'caudate-tail', name: 'Tail of caudate nucleus', latin: 'Cauda nuclei caudati', layer: 'deep', group: 'basal-nuclei', tissue: 'nucleus' },
  { slug: 'putamen', name: 'Putamen', latin: 'Putamen', layer: 'deep', group: 'basal-nuclei', tissue: 'nucleus' },
  { slug: 'globus-pallidus-external', name: 'Lateral globus pallidus', latin: 'Globus pallidus lateralis', layer: 'deep', group: 'basal-nuclei', tissue: 'nucleus', synonyms: ['GPe', 'external segment of globus pallidus'] },
  { slug: 'globus-pallidus-internal', name: 'Medial globus pallidus', latin: 'Globus pallidus medialis', layer: 'deep', group: 'basal-nuclei', tissue: 'nucleus', synonyms: ['GPi', 'internal segment of globus pallidus'] },
  { slug: 'nucleus-accumbens', name: 'Nucleus accumbens', latin: 'Nucleus accumbens', layer: 'deep', group: 'basal-nuclei', tissue: 'nucleus', synonyms: ['ventral striatum'] },
  { slug: 'claustrum', name: 'Claustrum', latin: 'Claustrum', layer: 'deep', group: 'basal-nuclei', tissue: 'nucleus' },
  // Thalamus
  { slug: 'thalamus', name: 'Thalamus', latin: 'Thalamus', layer: 'deep', group: 'thalamus', tissue: 'nucleus' },
  { slug: 'thalamus-anterior-nuclei', name: 'Anterior nuclei of thalamus', latin: 'Nuclei anteriores thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus' },
  { slug: 'thalamus-mediodorsal', name: 'Mediodorsal nucleus of thalamus', latin: 'Nucleus mediodorsalis thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus' },
  { slug: 'thalamus-lateral-dorsal', name: 'Lateral dorsal nucleus of thalamus', latin: 'Nucleus dorsalis lateralis thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus' },
  { slug: 'thalamus-lateral-posterior', name: 'Lateral posterior nucleus of thalamus', latin: 'Nucleus lateralis posterior thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus' },
  { slug: 'thalamus-ventral-anterior', name: 'Ventral anterior nucleus of thalamus', latin: 'Nucleus ventralis anterior thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus', synonyms: ['VA'] },
  { slug: 'thalamus-ventral-lateral', name: 'Ventral lateral nucleus of thalamus', latin: 'Nuclei ventrales laterales thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus', synonyms: ['VL'] },
  { slug: 'thalamus-vpl', name: 'Ventral posterolateral nucleus of thalamus', latin: 'Nucleus ventralis posterolateralis thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus', synonyms: ['VPL'] },
  { slug: 'thalamus-vpm', name: 'Ventral posteromedial nucleus of thalamus', latin: 'Nucleus ventralis posteromedialis thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus', synonyms: ['VPM'] },
  { slug: 'thalamus-centromedian', name: 'Centromedian nucleus of thalamus', latin: 'Nucleus centromedianus thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus' },
  { slug: 'thalamus-parafascicular', name: 'Parafascicular nucleus of thalamus', latin: 'Nucleus parafascicularis thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus' },
  { slug: 'pulvinar', name: 'Pulvinar', latin: 'Pulvinar thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus' },
  { slug: 'lateral-geniculate-body', name: 'Lateral geniculate body', latin: 'Corpus geniculatum laterale', layer: 'deep', group: 'thalamus', tissue: 'nucleus', synonyms: ['LGN', 'lateral geniculate nucleus'] },
  { slug: 'medial-geniculate-body', name: 'Medial geniculate body', latin: 'Corpus geniculatum mediale', layer: 'deep', group: 'thalamus', tissue: 'nucleus', synonyms: ['MGN', 'medial geniculate nucleus'] },
  // Hypothalamus, epithalamus, subthalamus
  { slug: 'hypothalamus', name: 'Hypothalamus', latin: 'Hypothalamus', layer: 'deep', group: 'hypothalamus', tissue: 'nucleus' },
  { slug: 'preoptic-area', name: 'Preoptic area', latin: 'Area preoptica', layer: 'deep', group: 'hypothalamus', tissue: 'nucleus' },
  { slug: 'hypothalamus-supraoptic-region', name: 'Supraoptic region of hypothalamus', layer: 'deep', group: 'hypothalamus', tissue: 'nucleus', synonyms: ['anterior hypothalamus', 'supraoptic nucleus', 'paraventricular nucleus'] },
  { slug: 'hypothalamus-tuberal-region', name: 'Tuberal region of hypothalamus', layer: 'deep', group: 'hypothalamus', tissue: 'nucleus', synonyms: ['tuber cinereum', 'arcuate nucleus'] },
  { slug: 'hypothalamus-mammillary-region', name: 'Mammillary region of hypothalamus', layer: 'deep', group: 'hypothalamus', tissue: 'nucleus', synonyms: ['mammillary body'] },
  { slug: 'habenular-nuclei', name: 'Habenular nuclei', latin: 'Nuclei habenulares', layer: 'deep', group: 'epithalamus', tissue: 'nucleus', synonyms: ['habenula'] },
  { slug: 'subthalamic-nucleus', name: 'Subthalamic nucleus', latin: 'Nucleus subthalamicus', layer: 'deep', group: 'epithalamus', tissue: 'nucleus', synonyms: ['STN'] },
  { slug: 'zona-incerta', name: 'Zona incerta', latin: 'Zona incerta', layer: 'deep', group: 'epithalamus', tissue: 'nucleus' },
  // Hippocampus, amygdala, septum
  { slug: 'hippocampus-head', name: 'Head of hippocampus', latin: 'Pes hippocampi', layer: 'deep', group: 'hippocampus', tissue: 'nucleus' },
  { slug: 'hippocampus-body', name: 'Body of hippocampus', layer: 'deep', group: 'hippocampus', tissue: 'nucleus' },
  { slug: 'hippocampus-tail', name: 'Tail of hippocampus', layer: 'deep', group: 'hippocampus', tissue: 'nucleus' },
  { slug: 'amygdaloid-body', name: 'Amygdaloid body', latin: 'Corpus amygdaloideum', layer: 'deep', group: 'amygdala', tissue: 'nucleus', synonyms: ['amygdala'] },
  { slug: 'amygdala-lateral-nucleus', name: 'Lateral nucleus of amygdala', layer: 'deep', group: 'amygdala', tissue: 'nucleus' },
  { slug: 'amygdala-basal-nucleus', name: 'Basal nucleus of amygdala', layer: 'deep', group: 'amygdala', tissue: 'nucleus', synonyms: ['basolateral nucleus'] },
  { slug: 'amygdala-accessory-basal-nucleus', name: 'Accessory basal nucleus of amygdala', layer: 'deep', group: 'amygdala', tissue: 'nucleus', synonyms: ['basomedial nucleus'] },
  { slug: 'amygdala-central-nucleus', name: 'Central nucleus of amygdala', layer: 'deep', group: 'amygdala', tissue: 'nucleus' },
  { slug: 'amygdala-medial-nucleus', name: 'Medial nucleus of amygdala', layer: 'deep', group: 'amygdala', tissue: 'nucleus' },
  { slug: 'amygdala-anterior-cortical-nucleus', name: 'Anterior cortical nucleus of amygdala', layer: 'deep', group: 'amygdala', tissue: 'nucleus' },
  { slug: 'amygdala-posterior-cortical-nucleus', name: 'Posterior cortical nucleus of amygdala', layer: 'deep', group: 'amygdala', tissue: 'nucleus' },
  { slug: 'anterior-amygdaloid-area', name: 'Anterior amygdaloid area', latin: 'Area amygdaloidea anterior', layer: 'deep', group: 'amygdala', tissue: 'nucleus' },
  { slug: 'amygdalohippocampal-area', name: 'Amygdalohippocampal area', layer: 'deep', group: 'amygdala', tissue: 'nucleus' },
  { slug: 'septal-nuclei', name: 'Septal nuclei', latin: 'Nuclei septales', layer: 'deep', group: 'limbic-deep', tissue: 'nucleus' },
  { slug: 'bed-nucleus-stria-terminalis', name: 'Bed nucleus of stria terminalis', latin: 'Nucleus striae terminalis', layer: 'deep', group: 'limbic-deep', tissue: 'nucleus', synonyms: ['BNST'] },
  // Midbrain
  { slug: 'crus-cerebri', name: 'Cerebral crus', latin: 'Crus cerebri', layer: 'white-matter', group: 'midbrain', tissue: 'white-matter', synonyms: ['cerebral peduncle', 'basis pedunculi'] },
  { slug: 'midbrain-tegmentum', name: 'Tegmentum of midbrain', latin: 'Tegmentum mesencephali', layer: 'deep', group: 'midbrain', tissue: 'brainstem' },
  { slug: 'substantia-nigra', name: 'Substantia nigra', latin: 'Substantia nigra', layer: 'deep', group: 'midbrain', tissue: 'nucleus' },
  { slug: 'red-nucleus', name: 'Red nucleus', latin: 'Nucleus ruber', layer: 'deep', group: 'midbrain', tissue: 'nucleus' },
  { slug: 'superior-colliculus', name: 'Superior colliculus', latin: 'Colliculus superior', layer: 'deep', group: 'midbrain', tissue: 'nucleus' },
  { slug: 'inferior-colliculus', name: 'Inferior colliculus', latin: 'Colliculus inferior', layer: 'deep', group: 'midbrain', tissue: 'nucleus' },
  { slug: 'pretectal-area', name: 'Pretectal area', latin: 'Area pretectalis', layer: 'deep', group: 'midbrain', tissue: 'nucleus' },
  // Pons and medulla
  { slug: 'basilar-pons', name: 'Basilar part of pons', latin: 'Pars basilaris pontis', layer: 'white-matter', group: 'pons', tissue: 'brainstem', synonyms: ['basis pontis'] },
  { slug: 'pontine-tegmentum', name: 'Tegmentum of pons', latin: 'Tegmentum pontis', layer: 'deep', group: 'pons', tissue: 'brainstem' },
  { slug: 'medullary-pyramid', name: 'Pyramid of medulla oblongata', latin: 'Pyramis medullae oblongatae', layer: 'white-matter', group: 'medulla', tissue: 'white-matter' },
  { slug: 'inferior-olivary-nucleus', name: 'Inferior olivary complex', latin: 'Complexus olivaris inferior', layer: 'deep', group: 'medulla', tissue: 'nucleus', synonyms: ['olive', 'inferior olivary nucleus'] },
  { slug: 'medullary-tegmentum', name: 'Tegmentum of medulla oblongata', layer: 'deep', group: 'medulla', tissue: 'brainstem' },
  // Ventricles
  { slug: 'lateral-ventricle-frontal-horn', name: 'Frontal horn of lateral ventricle', latin: 'Cornu frontale ventriculi lateralis', layer: 'ventricles', group: 'ventricles', tissue: 'csf', synonyms: ['anterior horn'] },
  { slug: 'lateral-ventricle-body', name: 'Central part of lateral ventricle', latin: 'Pars centralis ventriculi lateralis', layer: 'ventricles', group: 'ventricles', tissue: 'csf', synonyms: ['body of lateral ventricle'] },
  { slug: 'lateral-ventricle-atrium', name: 'Atrium of lateral ventricle', layer: 'ventricles', group: 'ventricles', tissue: 'csf', synonyms: ['trigone', 'collateral trigone'] },
  { slug: 'lateral-ventricle-occipital-horn', name: 'Occipital horn of lateral ventricle', latin: 'Cornu occipitale ventriculi lateralis', layer: 'ventricles', group: 'ventricles', tissue: 'csf', synonyms: ['posterior horn'] },
  { slug: 'lateral-ventricle-temporal-horn', name: 'Temporal horn of lateral ventricle', latin: 'Cornu temporale ventriculi lateralis', layer: 'ventricles', group: 'ventricles', tissue: 'csf', synonyms: ['inferior horn'] },
  { slug: 'choroid-plexus', name: 'Choroid plexus of lateral ventricle', latin: 'Plexus choroideus ventriculi lateralis', layer: 'ventricles', group: 'ventricles', tissue: 'choroid' },
  // Arteries
  { slug: 'internal-carotid-artery', name: 'Internal carotid artery', latin: 'Arteria carotis interna', layer: 'arteries', group: 'arteries', tissue: 'artery', synonyms: ['ICA'] },
  { slug: 'vertebral-artery', name: 'Vertebral artery', latin: 'Arteria vertebralis', layer: 'arteries', group: 'arteries', tissue: 'artery' },
  { slug: 'anterior-cerebral-artery', name: 'Anterior cerebral artery', latin: 'Arteria cerebri anterior', layer: 'arteries', group: 'arteries', tissue: 'artery', synonyms: ['ACA', 'pericallosal artery', 'callosomarginal artery'] },
  { slug: 'middle-cerebral-artery', name: 'Middle cerebral artery', latin: 'Arteria cerebri media', layer: 'arteries', group: 'arteries', tissue: 'artery', synonyms: ['MCA', 'lenticulostriate arteries'] },
  { slug: 'posterior-communicating-artery', name: 'Posterior communicating artery', latin: 'Arteria communicans posterior', layer: 'arteries', group: 'arteries', tissue: 'artery', synonyms: ['PCoA'] },
  { slug: 'posterior-cerebral-artery', name: 'Posterior cerebral artery', latin: 'Arteria cerebri posterior', layer: 'arteries', group: 'arteries', tissue: 'artery', synonyms: ['PCA', 'calcarine artery'] },
  { slug: 'superior-cerebellar-artery', name: 'Superior cerebellar artery', latin: 'Arteria superior cerebelli', layer: 'arteries', group: 'arteries', tissue: 'artery', synonyms: ['SCA'] },
  { slug: 'anterior-inferior-cerebellar-artery', name: 'Anterior inferior cerebellar artery', latin: 'Arteria inferior anterior cerebelli', layer: 'arteries', group: 'arteries', tissue: 'artery', synonyms: ['AICA'] },
  { slug: 'anterior-choroidal-artery', name: 'Anterior choroidal artery', latin: 'Arteria choroidea anterior', layer: 'arteries', group: 'arteries', tissue: 'artery' },
  // Sinuses (paired)
  { slug: 'transverse-sinus', name: 'Transverse sinus', latin: 'Sinus transversus', layer: 'dura', group: 'sinuses', tissue: 'sinus' },
  { slug: 'sigmoid-sinus', name: 'Sigmoid sinus', latin: 'Sinus sigmoideus', layer: 'dura', group: 'sinuses', tissue: 'sinus' },
  // Cranial nerves and visual apparatus
  { slug: 'olfactory-bulb', name: 'Olfactory bulb', latin: 'Bulbus olfactorius', layer: 'nerves', group: 'nerves', tissue: 'nerve' },
  { slug: 'olfactory-tract', name: 'Olfactory tract', latin: 'Tractus olfactorius', layer: 'nerves', group: 'nerves', tissue: 'nerve' },
  { slug: 'retina', name: 'Retina, optic part', latin: 'Pars optica retinae', layer: 'nerves', group: 'nerves', tissue: 'retina' },
  { slug: 'eyeball', name: 'Eyeball', latin: 'Bulbus oculi', layer: 'nerves', group: 'nerves', tissue: 'sclera', synonyms: ['globe', 'sclera'] },
  { slug: 'cornea', name: 'Cornea', latin: 'Cornea', layer: 'nerves', group: 'nerves', tissue: 'cornea' },
  { slug: 'iris', name: 'Iris', latin: 'Iris', layer: 'nerves', group: 'nerves', tissue: 'iris', synonyms: ['pupil'] },
  { slug: 'optic-nerve', name: 'Optic nerve', latin: 'Nervus opticus', layer: 'nerves', group: 'nerves', tissue: 'nerve', synonyms: ['CN II', 'cranial nerve II'] },
  { slug: 'optic-tract', name: 'Optic tract', latin: 'Tractus opticus', layer: 'nerves', group: 'nerves', tissue: 'nerve' }
];

/** Midline (unpaired) structures. */
const midline: M[] = [
  { slug: 'dura-mater', name: 'Cranial dura mater', latin: 'Dura mater cranialis', layer: 'dura', group: 'meninges', tissue: 'dura' },
  { slug: 'falx-cerebri', name: 'Falx cerebri', latin: 'Falx cerebri', layer: 'dura', group: 'meninges', tissue: 'dura' },
  { slug: 'tentorium-cerebelli', name: 'Tentorium cerebelli', latin: 'Tentorium cerebelli', layer: 'dura', group: 'meninges', tissue: 'dura' },
  { slug: 'superior-sagittal-sinus', name: 'Superior sagittal sinus', latin: 'Sinus sagittalis superior', layer: 'dura', group: 'sinuses', tissue: 'sinus' },
  { slug: 'inferior-sagittal-sinus', name: 'Inferior sagittal sinus', latin: 'Sinus sagittalis inferior', layer: 'dura', group: 'sinuses', tissue: 'sinus' },
  { slug: 'straight-sinus', name: 'Straight sinus', latin: 'Sinus rectus', layer: 'dura', group: 'sinuses', tissue: 'sinus' },
  { slug: 'confluence-of-sinuses', name: 'Confluence of sinuses', latin: 'Confluens sinuum', layer: 'dura', group: 'sinuses', tissue: 'sinus', synonyms: ['torcular Herophili'] },
  { slug: 'arachnoid-mater', name: 'Cranial arachnoid mater', latin: 'Arachnoidea mater cranialis', layer: 'arachnoid', group: 'meninges', tissue: 'arachnoid', synonyms: ['arachnoid granulations'] },
  { slug: 'subarachnoid-space', name: 'Subarachnoid space', latin: 'Spatium subarachnoideum', layer: 'arachnoid', group: 'meninges', tissue: 'csf', synonyms: ['cerebrospinal fluid', 'CSF', 'cisterns'] },
  { slug: 'pia-mater', name: 'Cranial pia mater', latin: 'Pia mater cranialis', layer: 'pia', group: 'meninges', tissue: 'pia' },
  { slug: 'corpus-callosum', name: 'Corpus callosum', latin: 'Corpus callosum', layer: 'white-matter', group: 'white-matter', tissue: 'white-matter' },
  { slug: 'anterior-commissure', name: 'Anterior commissure', latin: 'Commissura anterior', layer: 'white-matter', group: 'white-matter', tissue: 'white-matter' },
  { slug: 'cerebellar-vermis', name: 'Vermis of cerebellum', latin: 'Vermis cerebelli', layer: 'cortex', group: 'cerebellum', tissue: 'cerebellar-cortex' },
  { slug: 'thalamus-midline-nuclei', name: 'Midline nuclei of thalamus', latin: 'Nuclei mediani thalami', layer: 'deep', group: 'thalamus', tissue: 'nucleus' },
  { slug: 'nucleus-reuniens', name: 'Nucleus reuniens', latin: 'Nucleus reuniens', layer: 'deep', group: 'thalamus', tissue: 'nucleus' },
  { slug: 'pineal-gland', name: 'Pineal gland', latin: 'Glandula pinealis', layer: 'deep', group: 'epithalamus', tissue: 'nucleus', synonyms: ['pineal body'] },
  { slug: 'third-ventricle', name: 'Third ventricle', latin: 'Ventriculus tertius', layer: 'ventricles', group: 'ventricles', tissue: 'csf' },
  { slug: 'cerebral-aqueduct', name: 'Cerebral aqueduct', latin: 'Aqueductus mesencephali', layer: 'ventricles', group: 'ventricles', tissue: 'csf', synonyms: ['aqueduct of Sylvius'] },
  { slug: 'fourth-ventricle', name: 'Fourth ventricle', latin: 'Ventriculus quartus', layer: 'ventricles', group: 'ventricles', tissue: 'csf' },
  { slug: 'central-canal', name: 'Central canal', latin: 'Canalis centralis', layer: 'ventricles', group: 'ventricles', tissue: 'csf' },
  { slug: 'basilar-artery', name: 'Basilar artery', latin: 'Arteria basilaris', layer: 'arteries', group: 'arteries', tissue: 'artery' },
  { slug: 'anterior-communicating-artery', name: 'Anterior communicating artery', latin: 'Arteria communicans anterior', layer: 'arteries', group: 'arteries', tissue: 'artery', synonyms: ['ACoA'] },
  { slug: 'optic-chiasm', name: 'Optic chiasm', latin: 'Chiasma opticum', layer: 'nerves', group: 'nerves', tissue: 'nerve' }
];

function withContent<T extends { slug: string }>(x: T) {
  const c = brainDescriptions[x.slug];
  return {
    description: c?.description ?? '',
    supply: c?.supply,
    innervation: c?.innervation,
    clinical: c?.clinical,
    related: c?.related,
    extraSynonyms: c?.synonyms
  };
}

function expandPaired(p: P): Structure[] {
  const c = withContent(p);
  const synonyms = [...(p.synonyms ?? []), ...(c.extraSynonyms ?? [])];
  return (['left', 'right'] as const).map((side) => {
    const prefix = side === 'left' ? 'brain.l.' : 'brain.r.';
    return {
      id: prefix + p.slug,
      name: p.name,
      latin: p.latin,
      organ: 'brain' as const,
      layer: p.layer,
      group: p.group,
      tissue: p.tissue,
      side,
      description: c.description,
      supply: c.supply,
      innervation: c.innervation,
      clinical: c.clinical,
      related: c.related?.map((r) => (r.startsWith('brain.') ? r : prefix + r)),
      synonyms: synonyms.length ? synonyms : undefined
    };
  });
}

const pairedSet = new Set(paired.map((p) => p.slug));

/** Resolve a related reference from a midline entry to full IDs. */
function resolveMidlineRelated(ref: string): string[] {
  if (ref.startsWith('brain.')) return [ref];
  if (pairedSet.has(ref)) return ['brain.l.' + ref, 'brain.r.' + ref];
  return ['brain.' + ref];
}

function expandMidline(m: M): Structure {
  const c = withContent(m);
  const { slug, ...rest } = m;
  const synonyms = [...(m.synonyms ?? []), ...(c.extraSynonyms ?? [])];
  return {
    ...rest,
    id: 'brain.' + slug,
    organ: 'brain',
    description: c.description,
    supply: c.supply,
    innervation: c.innervation,
    clinical: c.clinical,
    related: c.related ? [...new Set(c.related.flatMap(resolveMidlineRelated))] : undefined,
    synonyms: synonyms.length ? synonyms : undefined
  };
}

export const brainPairedSlugs = paired.map((p) => p.slug);
export const brainMidlineSlugs = midline.map((m) => m.slug);

export const brainStructures: Structure[] = [
  ...midline.map(expandMidline),
  ...paired.flatMap(expandPaired)
];
