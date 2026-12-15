import { describe, expect, it } from 'vitest';
import { config } from '../src/config/lamina.config.ts';
import { brainStructures } from '../src/data/brain/structures.ts';
import { heartStructures } from '../src/data/heart/structures.ts';
import {
  cortexEntryFor,
  cortexMap,
  functionalLegend,
  languageAreas,
  lobeLegend,
  territoryLegend
} from '../src/data/brain/cortex-maps.ts';
import { tours } from '../src/data/tours.ts';
import { buildRound, quizLabel, quizSets } from '../src/data/quiz.ts';

const structures = new Map([...heartStructures, ...brainStructures].map((s) => [s.id, s]));
const layerIds = { heart: config.layers.heart.map((l) => l.id), brain: config.layers.brain.map((l) => l.id) };
const planeIds = { heart: config.planes.heart.map((p) => p.id), brain: config.planes.brain.map((p) => p.id) };
const viewIds = { heart: config.views.heart.map((v) => v.id), brain: config.views.brain.map((v) => v.id) };
const LAYER_STATES = ['on', 'off', 'ghost'];

const slugOf = (id: string) => id.replace(/^brain\.(?:[lr]\.)?/, '');

/* -------------------------------------------------------------------------- */
/* Cortex map                                                                  */
/* -------------------------------------------------------------------------- */

describe('cortex map', () => {
  const cortexSlugs = new Set(brainStructures.filter((s) => s.layer === 'cortex').map((s) => slugOf(s.id)));
  const lobes = lobeLegend.map((l) => l.id);
  const territories = territoryLegend.map((t) => t.id);
  const functions = functionalLegend.map((f) => f.id);

  it('covers every brain structure in the cortex layer, and nothing else', () => {
    expect(Object.keys(cortexMap).sort()).toEqual([...cortexSlugs].sort());
    for (const s of brainStructures.filter((x) => x.layer === 'cortex')) {
      expect(cortexEntryFor(s.id), s.id).toBe(cortexMap[slugOf(s.id)]);
    }
    expect(cortexEntryFor('brain.l.putamen')).toBeUndefined();
    expect(cortexEntryFor('heart.lv.myocardium')).toBeUndefined();
  });

  it('legends list each enum value once with text', () => {
    for (const legend of [lobeLegend, territoryLegend, functionalLegend]) {
      expect(new Set(legend.map((l) => l.id)).size).toBe(legend.length);
      for (const item of legend) {
        expect(item.label.length).toBeGreaterThan(0);
        expect(item.description.length).toBeGreaterThan(20);
      }
    }
    expect(lobes.sort()).toEqual(['cerebellum', 'frontal', 'insular', 'limbic', 'occipital', 'parietal', 'temporal']);
    expect(territories.sort()).toEqual(['aca', 'cerebellar', 'mca', 'pca']);
    expect(functions.sort()).toEqual(['broca', 'primary-auditory', 'primary-motor', 'primary-somatosensory', 'primary-visual', 'wernicke']);
  });

  it('uses only valid values, and explains every omission', () => {
    for (const [slug, e] of Object.entries(cortexMap)) {
      expect(e.slug).toBe(slug);
      if (e.lobe) expect(lobes).toContain(e.lobe);
      else expect(e.note, slug).toBeTruthy();
      if (e.territory) expect(territories).toContain(e.territory);
      else expect(e.note, slug).toBeTruthy();
      expect(e.territory && e.sharedTerritories, `${slug}: territory and sharedTerritories are exclusive`).toBeFalsy();
      for (const t of e.sharedTerritories ?? []) expect(territories).toContain(t);
      if (e.watershed) {
        expect(e.watershed).toHaveLength(2);
        expect(new Set(e.watershed).size).toBe(2);
        for (const t of e.watershed) expect(['aca', 'mca', 'pca']).toContain(t);
        if (e.territory) expect(e.watershed).toContain(e.territory);
      }
      if (e.functional) expect(functions).toContain(e.functional);
      if (e.functionalPart) expect(e.functional).toBeTruthy();
    }
  });

  it('matches the standard textbook assignments', () => {
    const expected: Record<string, [string | undefined, string | undefined, string | undefined]> = {
      // slug: [lobe, territory, functional]
      'precentral-gyrus': ['frontal', 'mca', 'primary-motor'],
      'paracentral-lobule-anterior': ['frontal', 'aca', 'primary-motor'],
      'postcentral-gyrus': ['parietal', 'mca', 'primary-somatosensory'],
      'paracentral-lobule-posterior': ['parietal', 'aca', 'primary-somatosensory'],
      'ifg-opercular': ['frontal', 'mca', 'broca'],
      'ifg-triangular': ['frontal', 'mca', 'broca'],
      'planum-temporale': ['temporal', 'mca', 'wernicke'],
      'superior-temporal-gyrus': ['temporal', 'mca', 'wernicke'],
      'transverse-temporal-gyrus': ['temporal', 'mca', 'primary-auditory'],
      cuneus: ['occipital', 'pca', 'primary-visual'],
      'lingual-gyrus': ['occipital', 'pca', 'primary-visual'],
      'occipital-pole': ['occipital', 'pca', 'primary-visual'],
      precuneus: ['parietal', 'aca', undefined],
      'cingulate-gyrus-anterior': ['limbic', 'aca', undefined],
      'parahippocampal-gyrus-posterior': ['limbic', 'pca', undefined],
      'fusiform-gyrus-temporal': ['temporal', 'pca', undefined],
      'short-insular-gyri': ['insular', 'mca', undefined],
      'gyrus-rectus': ['frontal', 'aca', undefined],
      'lateral-orbital-gyrus': ['frontal', 'mca', undefined],
      'cerebellar-hemisphere': ['cerebellum', 'cerebellar', undefined],
      'cerebellar-vermis': ['cerebellum', 'cerebellar', undefined]
    };
    for (const [slug, [lobe, territory, functional]] of Object.entries(expected)) {
      const e = cortexMap[slug];
      expect([e.lobe, e.territory, e.functional], slug).toEqual([lobe, territory, functional]);
    }
    // Watersheds: ACA–MCA along the superior convexity, MCA–PCA posteriorly.
    for (const slug of ['superior-frontal-gyrus', 'precentral-gyrus', 'postcentral-gyrus', 'superior-parietal-lobule']) {
      expect([...(cortexMap[slug].watershed ?? [])].sort(), slug).toEqual(['aca', 'mca']);
    }
    for (const slug of ['angular-gyrus', 'superior-occipital-gyrus', 'inferior-occipital-gyrus']) {
      expect([...(cortexMap[slug].watershed ?? [])].sort(), slug).toEqual(['mca', 'pca']);
    }
  });

  it('marks language areas with a note on left lateralization', () => {
    const language = Object.values(cortexMap).filter((e) => e.functional && languageAreas.includes(e.functional));
    expect(language.map((e) => e.slug).sort()).toEqual(['ifg-opercular', 'ifg-triangular', 'planum-temporale', 'superior-temporal-gyrus']);
    for (const e of language) expect(e.note).toMatch(/left hemisphere/);
  });
});

/* -------------------------------------------------------------------------- */
/* Tours                                                                       */
/* -------------------------------------------------------------------------- */

describe('tours', () => {
  it('has four tours with unique IDs and 5–8 steps each', () => {
    expect(tours).toHaveLength(4);
    expect(new Set(tours.map((t) => t.id)).size).toBe(4);
    for (const t of tours) {
      expect(t.steps.length, t.id).toBeGreaterThanOrEqual(5);
      expect(t.steps.length, t.id).toBeLessThanOrEqual(8);
      expect(t.title.length).toBeGreaterThan(0);
      expect(t.summary.length).toBeGreaterThan(0);
    }
  });

  it('references only existing structures, layers, planes and views', () => {
    for (const t of tours) {
      for (const [i, step] of t.steps.entries()) {
        const where = `${t.id} step ${i + 1}`;
        expect(step.organ, where).toBe(t.organ);
        expect(step.title.length, where).toBeGreaterThan(0);
        expect(step.body.length, where).toBeGreaterThan(60);
        for (const id of step.focus ?? []) {
          expect(structures.has(id), `${where}: ${id}`).toBe(true);
          expect(structures.get(id)!.organ, `${where}: ${id}`).toBe(step.organ);
        }
        for (const [layer, state] of Object.entries(step.layers ?? {})) {
          expect(layerIds[step.organ], `${where}: layer ${layer}`).toContain(layer);
          expect(LAYER_STATES).toContain(state);
        }
        if (step.plane != null) expect(planeIds[step.organ], `${where}: plane`).toContain(step.plane);
        if (step.view != null) expect(viewIds[step.organ], `${where}: view`).toContain(step.view);
        expect(step.cyclePhase === undefined || step.mode === 'cycle', where).toBe(true);
        expect(step.pathway === undefined || step.mode === 'pathways', where).toBe(true);
        if (step.mode === 'cycle') expect(step.cyclePhase, where).toBeDefined();
        if (step.mode === 'pathways') expect(step.pathway, where).toBeDefined();
      }
    }
  });

  it('walks the cardiac cycle through all six phases in order', () => {
    const cycle = tours.find((t) => t.id === 'cardiac-cycle')!;
    expect(cycle.steps.map((s) => s.cyclePhase)).toEqual([
      'atrial-systole',
      'isovolumic-contraction',
      'ejection',
      'isovolumic-relaxation',
      'rapid-filling',
      'diastasis'
    ]);
  });
});

/* -------------------------------------------------------------------------- */
/* Quiz                                                                        */
/* -------------------------------------------------------------------------- */

describe('quiz sets', () => {
  it('covers both organs with unique IDs', () => {
    expect(new Set(quizSets.map((s) => s.id)).size).toBe(quizSets.length);
    expect(quizSets.filter((s) => s.organ === 'heart').length).toBeGreaterThanOrEqual(6);
    expect(quizSets.filter((s) => s.organ === 'brain').length).toBeGreaterThanOrEqual(7);
  });

  it.each(quizSets.map((s) => [s.id, s] as const))('%s references valid structures, layers and planes', (_, set) => {
    expect(new Set(set.structures).size, 'no duplicates').toBe(set.structures.length);
    expect(set.structures.length).toBeGreaterThanOrEqual(4);
    for (const id of set.structures) {
      expect(structures.has(id), id).toBe(true);
      expect(structures.get(id)!.organ).toBe(set.organ);
    }
    for (const [layer, state] of Object.entries(set.layers ?? {})) {
      expect(layerIds[set.organ], layer).toContain(layer);
      expect(LAYER_STATES).toContain(state);
    }
    if (set.plane != null) expect(planeIds[set.organ]).toContain(set.plane);
    for (const id of set.hide ?? []) {
      expect(structures.has(id), id).toBe(true);
      expect(set.structures, `${id} is both a target and hidden`).not.toContain(id);
    }
    // Every target's layer is shown.
    const layerConfig = config.layers[set.organ];
    for (const id of set.structures) {
      const layer = structures.get(id)!.layer;
      const state = set.layers?.[layer] ?? layerConfig.find((l) => l.id === layer)!.initial;
      expect(state, `${id} (layer ${layer})`).toBe('on');
    }
  });

  it('names the side of every paired structure', () => {
    for (const set of quizSets) {
      for (const id of set.structures) {
        const s = structures.get(id)!;
        const label = quizLabel(id);
        if (s.side) expect(label.startsWith(s.side === 'left' ? 'Left ' : 'Right '), label).toBe(true);
        else expect(label).toBe(s.name);
      }
    }
    expect(quizLabel('brain.l.precentral-gyrus')).toBe('Left precentral gyrus');
    expect(quizLabel('brain.optic-chiasm')).toBe('Optic chiasm');
    expect(quizLabel('heart.lv.myocardium')).toBe('Myocardium of left ventricle');
  });

  it.each(quizSets.map((s) => [s.id, s] as const))('%s builds 10-question rounds in both modes', (_, set) => {
    for (let seed = 1; seed <= 40; seed++) {
      const locate = buildRound(set, 'locate', seed);
      expect(locate).toHaveLength(10);
      for (const q of locate) {
        expect(set.structures).toContain(q.structureId);
        expect(q.choices).toBeUndefined();
      }
      for (let i = 1; i < locate.length; i++) expect(locate[i].structureId).not.toBe(locate[i - 1].structureId);
      if (set.structures.length >= 10) expect(new Set(locate.map((q) => q.structureId)).size).toBe(10);

      const identify = buildRound(set, 'identify', seed);
      expect(identify).toHaveLength(10);
      for (const q of identify) {
        const choices = q.choices!;
        expect(choices).toHaveLength(4);
        expect(new Set(choices).size).toBe(4);
        expect(choices).toContain(q.structureId);
        for (const c of choices) expect(set.structures).toContain(c);
        // Unambiguous: four different structure names (so never left vs right of the same structure).
        expect(new Set(choices.map((c) => structures.get(c)!.name)).size).toBe(4);
        expect(new Set(choices.map(quizLabel)).size).toBe(4);
      }
    }
  });

  it('prefers distractors on the same side as a paired answer', () => {
    const set = quizSets.find((s) => s.id === 'brain-gyri-lateral')!;
    for (let seed = 1; seed <= 20; seed++) {
      for (const q of buildRound(set, 'identify', seed)) {
        const side = structures.get(q.structureId)!.side;
        for (const c of q.choices!) expect(structures.get(c)!.side).toBe(side);
      }
    }
  });

  it('buildRound is deterministic for a seed', () => {
    for (const set of quizSets) {
      for (const mode of ['identify', 'locate'] as const) {
        expect(buildRound(set, mode, 12345)).toEqual(buildRound(set, mode, 12345));
      }
    }
    const set = quizSets.find((s) => s.id === 'brain-gyri-lateral')!;
    const rounds = new Set([1, 2, 3, 4, 5].map((seed) => JSON.stringify(buildRound(set, 'identify', seed))));
    expect(rounds.size).toBeGreaterThan(1);
    expect(buildRound(set, 'locate', 7, 3)).toHaveLength(3);
    expect(buildRound(set, 'locate', 7, 0)).toEqual([]);
  });
});
