import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { config, type OrganKey } from '../src/config/lamina.config.ts';
import { atlasViews, entryIds, entryText, listedViews, overviewOf, resolveSel, viewById, viewCredit } from '../src/atlas/views.ts';
import { structureById } from '../src/atlas/structures.ts';

const ORGANS: OrganKey[] = ['heart', 'brain'];
/** the "In motion" modes (src/routes/heart.tsx and brain.tsx) */
const MODES: Record<OrganKey, string[]> = { heart: ['cycle', 'flow', 'electrical'], brain: ['csf', 'neuron', 'pathways'] };
/** the views the atlas promises, in list order */
const LISTED: Record<OrganKey, string[]> = {
  heart: ['heart', 'chambers', 'valves', 'coronary', 'electrical', 'wall', 'imaging'],
  brain: ['brain', 'lobes', 'deep', 'ventricles', 'cerebellum', 'arteries', 'sections']
};
const LAYER_STATES = ['on', 'off', 'ghost'];

function meta(organ: OrganKey): { planes: Record<string, unknown>; valves?: Record<string, unknown>; landmarks?: Record<string, unknown> } {
  return JSON.parse(readFileSync(join(__dirname, '..', 'public', 'models', organ, 'manifest.json'), 'utf8')).meta;
}

/** sentences in a card text (a full stop, question or exclamation mark followed by a space or the end) */
const sentences = (text: string) => text.split(/(?<=[.!?])\s+(?=[A-Z0-9‘“(])/).filter((s) => s.trim().length > 0).length;

describe('curated views', () => {
  for (const organ of ORGANS) {
    const views = atlasViews[organ];
    const m = meta(organ);
    const layerIds = config.layers[organ].map((l) => l.id);
    const planeIds = config.planes[organ].map((p) => p.id);

    describe(organ, () => {
      it('lists the promised views, overview first, with unique ids', () => {
        expect(listedViews(organ).map((v) => v.id)).toEqual(LISTED[organ]);
        expect(overviewOf(organ).id).toBe(LISTED[organ][0]);
        expect(new Set(views.map((v) => v.id)).size).toBe(views.length);
        for (const v of views) {
          expect(v.organ, v.id).toBe(organ);
          expect(viewById(organ, v.id), v.id).toBe(v);
        }
      });

      it('gives every view a title, a label and 2 to 4 sentences of card text', () => {
        for (const v of views) {
          expect(v.menu.length, v.id).toBeGreaterThan(0);
          expect(v.label.length, v.id).toBeGreaterThan(0);
          expect(v.title.length, v.id).toBeGreaterThan(0);
          const n = sentences(v.text);
          expect(n, `${v.id}: ${n} sentences`).toBeGreaterThanOrEqual(2);
          expect(n, `${v.id}: ${n} sentences`).toBeLessThanOrEqual(4);
          expect(viewCredit(organ, v), v.id).toMatch(/CC BY 4\.0$/);
        }
      });

      it('resolves every structure reference to at least one mesh', () => {
        for (const v of views) {
          const sels = [
            ...(v.hide ?? []),
            ...(v.ghost ?? []),
            ...(v.show ?? []),
            ...(v.highlight ?? []),
            ...(v.unclipped ?? []),
            ...(v.sectionOnly ?? []),
            ...(v.ontoCut ?? []),
            ...(v.camera.frame ?? []),
            ...Object.keys(v.tints ?? {}),
            ...v.entries.flatMap((e) => e.ids)
          ];
          for (const sel of sels) expect(resolveSel(organ, sel).length, `${v.id}: ${sel}`).toBeGreaterThan(0);
        }
      });

      it('keeps schematic moves to structures the cut leaves whole', () => {
        for (const v of views) {
          const whole = new Set((v.unclipped ?? []).flatMap((sel) => resolveSel(organ, sel)));
          for (const sel of v.ontoCut ?? []) for (const id of resolveSel(organ, sel)) expect(whole.has(id), `${v.id}: ${id}`).toBe(true);
          if (v.sectionOnly?.length) expect(v.cut, `${v.id}: sectionOnly needs a cut`).toBeTruthy();
        }
      });

      it('uses real layers, planes, anatomy labels and tints', () => {
        for (const v of views) {
          for (const [layer, state] of Object.entries(v.layers ?? {})) {
            expect(layerIds, `${v.id}: ${layer}`).toContain(layer);
            expect(LAYER_STATES, `${v.id}: ${layer}`).toContain(state);
          }
          if (v.cut) expect(Object.keys(m.planes), `${v.id}: ${v.cut.plane}`).toContain(v.cut.plane);
          for (const p of v.planes ?? []) expect(planeIds, `${v.id}: ${p}`).toContain(p);
          for (const label of v.labels ?? []) {
            const [kind, key] = label.at.split(':');
            const table = kind === 'valve' ? m.valves : kind === 'landmark' ? m.landmarks : undefined;
            expect(table && key in table, `${v.id}: ${label.at}`).toBe(true);
          }
          for (const color of Object.values(v.tints ?? {})) expect(color, v.id).toMatch(/^#[0-9a-f]{6}$/i);
          if (v.camera.direction) expect(Math.hypot(...v.camera.direction), v.id).toBeGreaterThan(0);
          expect(!!v.camera.direction || !!v.camera.face, `${v.id}: needs a direction or a face-on camera`).toBe(true);
          if (v.camera.face) expect(v.cut || v.planes?.length, `${v.id}: a face-on camera needs a cut or planes`).toBeTruthy();
        }
      });

      it('gives every listed structure card text: its own 2 to 4 sentences, or the description its structures share', () => {
        for (const v of views) {
          expect(v.entries.length, v.id).toBeGreaterThan(0);
          expect(new Set(v.entries.map((e) => e.label)).size, `${v.id}: duplicate entry labels`).toBe(v.entries.length);
          for (const e of v.entries) {
            if (e.text) {
              const n = sentences(e.text);
              expect(n, `${v.id} / ${e.label}: ${n} sentences`).toBeGreaterThanOrEqual(2);
              expect(n, `${v.id} / ${e.label}: ${n} sentences`).toBeLessThanOrEqual(4);
            } else {
              // one structure, or a left/right pair with one description
              const descriptions = new Set(entryIds(organ, e).map((id) => structureById.get(id)?.description));
              expect(descriptions.size, `${v.id} / ${e.label}: needs its own text`).toBe(1);
            }
            expect(entryText(organ, e).length, `${v.id} / ${e.label}`).toBeGreaterThan(60);
          }
        }
      });

      it('links each view on to 1 or 2 other views or modes', () => {
        for (const v of views) {
          expect(v.next.length, v.id).toBeGreaterThanOrEqual(1);
          expect(v.next.length, v.id).toBeLessThanOrEqual(2);
          for (const link of v.next) {
            expect(!!link.view !== !!link.mode, `${v.id}: ${link.label}`).toBe(true);
            if (link.view) {
              expect(viewById(organ, link.view), `${v.id} → ${link.view}`).toBeTruthy();
              expect(link.view, v.id).not.toBe(v.id);
            }
            if (link.mode) expect(MODES[organ], `${v.id} → ${link.mode}`).toContain(link.mode);
          }
        }
      });

      it('can reach every hidden view from another view', () => {
        const linked = new Set(views.flatMap((v) => v.next.map((l) => l.view)));
        for (const v of views.filter((x) => x.hidden)) expect(linked.has(v.id), v.id).toBe(true);
      });
    });
  }

  it('opens the heart in the four-chamber cut for chambers and the electrical system', () => {
    expect(viewById('heart', 'chambers')?.cut?.plane).toBe('four-chamber');
    const electrical = viewById('heart', 'electrical');
    expect(electrical?.cut?.plane).toBe('four-chamber');
    expect(electrical?.glowConduction).toBe(true);
    expect(viewById('heart', 'imaging')?.planes?.length).toBeGreaterThan(1);
    expect(viewById('brain', 'sections')?.planes).toEqual(expect.arrayContaining(['axial', 'coronal', 'sagittal']));
  });
});
