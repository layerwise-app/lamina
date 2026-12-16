/** Great-vessel segments away from the heart: a section through them leaves only loose fragments. */
const HEART_OUTLYING = [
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

const HEART_SAX_OUTLYING = [...HEART_OUTLYING, 'heart.ivc', 'heart.coronary-sinus'];
/** the eyes sit in the orbits below and in front of the brain; in a brain slice they would float beside it */
export const BRAIN_EYES = ['l', 'r'].flatMap((s) => ['eyeball', 'cornea', 'iris', 'retina'].map((p) => `brain.${s}.${p}`));
/** the visual system: selecting one of these in Explore brings the eyes back */
export const BRAIN_VISUAL = /^brain\.(?:[lr]\.)?(?:eyeball|cornea|iris|retina|optic-nerve|optic-chiasm|optic-tract|optic-radiation|lateral-geniculate-body)$/;
/**
 * below the base the slab would still catch the outflow tract and the edges of the atria as islands,
 * and the tips of the open atrioventricular leaflets and their chordae as pale strands across the cavities
 */
const HEART_SAX_LOW = [
  ...HEART_SAX_OUTLYING,
  'heart.pulmonary-trunk',
  'heart.pulmonary-valve',
  'heart.aorta.ascending',
  'heart.la.wall',
  'heart.ra.wall',
  'heart.fibrous-skeleton',
  'heart.mitral.anterior-cusp',
  'heart.mitral.posterior-cusp',
  'heart.tricuspid.anterior-cusp',
  'heart.tricuspid.posterior-cusp',
  'heart.tricuspid.septal-cusp',
  'heart.chordae.mitral',
  'heart.chordae.tricuspid'
];

/**
 * Lamina configuration: the one place to change the app's name, colours,
 * fonts, layer order, default views, simulation defaults and presets, and
 * asset locations. Structure text lives in `src/data/`; see README.md.
 */

export type LayerState = 'on' | 'off' | 'ghost';

export interface LayerConfig {
  id: string;
  label: string;
  /** Swatch shown in the layer stack. */
  color: string;
  /** Included in the peel stack (outermost first). Accessory layers toggle separately. */
  peel: boolean;
  initial: LayerState;
}

export interface CameraView {
  id: string;
  label: string;
  /** Camera direction from the target, in model space (+x patient left, +y superior, +z anterior). */
  direction: [number, number, number];
  /** Distance as a multiple of the organ's bounding radius. */
  distance: number;
  /** Optional structure IDs to frame instead of the whole organ. */
  frame?: string[];
  /** Layer states applied with the view. */
  layers?: Record<string, LayerState>;
  /** Structures hidden with the view (e.g. the base for "valves from above"). */
  hide?: string[];
  /** Short explanation shown with the view. */
  note?: string;
  /** Fixed cut (a `meta.planes` key) the view looks at square-on, without a handle. */
  clip?: string;
  /** With `clip`: anatomical direction at the top of the screen. */
  up?: 'superior' | 'anterior' | 'posterior' | 'base';
  /** Labels pinned to anatomy (`valve:<key>` or `landmark:<key>`). */
  labels?: { text: string; at: string }[];
  /** Layers left whole by the view's cut. */
  unclipped?: string[];
  /** show every valve closed (the isovolumetric moment), as in the textbook view of the cardiac base */
  valves?: 'closed';
}

/** Layer states and section plane a physiology mode starts with; Explore keeps the student's own. */
export interface ModePreset {
  layers: Record<string, LayerState>;
  /** section plane ID, or null for none */
  plane: string | null;
}

export interface SectionPlane {
  id: string;
  label: string;
  /** Key in the organ's model manifest `meta.planes`. */
  key: string;
  /** Textbook orientation: the anatomical direction shown at the top of the screen. */
  up?: 'superior' | 'anterior' | 'posterior' | 'base';
  /** Look at the other face (cut away the other half). */
  flip?: boolean;
  /** Keep only a slab this deep behind the cut (fraction of the organ radius): a slice like a specimen. */
  slab?: number;
  /** Structures hidden while the plane is on, so no cut-off fragments float beside the organ. */
  hide?: string[];
}

/* -------------------------------------------------------------------------- */
/* Simulation                                                                  */
/* -------------------------------------------------------------------------- */

export interface CirculationControls {
  /** beats per minute */
  heartRate: number;
  /** 1 = normal stressed blood volume (venous return); 0.6–1.5 */
  preload: number;
  /** 1 = normal systemic vascular resistance; 0.5–2.5 */
  afterload: number;
  /** 1 = normal end-systolic elastance of both ventricles; 0.3–1.8 */
  contractility: number;
  /** 0 = normal aortic valve; 1 = critical stenosis */
  aorticStenosis: number;
  /** 0 = competent mitral valve; 1 = severe regurgitation */
  mitralRegurgitation: number;
}

export interface CirculationPreset {
  id: string;
  label: string;
  controls: CirculationControls;
  /** One line per labelled finding, shown beside the Wiggers diagram. */
  findings: string[];
}

export type RhythmId = 'nsr' | 'av-block-1' | 'lbbb' | 'af';

export interface RhythmPreset {
  id: RhythmId;
  label: string;
  findings: string[];
}

export type MyelinState = 'normal' | 'thinned' | 'off';

export interface NeuronControls {
  /** stimulus current, in multiples of the threshold for a 1 ms pulse */
  stimulus: number;
  myelin: MyelinState;
  /** °C */
  temperature: number;
  /** fraction of voltage-gated Na channels blocked (0–1) */
  naBlock: number;
}

export const config = {
  name: 'Lamina',
  tagline: 'An interactive atlas and physiology lab of the human heart and brain',
  description:
    'Lamina is a free 3D atlas and physiology lab of the human heart and brain for medical students: peel tissue layers, cut standard sections, run the cardiac cycle, and follow signals along real pathways.',

  /** Tissue colours (sRGB). The renderer converts them to linear space. */
  tissue: {
    myocardium: '#74201f',
    'atrial-wall': '#80302a',
    fat: '#e3c47c',
    artery: '#c8262c',
    vein: '#5a4e9e',
    'pulmonary-artery': '#5a4e9e',
    'pulmonary-vein': '#c8262c',
    conduction: '#f1e6a4',
    nerve: '#efe3a8',
    valve: '#dcc3ad',
    chordae: '#efe6d8',
    papillary: '#74201f',
    fibrous: '#ece4d2',
    'pericardium-fibrous': '#d9d1c4',
    serous: '#d6dce6',
    epicardium: '#e3cdc6',
    endocardium: '#d9a7a3',
    'blood-arterial': '#a3121b',
    'blood-venous': '#4c2a74',
    cortex: '#b39c96',
    'cerebellar-cortex': '#b59791',
    'white-matter': '#efe7d6',
    nucleus: '#a98a8c',
    brainstem: '#d3c2b2',
    csf: '#7fd6e6',
    choroid: '#b8636c',
    dura: '#d8cfc2',
    arachnoid: '#e6ebf0',
    pia: '#d7a3a3',
    sinus: '#5a4e9e',
    retina: '#4a221c',
    sclera: '#e2dbd0',
    cornea: '#dfe9f0',
    iris: '#7a5a3c'
  } as Record<string, string>,

  /** Cortex colouring palettes (Explore → cortex colouring). */
  maps: {
    lobe: { frontal: '#c7956f', parietal: '#8fae7e', temporal: '#7fa3c4', occipital: '#b58bb8', limbic: '#d1b25c', insular: '#cc7d7d', cerebellum: '#9b9488' },
    function: {
      'primary-motor': '#d9694f',
      'primary-somatosensory': '#4f9ad9',
      broca: '#e0b13f',
      wernicke: '#8a63c9',
      'primary-visual': '#3fae8f',
      'primary-auditory': '#d45fa0'
    },
    territory: { aca: '#5c8fd6', mca: '#d98b4a', pca: '#5bb08a', cerebellar: '#a08fc0' },
    /** gyri without an assignment on the current map */
    unassigned: '#b9b2ad'
  } as { lobe: Record<string, string>; function: Record<string, string>; territory: Record<string, string>; unassigned: string },

  /** Interface themes. The viewport background is a deep blue-grey in both. */
  theme: {
    dark: { viewport: '#1d2430', viewportEdge: '#141a23', ink: '#e8ecf1', muted: '#9aa6b4', panel: 'rgba(24, 30, 40, 0.86)', line: 'rgba(232, 236, 241, 0.12)', accent: '#e9c46a' },
    light: { viewport: '#dfe4ea', viewportEdge: '#cbd2db', ink: '#18202b', muted: '#556170', panel: 'rgba(250, 251, 252, 0.92)', line: 'rgba(24, 32, 43, 0.12)', accent: '#9a6a00' }
  },

  /** Self-hosted, open-licence fonts (see README). */
  fonts: {
    sans: "'Instrument Sans Variable', 'Instrument Sans', system-ui, sans-serif",
    serif: "'Source Serif 4 Variable', 'Source Serif 4', Georgia, serif",
    mono: "'IBM Plex Mono', ui-monospace, Menlo, monospace"
  },

  layers: {
    heart: [
      { id: 'pericardium', label: 'Pericardium', color: '#d9d1c4', peel: true, initial: 'off' },
      { id: 'great-vessels', label: 'Great vessels', color: '#c8262c', peel: true, initial: 'on' },
      { id: 'epicardium', label: 'Epicardium and fat', color: '#e2b65a', peel: true, initial: 'on' },
      { id: 'coronary', label: 'Coronary vessels', color: '#c8262c', peel: true, initial: 'on' },
      { id: 'myocardium', label: 'Myocardium', color: '#74201f', peel: true, initial: 'on' },
      { id: 'endocardium', label: 'Endocardium', color: '#d9a7a3', peel: true, initial: 'on' },
      { id: 'valves', label: 'Valves and chordae', color: '#e8d6c8', peel: true, initial: 'on' },
      { id: 'conduction', label: 'Conduction system', color: '#f1e6a4', peel: true, initial: 'on' },
      { id: 'blood', label: 'Blood pool', color: '#a3121b', peel: true, initial: 'off' }
    ] as LayerConfig[],
    brain: [
      { id: 'dura', label: 'Dura and venous sinuses', color: '#d8cfc2', peel: true, initial: 'off' },
      { id: 'arachnoid', label: 'Arachnoid and CSF', color: '#7fd6e6', peel: true, initial: 'off' },
      { id: 'pia', label: 'Pia mater', color: '#d7a3a3', peel: true, initial: 'off' },
      { id: 'cortex', label: 'Cortex', color: '#c9a7a3', peel: true, initial: 'on' },
      { id: 'white-matter', label: 'White matter', color: '#efe7d6', peel: true, initial: 'on' },
      { id: 'deep', label: 'Deep nuclei and brainstem', color: '#a98a8c', peel: true, initial: 'on' },
      { id: 'ventricles', label: 'Ventricles', color: '#7fd6e6', peel: true, initial: 'on' },
      { id: 'arteries', label: 'Arteries', color: '#c8262c', peel: false, initial: 'on' },
      { id: 'nerves', label: 'Cranial nerves', color: '#efe3a8', peel: false, initial: 'on' }
    ] as LayerConfig[]
  },

  planes: {
    heart: [
      // long-axis cuts with the apex down; short-axis cuts seen from the apex with the anterior wall up
      { id: 'four-chamber', label: 'Four-chamber', key: 'four-chamber', up: 'base', hide: HEART_OUTLYING },
      { id: 'two-chamber', label: 'Two-chamber', key: 'two-chamber', up: 'base', hide: HEART_OUTLYING },
      { id: 'plax', label: 'Parasternal long axis', key: 'plax', up: 'anterior', flip: true, hide: HEART_OUTLYING },
      { id: 'sax-mitral', label: 'Short axis · mitral', key: 'sax-mitral', up: 'anterior', slab: 0.16, hide: HEART_SAX_OUTLYING },
      { id: 'sax-papillary', label: 'Short axis · papillary', key: 'sax-papillary', up: 'anterior', slab: 0.16, hide: HEART_SAX_LOW },
      { id: 'sax-apical', label: 'Short axis · apical', key: 'sax-apical', up: 'anterior', slab: 0.16, hide: HEART_SAX_LOW }
    ] as SectionPlane[],
    brain: [
      { id: 'axial', label: 'Axial', key: 'axial', up: 'anterior', hide: BRAIN_EYES },
      { id: 'coronal', label: 'Coronal', key: 'coronal', up: 'superior', hide: BRAIN_EYES },
      { id: 'sagittal', label: 'Sagittal', key: 'sagittal', up: 'superior', hide: BRAIN_EYES }
    ] as SectionPlane[]
  },

  views: {
    heart: [
      { id: 'anterior', label: 'Anterior', direction: [0.25, 0.1, 1], distance: 2.1 },
      { id: 'coronary', label: 'Coronary circulation', direction: [0.1, 0.35, 1], distance: 2.1, layers: { pericardium: 'off', epicardium: 'ghost', coronary: 'on', myocardium: 'on' }, note: 'Dominance is set by the artery that gives the posterior descending branch. About 70% of people are right dominant; this model is right dominant.' },
      {
        id: 'valves-above',
        label: 'Valves from above',
        direction: [0.05, 1, 0.12],
        distance: 1.8,
        clip: 'base',
        up: 'anterior',
        valves: 'closed',
        layers: { pericardium: 'off', 'great-vessels': 'on', epicardium: 'off', coronary: 'on', myocardium: 'on', endocardium: 'off', valves: 'on', conduction: 'off', blood: 'off' },
        hide: ['heart.ra.wall', 'heart.la.wall', 'heart.svc', 'heart.ivc', 'heart.coronary-sinus', 'heart.pulmonary-vein.left-inferior', 'heart.pulmonary-vein.left-superior', 'heart.pulmonary-vein.right-inferior', 'heart.pulmonary-vein.right-superior', 'heart.aorta.arch', 'heart.aorta.descending', 'heart.pulmonary-artery.left', 'heart.pulmonary-artery.right',
          // under the closed leaflets the chordae only show where a strand grazes through a cusp
          'heart.chordae.mitral', 'heart.chordae.tricuspid'],
        labels: [
          { text: 'Pulmonary valve', at: 'valve:pulmonary' },
          { text: 'Aortic valve', at: 'valve:aortic' },
          { text: 'Mitral valve', at: 'valve:mitral' },
          { text: 'Tricuspid valve', at: 'valve:tricuspid' }
        ],
        note: 'The base of the heart from above with the atria and great vessels cut away: pulmonary valve in front, aortic valve in the middle, mitral valve to the left and behind, tricuspid valve to the right. The fibrous skeleton holds all four, and the coronary arteries leave the aortic sinuses.'
      },
      { id: 'conduction', label: 'Conduction system', direction: [-0.6, 0.15, 1], distance: 2.1, layers: { pericardium: 'off', 'great-vessels': 'ghost', epicardium: 'off', coronary: 'off', myocardium: 'ghost', endocardium: 'off', valves: 'ghost', conduction: 'on' } }
    ] as CameraView[],
    brain: [
      { id: 'lateral', label: 'Left lateral', direction: [1, 0.15, 0.25], distance: 2.05 },
      { id: 'superior', label: 'Superior', direction: [0.001, 1, 0.05], distance: 2.05 },
      { id: 'inferior', label: 'Inferior (base)', direction: [0.001, -1, 0.15], distance: 2.05 },
      { id: 'medial', label: 'Medial (right hemisphere)', direction: [1, 0.1, 0.05], distance: 2.05 }
    ] as CameraView[]
  },

  /** What each physiology mode shows when it starts (leaving it restores the Explore layers). */
  modePresets: {
    heart: {
      cycle: { layers: { pericardium: 'off', blood: 'off' }, plane: 'four-chamber' },
      flow: {
        layers: { pericardium: 'off', 'great-vessels': 'ghost', epicardium: 'ghost', coronary: 'on', myocardium: 'ghost', endocardium: 'off', valves: 'on', conduction: 'off', blood: 'off' },
        plane: null
      },
      electrical: {
        layers: { pericardium: 'off', 'great-vessels': 'ghost', epicardium: 'off', coronary: 'off', myocardium: 'on', endocardium: 'off', valves: 'ghost', conduction: 'on', blood: 'off' },
        plane: null
      }
    } as Record<string, ModePreset>,
    brain: {
      csf: { layers: { dura: 'off', arachnoid: 'ghost', pia: 'off', cortex: 'ghost', 'white-matter': 'ghost', deep: 'ghost', ventricles: 'on', arteries: 'off', nerves: 'off' }, plane: null },
      pathways: { layers: { dura: 'off', arachnoid: 'off', pia: 'off', cortex: 'ghost', 'white-matter': 'off', deep: 'ghost', ventricles: 'off', arteries: 'off', nerves: 'on' }, plane: null }
    } as Record<string, ModePreset>
  },

  /* ---------------------------------------------------------------------- */
  /* simulation.heart: user-facing controls and presets. The model's internal
     constants live in src/sim/circulation.ts.                               */
  /* ---------------------------------------------------------------------- */
  simulation: {
    heart: {
      defaults: { heartRate: 72, preload: 1, afterload: 1, contractility: 1, aorticStenosis: 0, mitralRegurgitation: 0 } as CirculationControls,
      ranges: {
        heartRate: [40, 180],
        preload: [0.6, 1.5],
        afterload: [0.5, 2.5],
        contractility: [0.3, 1.8]
      } as Record<'heartRate' | 'preload' | 'afterload' | 'contractility', [number, number]>,
      presets: [
        {
          id: 'healthy',
          label: 'Healthy adult at rest',
          controls: { heartRate: 72, preload: 1, afterload: 1, contractility: 1, aorticStenosis: 0, mitralRegurgitation: 0 },
          findings: [
            'LV end-diastolic volume 118 mL, end-systolic 48 mL: stroke volume 70 mL, ejection fraction 59% (normal 55–70%).',
            'Cardiac output 5.0 L/min (70 mL × 72 beats/min); aortic pressure 122/80 mmHg, pulmonary artery 23/10 mmHg.',
            'Left atrial pressure stays between 6 and 10 mmHg; LV end-diastolic pressure 10 mmHg; mean right atrial pressure 2–3 mmHg.',
            'Isovolumic contraction lasts 52 ms and isovolumic relaxation 85 ms: all four valves are shut and LV volume does not change.'
          ]
        },
        {
          id: 'aortic-stenosis',
          label: 'Aortic stenosis',
          controls: { heartRate: 72, preload: 1, afterload: 1, contractility: 1, aorticStenosis: 0.8, mitralRegurgitation: 0 },
          findings: [
            'LV systolic pressure 170 mmHg vs aortic 113 mmHg: a 57 mmHg peak-to-peak gradient (63 mmHg peak instantaneous).',
            'Ejection takes longer (304 vs 280 ms) and the aortic pulse pressure narrows (34 vs 42 mmHg): a slow-rising, small pulse.',
            'Crescendo–decrescendo systolic ejection murmur between S1 and S2; A2 is soft and delayed until it merges with P2.'
          ]
        },
        {
          id: 'mitral-regurgitation',
          label: 'Mitral regurgitation',
          controls: { heartRate: 72, preload: 1, afterload: 1, contractility: 1, aorticStenosis: 0, mitralRegurgitation: 0.7 },
          findings: [
            'No isovolumic contraction: as soon as LV pressure exceeds LA pressure, blood leaks back into the atrium and LV volume starts to fall.',
            'Regurgitant fraction 53%: the LV ejects 114 mL per beat but only 53 mL goes forward (cardiac output 3.8 L/min).',
            'Taller LA v wave than normal (18 vs 10 mmHg); mean LA pressure 14 mmHg.',
            'EF reads 84% because the LV also empties into the low-pressure atrium: in MR a "normal" EF can hide a failing ventricle.'
          ]
        },
        {
          id: 'hfref',
          label: 'Heart failure with reduced EF',
          controls: { heartRate: 88, preload: 1.25, afterload: 1.2, contractility: 0.4, aorticStenosis: 0, mitralRegurgitation: 0 },
          findings: [
            'EF 29%: stroke volume 40 mL from an end-diastolic volume of 138 mL (end-systolic volume 98 mL vs 48 mL normally).',
            'LV end-diastolic pressure 18 mmHg and mean LA pressure 14 mmHg (vs 10 and 8): filling pressure backs up into the lungs.',
            'Cardiac output 3.5 L/min even at 88 beats/min; aortic pressure 97/72 mmHg with a narrow pulse pressure.',
            'Rapid early filling into the dilated ventricle stops abruptly: an S3 in early diastole, after S2.'
          ]
        },
        {
          id: 'exercise',
          label: 'Moderate exercise',
          controls: { heartRate: 140, preload: 1.5, afterload: 0.5, contractility: 1.7, aorticStenosis: 0, mitralRegurgitation: 0 },
          findings: [
            'Cardiac output 10.6 L/min: 140 beats/min × 76 mL, about twice the resting output.',
            'Stronger contraction empties the LV further: end-systolic volume 33 mL and EF 70% (vs 48 mL and 59% at rest).',
            'Systolic pressure rises to 155 mmHg although arteriolar dilation halves systemic vascular resistance.',
            'Diastole shortens far more than systole: filling time 160 ms vs 416 ms at rest, ejection 190 ms vs 280 ms.'
          ]
        }
      ] as CirculationPreset[],
      rhythms: [
        {
          id: 'nsr',
          label: 'Normal sinus rhythm',
          findings: [
            'Every QRS follows an upright P wave in lead II; PR interval 160 ms (normal 120–200 ms).',
            'QRS 90 ms: the His–Purkinje system activates the septum and apex first and the base last, within a tenth of a second.',
            'QT 367 ms at 72 beats/min; it shortens as the heart rate rises.'
          ]
        },
        {
          id: 'av-block-1',
          label: 'First-degree AV block',
          findings: [
            'PR interval 280 ms (> 200 ms), yet every P wave is conducted: the delay is in the AV node.',
            'QRS and QT are unchanged; atrial contraction ends well before the ventricles contract.',
            'S1 is softer: the mitral leaflets have drifted towards closure by the time the ventricle contracts.'
          ]
        },
        {
          id: 'lbbb',
          label: 'Left bundle branch block',
          findings: [
            'QRS 140 ms: the right bundle activates the RV and septum first, then the impulse crawls through LV muscle, so the lateral LV wall is last.',
            'Lead II shows a broad QRS with the ST segment and T wave opposite to the main QRS deflection (discordant ST–T); the classic broad, notched R wave is seen in I, aVL, V5 and V6.',
            'LV contraction starts about 50 ms late, so the aortic valve closes after the pulmonary valve: reversed (paradoxical) splitting of S2.'
          ]
        },
        {
          id: 'af',
          label: 'Atrial fibrillation',
          findings: [
            'No P waves: a fine, irregular fibrillatory baseline instead.',
            'Irregularly irregular RR intervals; each beat’s stroke volume depends on how long the ventricle had to fill.',
            'Losing the atrial kick lowers cardiac output (4.7 vs 5.0 L/min at the same rate).'
          ]
        }
      ] as RhythmPreset[],
      /** Speeds offered by the playhead. */
      speeds: [0.25, 1]
    },
    /* -------------------------------------------------------------------- */
    /* simulation.neuron: controls of the myelinated motor neuron model.    */
    /* -------------------------------------------------------------------- */
    neuron: {
      defaults: { stimulus: 1.5, myelin: 'normal', temperature: 37, naBlock: 0 } as NeuronControls,
      ranges: { stimulus: [0, 4], temperature: [20, 42], naBlock: [0, 1] } as Record<'stimulus' | 'temperature' | 'naBlock', [number, number]>
    },
    /** Particle budgets per renderer backend (the only visual difference between them). */
    particles: {
      webgpu: { blood: 6000, csf: 3000, ions: 1600 },
      webgl: { blood: 1800, csf: 900, ions: 500 }
    }
  },

  assets: {
    models: '/models',
    tissueTexture: '/models/textures/tissue-detail.ktx2',
    /** tiling detail normal maps: wrinkle + lobule, grain + soft */
    tissueNormals: ['/models/textures/tissue-normal-a.ktx2', '/models/textures/tissue-normal-b.ktx2'] as const,
    basisTranscoder: '/basis/',
    /** Size budget for public/models, checked by the pipeline and the tests. */
    budget: { fileMB: 20, totalMB: 60 },
    badgeLight: 'https://layerwise.app/powered-by.png',
    badgeDark: 'https://layerwise.app/powered-by-dark.png'
  },

  attribution: {
    bodyParts3D: 'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International',
    hra: 'Human Reference Atlas 3D reference organs (brain, female, v1.4), HuBMAP / Human Reference Atlas, licensed under CC Attribution 4.0 International'
  }
} as const;

export type LaminaConfig = typeof config;
export type OrganKey = 'heart' | 'brain';
