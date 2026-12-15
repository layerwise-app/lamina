import type { OrganKey } from '~/config/lamina.config';
import { brainGroups, brainStructures } from '~/data/brain/structures';
import { heartGroups, heartStructures } from '~/data/heart/structures';
import type { Structure, StructureGroup } from '~/data/types';

export const allStructures: Structure[] = [...heartStructures, ...brainStructures];
export const structureById = new Map<string, Structure>(allStructures.map((s) => [s.id, s]));

export function structuresFor(organ: OrganKey): Structure[] {
  return organ === 'heart' ? heartStructures : brainStructures;
}

export function groupsFor(organ: OrganKey): StructureGroup[] {
  return organ === 'heart' ? heartGroups : brainGroups;
}

/** Hover labels for things in the scene that are not structures (lesion sites). */
export const extraLabels = new Map<string, string>();
