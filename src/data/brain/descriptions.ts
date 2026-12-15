import type { StructureContent } from '../content-types';
import { cortexDescriptions } from './descriptions-cortex.ts';
import { deepDescriptions } from './descriptions-deep.ts';

/**
 * Written content for brain structures, keyed by slug (paired structures share
 * one entry for both sides).
 */
export const brainDescriptions: Record<string, StructureContent> = {
  ...cortexDescriptions,
  ...deepDescriptions
};
