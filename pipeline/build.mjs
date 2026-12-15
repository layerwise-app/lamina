#!/usr/bin/env node
/**
 * Builds Lamina's shipped 3D models from the downloaded sources.
 *
 *   node pipeline/download.mjs            # once: fetch sources (git-ignored)
 *   node pipeline/build.mjs               # heart + brain + optimize
 *   node pipeline/build.mjs heart         # one organ
 *   node pipeline/build.mjs --optimize    # only re-run compression/splitting
 *   node pipeline/build.mjs --no-share    # skip the link-preview renders (pipeline/share.mjs)
 *
 * Blender is found through the BLENDER environment variable, falling back to
 * the usual install location for each OS.
 *
 * The build fails when a mesh has no structure entry or a structure entry has
 * no mesh, so `src/data/*` and `public/models/*` can't drift apart.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sourcesDir = join(here, '.sources');
const workDir = join(here, '.work');

export function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  if (process.platform === 'darwin') return '/Applications/Blender.app/Contents/MacOS/Blender';
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\Blender Foundation';
    if (existsSync(base)) {
      const versions = readdirSync(base).filter((d) => d.startsWith('Blender')).sort().reverse();
      for (const v of versions) {
        const exe = join(base, v, 'blender.exe');
        if (existsSync(exe)) return exe;
      }
    }
    return 'blender.exe';
  }
  return 'blender';
}

async function structuresFor(organ) {
  if (organ === 'heart') {
    const { heartStructures } = await import('../src/data/heart/structures.ts');
    return heartStructures;
  }
  const { brainStructures } = await import('../src/data/brain/structures.ts');
  return brainStructures;
}

function runBlender(script, args) {
  const blender = findBlender();
  console.log(`\n> ${blender} -b ${script}`);
  const r = spawnSync(blender, ['-b', '--factory-startup', '-noaudio', '-P', join(here, 'blender', script), '--', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    maxBuffer: 1 << 28
  });
  const lines = `${r.stdout ?? ''}${r.stderr ?? ''}`.split('\n');
  for (const line of lines) {
    if (line.includes('[lamina]') || /Traceback|Error|error:/.test(line)) console.log(line);
  }
  if (r.error) throw r.error;
  if (r.status !== 0 || lines.some((l) => l.includes('[lamina] ERROR'))) {
    throw new Error(`${script} failed (exit ${r.status})`);
  }
}

export async function buildOrgan(organ) {
  const structures = await structuresFor(organ);
  const out = join(workDir, organ);
  mkdirSync(out, { recursive: true });
  const structuresJson = join(out, 'structures.json');
  writeFileSync(
    structuresJson,
    JSON.stringify(structures.map((s) => ({ id: s.id, layer: s.layer, tissue: s.tissue, side: s.side ?? null })))
  );
  runBlender(`${organ}.py`, [sourcesDir, join(here, 'manifest', `${organ}.json`), structuresJson, out]);
  verifyIds(organ, structures, JSON.parse(readFileSync(join(out, 'ids.json'), 'utf8')));
}

export function verifyIds(organ, structures, meshIds) {
  const want = new Set(structures.map((s) => s.id));
  const have = new Set(meshIds);
  const noEntry = [...have].filter((id) => !want.has(id));
  const noMesh = [...want].filter((id) => !have.has(id));
  if (noEntry.length || noMesh.length) {
    throw new Error(
      `${organ}: ${noEntry.length} meshes without structure data ${JSON.stringify(noEntry)}; ` +
        `${noMesh.length} structures without a mesh ${JSON.stringify(noMesh)}`
    );
  }
  console.log(`${organ}: ${have.size} meshes match ${want.size} structure entries`);
}

async function main() {
  const args = process.argv.slice(2);
  if (!existsSync(sourcesDir)) {
    throw new Error('Sources missing. Run `node pipeline/download.mjs` first.');
  }
  const organs = args.filter((a) => a === 'heart' || a === 'brain');
  const onlyOptimize = args.includes('--optimize');
  if (!onlyOptimize) {
    for (const organ of organs.length ? organs : ['heart', 'brain']) await buildOrgan(organ);
  }
  const { optimizeAll } = await import('./optimize.mjs');
  await optimizeAll(organs.length ? organs : ['heart', 'brain']);
  if (!args.includes('--no-share')) {
    const { renderShareImages } = await import('./share.mjs');
    await renderShareImages();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(err.message ?? err);
    process.exit(1);
  });
}
