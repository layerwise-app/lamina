import { describe, expect, it } from 'vitest';
import { brainStructures } from '../src/data/brain/structures.ts';
import {
  lesionAt,
  motorLesionById,
  motorLesions,
  visualLesionById,
  visualLesions,
  type EyeField,
  type FieldStatus,
  type VisualLesion
} from '../src/data/brain/lesions.ts';

const ids = new Set(brainStructures.map((s) => s.id));
const opposite = (side: 'left' | 'right') => (side === 'left' ? 'right' : 'left');

/* -------------------------------------------------------------------------- */
/* Expected deficits                                                           */
/* -------------------------------------------------------------------------- */

// Quadrants per eye in the order [temporalSuperior, temporalInferior, nasalSuperior, nasalInferior].
// S = seen, L = lost, M = lost with macular sparing.
type Q = 'S' | 'L' | 'M';
const STATUS: Record<Q, FieldStatus> = { S: 'seen', L: 'lost', M: 'spared-macula' };

const visualExpected: Record<string, { name: string; left: [Q, Q, Q, Q]; right: [Q, Q, Q, Q] }> = {
  'left-optic-nerve': { name: 'Left monocular blindness', left: ['L', 'L', 'L', 'L'], right: ['S', 'S', 'S', 'S'] },
  'right-optic-nerve': { name: 'Right monocular blindness', left: ['S', 'S', 'S', 'S'], right: ['L', 'L', 'L', 'L'] },
  // Crossing nasal fibers see the temporal fields: both temporal fields lost, nasal fields seen.
  'optic-chiasm': { name: 'Bitemporal hemianopia', left: ['L', 'L', 'S', 'S'], right: ['L', 'L', 'S', 'S'] },
  // Left tract → right half of the field: left eye nasal + right eye temporal.
  'left-optic-tract': { name: 'Right homonymous hemianopia', left: ['S', 'S', 'L', 'L'], right: ['L', 'L', 'S', 'S'] },
  'right-optic-tract': { name: 'Left homonymous hemianopia', left: ['L', 'L', 'S', 'S'], right: ['S', 'S', 'L', 'L'] },
  'left-lateral-geniculate-body': { name: 'Right homonymous hemianopia', left: ['S', 'S', 'L', 'L'], right: ['L', 'L', 'S', 'S'] },
  'right-lateral-geniculate-body': { name: 'Left homonymous hemianopia', left: ['L', 'L', 'S', 'S'], right: ['S', 'S', 'L', 'L'] },
  // Meyer's loop (temporal lobe) → contralateral superior quadrant.
  'left-meyer-loop': { name: 'Right superior homonymous quadrantanopia (“pie in the sky”)', left: ['S', 'S', 'L', 'S'], right: ['L', 'S', 'S', 'S'] },
  'right-meyer-loop': { name: 'Left superior homonymous quadrantanopia (“pie in the sky”)', left: ['L', 'S', 'S', 'S'], right: ['S', 'S', 'L', 'S'] },
  // Parietal radiation → contralateral inferior quadrant.
  'left-parietal-optic-radiation': { name: 'Right inferior homonymous quadrantanopia (“pie on the floor”)', left: ['S', 'S', 'S', 'L'], right: ['S', 'L', 'S', 'S'] },
  'right-parietal-optic-radiation': { name: 'Left inferior homonymous quadrantanopia (“pie on the floor”)', left: ['S', 'L', 'S', 'S'], right: ['S', 'S', 'S', 'L'] },
  'left-optic-radiation': { name: 'Right homonymous hemianopia', left: ['S', 'S', 'L', 'L'], right: ['L', 'L', 'S', 'S'] },
  'right-optic-radiation': { name: 'Left homonymous hemianopia', left: ['L', 'L', 'S', 'S'], right: ['S', 'S', 'L', 'L'] },
  'left-primary-visual-cortex': { name: 'Right homonymous hemianopia with macular sparing', left: ['S', 'S', 'M', 'M'], right: ['M', 'M', 'S', 'S'] },
  'right-primary-visual-cortex': { name: 'Left homonymous hemianopia with macular sparing', left: ['M', 'M', 'S', 'S'], right: ['S', 'S', 'M', 'M'] }
};

const FULL_UMN = ['Spasticity', 'Hyperreflexia', 'Babinski', 'Pronator drift', 'No early muscle wasting'];
const LEG_UMN = ['Spasticity', 'Hyperreflexia', 'Babinski', 'No early muscle wasting'];
const PYRAMID_UMN = ['Babinski', 'Pronator drift', 'No early muscle wasting'];

const motorExpected: Record<string, { name: string; weakSide: 'left' | 'right'; distribution: string; signs: string[] }> = {
  'left-motor-cortex-arm': { name: 'Right face and arm weakness (leg spared)', weakSide: 'right', distribution: 'arm-face', signs: FULL_UMN },
  'right-motor-cortex-arm': { name: 'Left face and arm weakness (leg spared)', weakSide: 'left', distribution: 'arm-face', signs: FULL_UMN },
  'left-motor-cortex-leg': { name: 'Right leg weakness (monoparesis)', weakSide: 'right', distribution: 'leg', signs: LEG_UMN },
  'right-motor-cortex-leg': { name: 'Left leg weakness (monoparesis)', weakSide: 'left', distribution: 'leg', signs: LEG_UMN },
  'left-corona-radiata': { name: 'Right hemiparesis (face, arm and leg)', weakSide: 'right', distribution: 'face-arm-leg', signs: FULL_UMN },
  'right-corona-radiata': { name: 'Left hemiparesis (face, arm and leg)', weakSide: 'left', distribution: 'face-arm-leg', signs: FULL_UMN },
  'left-internal-capsule': { name: 'Right hemiparesis (face, arm and leg)', weakSide: 'right', distribution: 'face-arm-leg', signs: FULL_UMN },
  'right-internal-capsule': { name: 'Left hemiparesis (face, arm and leg)', weakSide: 'left', distribution: 'face-arm-leg', signs: FULL_UMN },
  'left-crus-cerebri': { name: 'Right hemiparesis (face, arm and leg)', weakSide: 'right', distribution: 'face-arm-leg', signs: FULL_UMN },
  'right-crus-cerebri': { name: 'Left hemiparesis (face, arm and leg)', weakSide: 'left', distribution: 'face-arm-leg', signs: FULL_UMN },
  'left-basilar-pons': { name: 'Right hemiparesis (face, arm and leg)', weakSide: 'right', distribution: 'face-arm-leg', signs: FULL_UMN },
  'right-basilar-pons': { name: 'Left hemiparesis (face, arm and leg)', weakSide: 'left', distribution: 'face-arm-leg', signs: FULL_UMN },
  'left-medullary-pyramid': { name: 'Right hemiparesis sparing the face', weakSide: 'right', distribution: 'arm-leg', signs: PYRAMID_UMN },
  'right-medullary-pyramid': { name: 'Left hemiparesis sparing the face', weakSide: 'left', distribution: 'arm-leg', signs: PYRAMID_UMN },
  // Below the decussation: ipsilateral.
  'left-lateral-corticospinal-tract': { name: 'Left hemiparesis sparing the face (ipsilateral)', weakSide: 'left', distribution: 'arm-leg', signs: FULL_UMN },
  'right-lateral-corticospinal-tract': { name: 'Right hemiparesis sparing the face (ipsilateral)', weakSide: 'right', distribution: 'arm-leg', signs: FULL_UMN }
};

const eyeAsQ = (e: EyeField) =>
  [e.temporalSuperior, e.temporalInferior, e.nasalSuperior, e.nasalInferior].map((s) => (Object.keys(STATUS) as Q[]).find((q) => STATUS[q] === s));

/* -------------------------------------------------------------------------- */
/* Visual                                                                      */
/* -------------------------------------------------------------------------- */

describe('visual lesions', () => {
  it('has exactly the documented sites', () => {
    expect(visualLesions.map((l) => l.id).sort()).toEqual(Object.keys(visualExpected).sort());
    expect(new Set(visualLesions.map((l) => l.id)).size).toBe(visualLesions.length);
  });

  it.each(Object.entries(visualExpected))('%s gives its documented deficit', (id, exp) => {
    const lesion = visualLesionById(id);
    expect(lesion).toBeDefined();
    expect(lesion!.deficit.name).toBe(exp.name);
    expect(eyeAsQ(lesion!.deficit.leftEye)).toEqual(exp.left);
    expect(eyeAsQ(lesion!.deficit.rightEye)).toEqual(exp.right);
  });

  /** Which half of the visual field a quadrant of one eye belongs to. */
  const fieldHalf = (eyeSide: 'left' | 'right', quadrant: keyof EyeField) =>
    quadrant.startsWith('temporal') ? eyeSide : opposite(eyeSide);

  const affected = (l: VisualLesion) =>
    (['left', 'right'] as const).flatMap((eyeSide) => {
      const field = eyeSide === 'left' ? l.deficit.leftEye : l.deficit.rightEye;
      return (Object.keys(field) as (keyof EyeField)[])
        .filter((q) => field[q] !== 'seen')
        .map((q) => ({ eyeSide, quadrant: q, half: fieldHalf(eyeSide, q), status: field[q] }));
    });

  it('every retrochiasmal (homonymous) defect is contralateral and identical in the two eyes', () => {
    const retro = visualLesions.filter((l) => l.side && l.region.mark !== 'nerve');
    expect(retro.length).toBe(12);
    for (const l of retro) {
      const lost = affected(l);
      expect(lost.length).toBeGreaterThan(0);
      for (const q of lost) expect(q.half, l.id).toBe(opposite(l.side!));
      // Homonymous: the same vertical part of the same half-field is lost in both eyes.
      const leftEye = lost.filter((q) => q.eyeSide === 'left').map((q) => `${q.quadrant.endsWith('Superior') ? 'sup' : 'inf'}:${q.status}`);
      const rightEye = lost.filter((q) => q.eyeSide === 'right').map((q) => `${q.quadrant.endsWith('Superior') ? 'sup' : 'inf'}:${q.status}`);
      expect(leftEye.sort(), l.id).toEqual(rightEye.sort());
      expect(l.deficit.name.startsWith(l.side === 'left' ? 'Right' : 'Left'), l.id).toBe(true);
    }
  });

  it('optic nerve lesions affect only the eye on the same side', () => {
    for (const l of visualLesions.filter((x) => x.region.mark === 'nerve')) {
      for (const q of affected(l)) expect(q.eyeSide).toBe(l.side);
      expect(affected(l)).toHaveLength(4);
    }
  });

  it('macular sparing appears only with cortical (calcarine) lesions', () => {
    for (const l of visualLesions) {
      const spared = affected(l).some((q) => q.status === 'spared-macula');
      expect(spared, l.id).toBe(l.region.mark === 'calcarine');
    }
  });

  it('region marks and sides are valid', () => {
    const marks = ['nerve', 'chiasm', 'tract', 'lgn', 'meyer', 'dorsal', 'central', 'calcarine'];
    for (const l of visualLesions) {
      expect(marks).toContain(l.region.mark);
      expect(l.region.pathway).toBe('visual');
      expect(l.region.side ?? null).toBe(l.side);
    }
  });
});

/* -------------------------------------------------------------------------- */
/* Motor                                                                       */
/* -------------------------------------------------------------------------- */

describe('motor lesions', () => {
  it('has exactly the documented sites', () => {
    expect(motorLesions.map((l) => l.id).sort()).toEqual(Object.keys(motorExpected).sort());
  });

  it.each(Object.entries(motorExpected))('%s gives its documented deficit', (id, exp) => {
    const lesion = motorLesionById(id);
    expect(lesion).toBeDefined();
    const d = lesion!.deficit;
    expect(d.name).toBe(exp.name);
    expect(d.weakSide).toBe(exp.weakSide);
    expect(d.distribution).toBe(exp.distribution);
    expect(d.umnSigns).toHaveLength(exp.signs.length);
    exp.signs.forEach((sign, i) => expect(d.umnSigns[i]).toContain(sign));
    // Upper motor neuron lesions never list lower motor neuron signs as present.
    expect(d.umnSigns.some((s) => /^fasciculations/i.test(s))).toBe(false);
  });

  it('lesions above the decussation are contralateral, below it ipsilateral', () => {
    for (const l of motorLesions) {
      const expected = l.aboveDecussation ? opposite(l.side) : l.side;
      expect(l.deficit.weakSide, l.id).toBe(expected);
      expect(l.deficit.relation, l.id).toBe(l.aboveDecussation ? 'contralateral' : 'ipsilateral');
      expect(l.deficit.name.startsWith(expected === 'left' ? 'Left' : 'Right'), l.id).toBe(true);
    }
  });

  it('left-side lesions above the decussation never cause left-sided weakness', () => {
    for (const l of motorLesions.filter((x) => x.side === 'left' && x.aboveDecussation)) {
      expect(l.deficit.weakSide).not.toBe('left');
    }
  });

  it('only the spinal lateral corticospinal tract lies below the decussation', () => {
    for (const l of motorLesions) expect(l.aboveDecussation).toBe(l.region.mark !== 'lateralCST');
  });

  it('the face is spared below the pons and with leg-area lesions', () => {
    for (const l of motorLesions) {
      const faceWeak = l.deficit.distribution.includes('face');
      const expected = ['cortex', 'corona', 'plic', 'crus', 'pons'].includes(l.region.mark) && l.deficit.distribution !== 'leg';
      expect(faceWeak, l.id).toBe(expected);
    }
  });

  it('region marks are valid and the lateral CST mark sits on the path of the opposite hemisphere', () => {
    const marks = ['cortex', 'corona', 'plic', 'crus', 'pons', 'pyramid', 'decussation', 'lateralCST'];
    for (const l of motorLesions) {
      expect(marks).toContain(l.region.mark);
      expect(l.region.pathway).toBe('motor');
      expect(l.region.side, l.id).toBe(l.region.mark === 'lateralCST' ? opposite(l.side) : l.side);
    }
  });
});

/* -------------------------------------------------------------------------- */
/* Structures and lookups                                                      */
/* -------------------------------------------------------------------------- */

describe('lesion structures and lookups', () => {
  it('all referenced structure IDs exist and are on the lesion side', () => {
    for (const l of [...visualLesions, ...motorLesions]) {
      for (const id of l.structures) {
        expect(ids.has(id), `${l.id}: ${id}`).toBe(true);
        if (l.side) expect(id.startsWith(l.side === 'left' ? 'brain.l.' : 'brain.r.'), `${l.id}: ${id}`).toBe(true);
      }
    }
  });

  it('every site with a mesh can be placed by clicking it', () => {
    for (const l of visualLesions) {
      expect(l.structures.length).toBeGreaterThan(0);
      for (const id of l.structures) expect(lesionAt(id, 'visual')).toContain(l);
    }
    for (const l of motorLesions) {
      for (const id of l.structures) expect(lesionAt(id, 'motor')).toContain(l);
    }
  });

  it('lesionAt returns the expected sites', () => {
    expect(lesionAt('brain.optic-chiasm', 'visual').map((l) => l.id)).toEqual(['optic-chiasm']);
    expect(lesionAt('brain.l.optic-radiation', 'visual').map((l) => l.id).sort()).toEqual(
      ['left-meyer-loop', 'left-optic-radiation', 'left-parietal-optic-radiation'].sort()
    );
    expect(lesionAt('brain.r.cuneus', 'visual').map((l) => l.id)).toEqual(['right-primary-visual-cortex']);
    expect(lesionAt('brain.l.cerebral-white-matter', 'motor').map((l) => l.id).sort()).toEqual(['left-corona-radiata', 'left-internal-capsule']);
    expect(lesionAt('brain.r.medullary-pyramid', 'motor').map((l) => l.id)).toEqual(['right-medullary-pyramid']);
    expect(lesionAt('brain.l.optic-tract', 'motor')).toEqual([]);
    expect(lesionAt('brain.l.precentral-gyrus', 'visual')).toEqual([]);
  });

  it('the occipital pole does not place a macular-sparing lesion', () => {
    expect(lesionAt('brain.l.occipital-pole', 'visual')).toEqual([]);
  });

  it('unknown IDs return undefined', () => {
    expect(visualLesionById('nope')).toBeUndefined();
    expect(motorLesionById('nope')).toBeUndefined();
  });
});
