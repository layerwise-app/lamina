/**
 * Shared types for Lamina's anatomy and physiology data.
 *
 * Every file under `src/data/` is plain TypeScript with no imports besides
 * types, so the asset pipeline (Node, type stripping) and the tests can read
 * the same data the app renders.
 */

export type OrganId = 'heart' | 'brain';

/** Material family used to shade a structure. Colors live in the config. */
export type Tissue =
  | 'myocardium'
  | 'atrial-wall'
  | 'fat'
  | 'artery'
  /** wall of the aorta and its arch branches: pale, thick and elastic */
  | 'great-artery'
  | 'vein'
  | 'pulmonary-artery'
  | 'pulmonary-vein'
  | 'conduction'
  | 'nerve'
  | 'valve'
  | 'chordae'
  | 'papillary'
  | 'fibrous'
  | 'pericardium-fibrous'
  | 'serous'
  | 'epicardium'
  | 'endocardium'
  | 'blood-arterial'
  | 'blood-venous'
  | 'cortex'
  | 'cerebellar-cortex'
  | 'white-matter'
  | 'nucleus'
  | 'brainstem'
  | 'csf'
  | 'choroid'
  | 'dura'
  | 'arachnoid'
  | 'pia'
  | 'sinus'
  | 'retina'
  | 'sclera'
  | 'cornea'
  | 'iris';

export type Side = 'left' | 'right';

export interface Structure {
  /** Stable mesh ID, e.g. `heart.lv.myocardium` or `brain.l.precentral-gyrus`. */
  id: string;
  /** English name (Terminologia Anatomica English term where one exists). */
  name: string;
  /** Latin TA term. Omitted where there is no established TA term. */
  latin?: string;
  organ: OrganId;
  /** Layer in the peel stack (see `layers` in the config). */
  layer: string;
  /** Group in the structure tree. */
  group: string;
  tissue: Tissue;
  side?: Side;
  /** 2–4 sentences for a second-year medical student. */
  description: string;
  /** Arterial supply (and venous drainage where useful). */
  supply?: string;
  innervation?: string;
  /** One well-established clinical note. */
  clinical?: string;
  /** IDs of related structures, shown as links on the card. */
  related?: string[];
  /** Extra search terms (eponyms, abbreviations). */
  synonyms?: string[];
}

/** Content shared by the left and right copy of a paired structure. */
export type PairedStructure = Omit<Structure, 'id' | 'side' | 'related'> & {
  /** Slug used for `brain.l.<slug>` and `brain.r.<slug>`. */
  slug: string;
  /** Related slugs (same side) or full IDs. */
  related?: string[];
};

export interface StructureGroup {
  id: string;
  label: string;
  /** Parent group ID for nested trees. */
  parent?: string;
}
