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
  { file: 'home.jpg', renders: ['heart', 'brain'], eyebrow: 'Interactive atlas · physiology lab', title: 'The heart and brain, in working order.' },
  { file: 'heart.jpg', renders: ['heart'], eyebrow: 'Heart', title: 'Peel it, cut it, then run the cardiac cycle.' },
  { file: 'brain.jpg', renders: ['brain'], eyebrow: 'Brain', title: 'From dura to ventricles, and along the pathways.' }
];

function render(r, colors) {
  const out = join(workDir, 'share', `${r.id}.png`);
  const args = [join(workDir, r.organ, 'raw'), join(workDir, r.organ, 'structures.json'), out, JSON.stringify({ colors, layers: r.layers, hide: r.hide, dir: r.dir, w: r.w, h: r.h })];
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
  const imgs = image.renders.map((id) => `<img src="${dataUrl(pngs[id], 'image/png')}" class="r-${id}" alt="">`).join('');
  return `<!doctype html><html><head><style>
@font-face { font-family: 'Instrument Sans'; src: url('${fontUrl('@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2')}') format('woff2'); font-weight: 100 900; }
html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
body { background: radial-gradient(120% 95% at 70% 45%, ${tokens.viewport} 0%, ${tokens.edge} 100%); font-family: 'Instrument Sans', sans-serif; color: ${tokens.ink}; position: relative; }
.text { position: absolute; left: 72px; top: 0; bottom: 0; width: ${image.renders.length > 1 ? 430 : 500}px; display: flex; flex-direction: column; justify-content: center; }
.mark { display: flex; align-items: center; gap: 12px; font-size: 30px; font-weight: 600; letter-spacing: -0.01em; margin-bottom: 44px; }
.dot { width: 22px; height: 22px; border-radius: 50%; background: ${tokens.accent}; }
.eyebrow { font-size: 17px; letter-spacing: 0.08em; text-transform: uppercase; color: ${tokens.muted}; margin-bottom: 14px; }
h1 { font-size: ${image.renders.length > 1 ? 50 : 48}px; line-height: 1.08; font-weight: 600; letter-spacing: -0.02em; margin: 0; }
img { position: absolute; }
.r-heart { height: ${image.renders.length > 1 ? 490 : 640}px; top: ${image.renders.length > 1 ? 75 : -5}px; right: ${image.renders.length > 1 ? 335 : 80}px; }
.r-brain { height: ${image.renders.length > 1 ? 600 : 680}px; top: ${image.renders.length > 1 ? 30 : -25}px; right: ${image.renders.length > 1 ? -95 : -10}px; }
</style></head><body>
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
  const tokens = { viewport: t.viewport, edge: t.viewportEdge, accent: t.accent, ink: t.ink, muted: t.muted };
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

