import type { Structure } from './types';
import { heartStructures } from './heart/structures.ts';
import { brainStructures } from './brain/structures.ts';

/**
 * Quiz sets and round builder.
 *
 * Modes: `identify` highlights a structure and offers four names; `locate`
 * names a structure and asks for a click on it. Every structure in a set is
 * meant to be clickable with the set's `layers`, `plane` and `hide` applied,
 * so internal structures that would be covered by others of the same layer
 * are left out. Paired brain structures must always be asked with their
 * side: use `quizLabel()` for question text and choices.
 */

export type QuizMode = 'identify' | 'locate';
export type LayerState = 'on' | 'off' | 'ghost';

export interface QuizSet {
  id: string;
  organ: 'heart' | 'brain';
  label: string;
  structures: string[];
  /** Layers to show so every structure is visible and clickable. */
  layers?: Record<string, LayerState>;
  /** Section plane ID from the config to apply during the quiz. */
  plane?: string | null;
  /** Structure IDs hidden during the quiz because they cover the targets. */
  hide?: string[];
}

export interface QuizQuestion {
  structureId: string;
  /** Four structure IDs including the answer (identify mode only). */
  choices?: string[];
}

const byId = new Map<string, Structure>([...heartStructures, ...brainStructures].map((s) => [s.id, s]));

/** Question text for a structure: the name, prefixed with the side for paired structures ("Left precentral gyrus"). */
export function quizLabel(structureId: string): string {
  const s = byId.get(structureId);
  if (!s) return structureId;
  if (!s.side) return s.name;
  const name = /^[A-Z][a-z]/.test(s.name) ? s.name.charAt(0).toLowerCase() + s.name.slice(1) : s.name;
  return `${s.side === 'left' ? 'Left' : 'Right'} ${name}`;
}

const both = (...slugs: string[]) => slugs.flatMap((slug) => [`brain.l.${slug}`, `brain.r.${slug}`]);
const right = (...slugs: string[]) => slugs.map((slug) => `brain.r.${slug}`);

/** Brain layers all off except the ones named. */
function brainOnly(on: Partial<Record<string, LayerState>>): Record<string, LayerState> {
  const all = ['dura', 'arachnoid', 'pia', 'cortex', 'white-matter', 'deep', 'ventricles', 'arteries', 'nerves'];
  return Object.fromEntries(all.map((id) => [id, on[id] ?? 'off']));
}

const BRAINSTEM_GROUPS = new Set(['midbrain', 'pons', 'medulla', 'cerebellum']);

export const quizSets: QuizSet[] = [
  /* ------------------------------------------------------------------ Heart */
  {
    id: 'heart-chambers',
    organ: 'heart',
    label: 'Chambers and septum',
    structures: [
      'heart.ra.wall',
      'heart.la.wall',
      'heart.rv.myocardium',
      'heart.lv.myocardium',
      'heart.septum.muscular',
      'heart.ra.cavity',
      'heart.la.cavity',
      'heart.rv.cavity',
      'heart.lv.cavity'
    ],
    layers: {
      pericardium: 'off',
      'great-vessels': 'ghost',
      epicardium: 'off',
      coronary: 'off',
      myocardium: 'on',
      endocardium: 'off',
      valves: 'ghost',
      conduction: 'off',
      blood: 'on'
    },
    plane: 'four-chamber'
  },
  {
    id: 'heart-valves',
    organ: 'heart',
    label: 'Valves and subvalvular apparatus',
    structures: [
      'heart.mitral.anterior-cusp',
      'heart.mitral.posterior-cusp',
      'heart.tricuspid.anterior-cusp',
      'heart.tricuspid.posterior-cusp',
      'heart.tricuspid.septal-cusp',
      'heart.aortic.right-cusp',
      'heart.aortic.left-cusp',
      'heart.aortic.posterior-cusp',
      'heart.pulmonary-valve',
      'heart.chordae.mitral',
      'heart.chordae.tricuspid',
      'heart.lv.papillary.anterior',
      'heart.lv.papillary.posterior',
      'heart.rv.papillary.anterior',
      'heart.rv.papillary.posterior',
      'heart.rv.papillary.septal',
      'heart.fibrous-skeleton'
    ],
    layers: {
      pericardium: 'off',
      'great-vessels': 'off',
      epicardium: 'off',
      coronary: 'off',
      myocardium: 'ghost',
      endocardium: 'off',
      valves: 'on',
      conduction: 'off',
      blood: 'off'
    },
    hide: ['heart.ra.wall', 'heart.la.wall']
  },
  {
    id: 'heart-coronary',
    organ: 'heart',
    label: 'Coronary arteries and cardiac veins',
    structures: [
      'heart.coronary.left-main',
      'heart.coronary.lad',
      'heart.coronary.diagonal',
      'heart.coronary.circumflex',
      'heart.coronary.rca',
      'heart.coronary.conus',
      'heart.coronary.right-marginal',
      'heart.coronary.posterior-interventricular',
      'heart.coronary.posterolateral',
      'heart.vein.great-cardiac',
      'heart.vein.middle-cardiac',
      'heart.vein.small-cardiac',
      'heart.vein.right-marginal',
      'heart.coronary-sinus'
    ],
    layers: {
      pericardium: 'off',
      'great-vessels': 'off',
      epicardium: 'off',
      coronary: 'on',
      myocardium: 'on',
      blood: 'off'
    }
  },
  {
    id: 'heart-great-vessels',
    organ: 'heart',
    label: 'Great vessels',
    structures: [
      'heart.aorta.ascending',
      'heart.aorta.arch',
      'heart.aorta.descending',
      'heart.brachiocephalic-trunk',
      'heart.left-common-carotid',
      'heart.left-subclavian',
      'heart.pulmonary-trunk',
      'heart.pulmonary-artery.right',
      'heart.pulmonary-artery.left',
      'heart.pulmonary-vein.right-superior',
      'heart.pulmonary-vein.right-inferior',
      'heart.pulmonary-vein.left-superior',
      'heart.pulmonary-vein.left-inferior',
      'heart.svc',
      'heart.ivc'
    ],
    layers: { pericardium: 'off', 'great-vessels': 'on', blood: 'off' }
  },
  {
    id: 'heart-conduction',
    organ: 'heart',
    label: 'Conduction system',
    structures: [
      'heart.conduction.sa-node',
      'heart.conduction.av-node',
      'heart.conduction.av-bundle',
      'heart.conduction.right-bundle',
      'heart.conduction.left-bundle',
      'heart.conduction.purkinje',
      'heart.septomarginal-trabecula'
    ],
    layers: {
      pericardium: 'off',
      'great-vessels': 'ghost',
      epicardium: 'off',
      coronary: 'off',
      myocardium: 'ghost',
      endocardium: 'off',
      valves: 'ghost',
      conduction: 'on',
      blood: 'off'
    }
  },
  {
    id: 'heart-coverings',
    organ: 'heart',
    label: 'Pericardium and the layers of the heart wall',
    structures: [
      'heart.pericardium.fibrous',
      'heart.pericardium.serous-parietal',
      'heart.epicardium',
      'heart.epicardial-fat',
      'heart.endocardium'
    ],
    layers: {
      pericardium: 'on',
      'great-vessels': 'off',
      epicardium: 'on',
      coronary: 'off',
      myocardium: 'on',
      endocardium: 'on',
      valves: 'ghost',
      conduction: 'off',
      blood: 'off'
    },
    plane: 'four-chamber'
  },

  /* ------------------------------------------------------------------ Brain */
  {
    id: 'brain-gyri-lateral',
    organ: 'brain',
    label: 'Lobes and gyri: lateral and basal surfaces',
    structures: both(
      'superior-frontal-gyrus',
      'middle-frontal-gyrus',
      'ifg-opercular',
      'ifg-triangular',
      'precentral-gyrus',
      'postcentral-gyrus',
      'superior-parietal-lobule',
      'supramarginal-gyrus',
      'angular-gyrus',
      'superior-temporal-gyrus',
      'middle-temporal-gyrus',
      'inferior-temporal-gyrus',
      'temporal-pole',
      'frontal-pole',
      'superior-occipital-gyrus',
      'inferior-occipital-gyrus',
      'occipital-pole',
      'gyrus-rectus',
      'lateral-orbital-gyrus',
      'fusiform-gyrus-temporal'
    ),
    layers: brainOnly({ cortex: 'on', 'white-matter': 'on', deep: 'on', ventricles: 'on' })
  },
  {
    id: 'brain-gyri-medial',
    organ: 'brain',
    label: 'Lobes and gyri: medial surface (right hemisphere)',
    // The sagittal plane cuts away the left half, exposing the medial surface of the right hemisphere.
    structures: right(
      'superior-frontal-gyrus',
      'paracentral-lobule-anterior',
      'paracentral-lobule-posterior',
      'precuneus',
      'cuneus',
      'lingual-gyrus',
      'occipital-pole',
      'cingulate-gyrus-anterior',
      'cingulate-gyrus-posterior',
      'cingulate-isthmus',
      'subcallosal-area',
      'gyrus-rectus',
      'parahippocampal-gyrus-anterior',
      'parahippocampal-gyrus-posterior'
    ),
    layers: brainOnly({ cortex: 'on' }),
    plane: 'sagittal'
  },
  {
    id: 'brain-deep-nuclei',
    organ: 'brain',
    label: 'Basal nuclei, thalamus and hippocampus',
    structures: both(
      'caudate-head',
      'caudate-body',
      'caudate-tail',
      'putamen',
      'claustrum',
      'nucleus-accumbens',
      'thalamus-anterior-nuclei',
      'pulvinar',
      'lateral-geniculate-body',
      'medial-geniculate-body',
      'hippocampus-head',
      'hippocampus-body',
      'hippocampus-tail'
    ),
    layers: brainOnly({ deep: 'on' })
  },
  {
    id: 'brain-ventricles',
    organ: 'brain',
    label: 'Ventricular system',
    structures: [
      ...both(
        'lateral-ventricle-frontal-horn',
        'lateral-ventricle-body',
        'lateral-ventricle-atrium',
        'lateral-ventricle-occipital-horn',
        'lateral-ventricle-temporal-horn'
      ),
      'brain.third-ventricle',
      'brain.cerebral-aqueduct',
      'brain.fourth-ventricle',
      'brain.central-canal'
    ],
    layers: brainOnly({ ventricles: 'on' })
  },
  {
    id: 'brain-arteries',
    organ: 'brain',
    label: 'Arteries of the brain',
    structures: [
      ...both(
        'internal-carotid-artery',
        'vertebral-artery',
        'anterior-cerebral-artery',
        'middle-cerebral-artery',
        'posterior-communicating-artery',
        'posterior-cerebral-artery',
        'superior-cerebellar-artery',
        'anterior-inferior-cerebellar-artery',
        'anterior-choroidal-artery'
      ),
      'brain.basilar-artery',
      'brain.anterior-communicating-artery'
    ],
    layers: brainOnly({ arteries: 'on' })
  },
  {
    id: 'brain-meninges',
    organ: 'brain',
    label: 'Meninges and dural venous sinuses',
    // The sagittal plane cuts away the left half: the falx and the midline sinuses are seen side-on,
    // and only the right transverse and sigmoid sinuses remain.
    structures: [
      'brain.dura-mater',
      'brain.falx-cerebri',
      'brain.tentorium-cerebelli',
      'brain.superior-sagittal-sinus',
      'brain.inferior-sagittal-sinus',
      'brain.straight-sinus',
      'brain.confluence-of-sinuses',
      'brain.r.transverse-sinus',
      'brain.r.sigmoid-sinus',
      'brain.arachnoid-mater',
      'brain.subarachnoid-space',
      'brain.pia-mater'
    ],
    layers: brainOnly({ dura: 'on', arachnoid: 'on', pia: 'on' }),
    plane: 'sagittal'
  },
  {
    id: 'brain-visual-pathway',
    organ: 'brain',
    label: 'Visual pathway',
    structures: [
      ...both('retina', 'optic-nerve', 'optic-tract', 'lateral-geniculate-body', 'optic-radiation', 'superior-colliculus'),
      'brain.optic-chiasm'
    ],
    layers: brainOnly({ 'white-matter': 'on', deep: 'on', nerves: 'on' }),
    // The optic radiation runs inside the cerebral white matter.
    hide: ['brain.l.cerebral-white-matter', 'brain.r.cerebral-white-matter', 'brain.corpus-callosum']
  },
  {
    id: 'brain-brainstem-cerebellum',
    organ: 'brain',
    label: 'Brainstem and cerebellum',
    structures: [
      ...both(
        'crus-cerebri',
        'midbrain-tegmentum',
        'superior-colliculus',
        'inferior-colliculus',
        'basilar-pons',
        'medullary-pyramid',
        'middle-cerebellar-peduncle',
        'cerebellar-hemisphere',
        'paravermis'
      ),
      'brain.cerebellar-vermis'
    ],
    layers: brainOnly({ cortex: 'on', 'white-matter': 'on', deep: 'on' }),
    // Hide the cerebrum, diencephalon and unsegmented white matter so only brainstem and cerebellum remain.
    hide: brainStructures
      .filter((s) => ['cortex', 'white-matter', 'deep'].includes(s.layer) && !BRAINSTEM_GROUPS.has(s.group))
      .map((s) => s.id)
  }
];

/* -------------------------------------------------------------------------- */
/* Round builder                                                               */
/* -------------------------------------------------------------------------- */

/** mulberry32: small deterministic PRNG returning floats in [0, 1). */
function prng(seed: number): () => number {
  let a = Math.floor(seed) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Three distractors from the same set with names different from the answer and from each other. */
function pickDistractors(answerId: string, pool: string[], rand: () => number): string[] {
  const answer = byId.get(answerId);
  const names = new Set([answer?.name ?? answerId]);
  // Prefer structures on the answer's own side (or midline), so the question tests the structure, not the side.
  const sameSide = (id: string) => !answer?.side || !byId.get(id)?.side || byId.get(id)?.side === answer.side;
  const candidates = shuffle(
    pool.filter((id) => id !== answerId),
    rand
  );
  const ordered = [...candidates.filter(sameSide), ...candidates.filter((id) => !sameSide(id))];
  const picked: string[] = [];
  for (const id of ordered) {
    const name = byId.get(id)?.name ?? id;
    if (names.has(name)) continue;
    names.add(name);
    picked.push(id);
    if (picked.length === 3) break;
  }
  if (picked.length < 3) throw new Error(`Quiz: not enough distinct distractors for ${answerId}`);
  return picked;
}

/**
 * Build a quiz round, deterministic for a given seed. Structures are drawn
 * without repetition; sets smaller than `count` are cycled in reshuffled
 * order, never asking the same structure twice in a row.
 */
export function buildRound(set: QuizSet, mode: QuizMode, seed: number, count = 10): QuizQuestion[] {
  const rand = prng(seed);
  const pool = [...new Set(set.structures)];
  if (pool.length === 0 || count <= 0) return [];
  const order: string[] = [];
  while (order.length < count) {
    let batch = shuffle(pool, rand);
    if (pool.length > 1 && batch[0] === order[order.length - 1]) batch = [...batch.slice(1), batch[0]];
    order.push(...batch);
  }
  return order.slice(0, count).map((structureId) =>
    mode === 'identify'
      ? { structureId, choices: shuffle([structureId, ...pickDistractors(structureId, pool, rand)], rand) }
      : { structureId }
  );
}
