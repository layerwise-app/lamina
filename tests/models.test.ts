import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { config, type OrganKey } from '../src/config/lamina.config.ts';
import { brainStructures } from '../src/data/brain/structures.ts';
import { heartStructures } from '../src/data/heart/structures.ts';
import type { Structure } from '../src/data/types.ts';

const modelsDir = join(import.meta.dirname, '..', 'public', 'models');
const structures: Record<OrganKey, Structure[]> = { heart: heartStructures, brain: brainStructures };

interface ManifestLayer {
  id: string;
  file: string;
  bytes: number;
  meshes: string[];
}

function manifest(organ: OrganKey): { organ: string; layers: ManifestLayer[] } {
  return JSON.parse(readFileSync(join(modelsDir, organ, 'manifest.json'), 'utf8'));
}

/** Names of the mesh nodes in a GLB, read from its JSON chunk (no decoding needed). */
function glbMeshNames(path: string): string[] {
  const buf = readFileSync(path);
  expect(buf.readUInt32LE(0)).toBe(0x46546c67); // 'glTF'
  const jsonLength = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLength).toString('utf8')) as { nodes?: { name?: string; mesh?: number }[] };
  return (json.nodes ?? []).filter((n) => n.mesh !== undefined).map((n) => n.name ?? '');
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

describe.each(['heart', 'brain'] as const)('%s models and data', (organ) => {
  const m = manifest(organ);
  const entries = structures[organ];
  const byId = new Map(entries.map((s) => [s.id, s]));

  it('every mesh has a structure entry and every entry has a mesh', () => {
    const meshIds = m.layers.flatMap((l) => l.meshes);
    expect(new Set(meshIds).size).toBe(meshIds.length);
    expect(meshIds.filter((id) => !byId.has(id))).toEqual([]);
    const meshSet = new Set(meshIds);
    expect(entries.filter((s) => !meshSet.has(s.id)).map((s) => s.id)).toEqual([]);
  });

  it('the manifest lists what is really in each file', () => {
    for (const layer of m.layers) {
      expect(glbMeshNames(join(modelsDir, layer.file)).sort()).toEqual([...layer.meshes].sort());
    }
  });

  it('each mesh sits in the layer its entry names, and layers come from the config', () => {
    const layerIds = new Set(config.layers[organ].map((l) => l.id));
    for (const layer of m.layers) {
      expect(layerIds.has(layer.id)).toBe(true);
      for (const id of layer.meshes) expect(byId.get(id)?.layer, id).toBe(layer.id);
    }
  });

  it('IDs are stable, lower-case and organ-prefixed', () => {
    for (const s of entries) expect(s.id).toMatch(new RegExp(`^${organ}\\.[a-z0-9.-]+$`));
  });
});

describe('model size budget', () => {
  const files = walk(modelsDir);
  const MB = 1024 * 1024;

  it(`every file is under ${config.assets.budget.fileMB} MB`, () => {
    const over = files.filter((f) => statSync(f).size >= config.assets.budget.fileMB * MB);
    expect(over).toEqual([]);
  });

  it(`all models together are under ${config.assets.budget.totalMB} MB`, () => {
    const total = files.reduce((a, f) => a + statSync(f).size, 0);
    expect(total).toBeLessThan(config.assets.budget.totalMB * MB);
  });

  it('the manifest byte counts match the files', () => {
    for (const organ of ['heart', 'brain'] as const) {
      for (const layer of manifest(organ).layers) expect(statSync(join(modelsDir, layer.file)).size).toBe(layer.bytes);
    }
  });
});
