/**
 * Curated views (src/data/views.ts) resolved against the structure lists:
 * group selectors become mesh IDs, layer states are completed from the
 * config, and the viewer gets a ready-made ViewScene.
 */
import { config, type LayerState, type OrganKey } from '~/config/lamina.config';
import { atlasViews, overviewOf, viewById, type AtlasView, type Sel, type ViewEntry } from '~/data/views';
import type { ViewScene } from '~/viewer/viewer';
import { groupsFor, structureById, structuresFor } from './structures';

export { atlasViews, overviewOf, viewById };
export type { AtlasView, ViewEntry };

const cache = new Map<string, string[]>();

/** Mesh IDs a selector stands for: an ID, `group:<id>` (with child groups), `group:<id>@l|r` or `layer:<id>`. */
export function resolveSel(organ: OrganKey, sel: Sel): string[] {
  const key = `${organ}|${sel}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let out: string[];
  if (sel.startsWith('group:')) {
    const [gid, side] = sel.slice(6).split('@');
    const groups = groupsFor(organ);
    const ids = new Set([gid]);
    // child groups, any depth
    for (let added = true; added; ) {
      added = false;
      for (const g of groups) {
        if (g.parent && ids.has(g.parent) && !ids.has(g.id)) {
          ids.add(g.id);
          added = true;
        }
      }
    }
    const want = side === 'l' ? 'left' : side === 'r' ? 'right' : null;
    out = structuresFor(organ)
      .filter((s) => ids.has(s.group) && (!want || s.side === want))
      .map((s) => s.id);
  } else if (sel.startsWith('layer:')) {
    const layer = sel.slice(6);
    out = structuresFor(organ)
      .filter((s) => s.layer === layer)
      .map((s) => s.id);
  } else out = structureById.has(sel) ? [sel] : [];
  cache.set(key, out);
  return out;
}

export function resolveAll(organ: OrganKey, sels: Sel[] | undefined): string[] {
  return [...new Set((sels ?? []).flatMap((s) => resolveSel(organ, s)))];
}

/** Every layer's state for a view (layers it leaves out take their default). */
export function viewLayers(organ: OrganKey, view: AtlasView): Record<string, LayerState> {
  const out: Record<string, LayerState> = {};
  for (const l of config.layers[organ]) out[l.id] = view.layers?.[l.id] ?? l.initial;
  return out;
}

export function viewScene(organ: OrganKey, view: AtlasView): ViewScene {
  const tints: Record<string, string> = {};
  for (const [sel, color] of Object.entries(view.tints ?? {})) for (const id of resolveSel(organ, sel)) tints[id] = color;
  return {
    id: view.id,
    hide: resolveAll(organ, view.hide),
    ghost: resolveAll(organ, view.ghost),
    show: resolveAll(organ, view.show),
    highlight: resolveAll(organ, view.highlight),
    tints,
    unclipped: resolveAll(organ, view.unclipped),
    ontoCut: resolveAll(organ, view.ontoCut),
    sectionOnly: resolveAll(organ, view.sectionOnly),
    valvesClosed: !!view.valvesClosed,
    glowConduction: !!view.glowConduction,
    ghostStrength: view.ghostStrength ?? 1,
    labels: view.labels ?? [],
    cut: view.cut ?? null,
    camera: { ...view.camera, frame: view.camera.frame ? resolveAll(organ, view.camera.frame) : undefined }
  };
}

/** A list entry's mesh IDs. */
export function entryIds(organ: OrganKey, entry: ViewEntry): string[] {
  return resolveAll(organ, entry.ids);
}

/** The entry of a view that a clicked mesh belongs to. */
export function entryFor(organ: OrganKey, view: AtlasView | undefined, meshId: string): ViewEntry | undefined {
  return view?.entries.find((e) => entryIds(organ, e).includes(meshId));
}

/** Card text of an entry: its own, or the description of its one structure. */
export function entryText(organ: OrganKey, entry: ViewEntry): string {
  if (entry.text) return entry.text;
  const ids = entryIds(organ, entry);
  return structureById.get(ids[0])?.description ?? '';
}

/** The views listed in the left column (sub-views reached by a link are left out). */
export function listedViews(organ: OrganKey): AtlasView[] {
  return atlasViews[organ].filter((v) => !v.hidden);
}

const BP3D_CREDIT = 'Model adapted from BodyParts3D, © The Database Center for Life Science · CC BY 4.0';
const HRA_CREDIT = 'Adapted from the Human Reference Atlas 3D brain (HuBMAP, v1.4) · CC BY 4.0';
const BOTH_CREDIT = 'Adapted from the Human Reference Atlas 3D brain (HuBMAP) and BodyParts3D (DBCLS) · CC BY 4.0';

/** BodyParts3D supplied the heart, the cerebral arteries, the optic nerves and the eyes. */
function fromBodyParts3D(id: string) {
  const s = structureById.get(id);
  return !!s && (s.organ === 'heart' || s.layer === 'arteries' || /optic-nerve|retina|eyeball/.test(id));
}

/** The source credit a card needs (both sources are CC BY 4.0, which asks for attribution). */
export function creditFor(organ: OrganKey, ids: string[]): string {
  if (organ === 'heart') return BP3D_CREDIT;
  const bp = ids.filter(fromBodyParts3D).length;
  if (!ids.length || bp === 0) return HRA_CREDIT;
  return bp === ids.length ? BP3D_CREDIT : BOTH_CREDIT;
}

/** A view's credit: what it shows, judged by the structures it lists. */
export function viewCredit(organ: OrganKey, view: AtlasView): string {
  return creditFor(organ, view.entries.flatMap((e) => entryIds(organ, e)));
}
