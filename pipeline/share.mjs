/**
 * Link-preview images (1200x630) rendered from the real models.
 *
 *   node pipeline/share.mjs
 *
 * 1. Blender (pipeline/blender/share.py) renders each organ view from the
 *    built meshes in pipeline/.work/<organ>/raw with a transparent background.
 * 2. Headless Chrome lays the render out with the page title in the app's own
 *    fonts and colours, and the result is written as a JPEG to public/og/.
 *
 * Needs the raw meshes from `node pipeline/build.mjs` and Playwright's Chrome
 * (`pnpm exec playwright install chrome` if it is missing).
 */
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { BRAIN_EYES, config } from '../src/config/lamina.config.ts';
import { heartStructures } from '../src/data/heart/structures.ts';
import { brainStructures } from '../src/data/brain/structures.ts';
import { findBlender } from './build.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const workDir = join(here, '.work');
const outDir = join(root, 'public', 'og');

/** Renders: organ, layers, camera direction (glTF axes) and the frame shape. */
const RENDERS = [
  { id: 'heart', organ: 'heart', layers: ['great-vessels', 'epicardium', 'coronary', 'myocardium'], hide: ['heart.epicardium'], dir: config.views.heart[0].direction, w: 900, h: 900 },
  { id: 'brain', organ: 'brain', layers: ['cortex', 'arteries', 'nerves', 'deep'], hide: BRAIN_EYES, dir: config.views.brain[0].direction, w: 1000, h: 900 }
];

/** Images: which render(s), and the words that go with them. */
const IMAGES = [
  { file: 'home.jpg', renders: ['heart', 'brain'], eyebrow: 'Heart and brain atlas', title: 'The body’s two hardest workers, opened up.' },
  { file: 'heart.jpg', renders: ['heart'], eyebrow: 'Heart', title: 'Inside the chambers, valves and the beat.' },
  { file: 'brain.jpg', renders: ['brain'], eyebrow: 'Brain', title: 'Lobes, deep nuclei and the pathways between.' }
];

/** Tissue per mesh from src/data, so tissue edits show without rebuilding the raw meshes. */
const TISSUES = Object.fromEntries([...heartStructures, ...brainStructures].map((s) => [s.id, s.tissue]));

function render(r, colors) {
  const out = join(workDir, 'share', `${r.id}.png`);
  const args = [join(workDir, r.organ, 'raw'), join(workDir, r.organ, 'structures.json'), out, JSON.stringify({ colors, tissues: TISSUES, layers: r.layers, hide: r.hide, dir: r.dir, w: r.w, h: r.h })];
  const res = spawnSync(findBlender(), ['-b', '--factory-startup', '-noaudio', '-P', join(here, 'blender', 'share.py'), '--', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const log = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  if (res.status !== 0 || !log.includes('[lamina] share render')) {
    console.error(log.split('\n').filter((l) => /Traceback|Error|lamina/.test(l)).join('\n'));
    throw new Error(`share.py failed for ${r.id}`);
  }
  console.log(`  rendered ${r.id}`);
  return out;
}

/** Inline files as data URLs: the layout page has no origin to load files from. */
function dataUrl(path, type) {
  return `data:${type};base64,${readFileSync(path).toString('base64')}`;
}

function fontUrl(pkgPath) {
  return dataUrl(join(root, 'node_modules', pkgPath), 'font/woff2');
}

function page(image, pngs, tokens) {
  const two = image.renders.length > 1;
  const imgs = image.renders.map((id) => `<img src="${dataUrl(pngs[id], 'image/png')}" class="r-${id}" alt="">`).join('');
  return `<!doctype html><html><head><style>
@font-face { font-family: 'Instrument Sans'; src: url('${fontUrl('@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2')}') format('woff2'); font-weight: 100 900; }
@font-face { font-family: 'Source Serif 4'; src: url('${fontUrl('@fontsource-variable/source-serif-4/files/source-serif-4-latin-opsz-normal.woff2')}') format('woff2'); font-weight: 200 900; }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
body { background: radial-gradient(115% 100% at 66% 46%, ${tokens.viewport} 0%, ${tokens.edge} 100%); font-family: 'Instrument Sans', sans-serif; color: ${tokens.ink}; position: relative; }
/* out-of-focus tissue behind the organ, like the app's backdrop */
.haze { position: absolute; inset: -60px; filter: blur(42px); opacity: 0.55; background:
  radial-gradient(38% 30% at 78% 22%, ${tokens.tissue} 0%, transparent 70%),
  radial-gradient(30% 34% at 52% 88%, ${tokens.tissue} 0%, transparent 72%),
  radial-gradient(24% 26% at 96% 74%, ${tokens.tissueDeep} 0%, transparent 70%),
  radial-gradient(22% 20% at 30% 10%, ${tokens.tissueDeep} 0%, transparent 70%); }
.vignette { position: absolute; inset: 0; background: radial-gradient(90% 85% at 62% 48%, transparent 55%, rgba(0, 0, 0, 0.55) 100%); }
.text { position: absolute; left: 72px; top: 0; bottom: 0; width: ${two ? 420 : 470}px; display: flex; flex-direction: column; justify-content: center; z-index: 2; }
.mark { display: flex; align-items: center; gap: 12px; font-family: 'Source Serif 4', serif; font-size: 32px; font-weight: 500; letter-spacing: -0.01em; margin-bottom: 48px; }
.dot { width: 20px; height: 20px; border-radius: 50%; background: ${tokens.accent}; }
.eyebrow { font-size: 15px; font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: ${tokens.accent}; margin-bottom: 18px; }
h1 { font-family: 'Source Serif 4', serif; font-size: ${two ? 56 : 54}px; line-height: 1.06; font-weight: 400; letter-spacing: -0.012em; margin: 0; text-wrap: balance; }
img { position: absolute; z-index: 1; }
.r-heart { height: ${two ? 500 : 640}px; top: ${two ? 80 : -5}px; right: ${two ? 340 : 70}px; }
.r-brain { height: ${two ? 600 : 680}px; top: ${two ? 25 : -25}px; right: ${two ? -95 : -10}px; }
</style></head><body>
<div class="haze"></div><div class="vignette"></div>
<div class="text"><div class="mark"><span class="dot"></span>Lamina</div><div class="eyebrow">${image.eyebrow}</div><h1>${image.title}</h1></div>
${imgs}
</body></html>`;
}

export async function renderShareImages() {
  mkdirSync(join(workDir, 'share'), { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const pngs = {};
  for (const r of RENDERS) pngs[r.id] = render(r, config.tissue);
  const t = config.theme.dark;
  const tokens = { viewport: t.viewport, edge: t.viewportEdge, accent: t.accent, ink: t.ink, muted: t.muted, tissue: '#5a2219', tissueDeep: '#3a1611' };
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    const tab = await ctx.newPage();
    for (const image of IMAGES) {
      await tab.setContent(page(image, pngs, tokens), { waitUntil: 'load' });
      await tab.evaluate('document.fonts.ready');
      const png = await tab.screenshot({ type: 'png' });
      const out = join(outDir, image.file);
      await sharp(png).jpeg({ quality: 86, mozjpeg: true }).toFile(out);
      const kb = statSync(out).size / 1024;
      if (kb > 1024) throw new Error(`${image.file} is ${kb.toFixed(0)} KB; share images must stay under 1 MB`);
      console.log(`  public/og/${image.file}  ${kb.toFixed(0)} KB`);
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  renderShareImages().catch((err) => {
    console.error(err.message ?? err);
    process.exit(1);
  });
}

