<a href="https://layerwise.app" target="_blank" rel="noopener"><img src="https://layerwise.app/powered-by.png" width="174" height="28" alt="Powered by Layerwise"></a>

# Lamina

An interactive 3D atlas and physiology lab of the human heart and brain, made
for second-year medical students. It runs in the browser on three.js
(WebGPU with an automatic WebGL 2 fallback). No account is needed, and
nothing is stored on a server. Best quiz scores stay in the browser's
`localStorage`.

**For education only.** Lamina is not a medical device and must not be used
for diagnosis or treatment.

| Page      | What it is                                                                 |
| --------- | -------------------------------------------------------------------------- |
| `/`       | Home: a beating heart and what a session looks like                         |
| `/heart`  | Explore, Cardiac cycle, Blood flow, Electrical activation                   |
| `/brain`  | Explore, CSF, Neuron (Hodgkin–Huxley), Pathways (visual and motor lesions) |
| `/quiz`   | Identify and Locate, per organ and system, 10 questions a round             |
| `/about`  | What the models are, and their limits                                       |
| `/credits`| Attributions and licences                                                   |

## Commands

```bash
pnpm install
pnpm dev               # Layerwise runs this for you in the editor
pnpm check-types       # TypeScript 7 (tsc)
pnpm lint              # ESLint: typescript-eslint + react-hooks
pnpm test              # Vitest: simulation, data and model checks
pnpm build             # type check + production build
```

`typescript` is aliased to `@typescript/typescript6` so that typescript-eslint
can use the TypeScript 6 API, while `tsc` runs TypeScript 7 from
`@typescript/native`. TypeScript's release notes recommend this setup.

## Where things live

```
src/config/lamina.config.ts   name, colours, fonts note, layer order, planes, views,
                              mode presets, simulation defaults and presets, asset URLs
src/data/heart/               structure list (structures.ts) and texts (descriptions.ts)
src/data/brain/               structures, texts, cortex maps, lesion tables (lesions.ts)
src/data/tours.ts             guided tours
src/data/quiz.ts              quiz sets
src/sim/                      circulation, electrical activation, neuron, synapse models
src/viewer/                   three.js engine, materials (TSL), organ loader, drivers
src/components/               atlas shell, heart and brain panels, quiz, site chrome
pipeline/                     model download, Blender build, compression, share images, icons
public/models/                the built, compressed models (committed)
tests/                        Vitest suites
```

## Changing things

Everything below is typed, and `pnpm test` checks the data files. Run
`pnpm check-types && pnpm test` after an edit.

### Name, colours, fonts and look: `src/config/lamina.config.ts`

- `name`, `tagline` and `description` set the wording used across the site.
  Page titles and share text are in `src/lib/site.ts` and in each route's
  `head`.
- `tissue` sets the tissue colours (sRGB hex) used by the 3D materials, the
  share renders and the layer swatches.
- `theme.dark` and `theme.light` set the viewport and panel colours. The
  matching CSS variables (`--lm-*`) are in `src/styles/app.css`.
- Fonts are self-hosted through Fontsource packages and imported at the top
  of `src/styles/app.css`. Change the package and the `--font-*` variables
  there.

### Layers, sections and views

- `layers.heart` and `layers.brain` set the peel order, from outermost to
  innermost. Each entry has an `id` (this must match the model file
  `public/models/<organ>/<id>.glb`), a `label`, a swatch `color`, and its
  `initial` state (`on`, `off` or `ghost`).
- `planes` lists the standard sections. `key` names the plane that the
  pipeline wrote into the model manifest (`meta.planes`).
- `views` sets camera directions in model space: +X is patient left, +Y is
  superior and +Z is anterior. `distance` is relative to the organ's size.
- `modePresets` sets which layers and which plane each physiology mode opens
  with.

### Simulation defaults and presets: `config.simulation`

- `simulation.heart.defaults` and `simulation.heart.ranges` hold the
  defaults and slider ranges for heart rate, preload, afterload and
  contractility.
- `simulation.heart.presets` holds the named conditions (healthy, aortic
  stenosis, mitral regurgitation, HFrEF, exercise). Each has `controls`,
  including the valve-disease severities, and 2–4 `findings`. The findings
  are shown only when the sliders match the preset. The model's internal
  constants are in `src/sim/circulation.ts`.
- `simulation.heart.rhythms` holds the ECG rhythms (NSR, first-degree AV
  block, LBBB, AF), with their findings.
- `simulation.neuron` sets the Hodgkin–Huxley cable defaults (temperature,
  myelin, stimulus).
- `simulation.particles` sets how many blood cells, CSF particles and ions to
  draw on WebGPU and on WebGL 2.

To **change a preset**:

1. Edit its entry in `simulation.heart.presets`.
2. `tests/circulation.test.ts` checks that each preset moves the physiology in
   the textbook direction, so run `pnpm test`.
3. The new values appear in the preset buttons, the Wiggers diagram, the PV
   loop, the 3D wall and valve motion, and the blood-flow speeds. All of these
   read the same model run.

### Structure texts

Each structure's English name, Latin name, layer, tissue and group are in
`src/data/<organ>/structures.ts`. The texts are in
`src/data/heart/descriptions.ts` and in `src/data/brain/descriptions*.ts`,
keyed by mesh ID. They cover the description, supply, innervation, clinical
note, related structures and synonyms.

To **change a description**:

1. Edit the `description` string under its ID, for example
   `'heart.mitral.anterior-cusp'`.
2. Keep it to 2–4 sentences, written for a second-year student. Leave out
   anything you cannot check against a standard text.
3. The new text appears on the structure card (click the structure, or find
   it by name with ⌘K). Tours and quiz reviews open the same card.

### Tours: `src/data/tours.ts`

A `Tour` has an `id`, a `title`, a `summary`, an `organ` and 5–8 `steps`.
Each step sets a `title`, a 2–4 sentence `body`, the `mode`, and optionally
`view`, `focus` (structure IDs to frame and highlight), `layers`, `plane`,
`cyclePhase` (heart) or `pathway` (brain). Add the tour to the
exported `tours` array. The tests check that every referenced structure,
layer, plane and view exists.

### Quizzes: `src/data/quiz.ts`

A `QuizSet` names its `organ`, a `label` and the `structures` it asks about.
It can also set the `layers` and `plane` to show, and the structures to
`hide` because they cover the targets. Add the set to `quizSets`. Rounds of
10 are drawn from the set. Distractors come from the same set, and from the
same side for paired structures.

### Lesions: `src/data/brain/lesions.ts`

Every visual and motor lesion site has its deficit in a table: quadrants as
the patient sees them, macular sparing, or the weak side and the UMN signs.
`tests/lesions.test.ts` checks every entry against the classic textbook
deficit.

## The model pipeline

Raw sources are downloaded into `pipeline/.sources/`. Intermediate builds go
to `pipeline/.work/`. Both folders are git-ignored. Only the compressed
models in `public/models/` are committed.

```bash
node pipeline/download.mjs     # BodyParts3D (heart, arteries, optic nerves) + HRA brain
node pipeline/build.mjs        # Blender: build both organs, compress, render share images
node pipeline/build.mjs heart  # one organ
node pipeline/build.mjs --optimize   # only re-compress what is in pipeline/.work
node pipeline/share.mjs        # only the link-preview images (public/og/*.jpg)
node pipeline/icons.mjs        # favicons and app icons from public/logo.svg
```

- **Blender** is found through the `BLENDER` environment variable, then the
  usual install path for macOS, Windows and Linux. It runs in the background
  (`-b`). Blender 4.2 or later is needed.
- `pipeline/manifest/<organ>.json` lists where each mesh ID comes from: a
  BodyParts3D element, an HRA node, or a generator in
  `pipeline/blender/<organ>.py` for built layers such as the pericardium,
  epicardial fat, endocardium, meninges, subarachnoid space, valve leaflets,
  chordae, conduction system and eyeballs. The parametric heart parts
  (leaflets, semilunar cusps, chordae, Purkinje trees) live in
  `pipeline/blender/heart_parts.py`.
- The Blender scripts also bake the runtime data: chamber-cavity distances for
  the wall motion, fibre directions, activation coordinates, coronary path
  lengths, valve open/closed shape keys, flow centrelines, section planes
  (including the plane of the cardiac base) and, for every cortex patch, its
  sulcal depth and nearest neighbouring gyrus (`_CTX`), which drive the sulcal
  shading and the arterial border-zone hatch.
- **Stable IDs.** The build fails if a mesh has no structure entry or an entry
  has no mesh. `tests/models.test.ts` checks the same thing against the
  committed files.
- **Compression** (`pipeline/optimize.mjs`): weld, quantize, rewind any
  inward-facing surfaces, EXT_meshopt_compression, and three tileable KTX2
  textures: a tissue-detail map and two detail normal maps (wrinkles, fat
  lobules, fine grain, soft relief). Each organ loads lazily, one layer file at a time, outer layers
  first.
- **Budget**: every file must be under 20 MB and all models together under
  60 MB (`config.assets.budget`). Both the pipeline and the tests enforce it.
  At present the models total about 15.5 MB.

### Replacing a model

1. Point the mesh's manifest entry (`pipeline/manifest/<organ>.json`) at the
   new source, or add a generator in the organ's Blender script.
2. If it is a new mesh, add a structure entry with a stable ID and its texts
   in `src/data/<organ>/`.
3. Run `node pipeline/build.mjs <organ>`. The build stops on any ID mismatch.
   Check the renders it prints, then run `pnpm test`.
4. Commit `public/models/<organ>/` and `public/og/`.

## Rendering notes

- Tissues are physically based: a studio environment (key, fill and rim
  softboxes) with matching lights, a wrap-diffuse translucency term,
  clearcoat on moist serous surfaces, triplanar detail normal maps, and muscle
  striation following the baked fibre angle. Ambient occlusion is GTAO on
  WebGPU and SSAO on WebGL 2, in the TSL post-processing chain.
- Presets and sections fit what is on screen (the kept side of a cut, without
  hidden structures) to about 65% of the free viewport height, centred between
  the side panels.

- WebGPU is used where available, and WebGL 2 otherwise (`?renderer=webgl`
  forces it). The two look the same apart from particle counts.
- Blood cells, CSF particles and ions are instanced and advanced by TSL
  compute shaders. WebGL 2 runs them through transform feedback.
- Section caps use the stencil buffer, one group per layer and tissue, drawn
  from the outermost inwards. This keeps nested structures (cortex around
  white matter, nuclei, ventricles) clean.
- Rendering pauses when the tab is hidden, and the resolution adapts to keep
  the frame rate up. With reduced motion, idle rotation stops and transitions
  become fades.
- Deep links store the organ, mode, layers, peel, plane, selection, preset,
  rhythm, lesions and camera. *Copy link* copies the current view.

## Fonts

All are self-hosted, under the SIL Open Font License 1.1:

- **Instrument Sans**: labels and interface
- **Source Serif 4**: descriptions and reading text
- **IBM Plex Mono**: numbers and measurements

## Attributions

- BodyParts3D, © The Database Center for Life Science licensed under CC
  Attribution 4.0 International
- Human Reference Atlas 3D reference organs (brain, female, v1.4),
  HuBMAP / Human Reference Atlas, licensed under CC Attribution 4.0
  International

No Z-Anatomy assets are shipped.
