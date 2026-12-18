/**
 * Compresses the raw per-layer GLBs written by the Blender scripts into the
 * files the app ships, and writes one manifest per organ.
 *
 *   pipeline/.work/<organ>/raw/<layer>.glb  ->  public/models/<organ>/<layer>.glb
 *   pipeline/.work/<organ>/meta.json        ->  public/models/<organ>/manifest.json
 *
 * Geometry: weld + dedup, coarse small meshes subdivided onto their normals
 * (smoothSilhouettes), positions quantized to 14 bits and normals to 10 bits
 * on one grid per organ (so neighbouring meshes stay watertight), then
 * EXT_meshopt_compression. Custom baked attributes (_DCAV, _FIBER, _ELEC,
 * _PATH, _CTX) stay float so the shaders read millimetres and angles directly.
 *
 * Textures, all tileable, generated procedurally and encoded as KTX2
 * (UASTC + Zstandard, mipmaps):
 *   tissue-detail     R fat-lobule height, G mottling, B grain
 *   tissue-normal-a   RG wrinkles (pericardium, dura), BA fat lobules
 *   tissue-normal-b   RG fine grain (valves, vessel walls), BA soft relief (cortex)
 * Muscle-fibre striation is not a texture: the shader draws it along the baked
 * fibre direction. `node pipeline/optimize.mjs --textures` rebuilds only these.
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

/**
 * Smooth silhouettes: small meshes with long edges relative to their size
 * (papillary muscles, blood pools, small nuclei) read as faceted in close
 * views. Each such primitive is split 1:4 (twice when very coarse), new edge
 * vertices pushed onto the surface the vertex normals imply (Phong
 * tessellation). Positions are shared by position, so hard edges split by
 * normal do not crack; other attributes are interpolated, and integer-valued
 * components (region and territory indices) are copied from an endpoint.
 * Meshes with morph targets (leaflets, chordae) and the cortical gyri, which
 * tile the surface edge to edge, are left alone.
 */
function smoothSilhouettes(smoothed) {
  const ALPHA = 0.6;
  return (doc) => {
    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      for (const prim of mesh.listPrimitives()) {
        // leaflets morph; cortical gyri tile the surface edge to edge (and are fine enough already)
        if (prim.listTargets().length || prim.getMode() !== 4 || prim.getAttribute('_CTX')) continue;
        const pos = prim.getAttribute('POSITION');
        const nor = prim.getAttribute('NORMAL');
        const idx = prim.getIndices();
        if (!pos || !nor || !idx) continue;
        const coarse = coarseness(pos.getArray(), idx.getArray());
        const tris = idx.getCount() / 3;
        if (coarse < 0.025 || tris > 20000) continue;
        const levels = coarse > 0.08 && tris < 2000 ? 2 : 1;
        for (let l = 0; l < levels; l++) subdivide(doc, prim, ALPHA);
        smoothed.push(`${node.getName()} ×${4 ** levels}`);
      }
    }
  };
}

/** mean edge length over the bounding-box diagonal */
function coarseness(P, I) {
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      mn[k] = Math.min(mn[k], P[i + k]);
      mx[k] = Math.max(mx[k], P[i + k]);
    }
  }
  const D = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) || 1;
  let L = 0;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3;
    const b = I[i + 1] * 3;
    L += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]);
  }
  return L / (I.length / 3) / D;
}

function subdivide(doc, prim, alpha) {
  const names = prim.listSemantics();
  const acc = Object.fromEntries(names.map((n) => [n, prim.getAttribute(n)]));
  const arr = Object.fromEntries(names.map((n) => [n, Array.from(acc[n].getArray())]));
  const size = Object.fromEntries(names.map((n) => [n, acc[n].getElementSize()]));
  const P = arr.POSITION;
  const N = arr.NORMAL;
  const I = prim.getIndices().getArray();
  const nv = P.length / 3;
  // one id per distinct position, with the mean normal there (for crack-free projection)
  const pid = new Int32Array(nv);
  const byKey = new Map();
  const pn = [];
  for (let v = 0; v < nv; v++) {
    const key = `${Math.round(P[v * 3] * 1e6)},${Math.round(P[v * 3 + 1] * 1e6)},${Math.round(P[v * 3 + 2] * 1e6)}`;
    let id = byKey.get(key);
    if (id === undefined) {
      id = pn.length / 3;
      byKey.set(key, id);
      pn.push(0, 0, 0);
    }
    pid[v] = id;
    pn[id * 3] += N[v * 3];
    pn[id * 3 + 1] += N[v * 3 + 1];
    pn[id * 3 + 2] += N[v * 3 + 2];
  }
  for (let i = 0; i < pn.length; i += 3) {
    const l = Math.hypot(pn[i], pn[i + 1], pn[i + 2]) || 1;
    pn[i] /= l;
    pn[i + 1] /= l;
    pn[i + 2] /= l;
  }
  const projected = new Map();
  const edgePos = (a, b) => {
    const pa = pid[a];
    const pb = pid[b];
    const key = pa < pb ? `${pa}_${pb}` : `${pb}_${pa}`;
    let q = projected.get(key);
    if (q) return q;
    const m = [0, 1, 2].map((k) => (P[a * 3 + k] + P[b * 3 + k]) / 2);
    const onPlane = (v, p) => {
      const n = [pn[p * 3], pn[p * 3 + 1], pn[p * 3 + 2]];
      const d = (m[0] - P[v * 3]) * n[0] + (m[1] - P[v * 3 + 1]) * n[1] + (m[2] - P[v * 3 + 2]) * n[2];
      return [m[0] - d * n[0], m[1] - d * n[1], m[2] - d * n[2]];
    };
    const qa = onPlane(a, pa);
    const qb = onPlane(b, pb);
    q = [0, 1, 2].map((k) => (1 - alpha) * m[k] + (alpha * (qa[k] + qb[k])) / 2);
    projected.set(key, q);
    return q;
  };
  const mids = new Map();
  const mid = (a, b) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    let v = mids.get(key);
    if (v !== undefined) return v;
    v = arr.POSITION.length / 3;
    for (const n of names) {
      const s = size[n];
      const A = arr[n];
      if (n === 'POSITION') {
        A.push(...edgePos(a, b));
        continue;
      }
      const out = [];
      for (let k = 0; k < s; k++) {
        const x = A[a * s + k];
        const y = A[b * s + k];
        out.push(Number.isInteger(x) && Number.isInteger(y) && x !== y ? x : (x + y) / 2);
      }
      if (n === 'NORMAL' || n.startsWith('TANGENT')) {
        const l = Math.hypot(out[0], out[1], out[2]) || 1;
        out[0] /= l;
        out[1] /= l;
        out[2] /= l;
      }
      A.push(...out);
    }
    mids.set(key, v);
    return v;
  };
  const J = [];
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i];
    const b = I[i + 1];
    const c = I[i + 2];
    const ab = mid(a, b);
    const bc = mid(b, c);
    const ca = mid(c, a);
    J.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  for (const n of names) {
    const Ctor = acc[n].getArray().constructor;
    acc[n].setArray(new Ctor(arr[n]));
  }
  const total = arr.POSITION.length / 3;
  prim.getIndices().setArray(total > 65535 ? new Uint32Array(J) : new Uint16Array(J));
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
    const smoothed = [];
    await doc.transform(
      outwardWinding(flipped),
      dedup(),
      weld(),
      smoothSilhouettes(smoothed),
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
    if (smoothed.length) console.log(`    smoothed: ${smoothed.join(', ')}`);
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
  // R: fat lobule height, tiling exactly like the lobule normal map (darkens the creases)
  const { lobule } = heightFields(size);
  let lo = Infinity;
  let hi = -Infinity;
  for (const h of lobule) {
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = i / size;
      const v = j / size;
      // G: soft mottling (vascular blush, cell clusters)
      const mottle = fbm(u, v, 6, 4, 23);
      // B: fine grain
      const grain = fbm(u, v, 64, 2, 31);
      const k = (j * size + i) * 4;
      data[k] = Math.round((255 * (lobule[j * size + i] - lo)) / (hi - lo));
      data[k + 1] = Math.round(255 * mottle);
      data[k + 2] = Math.round(255 * grain);
      data[k + 3] = 255;
    }
  }
  return data;
}

/** Periodic Worley noise: distances to the nearest and second-nearest jittered cell point. */
function worley(u, v, cells, seed) {
  const x = u * cells;
  const y = v * cells;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let f1 = 9;
  let f2 = 9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = xi + dx;
      const cy = yi + dy;
      const wx = ((cx % cells) + cells) % cells;
      const wy = ((cy % cells) + cells) % cells;
      const px = cx + 0.15 + 0.7 * hash(wx, wy, seed);
      const py = cy + 0.15 + 0.7 * hash(wx, wy, seed + 7);
      const d = Math.hypot(px - x, py - y);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) f2 = d;
    }
  }
  return [f1, f2];
}

/**
 * Tileable height fields for the detail normal maps (0..1):
 *   wrinkle: fine crossing creases of a fibrous membrane (pericardium, dura)
 *   lobule:  rounded fat lobules separated by soft creases (epicardial fat)
 *   grain:   fine fibrous grain (valve leaflets, vessel walls, muscle surface)
 *   soft:    gentle low bumps (gray and white matter, serous films)
 */
export function heightFields(size) {
  const fields = { wrinkle: new Float32Array(size * size), lobule: new Float32Array(size * size), grain: new Float32Array(size * size), soft: new Float32Array(size * size) };
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = i / size;
      const v = j / size;
      const k = j * size + i;
      const ridge = (n) => 1 - Math.abs(2 * n - 1);
      const w1 = ridge(fbm(u + 0.3 * fbm(u, v, 4, 2, 41), v, 6, 3, 43));
      const w2 = ridge(fbm(u, v + 0.3 * fbm(u, v, 4, 2, 47), 10, 2, 53));
      fields.wrinkle[k] = 0.6 * w1 ** 3 + 0.4 * w2 ** 2;
      const [f1, f2] = worley(u + 0.04 * fbm(u, v, 8, 2, 61), v + 0.04 * fbm(u, v, 8, 2, 67), 11, 71);
      const dome = Math.max(0, 1 - f1 * f1 * 1.6);
      const crease = Math.min(1, (f2 - f1) / 0.22);
      fields.lobule[k] = 0.55 * dome + 0.45 * Math.sqrt(crease) + 0.06 * fbm(u, v, 48, 2, 73);
      fields.grain[k] = 0.7 * fbm(u, v, 48, 2, 79) + 0.3 * fbm(u * 1, v, 96, 1, 83);
      fields.soft[k] = fbm(u, v, 8, 3, 89);
    }
  }
  return fields;
}

/** Tangent-space normal xy (0..255) of a periodic height field. */
function normalXY(h, size, strength, out, offset) {
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
      const dx = (at(i + 1, j) - at(i - 1, j)) * strength * size / 2;
      const dy = (at(i, j + 1) - at(i, j - 1)) * strength * size / 2;
      const len = Math.hypot(dx, dy, 1);
      const k = (j * size + i) * 4 + offset;
      out[k] = Math.round(255 * (0.5 - (0.5 * dx) / len));
      out[k + 1] = Math.round(255 * (0.5 - (0.5 * dy) / len));
    }
  }
}

async function encodeKtx2(raw, size, file, perceptual) {
  const png = await sharp(Buffer.from(raw), { raw: { width: size, height: size, channels: 4 } }).png().toBuffer();
  const imageDecoder = async (buffer) => {
    const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height };
  };
  const ktx2 = await encodeToKTX2(new Uint8Array(png), { isUASTC: true, generateMipmap: true, needSupercompression: true, isPerceptual: perceptual, imageDecoder });
  const dir = join(modelsDir, 'textures');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), ktx2);
  console.log(`  textures/${file}  ${(ktx2.byteLength / 1024).toFixed(0)} KB`);
}

/** Two RGBA normal maps, two patterns each (xy in RG and BA; z is rebuilt in the shader). */
async function buildNormalTextures() {
  const size = 512;
  const f = heightFields(size);
  const a = new Uint8Array(size * size * 4);
  const b = new Uint8Array(size * size * 4);
  normalXY(f.wrinkle, size, 0.035, a, 0);
  normalXY(f.lobule, size, 0.06, a, 2);
  normalXY(f.grain, size, 0.03, b, 0);
  normalXY(f.soft, size, 0.05, b, 2);
  await encodeKtx2(a, size, 'tissue-normal-a.ktx2', false);
  await encodeKtx2(b, size, 'tissue-normal-b.ktx2', false);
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
  await buildNormalTextures();
  copyTranscoder();
  checkBudget();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv.includes('--textures')) {
  // only the tiling textures
  Promise.all([buildTexture(), buildNormalTextures()]).catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const organs = process.argv.slice(2).filter((a) => a === 'heart' || a === 'brain');
  optimizeAll(organs.length ? organs : ['heart', 'brain']).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
