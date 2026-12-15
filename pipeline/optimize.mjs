/**
 * Compresses the raw per-layer GLBs written by the Blender scripts into the
 * files the app ships, and writes one manifest per organ.
 *
 *   pipeline/.work/<organ>/raw/<layer>.glb  ->  public/models/<organ>/<layer>.glb
 *   pipeline/.work/<organ>/meta.json        ->  public/models/<organ>/manifest.json
 *
 * Geometry: weld + dedup, positions quantized to 14 bits and normals to 10 bits
 * on one grid per organ (so neighbouring meshes stay watertight), then
 * EXT_meshopt_compression. Custom baked attributes (_DCAV, _FIBER, _ELEC,
 * _PATH) stay float so the shaders read millimetres and angles directly.
 *
 * Texture: one tileable tissue-detail map (fibre striation, mottling, grain)
 * is generated procedurally and encoded as KTX2 (UASTC + Zstandard, mipmaps).
 *
 * Budget (config.assets.budget): every file must stay under 20 MB and all of
 * public/models under 60 MB; the build fails otherwise.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { encodeToKTX2 } from 'ktx2-encoder';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const workDir = join(here, '.work');
const modelsDir = join(root, 'public', 'models');

const { config } = await import('../src/config/lamina.config.ts');
export const FILE_LIMIT = config.assets.budget.fileMB * 1024 * 1024;
export const TOTAL_LIMIT = config.assets.budget.totalMB * 1024 * 1024;

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

/**
 * Outward winding: some generated surfaces (volume meshing, mirrored
 * hemispheres) come out wound inwards, which the renderer would shade as cut
 * faces. A primitive with negative signed volume has its triangles reversed
 * and its normals (and morph-target normals) negated.
 */
function outwardWinding(flipped) {
  return (doc) => {
    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      const s = node.getScale();
      const det = Math.sign(s[0] * s[1] * s[2]) || 1;
      for (const prim of mesh.listPrimitives()) {
        const pos = prim.getAttribute('POSITION');
        const idx = prim.getIndices();
        if (!pos || !idx) continue;
        const P = pos.getArray();
        const I = idx.getArray();
        let vol = 0;
        for (let i = 0; i < I.length; i += 3) {
          const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
          vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
        }
        if (vol * det >= 0) continue;
        const J = I.slice();
        for (let i = 0; i < J.length; i += 3) {
          J[i + 1] = I[i + 2];
          J[i + 2] = I[i + 1];
        }
        idx.setArray(J);
        const negate = (acc) => {
          if (!acc) return;
          const A = acc.getArray().slice();
          for (let i = 0; i < A.length; i++) A[i] = -A[i];
          acc.setArray(A);
        };
        negate(prim.getAttribute('NORMAL'));
        for (const t of prim.listTargets()) negate(t.getAttribute('NORMAL'));
        flipped.push(node.getName());
      }
    }
  };
}

async function optimizeOrgan(io, organ) {
  const rawDir = join(workDir, organ, 'raw');
  if (!existsSync(rawDir)) throw new Error(`${organ}: no raw models. Run \`node pipeline/build.mjs ${organ}\` first.`);
  const outDir = join(modelsDir, organ);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const layers = [];
  for (const file of readdirSync(rawDir).filter((f) => f.endsWith('.glb')).sort()) {
    const layer = file.replace(/\.glb$/, '');
    const doc = await io.read(join(rawDir, file));
    doc.createExtension(KHRMeshQuantization).setRequired(true);
    const flipped = [];
    await doc.transform(
      outwardWinding(flipped),
      dedup(),
      weld(),
      reorder({ encoder: MeshoptEncoder, target: 'size' }),
      quantize({
        pattern: /^(POSITION|NORMAL)$/,
        patternTargets: /^(POSITION|NORMAL)$/,
        quantizePosition: 14,
        quantizeNormal: 10,
        quantizationVolume: 'scene'
      }),
      prune()
    );
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    const meshes = doc
      .getRoot()
      .listNodes()
      .filter((n) => n.getMesh())
      .map((n) => n.getName())
      .sort();
    let triangles = 0;
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) triangles += (prim.getIndices()?.getCount() ?? 0) / 3;
    }
    const out = join(outDir, file);
    await io.write(out, doc);
    const bytes = statSync(out).size;
    layers.push({ id: layer, file: `${organ}/${file}`, bytes, triangles, meshes });
    console.log(`  ${organ}/${file}  ${(bytes / 1048576).toFixed(2)} MB  ${triangles.toLocaleString('en')} triangles  ${meshes.length} meshes`);
    if (flipped.length) console.log(`    rewound outwards: ${flipped.join(', ')}`);
  }

  const meta = JSON.parse(readFileSync(join(workDir, organ, 'meta.json'), 'utf8'));
  const manifest = { organ, layers, meta };
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest));
  return manifest;
}

/* ------------------------------------------------------------------------ */
/* Tissue detail texture                                                     */
/* ------------------------------------------------------------------------ */

function hash(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Periodic value noise: tiles every `period` cells. */
function valueNoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const w = (a) => ((a % period) + period) % period;
  const a = hash(w(xi), w(yi), seed);
  const b = hash(w(xi + 1), w(yi), seed);
  const c = hash(w(xi), w(yi + 1), seed);
  const d = hash(w(xi + 1), w(yi + 1), seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(u, v, period, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoise(u, v, period << o, seed + o);
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

export async function tissueDetailPixels(size = 512) {
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = i / size;
      const v = j / size;
      // R: fibre striation along u, wavering slightly
      const warp = fbm(u, v, 4, 3, 11) * 0.9;
      const stripes = 0.5 + 0.5 * Math.sin(2 * Math.PI * (v * 48 + warp * 3));
      const fibre = 0.55 * stripes + 0.45 * fbm(u, v, 32, 2, 17);
      // G: soft mottling (vascular blush, cell clusters)
      const mottle = fbm(u, v, 6, 4, 23);
      // B: fine grain
      const grain = fbm(u, v, 64, 2, 31);
      const k = (j * size + i) * 4;
      data[k] = Math.round(255 * fibre);
      data[k + 1] = Math.round(255 * mottle);
      data[k + 2] = Math.round(255 * grain);
      data[k + 3] = 255;
    }
  }
  return data;
}

async function buildTexture() {
  const size = 512;
  const raw = await tissueDetailPixels(size);
  const png = await sharp(Buffer.from(raw), { raw: { width: size, height: size, channels: 4 } }).png().toBuffer();
  const imageDecoder = async (buffer) => {
    const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height };
  };
  const ktx2 = await encodeToKTX2(new Uint8Array(png), {
    isUASTC: true,
    generateMipmap: true,
    needSupercompression: true,
    isPerceptual: false,
    imageDecoder
  });
  const dir = join(modelsDir, 'textures');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'tissue-detail.ktx2'), ktx2);
  console.log(`  textures/tissue-detail.ktx2  ${(ktx2.byteLength / 1024).toFixed(0)} KB`);
}

/** Copies three.js's Basis transcoder so KTX2Loader can run without a CDN. */
function copyTranscoder() {
  const src = join(root, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'basis');
  const dst = join(root, 'public', 'basis');
  mkdirSync(dst, { recursive: true });
  for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) copyFileSync(join(src, f), join(dst, f));
}

export function checkBudget() {
  const files = walk(modelsDir);
  let total = 0;
  const over = [];
  for (const f of files) {
    const s = statSync(f).size;
    total += s;
    if (s > FILE_LIMIT) over.push(`${f} (${(s / 1048576).toFixed(1)} MB)`);
  }
  if (over.length) throw new Error(`Model files over ${config.assets.budget.fileMB} MB: ${over.join(', ')}`);
  if (total > TOTAL_LIMIT) throw new Error(`Models total ${(total / 1048576).toFixed(1)} MB, over the ${config.assets.budget.totalMB} MB budget`);
  console.log(`models: ${files.length} files, ${(total / 1048576).toFixed(2)} MB of ${config.assets.budget.totalMB} MB`);
  return total;
}

export async function optimizeAll(organs = ['heart', 'brain']) {
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  for (const organ of organs) await optimizeOrgan(io, organ);
  await buildTexture();
  copyTranscoder();
  checkBudget();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const organs = process.argv.slice(2).filter((a) => a === 'heart' || a === 'brain');
  optimizeAll(organs.length ? organs : ['heart', 'brain']).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
