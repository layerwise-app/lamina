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
| `/`       | Home: a beating heart and the brain on a full-bleed scene                   |
| `/heart`  | 7 curated views; In motion: Cardiac cycle, Blood flow, Electrical activation |
| `/brain`  | 7 curated views; In motion: CSF, Neuron (Hodgkin–Huxley), Pathways (visual and motor lesions) |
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
src/config/lamina.config.ts   name, colours, fonts note, layer order, planes, tour camera
                              presets, mode presets, simulation defaults and presets, asset URLs
src/data/views.ts             the curated views (camera, cut, what shows, card and list texts)
src/data/heart/               structure list (structures.ts) and texts (descriptions.ts)
src/data/brain/               structures, texts, cortex maps, lesion tables (lesions.ts)
src/data/tours.ts             guided tours
src/data/quiz.ts              quiz sets
src/sim/                      circulation, electrical activation, neuron, synapse models
src/viewer/                   three.js engine, materials (TSL), organ loader, drivers
src/atlas/                    atlas state, deep links, view resolution (views.ts), shortcuts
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
- `views` holds the camera presets the guided tours fly to, as directions in
  model space: +X is patient left, +Y is superior and +Z is anterior. The
  curated views with cuts are in `src/data/views.ts` (below).
- `modePresets` sets which layers and which plane each physiology mode opens
  with. A mode starts from the overview's layers and applies its preset on
  top; going back restores the open view.

### Curated views: `src/data/views.ts`

The **Views** list on the left is data. The first view of each organ is its
overview (Back and the breadcrumb return to it). Each `AtlasView` sets:

- `menu`, `label` (small caps over the card title), `title` and `text` (2–4
  sentences) for the list and the card, and 1 or 2 `next` links to another
  view or to a mode (`{ label, view }` or `{ label, mode }`).
- `camera`: a `direction`, or `face: true` to look square-on at the cut with
  `up` at the top of the screen (`septum` stands the interventricular septum
  upright). `frame` fits chosen structures instead of everything shown;
  `fill` (share of the free height, 0.72 by default), `zoom`, `shift` and
  `tilt` adjust it.
- `cut`: a plane from the model manifest (`meta.planes`), with `flip`, a
  `slab` depth and an `offset`, all relative to the organ's size. A `trim` is
  a second plane across it (another manifest plane, or square to the cut
  `along` an anatomical direction from the crux of the heart), used to level
  the atrial roofs above the four-chamber cut. Both faces of a slab or a trim
  get section caps. `planes` instead offers a small picker of
  `config.planes` (Imaging planes, Sections).
- `layers`, and `hide`, `ghost`, `show`, `highlight` and `unclipped` for
  single structures; `sectionOnly` for structures seen only as their cut
  faces (the coronary vessels in the Ventricular wall slab); `ontoCut` for
  uncut structures moved back onto the cut as in a schematic (the sinuatrial
  node in Electrical system); `tints` for soft natural colours that tell
  neighbours apart (they are lit, so pick them a stop or two darker than the
  colour you want to see); `labels` pinned to valves or landmarks;
  `valvesClosed`, `glowConduction` (the conduction system glows, the tissue
  around it dims), `ghostStrength` and `cortex` colouring.
- `entries`: the structures listed while the view is open. Clicking one
  highlights it, frames it and opens its card. Give an entry its own `text`
  (2–4 sentences), or leave it out to use the description of its one
  structure (or of a left/right pair).

Structures are referenced by mesh ID, by `group:<id>` (a group in
`src/data/<organ>/structures.ts`, with its child groups), by
`group:<id>@l` / `@r` (one side) or by `layer:<id>` (every structure of a
layer). `hidden: true` keeps a view out of the list
so that only a `next` link reaches it, like *Coronary vessels from behind*.

Moving between views animates the camera and the cut together over about a
second. Each view has a link (`/heart?view=chambers`, plus `&item=2` for a
listed structure). `tests/views.test.ts` checks every reference, plane,
label, link and text length.

### Layout

- The top bar holds the logo, Heart and Brain, search (⌘K), the Advanced
  drawer, help, full screen and a ⋯ menu (tours, quiz, copy link, theme,
  about, credits).
- The left column, under collapsible small-caps headers: on an organ's
  overview, its views and the modes (In motion); in any other view, that
  view's structures first, then the organ's other views. It fits a 1440×900
  window; a list that is still too long scrolls inside the column, fading
  out at the bottom edge. It can be hidden.
- The right column is the card: a view, a structure, a mode's controls and
  charts, or a tour step. It closes with ×.
- Bottom right: zoom, recentre and a scale bar that follows the zoom. A
  one-line hint fades after the first interaction.
- The **Advanced** drawer (sliders icon, or `A`) holds the layer peel stack
  and per-layer toggles, the section picker, the cortex colouring, isolate,
  and the full structure tree with its filter.
- Below 1024 px the views become a horizontal scroller under the top bar and
  the card becomes a bottom sheet that starts collapsed to its title. On the
  home and text pages, phones get the site links in a menu beside the theme
  switch, and the home page's heart and brain stand side by side, sized to
  stay clear of the screen's edges as they turn.
- Keys: `⌘K` or `/` search, `←` `→` views, `↑` `↓` structures in the view,
  `1` overview, `2`–`4` modes, `[` `]` peel, `P` plane, `A` Advanced,
  `I` isolate, `F` focus, `R` recentre, `Space` play, `T` theme, `?` help,
  `Esc` closes.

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
   it by name with ⌘K). Tours and quiz reviews open the same card. A view's
   list can override it with its own entry `text`.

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
  lengths, the thickness of the epicardial fat (`_FATH`, so its edges fade into
  the muscle), valve open/closed shape keys, flow centrelines, section planes
  (including the plane of the cardiac base) and, for every cortex patch, its
  sulcal depth and nearest neighbouring gyrus (`_CTX`), which drive the sulcal
  shading and the arterial border-zone hatch.
- **Stable IDs.** The build fails if a mesh has no structure entry or an entry
  has no mesh. `tests/models.test.ts` checks the same thing against the
  committed files.
- **Compression** (`pipeline/optimize.mjs`): weld, smooth coarse
  silhouettes, quantize, rewind any inward-facing surfaces,
  EXT_meshopt_compression, and three tileable KTX2
  textures: a tissue-detail map and two detail normal maps (wrinkles, fat
  lobules, fine grain, soft relief). Coarse meshes (long edges for their
  size, such as the papillary muscles, cavities, nodes and deep nuclei) get
  one or two rounds of Phong subdivision with shared vertices, so they stay
  closed for the section caps. Morphing leaflets and the cortical gyri, which
  tile edge to edge, are left alone. Each organ loads lazily, one layer file
  at a time, outer layers first.
- **Budget**: every file must be under 20 MB and all models together under
  60 MB (`config.assets.budget`). Both the pipeline and the tests enforce it.
  At present the models total about 20.4 MB.

### Replacing a model

1. Point the mesh's manifest entry (`pipeline/manifest/<organ>.json`) at the
   new source, or add a generator in the organ's Blender script.
2. If it is a new mesh, add a structure entry with a stable ID and its texts
   in `src/data/<organ>/`.
3. Run `node pipeline/build.mjs <organ>`. The build stops on any ID mismatch.
   Check the renders it prints, then run `pnpm test`.
4. Commit `public/models/<organ>/` and `public/og/`.

The link-preview images (`node pipeline/share.mjs`) are Cycles renders of the
raw meshes in the app's tissue colours and warm lights, laid out in headless
Chrome with the app's serif and colours. Tissues come from `src/data`, so a
colour or tissue change needs only this step, not a rebuild.

## Rendering notes

- Tissues use natural colours: red-brown myocardium, pale pinkish-tan aorta
  and pulmonary trunk with faint vasa vasorum, dusky plum veins, thin pale
  yellow epicardial fat that fades into the muscle at its edges, pale
  pink-tan leaflets with cream chordae, and pink-beige cortex with fine
  surface vessels. Broad and small patches of lighter and darker tissue keep
  the muscle and cortex from looking evenly smooth. Each is a TSL node
  material with triplanar detail normals (muscle fibres, fat lobules,
  cortical wrinkle), a wet clearcoat highlight, a wrap and rim term for soft
  translucency, and subsurface colour. The ventricles are lined with
  trabeculae carneae, built into the cavity walls in Blender.
- In Electrical system the conduction structures glow from within, with an
  additive halo shell around each, and a fine Purkinje network is drawn on
  the ventricular endocardium while the rest of the heart dims. Ambient occlusion is GTAO on WebGPU
  and SSAO on WebGL 2, in the TSL post-processing chain.
- Lighting is a warm key, a soft fill and a warm rim (`LIGHTS` in
  `src/viewer/materials.ts`) in a warm studio environment, with ACES Filmic
  tone mapping. AgX looked washed out on these tissues.
- Behind the organ is a dark, warm vignette with out-of-focus tissue folds
  (`Backdrop.tsx`: two small 2D canvases painted once per theme, blurred in
  CSS, with a slight parallax as the organ turns).
- Inside a cut, surfaces behind the cut plane are shaded darker, so chambers
  read as cavities. Cut faces show tissue: myocardium with its fibre streaks
  and wall thickness, cortex as a grey ribbon around white matter.
- Views and modes fit what is shown, solid or ghosted (on the kept side of a
  cut, without hidden structures), to about 72% of the free viewport height
  (about 80% for the organ overviews), centred between the side columns.
- Ghosted cortex that carries a colour (a lobe in Lobes) keeps a veil of it,
  so it still reads while what lies beneath shows through. A section plane's
  frame shows only while the plane is being moved.

- WebGPU is used where available, and WebGL 2 otherwise (`?renderer=webgl`
  forces it). The two look the same apart from particle counts and the
  ambient occlusion pass.
- Blood cells, CSF particles and ions are instanced and advanced by TSL
  compute shaders. WebGL 2 runs them through transform feedback.
- Section caps use the stencil buffer, one group per layer and tissue, drawn
  from the outermost inwards. This keeps nested structures (cortex around
  white matter, nuclei, ventricles) clean. A second cut (a slab's back face or
  a trim) has its own cap set after a full-screen stencil clear, and each
  cap stops where the other cut begins.
- Rendering pauses when the tab is hidden, and the resolution adapts to keep
  the frame rate up. With reduced motion, idle rotation stops and transitions
  become fades.
- Deep links store the organ, view, listed structure, mode, layers, peel,
  plane, selection, preset, rhythm, lesions and camera. *Copy link* copies the
  current view.

## Fonts

All are self-hosted, under the SIL Open Font License 1.1:

- **Source Serif 4** (variable, with optical sizes): titles, the views list
  and the wordmark
- **Instrument Sans**: card text, labels and interface
- **IBM Plex Mono**: numbers, measurements and the scale bar

## Attributions

- BodyParts3D, © The Database Center for Life Science licensed under CC
  Attribution 4.0 International
- Human Reference Atlas 3D reference organs (brain, female, v1.4),
  HuBMAP / Human Reference Atlas, licensed under CC Attribution 4.0
  International

No Z-Anatomy assets are shipped.
