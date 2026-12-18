/**
 * Curated views: the guided ways into each organ (the "Views" list).
 *
 * A view sets the camera, the cut, which structures are shown, ghosted,
 * highlighted or tinted, the card text, and the structures listed while it is
 * open. Moving between views animates the camera and the cut together, and
 * each view has its own link (`/heart?view=chambers`).
 *
 * Structure references (`Sel`) are a mesh ID (`heart.lv.myocardium`), every
 * structure of a group in src/data/<organ>/structures.ts (`group:thalamus`),
 * or a group on one side only (`group:temporal@l`). `pnpm test` checks that
 * every reference resolves.
 */

import type { OrganId } from './types';

export type Sel = string;
export type LayerMode = 'on' | 'off' | 'ghost';
export type AnatomicalUp = 'superior' | 'anterior' | 'posterior' | 'base' | 'septum';

export interface ViewCut {
  /** key of a plane in the organ's model manifest (`meta.planes`) */
  plane: string;
  /** look at the other face (cut away the other half) */
  flip?: boolean;
  /** keep only a slice this deep behind the cut (fraction of the organ radius) */
  slab?: number;
  /** move the cut along its normal (fraction of the organ radius; negative cuts deeper into what is kept) */
  offset?: number;
  /**
   * a second plane across the first, removing the side its normal points to (another manifest
   * plane, moved along its normal by ``offset``): trims ragged edges such as the atrial roofs
   */
  trim?: ViewTrim;
}

/**
 * A trim plane: a manifest plane (``plane``), or square to the first cut with its normal along an
 * anatomical direction in that cut (``along``) and through the crux of the heart (between the two
 * atrioventricular valves); either way moved ``offset`` organ radii along its normal.
 */
export interface ViewTrim {
  plane?: string;
  along?: AnatomicalUp;
  offset?: number;
  flip?: boolean;
}

export interface ViewCamera {
  /** direction from the target to the camera, in model space (+x patient left, +y superior, +z anterior) */
  direction?: [number, number, number];
  /** look square-on at the cut face instead (with `up` at the top of the screen) */
  face?: boolean;
  /** anatomical direction at the top of the screen */
  up?: AnatomicalUp;
  /** turn away from square-on (degrees): yaw about the screen's vertical, pitch about its horizontal */
  tilt?: [number, number];
  /** fit these structures instead of everything that is shown */
  frame?: Sel[];
  /** > 1 moves closer than the fit */
  zoom?: number;
  /** share of the free viewport height the framed structures fill (the default is 0.72) */
  fill?: number;
  /** move the framed point (fractions of the framed half-width and half-height, screen right and up) */
  shift?: [number, number];
}

export interface ViewEntry {
  /** list label (short, plain English) */
  label: string;
  /** structures it stands for: clicking it highlights and frames them */
  ids: Sel[];
  /** card text, 2–4 sentences; leave out to use the structure's own description (single-ID entries) */
  text?: string;
}

export interface ViewLink {
  label: string;
  /** another view of the same organ */
  view?: string;
  /** a physiology mode ("In motion") */
  mode?: string;
}

export interface AtlasView {
  id: string;
  organ: OrganId;
  /** name in the Views list */
  menu: string;
  /** small-caps label above the card title (organ or system) */
  label: string;
  title: string;
  /** card text, 2–4 sentences */
  text: string;
  /** shown only as a "next" link from another view (not in the list) */
  hidden?: boolean;
  camera: ViewCamera;
  cut?: ViewCut;
  /** layer states (layers left out take their default) */
  layers?: Record<string, LayerMode>;
  /** force these off / ghosted / on, whatever their layer says */
  hide?: Sel[];
  ghost?: Sel[];
  show?: Sel[];
  /** lit up for the whole view */
  highlight?: Sel[];
  /** soft natural tints (sRGB) that tell neighbouring structures apart */
  tints?: Record<Sel, string>;
  /** structures exempt from the cut (they stay whole) */
  unclipped?: Sel[];
  /** structures seen only where the cut passes through them (their cut faces, not their surface) */
  sectionOnly?: Sel[];
  /**
   * structures exempt from the cut that lie well in front of it, moved back onto it as in a
   * schematic (the sinuatrial node, high in the right atrium, on the four-chamber cut)
   */
  ontoCut?: Sel[];
  /** all valves shown closed (the isovolumic moment) */
  valvesClosed?: boolean;
  /** the conduction system lit from within */
  glowConduction?: boolean;
  /** opacity of the ghosted structures (1 is the usual haze) */
  ghostStrength?: number;
  /** cortex colouring */
  cortex?: 'lobe' | 'function' | 'territory';
  /** labels pinned to anatomy (`valve:<key>` or `landmark:<key>` in the model manifest) */
  labels?: { text: string; at: string }[];
  /** imaging planes the student can pick (config.planes ids); the first is shown on entry */
  planes?: string[];
  entries: ViewEntry[];
  next: ViewLink[];
}

/* -------------------------------------------------------------------------- */
/* Heart                                                                       */
/* -------------------------------------------------------------------------- */

/** great-vessel segments away from the heart: a cut through them leaves loose rings */
const HEART_OUTLYING: Sel[] = [
  'heart.aorta.arch',
  'heart.aorta.descending',
  'heart.brachiocephalic-trunk',
  'heart.left-common-carotid',
  'heart.left-subclavian',
  'heart.pulmonary-artery.left',
  'heart.pulmonary-artery.right',
  'heart.pulmonary-vein.left-inferior',
  'heart.pulmonary-vein.left-superior',
  'heart.pulmonary-vein.right-inferior',
  'heart.pulmonary-vein.right-superior',
  'heart.svc'
];

const MITRAL: Sel[] = ['heart.mitral.anterior-cusp', 'heart.mitral.posterior-cusp'];
const TRICUSPID: Sel[] = ['heart.tricuspid.anterior-cusp', 'heart.tricuspid.posterior-cusp', 'heart.tricuspid.septal-cusp'];
const AORTIC: Sel[] = ['heart.aortic.right-cusp', 'heart.aortic.left-cusp', 'heart.aortic.posterior-cusp'];
const PAPILLARY: Sel[] = ['heart.lv.papillary.anterior', 'heart.lv.papillary.posterior', 'heart.rv.papillary.anterior', 'heart.rv.papillary.posterior', 'heart.rv.papillary.septal'];
const CHORDAE: Sel[] = ['heart.chordae.mitral', 'heart.chordae.tricuspid'];

const MITRAL_TEXT =
  'The left atrioventricular valve has two leaflets, anterior and posterior, hung from a fibrous ring. It opens in diastole so the left atrium can empty into the left ventricle, and closes at the start of systole, making most of the first heart sound. Mitral regurgitation and stenosis are among the commonest valve diseases.';
const TRICUSPID_TEXT =
  'The right atrioventricular valve has three leaflets, anterior, posterior and septal, held by chordae from three papillary muscles. It guards the inlet of the right ventricle and closes with the mitral valve at the start of systole. Its septal leaflet is attached a little nearer the apex than the mitral valve, a landmark on echocardiography.';
const AORTIC_TEXT =
  'Three semilunar cusps, right, left and posterior, guard the outflow of the left ventricle. Behind each cusp the aortic wall bulges into a sinus, and the right and left coronary arteries arise from the right and left sinuses. The valve opens in systole, and its closing makes the aortic part of the second heart sound.';

/** how far the Ventricular wall view looks down onto its slab from square-on (degrees) */
const WALL_TILT = 30;

/** the chambers seen in the four-chamber cut */
const FOUR_CHAMBER_LAYERS: Record<string, LayerMode> = { pericardium: 'off', 'great-vessels': 'on', epicardium: 'on', coronary: 'on', myocardium: 'on', endocardium: 'off', valves: 'on', conduction: 'off', blood: 'off' };
/**
 * The textbook four-chamber cut: square to the camera with the septum upright, the atrial roofs
 * trimmed level above the valves, and nothing on the outside (fat, coronary vessels, veins) that
 * the cut would leave as loose rings and specks.
 */
const CHAMBER_CUT = { plane: 'four-chamber', trim: { along: 'septum' as const, offset: 0.4 } };
const CHAMBER_LAYERS: Record<string, LayerMode> = { ...FOUR_CHAMBER_LAYERS, epicardium: 'off', coronary: 'off' };
const CHAMBER_HIDE: Sel[] = [...HEART_OUTLYING, 'heart.ivc', 'heart.coronary-sinus', 'heart.fibrous-skeleton'];

export const heartViews: AtlasView[] = [
  {
    id: 'heart',
    organ: 'heart',
    menu: 'Heart',
    label: 'Cardiovascular',
    title: 'Heart',
    text: 'A muscular pump about the size of a fist, lying behind the sternum in the middle mediastinum. The right side sends blood through the lungs and the left side drives it round the body, and four valves keep it moving forward. The heart muscle is fed by its own coronary arteries, which run over the surface under the fat.',
    camera: { direction: [0.25, 0.1, 1], fill: 0.88 },
    layers: { pericardium: 'off', blood: 'off' },
    hide: ['heart.epicardium'],
    entries: [
      { label: 'Right ventricle', ids: ['heart.rv.myocardium'] },
      { label: 'Left ventricle', ids: ['heart.lv.myocardium'] },
      { label: 'Right atrium', ids: ['heart.ra.wall'] },
      { label: 'Aorta', ids: ['heart.aorta.ascending', 'heart.aorta.arch'], text: 'The aorta leaves the left ventricle behind the pulmonary trunk, rises as the ascending aorta and arches backwards over the root of the left lung. Its thick elastic wall stretches in systole and recoils in diastole, keeping blood flowing between beats. The arch gives off the brachiocephalic trunk, the left common carotid and the left subclavian arteries.' },
      { label: 'Pulmonary trunk', ids: ['heart.pulmonary-trunk'] },
      { label: 'Superior vena cava', ids: ['heart.svc'] }
    ],
    next: [
      { label: 'Heart chambers', view: 'chambers' },
      { label: 'Coronary vessels', view: 'coronary' }
    ]
  },
  {
    id: 'chambers',
    organ: 'heart',
    menu: 'Chambers',
    label: 'Heart',
    title: 'Heart chambers',
    text: 'Cut in the four-chamber plane, the heart opens like a book: the right atrium and ventricle on one side of the septum, the left atrium and ventricle on the other. The left ventricular wall is about three times as thick as the right, because it pumps against the pressure of the whole body. Papillary muscles and chordae tendineae tether the mitral and tricuspid leaflets so they close without turning inside out.',
    camera: { face: true, up: 'septum', tilt: [0, 10] },
    cut: CHAMBER_CUT,
    layers: CHAMBER_LAYERS,
    hide: CHAMBER_HIDE,
    entries: [
      { label: 'Left ventricle', ids: ['heart.lv.myocardium'] },
      { label: 'Right ventricle', ids: ['heart.rv.myocardium'] },
      { label: 'Left atrium', ids: ['heart.la.wall'] },
      { label: 'Right atrium', ids: ['heart.ra.wall'] },
      { label: 'Interventricular septum', ids: ['heart.septum.muscular'] },
      {
        label: 'Papillary muscles',
        ids: PAPILLARY,
        text: 'Cone-shaped muscles that rise from the ventricular walls, two in the left ventricle and three in the right. They contract with the ventricle and pull on the chordae tendineae, so the leaflets of the atrioventricular valves meet edge to edge instead of billowing back into the atria. Rupture of a papillary muscle after a heart attack causes sudden, severe mitral regurgitation.'
      },
      {
        label: 'Chordae tendineae',
        ids: CHORDAE,
        text: 'Fine fibrous cords that run from the tips of the papillary muscles to the free edges and undersides of the mitral and tricuspid leaflets. They take the strain of ventricular systole, holding the closed leaflets level with the valve ring. A ruptured chord lets part of a leaflet flail into the atrium.'
      },
      { label: 'Mitral valve', ids: MITRAL, text: MITRAL_TEXT },
      { label: 'Tricuspid valve', ids: TRICUSPID, text: TRICUSPID_TEXT }
    ],
    next: [
      { label: 'Heart valves', view: 'valves' },
      { label: 'Cardiac cycle', mode: 'cycle' }
    ]
  },
  {
    id: 'valves',
    organ: 'heart',
    menu: 'Valves',
    label: 'Heart',
    title: 'Heart valves',
    text: 'Seen from above with the atria and great arteries removed, the four valves sit side by side in the fibrous skeleton of the heart. The pulmonary valve is in front, the aortic valve in the middle, and the mitral and tricuspid valves lie behind them. The two coronary arteries leave the aortic sinuses just above the aortic cusps.',
    camera: { face: true, up: 'anterior' },
    cut: { plane: 'base' },
    valvesClosed: true,
    layers: { pericardium: 'off', 'great-vessels': 'on', epicardium: 'off', coronary: 'on', myocardium: 'on', endocardium: 'off', valves: 'on', conduction: 'off', blood: 'off' },
    hide: [
      'heart.ra.wall',
      'heart.la.wall',
      'heart.svc',
      'heart.ivc',
      'heart.coronary-sinus',
      'heart.pulmonary-vein.left-inferior',
      'heart.pulmonary-vein.left-superior',
      'heart.pulmonary-vein.right-inferior',
      'heart.pulmonary-vein.right-superior',
      'heart.aorta.arch',
      'heart.aorta.descending',
      'heart.pulmonary-artery.left',
      'heart.pulmonary-artery.right',
      // under the closed leaflets the chordae only show where a strand grazes through a cusp
      ...CHORDAE
    ],
    labels: [
      { text: 'Pulmonary', at: 'valve:pulmonary' },
      { text: 'Aortic', at: 'valve:aortic' },
      { text: 'Mitral', at: 'valve:mitral' },
      { text: 'Tricuspid', at: 'valve:tricuspid' }
    ],
    entries: [
      { label: 'Mitral valve', ids: MITRAL, text: MITRAL_TEXT },
      { label: 'Tricuspid valve', ids: TRICUSPID, text: TRICUSPID_TEXT },
      { label: 'Aortic valve', ids: AORTIC, text: AORTIC_TEXT },
      { label: 'Pulmonary valve', ids: ['heart.pulmonary-valve'] },
      { label: 'Fibrous rings', ids: ['heart.fibrous-skeleton'] },
      { label: 'Left coronary artery', ids: ['heart.coronary.left-main'] },
      { label: 'Right coronary artery', ids: ['heart.coronary.rca'] }
    ],
    next: [
      { label: 'Heart chambers', view: 'chambers' },
      { label: 'Coronary vessels', view: 'coronary' }
    ]
  },
  {
    id: 'coronary',
    organ: 'heart',
    menu: 'Coronary vessels',
    label: 'Heart',
    title: 'Coronary vessels',
    text: 'The coronary arteries leave the aortic sinuses and run in the grooves of the heart under the epicardial fat, here thinned so they show. The left coronary artery divides into the anterior interventricular and circumflex branches, and the right coronary artery follows the groove between the right atrium and ventricle. Cardiac veins run beside the arteries and drain through the coronary sinus into the right atrium.',
    camera: { direction: [0.12, 0.25, 1], frame: ['group:chambers', 'group:coronary-arteries', 'group:cardiac-veins'], zoom: 0.86 },
    layers: { pericardium: 'off', 'great-vessels': 'on', epicardium: 'ghost', coronary: 'on', myocardium: 'on', blood: 'off' },
    hide: ['heart.epicardium', ...HEART_OUTLYING],
    entries: [
      { label: 'Left coronary artery', ids: ['heart.coronary.left-main'] },
      { label: 'Anterior interventricular branch', ids: ['heart.coronary.lad'] },
      { label: 'Diagonal branches', ids: ['heart.coronary.diagonal'] },
      { label: 'Circumflex branch', ids: ['heart.coronary.circumflex'] },
      { label: 'Right coronary artery', ids: ['heart.coronary.rca'] },
      { label: 'Right marginal branch', ids: ['heart.coronary.right-marginal'] },
      { label: 'Great cardiac vein', ids: ['heart.vein.great-cardiac'] },
      { label: 'Small cardiac vein', ids: ['heart.vein.small-cardiac'] }
    ],
    next: [
      { label: 'Turn to the posterior surface', view: 'coronary-posterior' },
      { label: 'Blood flow', mode: 'flow' }
    ]
  },
  {
    id: 'coronary-posterior',
    organ: 'heart',
    menu: 'Posterior surface',
    label: 'Heart',
    title: 'Coronary vessels from behind',
    hidden: true,
    text: 'Turned over, the diaphragmatic surface shows the posterior interventricular branch running down the posterior groove towards the apex. Here it comes from the right coronary artery, so this heart is right dominant, like about 70% of hearts. The coronary sinus lies in the groove behind the atria and collects the great, middle and small cardiac veins before opening into the right atrium.',
    camera: { direction: [-0.25, -0.55, -1], zoom: 0.92 },
    layers: { pericardium: 'off', 'great-vessels': 'on', epicardium: 'ghost', coronary: 'on', myocardium: 'on', blood: 'off' },
    hide: ['heart.epicardium', ...HEART_OUTLYING],
    entries: [
      { label: 'Posterior interventricular branch', ids: ['heart.coronary.posterior-interventricular'] },
      { label: 'Right posterolateral branch', ids: ['heart.coronary.posterolateral'] },
      { label: 'Circumflex branch', ids: ['heart.coronary.circumflex'] },
      { label: 'Coronary sinus', ids: ['heart.coronary-sinus'] },
      { label: 'Middle cardiac vein', ids: ['heart.vein.middle-cardiac'] },
      { label: 'Great cardiac vein', ids: ['heart.vein.great-cardiac'] }
    ],
    next: [{ label: 'Back to the front', view: 'coronary' }]
  },
  {
    id: 'electrical',
    organ: 'heart',
    menu: 'Electrical system',
    label: 'Heart',
    title: 'Electrical system',
    text: 'Each beat starts in the sinuatrial node, high in the wall of the right atrium. The impulse spreads over both atria, is held back for about a tenth of a second in the atrioventricular node, then runs down the bundle of His and its right and left bundle branches. The Purkinje network carries it under the endocardium, so the ventricles contract from the apex upwards.',
    camera: { face: true, up: 'septum', tilt: [0, 10] },
    // the atrial roofs trimmed a little higher, so the sinuatrial node sits in the right atrial wall
    cut: { ...CHAMBER_CUT, trim: { ...CHAMBER_CUT.trim, offset: 0.52 } },
    layers: { ...CHAMBER_LAYERS, conduction: 'on' },
    hide: CHAMBER_HIDE,
    highlight: ['group:conduction'],
    glowConduction: true,
    unclipped: ['heart.conduction.sa-node', 'heart.conduction.av-node', 'heart.conduction.av-bundle', 'heart.conduction.right-bundle', 'heart.conduction.left-bundle'],
    ontoCut: ['heart.conduction.sa-node'],
    entries: [
      { label: 'Sinuatrial node', ids: ['heart.conduction.sa-node'] },
      { label: 'Atrioventricular node', ids: ['heart.conduction.av-node'] },
      { label: 'Bundle of His', ids: ['heart.conduction.av-bundle'] },
      { label: 'Left bundle branch', ids: ['heart.conduction.left-bundle'] },
      { label: 'Right bundle branch', ids: ['heart.conduction.right-bundle'] },
      { label: 'Purkinje fibres', ids: ['heart.conduction.purkinje'] },
      { label: 'Moderator band', ids: ['heart.septomarginal-trabecula'] }
    ],
    next: [
      { label: 'Electrical activation', mode: 'electrical' },
      { label: 'Heart chambers', view: 'chambers' }
    ]
  },
  {
    id: 'wall',
    organ: 'heart',
    menu: 'Ventricular wall',
    label: 'Heart',
    title: 'Ventricular wall',
    text: 'A slab about 1 cm thick, cut across both ventricles at the level of the papillary muscles and seen from above. The left ventricle is a thick ring of muscle, 10–12 mm, with its two papillary muscles and the ridged trabeculae carneae inside; the right ventricle is a thin crescent wrapped around the septum. On the cut faces the muscle fibres can be seen turning through the wall, and the coronary vessels show in section in the fat of the grooves.',
    camera: { face: true, up: 'anterior', tilt: [0, WALL_TILT], zoom: 0.85 },
    // the plane through the papillary muscles, flipped so the slab is seen from the base, moved up
    // half the slab so it is centred on that level
    cut: { plane: 'sax-papillary', flip: true, offset: 0.05, slab: 0.1 },
    layers: { pericardium: 'off', 'great-vessels': 'off', epicardium: 'on', coronary: 'on', myocardium: 'on', endocardium: 'off', valves: 'on', conduction: 'off', blood: 'off' },
    // the coronary vessels only as their cross-sections in the fat of the interventricular grooves
    // (the free-wall branches run on the muscle, outside the thin fat, and would float as specks)
    hide: [
      ...HEART_OUTLYING,
      ...['heart.ivc', 'heart.coronary-sinus', 'heart.la.wall', 'heart.ra.wall', 'heart.fibrous-skeleton', ...MITRAL, ...TRICUSPID, ...CHORDAE, ...AORTIC, 'heart.pulmonary-valve'],
      ...['heart.coronary.diagonal', 'heart.coronary.right-marginal', 'heart.coronary.posterolateral', 'heart.coronary.conus', 'heart.coronary.circumflex', 'heart.coronary.rca'],
      ...['heart.vein.right-marginal', 'heart.vein.small-cardiac']
    ],
    sectionOnly: ['layer:coronary'],
    entries: [
      { label: 'Left ventricle', ids: ['heart.lv.myocardium'] },
      { label: 'Right ventricle', ids: ['heart.rv.myocardium'] },
      { label: 'Interventricular septum', ids: ['heart.septum.muscular'] },
      {
        label: 'Papillary muscles',
        ids: ['heart.lv.papillary.anterior', 'heart.lv.papillary.posterior'],
        text: 'The anterolateral and posteromedial papillary muscles rise from the left ventricular wall and anchor the chordae of both mitral leaflets. The anterolateral muscle usually has a double blood supply, from the anterior interventricular and circumflex branches, while the posteromedial muscle often depends on one artery. That is why the posteromedial muscle is the one that ruptures after an inferior infarct.'
      },
      { label: 'Epicardium', ids: ['heart.epicardium'] },
      { label: 'Subepicardial fat', ids: ['heart.epicardial-fat'] },
      { label: 'Anterior interventricular artery', ids: ['heart.coronary.lad'] },
      { label: 'Posterior interventricular artery', ids: ['heart.coronary.posterior-interventricular'] }
    ],
    next: [
      { label: 'Heart chambers', view: 'chambers' },
      { label: 'Imaging planes', view: 'imaging' }
    ]
  },
  {
    id: 'imaging',
    organ: 'heart',
    menu: 'Imaging planes',
    label: 'Heart',
    title: 'Imaging planes',
    text: 'Echocardiography and cardiac MRI look at the heart in a few standard planes. The parasternal long axis runs from the apex to the aortic root, the short-axis planes cut across the ventricles like slices of bread, and the apical views show four or two chambers, here with the apex down as in a specimen. Pick a plane, then drag its handle to sweep through the heart.',
    camera: { face: true },
    planes: ['plax', 'four-chamber', 'two-chamber', 'sax-mitral', 'sax-papillary', 'sax-apical'],
    layers: { ...FOUR_CHAMBER_LAYERS },
    hide: ['heart.epicardium'],
    entries: [
      { label: 'Left ventricle', ids: ['heart.lv.myocardium'] },
      { label: 'Right ventricle', ids: ['heart.rv.myocardium'] },
      { label: 'Interventricular septum', ids: ['heart.septum.muscular'] },
      { label: 'Left atrium', ids: ['heart.la.wall'] },
      { label: 'Mitral valve', ids: MITRAL, text: MITRAL_TEXT },
      { label: 'Aortic valve', ids: AORTIC, text: AORTIC_TEXT }
    ],
    next: [
      { label: 'Heart chambers', view: 'chambers' },
      { label: 'Cardiac cycle', mode: 'cycle' }
    ]
  }
];

/* -------------------------------------------------------------------------- */
/* Brain                                                                       */
/* -------------------------------------------------------------------------- */

const BRAIN_HIDDEN_EYES: Sel[] = ['l', 'r'].flatMap((s) => ['eyeball', 'cornea', 'iris', 'retina'].map((p) => `brain.${s}.${p}`));
const BRAIN_BASE: Record<string, LayerMode> = { dura: 'off', arachnoid: 'off', pia: 'off' };

/** card texts shared by the overview and the Lobes view */
const LOBE_TEXT = {
  frontal:
    'The largest lobe, in front of the central sulcus and above the lateral sulcus. It holds the primary motor cortex in the precentral gyrus, the premotor areas, Broca’s area in the inferior frontal gyrus (usually on the left), and the prefrontal cortex that plans and controls behaviour.',
  parietal:
    'Behind the central sulcus, the parietal lobe receives touch, pain, temperature and position sense in the postcentral gyrus. Its association areas join these with vision to place the body and objects in space. Damage to the right parietal lobe can make a person neglect the left side of the world.',
  temporal:
    'Below the lateral sulcus, the temporal lobe holds the primary auditory cortex on the transverse temporal gyri and, on the left, Wernicke’s area for understanding speech. Its medial part, with the hippocampus and amygdala, is essential for laying down new memories.',
  occipital:
    'At the back of the hemisphere, the occipital lobe is given over to vision. The primary visual cortex lines the calcarine sulcus on the medial surface, and the cortex around it analyses form, colour and motion.',
};
const CEREBELLUM_TEXT =
  'The cerebellum sits under the occipital lobes, behind the brainstem, its surface folded into thin parallel folia. It compares the movement intended with the movement made and corrects its timing and force, keeping balance and coordination. Damage makes movements clumsy and unsteady on the same side of the body.';
const BRAINSTEM_TEXT =
  'The midbrain, pons and medulla join the cerebrum to the spinal cord. Every tract between brain and body passes through them, and they hold the nuclei of most cranial nerves and the centres that keep breathing and the heartbeat going.';

export const brainViews: AtlasView[] = [
  {
    id: 'brain',
    organ: 'brain',
    menu: 'Brain',
    label: 'Nervous',
    title: 'Brain',
    text: 'The brain weighs about 1.4 kg and fills the cranial cavity. Its two cerebral hemispheres are covered by a folded sheet of grey matter, the cortex, over a core of white matter, deep nuclei and fluid-filled ventricles. The cerebellum and brainstem sit beneath them at the back, and the cerebral arteries branch over the surface.',
    camera: { direction: [1, 0.15, 0.25], fill: 0.88 },
    layers: { ...BRAIN_BASE },
    hide: BRAIN_HIDDEN_EYES,
    entries: [
      { label: 'Frontal lobe', ids: ['group:frontal@l'], text: LOBE_TEXT.frontal },
      { label: 'Parietal lobe', ids: ['group:parietal@l'], text: LOBE_TEXT.parietal },
      { label: 'Temporal lobe', ids: ['group:temporal@l'], text: LOBE_TEXT.temporal },
      { label: 'Occipital lobe', ids: ['group:occipital@l'], text: LOBE_TEXT.occipital },
      { label: 'Cerebellum', ids: ['group:cerebellum'], text: CEREBELLUM_TEXT },
      { label: 'Brainstem', ids: ['group:brainstem'], text: BRAINSTEM_TEXT }
    ],
    next: [
      { label: 'Lobes of the brain', view: 'lobes' },
      { label: 'Deep brain', view: 'deep' }
    ]
  },
  {
    id: 'lobes',
    organ: 'brain',
    menu: 'Lobes',
    label: 'Brain',
    title: 'Lobes of the brain',
    text: 'Deep sulci divide each hemisphere into lobes: frontal, parietal, temporal and occipital on the outside, and the insula folded away inside the lateral sulcus. Here the temporal lobe is ghosted so the insula shows beneath it. The lobes are regions of anatomy; function maps onto them only roughly.',
    camera: { direction: [1, 0.12, 0.2] },
    // under the ghosted temporal lobe only the insula and the arteries over it: the white matter,
    // ventricles and nuclei behind it would wash its colour out
    layers: { ...BRAIN_BASE, deep: 'off', ventricles: 'off' },
    hide: [...BRAIN_HIDDEN_EYES, 'brain.l.cerebral-white-matter', 'brain.l.optic-radiation'],
    ghost: ['group:temporal@l'],
    cortex: 'lobe',
    entries: [
      {
        label: 'Frontal lobe',
        ids: ['group:frontal@l'],
        text: LOBE_TEXT.frontal
      },
      {
        label: 'Parietal lobe',
        ids: ['group:parietal@l'],
        text: LOBE_TEXT.parietal
      },
      {
        label: 'Temporal lobe',
        ids: ['group:temporal@l'],
        text: LOBE_TEXT.temporal
      },
      {
        label: 'Occipital lobe',
        ids: ['group:occipital@l'],
        text: LOBE_TEXT.occipital
      },
      {
        label: 'Insula',
        ids: ['group:insula@l'],
        text: 'A lobe of cortex folded deep inside the lateral sulcus and hidden by the frontal, parietal and temporal opercula. It handles taste, the sense of the body’s internal state, and parts of emotion and speech. The middle cerebral artery runs over its surface.'
      },
      { label: 'Cerebellum', ids: ['group:cerebellum'], text: CEREBELLUM_TEXT }
    ],
    next: [
      { label: 'Deep brain', view: 'deep' },
      { label: 'Arteries', view: 'arteries' }
    ]
  },
  {
    id: 'deep',
    organ: 'brain',
    menu: 'Deep brain',
    label: 'Brain',
    title: 'Deep brain structures',
    text: 'With the cortex lifted away, leaving only a haze of the brain’s outline, the grey matter buried inside each hemisphere comes into view. The basal nuclei (caudate, putamen and globus pallidus) help start and shape movement, the thalamus relays almost every sensory pathway to the cortex, and the hippocampus and amygdala in the medial temporal lobe serve memory and emotion. The corpus callosum arches over them, joining the two hemispheres.',
    // fitted to the whole haze (the brain it wraps), so its outline stays clear of the panels and the top bar
    camera: { direction: [1, 0.32, 0.4], frame: ['layer:cortex', 'group:cerebellum', 'group:brainstem'], fill: 0.8 },
    ghostStrength: 0.55,
    // a smooth haze of the brain's outline (the arachnoid) instead of every gyrus of the cortex
    layers: { ...BRAIN_BASE, arachnoid: 'ghost', cortex: 'off', 'white-matter': 'off', deep: 'on', ventricles: 'off', arteries: 'off', nerves: 'off' },
    hide: [...BRAIN_HIDDEN_EYES, 'brain.subarachnoid-space', 'group:cerebellum', 'group:hypothalamus', 'brain.l.cerebellar-nuclei', 'brain.r.cerebellar-nuclei', 'brain.l.basal-forebrain', 'brain.r.basal-forebrain'],
    show: ['brain.corpus-callosum', 'brain.anterior-commissure', 'brain.l.fornix', 'brain.r.fornix', 'brain.l.cingulate-gyrus-anterior', 'brain.l.cingulate-gyrus-posterior', 'brain.l.cingulate-isthmus'],
    ghost: ['group:brainstem'],
    tints: {
      'brain.arachnoid-mater': '#b4574a',
      'brain.l.cingulate-gyrus-anterior': '#de8a72',
      'brain.l.cingulate-gyrus-posterior': '#de8a72',
      'brain.l.cingulate-isthmus': '#de8a72',
      'brain.corpus-callosum': '#efe4cf',
      'brain.l.caudate-head': '#d6a377',
      'brain.l.caudate-body': '#d6a377',
      'brain.l.caudate-tail': '#d6a377',
      'brain.r.caudate-head': '#d6a377',
      'brain.r.caudate-body': '#d6a377',
      'brain.r.caudate-tail': '#d6a377',
      'brain.l.putamen': '#b8737a',
      'brain.r.putamen': '#b8737a',
      'brain.l.globus-pallidus-external': '#e4cdb0',
      'brain.r.globus-pallidus-external': '#e4cdb0',
      'brain.l.globus-pallidus-internal': '#ead8bf',
      'brain.r.globus-pallidus-internal': '#ead8bf',
      'group:thalamus': '#a8737c',
      'group:hippocampus': '#e7ab6c',
      'group:amygdala': '#a9473f'
    },
    entries: [
      {
        label: 'Caudate nucleus',
        ids: ['brain.l.caudate-head', 'brain.l.caudate-body', 'brain.l.caudate-tail', 'brain.r.caudate-head', 'brain.r.caudate-body', 'brain.r.caudate-tail'],
        text: 'A C-shaped nucleus that follows the lateral ventricle: a large head bulging into the frontal horn, a body along the top of the ventricle and a thin tail curving into the temporal lobe. With the putamen it forms the striatum, the input stage of the basal nuclei. It wastes away early in Huntington disease.'
      },
      {
        label: 'Putamen',
        ids: ['brain.l.putamen', 'brain.r.putamen'],
        text: 'The outer part of the lentiform nucleus, lateral to the globus pallidus and separated from the caudate by the internal capsule. It receives input from the motor and sensory cortex and, with the caudate, makes up the striatum. Its dopamine supply from the substantia nigra is what fails in Parkinson disease.'
      },
      {
        label: 'Globus pallidus',
        ids: ['brain.l.globus-pallidus-external', 'brain.l.globus-pallidus-internal', 'brain.r.globus-pallidus-external', 'brain.r.globus-pallidus-internal'],
        text: 'The paler inner part of the lentiform nucleus, named for the myelinated fibres that cross it. Its internal segment is the main output of the basal nuclei, sending inhibitory signals to the thalamus. It is a target for deep brain stimulation in movement disorders.'
      },
      {
        label: 'Thalamus',
        ids: ['group:thalamus'],
        text: 'A paired egg-shaped mass of nuclei on each side of the third ventricle. Almost every sensory pathway, except smell, relays here on its way to the cortex, and it also links the cerebellum and basal nuclei to the motor cortex. A small stroke in the thalamus can cause numbness or pain on the opposite side of the body.'
      },
      {
        label: 'Hippocampus',
        ids: ['group:hippocampus'],
        text: 'A curved ridge of folded cortex in the floor of the temporal horn of the lateral ventricle, named for its seahorse shape. It is needed to form new long-term memories of facts and events. It is one of the first areas affected in Alzheimer disease and is easily damaged by lack of oxygen.'
      },
      {
        label: 'Amygdala',
        ids: ['group:amygdala'],
        text: 'An almond-sized group of nuclei in the front of the medial temporal lobe, just in front of the hippocampus. It attaches emotional meaning, especially fear, to what we perceive and drives the body’s responses through the hypothalamus and brainstem.'
      },
      { label: 'Corpus callosum', ids: ['brain.corpus-callosum'] }
    ],
    next: [
      { label: 'Ventricles and CSF', view: 'ventricles' },
      { label: 'Brain sections', view: 'sections' }
    ]
  },
  {
    id: 'ventricles',
    organ: 'brain',
    menu: 'Ventricles and CSF',
    label: 'Brain',
    title: 'Ventricles and CSF',
    text: 'Four connected cavities inside the brain are filled with cerebrospinal fluid. Each lateral ventricle curves through its hemisphere, the interventricular foramina lead to the slit-like third ventricle, and the cerebral aqueduct runs down to the fourth ventricle in front of the cerebellum. Fluid made by the choroid plexus leaves the fourth ventricle for the subarachnoid space around the brain.',
    // fitted to the haze of the brain's outline, as in Deep brain, so it stays inside the viewport
    camera: { direction: [1, 0.45, 0.6], frame: ['layer:cortex', 'group:cerebellum', 'group:brainstem'], fill: 0.84 },
    ghostStrength: 0.6,
    layers: { ...BRAIN_BASE, arachnoid: 'ghost', cortex: 'off', 'white-matter': 'off', deep: 'ghost', ventricles: 'on', arteries: 'off', nerves: 'off' },
    hide: [...BRAIN_HIDDEN_EYES, 'brain.subarachnoid-space', 'group:cerebellum'],
    tints: { 'brain.arachnoid-mater': '#b4574a' },
    entries: [
      {
        label: 'Lateral ventricles',
        ids: ['brain.l.lateral-ventricle-frontal-horn', 'brain.l.lateral-ventricle-body', 'brain.l.lateral-ventricle-atrium', 'brain.l.lateral-ventricle-occipital-horn', 'brain.l.lateral-ventricle-temporal-horn', 'brain.r.lateral-ventricle-frontal-horn', 'brain.r.lateral-ventricle-body', 'brain.r.lateral-ventricle-atrium', 'brain.r.lateral-ventricle-occipital-horn', 'brain.r.lateral-ventricle-temporal-horn'],
        text: 'The largest ventricles, one in each hemisphere, shaped like a ram’s horn: a frontal horn, a body, an atrium where the horns meet, an occipital horn and a temporal horn. Choroid plexus in the body and temporal horn makes most of the cerebrospinal fluid. They enlarge when the outflow of fluid is blocked (hydrocephalus).'
      },
      { label: 'Third ventricle', ids: ['brain.third-ventricle'] },
      { label: 'Cerebral aqueduct', ids: ['brain.cerebral-aqueduct'] },
      { label: 'Fourth ventricle', ids: ['brain.fourth-ventricle'] },
      { label: 'Choroid plexus', ids: ['brain.l.choroid-plexus', 'brain.r.choroid-plexus'] }
    ],
    next: [
      { label: 'CSF flow', mode: 'csf' },
      { label: 'Deep brain', view: 'deep' }
    ]
  },
  {
    id: 'cerebellum',
    organ: 'brain',
    menu: 'Cerebellum and brainstem',
    label: 'Brain',
    title: 'Cerebellum and brainstem',
    text: 'The cerebellum sits behind the brainstem under the occipital lobes, its surface packed into fine transverse folds, the folia. It compares the movement intended with feedback from the body and corrects its timing and force; damage causes clumsiness on the same side. In front of it the brainstem, midbrain, pons and medulla, carries every tract between brain and spinal cord and the nuclei of most cranial nerves.',
    camera: { direction: [1, -0.12, 0.08], frame: ['group:cerebellum', 'group:brainstem'] },
    layers: { ...BRAIN_BASE, cortex: 'on', 'white-matter': 'off', deep: 'off', ventricles: 'off', arteries: 'off', nerves: 'off' },
    hide: [...BRAIN_HIDDEN_EYES, 'group:frontal', 'group:parietal', 'group:temporal', 'group:occipital', 'group:limbic', 'group:insula', 'group:olfactory-cortex'],
    show: ['group:brainstem', 'group:cerebellum'],
    tints: { 'group:brainstem': '#8f624e', 'group:cerebellum': '#8c4636' },
    entries: [
      { label: 'Cerebellar hemisphere', ids: ['brain.l.cerebellar-hemisphere', 'brain.r.cerebellar-hemisphere'] },
      { label: 'Vermis', ids: ['brain.cerebellar-vermis'] },
      { label: 'Intermediate zone', ids: ['brain.l.paravermis', 'brain.r.paravermis'] },
      {
        label: 'Cerebellar peduncles',
        ids: ['brain.l.superior-cerebellar-peduncle', 'brain.l.middle-cerebellar-peduncle', 'brain.l.inferior-cerebellar-peduncle', 'brain.r.superior-cerebellar-peduncle', 'brain.r.middle-cerebellar-peduncle', 'brain.r.inferior-cerebellar-peduncle'],
        text: 'Three pairs of fibre bundles tie the cerebellum to the brainstem. The middle peduncle, the largest, brings input from the cortex relayed in the pons; the inferior brings signals from the spinal cord and the vestibular system; the superior carries the cerebellum’s output to the thalamus and red nucleus.'
      },
      { label: 'Midbrain', ids: ['group:midbrain'], text: 'The shortest part of the brainstem, between the pons and the diencephalon. It carries the cerebral crura in front, the substantia nigra and red nucleus within, and the superior and inferior colliculi behind, and it holds the nuclei of the oculomotor and trochlear nerves.' },
      { label: 'Pons', ids: ['group:pons'], text: 'The bulging middle of the brainstem, in front of the cerebellum. Its basilar part relays signals from the cortex to the cerebellum through the middle peduncles, and its tegmentum holds the nuclei of the trigeminal, abducens, facial and vestibulocochlear nerves.' },
      { label: 'Medulla oblongata', ids: ['group:medulla'], text: 'The lowest part of the brainstem, continuous with the spinal cord at the foramen magnum. The pyramids carry the corticospinal tracts, which cross here, and its nuclei control breathing, heart rate and swallowing.' }
    ],
    next: [
      { label: 'Arteries', view: 'arteries' },
      { label: 'Ventricles and CSF', view: 'ventricles' }
    ]
  },
  {
    id: 'arteries',
    organ: 'brain',
    menu: 'Arteries',
    label: 'Brain',
    title: 'Arteries of the brain',
    text: 'Seen from below, the two internal carotid arteries and the basilar artery (formed by the two vertebral arteries) are joined by communicating arteries into the circle of Willis around the optic chiasm. The anterior, middle and posterior cerebral arteries leave the circle to supply the cortex. The ring can carry blood from one side or system to another, but in many people part of it is thin or missing.',
    camera: { direction: [0.001, -1, 0.12], up: 'anterior', frame: ['group:arteries'], zoom: 1.15 },
    layers: { ...BRAIN_BASE, cortex: 'on', 'white-matter': 'on', deep: 'on', ventricles: 'on', arteries: 'on', nerves: 'on' },
    hide: BRAIN_HIDDEN_EYES,
    entries: [
      { label: 'Internal carotid artery', ids: ['brain.l.internal-carotid-artery', 'brain.r.internal-carotid-artery'] },
      { label: 'Vertebral artery', ids: ['brain.l.vertebral-artery', 'brain.r.vertebral-artery'] },
      { label: 'Basilar artery', ids: ['brain.basilar-artery'] },
      { label: 'Anterior cerebral artery', ids: ['brain.l.anterior-cerebral-artery', 'brain.r.anterior-cerebral-artery'] },
      { label: 'Anterior communicating artery', ids: ['brain.anterior-communicating-artery'] },
      { label: 'Middle cerebral artery', ids: ['brain.l.middle-cerebral-artery', 'brain.r.middle-cerebral-artery'] },
      { label: 'Posterior communicating artery', ids: ['brain.l.posterior-communicating-artery', 'brain.r.posterior-communicating-artery'] },
      { label: 'Posterior cerebral artery', ids: ['brain.l.posterior-cerebral-artery', 'brain.r.posterior-cerebral-artery'] },
      { label: 'Superior cerebellar artery', ids: ['brain.l.superior-cerebellar-artery', 'brain.r.superior-cerebellar-artery'] }
    ],
    next: [
      { label: 'Lobes of the brain', view: 'lobes' },
      { label: 'Pathways', mode: 'pathways' }
    ]
  },
  {
    id: 'sections',
    organ: 'brain',
    menu: 'Sections',
    label: 'Brain',
    title: 'Brain sections',
    text: 'A cut surface shows the grey matter of the cortex as a ribbon following every fold, the white matter beneath it, and islands of grey nuclei in the depths. Coronal sections run from ear to ear, axial sections parallel to the floor, and sagittal sections from front to back, the planes of CT and MRI. Pick a plane, then drag its handle to move it through the brain.',
    camera: { face: true },
    planes: ['coronal', 'axial', 'sagittal'],
    layers: { ...BRAIN_BASE, cortex: 'on', 'white-matter': 'on', deep: 'on', ventricles: 'on', arteries: 'off', nerves: 'off' },
    hide: BRAIN_HIDDEN_EYES,
    entries: [
      { label: 'Cerebral white matter', ids: ['brain.l.cerebral-white-matter', 'brain.r.cerebral-white-matter'] },
      { label: 'Corpus callosum', ids: ['brain.corpus-callosum'] },
      { label: 'Caudate nucleus', ids: ['brain.l.caudate-head', 'brain.l.caudate-body', 'brain.r.caudate-head', 'brain.r.caudate-body'], text: 'A C-shaped nucleus that follows the lateral ventricle, its head bulging into the frontal horn. On a coronal section it forms the lateral wall of the frontal horn, separated from the putamen by the anterior limb of the internal capsule. With the putamen it makes up the striatum.' },
      { label: 'Putamen', ids: ['brain.l.putamen', 'brain.r.putamen'], text: 'The outer part of the lentiform nucleus, a grey island lateral to the internal capsule on axial and coronal sections. With the caudate it receives input from the cortex and forms the striatum. Bleeding from its small perforating arteries is a classic hypertensive stroke.' },
      { label: 'Thalamus', ids: ['group:thalamus'], text: 'Paired masses of grey matter on each side of the third ventricle, seen medial to the posterior limb of the internal capsule on an axial section. Nearly every sensory pathway relays here on its way to the cortex.' },
      { label: 'Lateral ventricles', ids: ['brain.l.lateral-ventricle-body', 'brain.r.lateral-ventricle-body', 'brain.l.lateral-ventricle-frontal-horn', 'brain.r.lateral-ventricle-frontal-horn'], text: 'The paired cavities that hold cerebrospinal fluid inside each hemisphere. On sections they are the dark spaces beside the midline, under the corpus callosum and next to the caudate nucleus; they enlarge in hydrocephalus and as the brain shrinks with age.' }
    ],
    next: [
      { label: 'Deep brain', view: 'deep' },
      { label: 'Pathways', mode: 'pathways' }
    ]
  }
];

export const atlasViews: Record<OrganId, AtlasView[]> = { heart: heartViews, brain: brainViews };

/** The organ overview (the first view): back and the breadcrumb return to it. */
export const overviewOf = (organ: OrganId) => atlasViews[organ][0];

export function viewById(organ: OrganId, id: string | null | undefined): AtlasView | undefined {
  return id ? atlasViews[organ].find((v) => v.id === id) : undefined;
}
