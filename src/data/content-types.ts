/** Written content for one structure (or one paired slug). */
export interface StructureContent {
  /** 2–4 sentences: what it is, where it sits, what it borders. */
  description: string;
  /** Arterial supply (and venous drainage where useful). */
  supply?: string;
  innervation?: string;
  /** One well-established clinical note. */
  clinical?: string;
  /** Related structure IDs (heart) or slugs/IDs (brain). */
  related?: string[];
  synonyms?: string[];
}
