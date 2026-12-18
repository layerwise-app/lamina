import type { Structure, StructureGroup } from '../types';
import { heartDescriptions } from './descriptions.ts';

/**
 * Heart structures. Each `id` matches one mesh in public/models/heart/.
 * Names are Terminologia Anatomica English terms; `latin` is the TA Latin term
 * and is left out where TA has no settled term.
 */

export const heartGroups: StructureGroup[] = [
  { id: 'chambers', label: 'Chambers' },
  { id: 'ra', label: 'Right atrium', parent: 'chambers' },
  { id: 'rv', label: 'Right ventricle', parent: 'chambers' },
  { id: 'la', label: 'Left atrium', parent: 'chambers' },
  { id: 'lv', label: 'Left ventricle', parent: 'chambers' },
  { id: 'septum', label: 'Septum', parent: 'chambers' },
  { id: 'valves', label: 'Valves' },
  { id: 'av-valves', label: 'Atrioventricular valves', parent: 'valves' },
  { id: 'semilunar', label: 'Semilunar valves', parent: 'valves' },
  { id: 'subvalvular', label: 'Subvalvular apparatus', parent: 'valves' },
  { id: 'vessels', label: 'Vessels' },
  { id: 'great-vessels', label: 'Great vessels', parent: 'vessels' },
  { id: 'coronary-arteries', label: 'Coronary arteries', parent: 'vessels' },
  { id: 'cardiac-veins', label: 'Cardiac veins', parent: 'vessels' },
  { id: 'conduction', label: 'Conduction system' },
  { id: 'coverings', label: 'Coverings and fat' }
];

type H = Omit<Structure, 'organ' | 'description'>;

/** Merge a structure's identity with its written content (descriptions.ts). */
const s = (x: H): Structure => {
  const c = heartDescriptions[x.id];
  const synonyms = [...(x.synonyms ?? []), ...(c?.synonyms ?? [])];
  return {
    organ: 'heart',
    ...x,
    description: c?.description ?? '',
    supply: c?.supply,
    innervation: c?.innervation,
    clinical: c?.clinical,
    related: c?.related,
    synonyms: synonyms.length ? synonyms : undefined
  };
};

export const heartStructures: Structure[] = [
  // Coverings ---------------------------------------------------------------
  s({ id: 'heart.pericardium.fibrous', name: 'Fibrous pericardium', latin: 'Pericardium fibrosum', layer: 'pericardium', group: 'coverings', tissue: 'pericardium-fibrous' }),
  s({ id: 'heart.pericardium.serous-parietal', name: 'Parietal layer of serous pericardium', latin: 'Lamina parietalis pericardii serosi', layer: 'pericardium', group: 'coverings', tissue: 'serous' }),
  s({ id: 'heart.epicardium', name: 'Epicardium', latin: 'Epicardium', layer: 'epicardium', group: 'coverings', tissue: 'epicardium', synonyms: ['visceral pericardium', 'visceral layer of serous pericardium'] }),
  s({ id: 'heart.epicardial-fat', name: 'Subepicardial fat', layer: 'epicardium', group: 'coverings', tissue: 'fat', synonyms: ['epicardial fat', 'epicardial adipose tissue'] }),

  // Great vessels -------------------------------------------------------------
  s({ id: 'heart.aorta.ascending', name: 'Ascending aorta', latin: 'Aorta ascendens', layer: 'great-vessels', group: 'great-vessels', tissue: 'great-artery' }),
  s({ id: 'heart.aorta.arch', name: 'Arch of aorta', latin: 'Arcus aortae', layer: 'great-vessels', group: 'great-vessels', tissue: 'great-artery' }),
  s({ id: 'heart.aorta.descending', name: 'Thoracic aorta', latin: 'Aorta thoracica', layer: 'great-vessels', group: 'great-vessels', tissue: 'great-artery', synonyms: ['descending aorta'] }),
  s({ id: 'heart.brachiocephalic-trunk', name: 'Brachiocephalic trunk', latin: 'Truncus brachiocephalicus', layer: 'great-vessels', group: 'great-vessels', tissue: 'great-artery' }),
  s({ id: 'heart.left-common-carotid', name: 'Left common carotid artery', latin: 'Arteria carotis communis sinistra', layer: 'great-vessels', group: 'great-vessels', tissue: 'great-artery' }),
  s({ id: 'heart.left-subclavian', name: 'Left subclavian artery', latin: 'Arteria subclavia sinistra', layer: 'great-vessels', group: 'great-vessels', tissue: 'great-artery' }),
  s({ id: 'heart.pulmonary-trunk', name: 'Pulmonary trunk', latin: 'Truncus pulmonalis', layer: 'great-vessels', group: 'great-vessels', tissue: 'pulmonary-artery' }),
  s({ id: 'heart.pulmonary-artery.right', name: 'Right pulmonary artery', latin: 'Arteria pulmonalis dextra', layer: 'great-vessels', group: 'great-vessels', tissue: 'pulmonary-artery' }),
  s({ id: 'heart.pulmonary-artery.left', name: 'Left pulmonary artery', latin: 'Arteria pulmonalis sinistra', layer: 'great-vessels', group: 'great-vessels', tissue: 'pulmonary-artery' }),
  s({ id: 'heart.pulmonary-vein.right-superior', name: 'Right superior pulmonary vein', latin: 'Vena pulmonalis dextra superior', layer: 'great-vessels', group: 'great-vessels', tissue: 'pulmonary-vein' }),
  s({ id: 'heart.pulmonary-vein.right-inferior', name: 'Right inferior pulmonary vein', latin: 'Vena pulmonalis dextra inferior', layer: 'great-vessels', group: 'great-vessels', tissue: 'pulmonary-vein' }),
  s({ id: 'heart.pulmonary-vein.left-superior', name: 'Left superior pulmonary vein', latin: 'Vena pulmonalis sinistra superior', layer: 'great-vessels', group: 'great-vessels', tissue: 'pulmonary-vein' }),
  s({ id: 'heart.pulmonary-vein.left-inferior', name: 'Left inferior pulmonary vein', latin: 'Vena pulmonalis sinistra inferior', layer: 'great-vessels', group: 'great-vessels', tissue: 'pulmonary-vein' }),
  s({ id: 'heart.svc', name: 'Superior vena cava', latin: 'Vena cava superior', layer: 'great-vessels', group: 'great-vessels', tissue: 'vein' }),
  s({ id: 'heart.ivc', name: 'Inferior vena cava', latin: 'Vena cava inferior', layer: 'great-vessels', group: 'great-vessels', tissue: 'vein' }),

  // Coronary arteries and cardiac veins ---------------------------------------
  s({ id: 'heart.coronary.left-main', name: 'Left coronary artery', latin: 'Arteria coronaria sinistra', layer: 'coronary', group: 'coronary-arteries', tissue: 'artery', synonyms: ['left main', 'LMCA'] }),
  s({ id: 'heart.coronary.lad', name: 'Anterior interventricular branch', latin: 'Ramus interventricularis anterior', layer: 'coronary', group: 'coronary-arteries', tissue: 'artery', synonyms: ['LAD', 'left anterior descending artery'] }),
  s({ id: 'heart.coronary.diagonal', name: 'Diagonal branches', layer: 'coronary', group: 'coronary-arteries', tissue: 'artery', synonyms: ['lateral branch of anterior interventricular branch'] }),
  s({ id: 'heart.coronary.circumflex', name: 'Circumflex branch', latin: 'Ramus circumflexus', layer: 'coronary', group: 'coronary-arteries', tissue: 'artery', synonyms: ['LCx', 'left circumflex artery'] }),
  s({ id: 'heart.coronary.rca', name: 'Right coronary artery', latin: 'Arteria coronaria dextra', layer: 'coronary', group: 'coronary-arteries', tissue: 'artery', synonyms: ['RCA'] }),
  s({ id: 'heart.coronary.conus', name: 'Conus branch', latin: 'Ramus coni arteriosi', layer: 'coronary', group: 'coronary-arteries', tissue: 'artery', synonyms: ['conus artery'] }),
  s({ id: 'heart.coronary.right-marginal', name: 'Right marginal branch', latin: 'Ramus marginalis dexter', layer: 'coronary', group: 'coronary-arteries', tissue: 'artery', synonyms: ['acute marginal artery'] }),
  s({ id: 'heart.coronary.posterior-interventricular', name: 'Posterior interventricular branch', latin: 'Ramus interventricularis posterior', layer: 'coronary', group: 'coronary-arteries', tissue: 'artery', synonyms: ['PDA', 'posterior descending artery'] }),
  s({ id: 'heart.coronary.posterolateral', name: 'Right posterolateral branch', latin: 'Ramus posterolateralis dexter', layer: 'coronary', group: 'coronary-arteries', tissue: 'artery', synonyms: ['posterior left ventricular branch'] }),
  s({ id: 'heart.vein.great-cardiac', name: 'Great cardiac vein', latin: 'Vena cardiaca magna', layer: 'coronary', group: 'cardiac-veins', tissue: 'vein' }),
  s({ id: 'heart.vein.middle-cardiac', name: 'Middle cardiac vein', latin: 'Vena cardiaca media', layer: 'coronary', group: 'cardiac-veins', tissue: 'vein', synonyms: ['posterior interventricular vein'] }),
  s({ id: 'heart.vein.small-cardiac', name: 'Small cardiac vein', latin: 'Vena cardiaca parva', layer: 'coronary', group: 'cardiac-veins', tissue: 'vein' }),
  s({ id: 'heart.vein.right-marginal', name: 'Right marginal vein', latin: 'Vena marginalis dextra', layer: 'coronary', group: 'cardiac-veins', tissue: 'vein' }),
  s({ id: 'heart.coronary-sinus', name: 'Coronary sinus', latin: 'Sinus coronarius', layer: 'coronary', group: 'cardiac-veins', tissue: 'vein' }),

  // Myocardium ------------------------------------------------------------------
  s({ id: 'heart.ra.wall', name: 'Wall of right atrium', latin: 'Atrium dextrum', layer: 'myocardium', group: 'ra', tissue: 'atrial-wall', synonyms: ['right auricle', 'crista terminalis'] }),
  s({ id: 'heart.la.wall', name: 'Wall of left atrium', latin: 'Atrium sinistrum', layer: 'myocardium', group: 'la', tissue: 'atrial-wall', synonyms: ['left auricle', 'left atrial appendage'] }),
  s({ id: 'heart.rv.myocardium', name: 'Myocardium of right ventricle', layer: 'myocardium', group: 'rv', tissue: 'myocardium', synonyms: ['right ventricular free wall'] }),
  s({ id: 'heart.lv.myocardium', name: 'Myocardium of left ventricle', layer: 'myocardium', group: 'lv', tissue: 'myocardium', synonyms: ['left ventricular free wall'] }),
  s({ id: 'heart.septum.muscular', name: 'Muscular part of interventricular septum', latin: 'Pars muscularis septi interventricularis', layer: 'myocardium', group: 'septum', tissue: 'myocardium', synonyms: ['interventricular septum', 'IVS'] }),

  // Endocardium -------------------------------------------------------------------
  s({ id: 'heart.endocardium', name: 'Endocardium', latin: 'Endocardium', layer: 'endocardium', group: 'coverings', tissue: 'endocardium' }),

  // Conduction system -------------------------------------------------------------
  s({ id: 'heart.conduction.sa-node', name: 'Sinuatrial node', latin: 'Nodus sinuatrialis', layer: 'conduction', group: 'conduction', tissue: 'conduction', synonyms: ['SA node', 'sinoatrial node', 'pacemaker'] }),
  s({ id: 'heart.conduction.av-node', name: 'Atrioventricular node', latin: 'Nodus atrioventricularis', layer: 'conduction', group: 'conduction', tissue: 'conduction', synonyms: ['AV node', 'triangle of Koch'] }),
  s({ id: 'heart.conduction.av-bundle', name: 'Atrioventricular bundle', latin: 'Fasciculus atrioventricularis', layer: 'conduction', group: 'conduction', tissue: 'conduction', synonyms: ['bundle of His', 'His bundle'] }),
  s({ id: 'heart.conduction.right-bundle', name: 'Right bundle branch', latin: 'Crus dextrum fasciculi atrioventricularis', layer: 'conduction', group: 'conduction', tissue: 'conduction', synonyms: ['RBB'] }),
  s({ id: 'heart.conduction.left-bundle', name: 'Left bundle branch', latin: 'Crus sinistrum fasciculi atrioventricularis', layer: 'conduction', group: 'conduction', tissue: 'conduction', synonyms: ['LBB', 'left anterior fascicle', 'left posterior fascicle'] }),
  s({ id: 'heart.conduction.purkinje', name: 'Subendocardial branches', latin: 'Rami subendocardiales', layer: 'conduction', group: 'conduction', tissue: 'conduction', synonyms: ['Purkinje fibers', 'Purkinje network'] }),
  s({ id: 'heart.septomarginal-trabecula', name: 'Septomarginal trabecula', latin: 'Trabecula septomarginalis', layer: 'conduction', group: 'rv', tissue: 'myocardium', synonyms: ['moderator band'] }),

  // Valves and subvalvular apparatus ------------------------------------------------
  s({ id: 'heart.mitral.anterior-cusp', name: 'Anterior cusp of mitral valve', latin: 'Cuspis anterior valvae mitralis', layer: 'valves', group: 'av-valves', tissue: 'valve', synonyms: ['anterior mitral leaflet', 'aortic leaflet'] }),
  s({ id: 'heart.mitral.posterior-cusp', name: 'Posterior cusp of mitral valve', latin: 'Cuspis posterior valvae mitralis', layer: 'valves', group: 'av-valves', tissue: 'valve', synonyms: ['posterior mitral leaflet', 'mural leaflet'] }),
  s({ id: 'heart.tricuspid.anterior-cusp', name: 'Anterior cusp of tricuspid valve', latin: 'Cuspis anterior valvae tricuspidalis', layer: 'valves', group: 'av-valves', tissue: 'valve' }),
  s({ id: 'heart.tricuspid.posterior-cusp', name: 'Posterior cusp of tricuspid valve', latin: 'Cuspis posterior valvae tricuspidalis', layer: 'valves', group: 'av-valves', tissue: 'valve', synonyms: ['inferior cusp'] }),
  s({ id: 'heart.tricuspid.septal-cusp', name: 'Septal cusp of tricuspid valve', latin: 'Cuspis septalis valvae tricuspidalis', layer: 'valves', group: 'av-valves', tissue: 'valve' }),
  s({ id: 'heart.aortic.right-cusp', name: 'Right semilunar cusp of aortic valve', latin: 'Valvula semilunaris dextra valvae aortae', layer: 'valves', group: 'semilunar', tissue: 'valve', synonyms: ['right coronary cusp'] }),
  s({ id: 'heart.aortic.left-cusp', name: 'Left semilunar cusp of aortic valve', latin: 'Valvula semilunaris sinistra valvae aortae', layer: 'valves', group: 'semilunar', tissue: 'valve', synonyms: ['left coronary cusp'] }),
  s({ id: 'heart.aortic.posterior-cusp', name: 'Posterior semilunar cusp of aortic valve', latin: 'Valvula semilunaris posterior valvae aortae', layer: 'valves', group: 'semilunar', tissue: 'valve', synonyms: ['non-coronary cusp', 'noncoronary cusp'] }),
  s({ id: 'heart.pulmonary-valve', name: 'Pulmonary valve', latin: 'Valva trunci pulmonalis', layer: 'valves', group: 'semilunar', tissue: 'valve', synonyms: ['pulmonic valve'] }),
  s({ id: 'heart.chordae.mitral', name: 'Chordae tendineae of mitral valve', latin: 'Chordae tendineae', layer: 'valves', group: 'subvalvular', tissue: 'chordae' }),
  s({ id: 'heart.chordae.tricuspid', name: 'Chordae tendineae of tricuspid valve', latin: 'Chordae tendineae', layer: 'valves', group: 'subvalvular', tissue: 'chordae' }),
  s({ id: 'heart.lv.papillary.anterior', name: 'Anterior papillary muscle of left ventricle', latin: 'Musculus papillaris anterior ventriculi sinistri', layer: 'valves', group: 'subvalvular', tissue: 'papillary', synonyms: ['anterolateral papillary muscle'] }),
  s({ id: 'heart.lv.papillary.posterior', name: 'Posterior papillary muscle of left ventricle', latin: 'Musculus papillaris posterior ventriculi sinistri', layer: 'valves', group: 'subvalvular', tissue: 'papillary', synonyms: ['posteromedial papillary muscle'] }),
  s({ id: 'heart.rv.papillary.anterior', name: 'Anterior papillary muscle of right ventricle', latin: 'Musculus papillaris anterior ventriculi dextri', layer: 'valves', group: 'subvalvular', tissue: 'papillary' }),
  s({ id: 'heart.rv.papillary.posterior', name: 'Posterior papillary muscle of right ventricle', latin: 'Musculus papillaris posterior ventriculi dextri', layer: 'valves', group: 'subvalvular', tissue: 'papillary' }),
  s({ id: 'heart.rv.papillary.septal', name: 'Septal papillary muscle of right ventricle', latin: 'Musculus papillaris septalis ventriculi dextri', layer: 'valves', group: 'subvalvular', tissue: 'papillary' }),
  s({ id: 'heart.fibrous-skeleton', name: 'Fibrous skeleton of heart', latin: 'Skeleton fibrosum cordis', layer: 'valves', group: 'valves', tissue: 'fibrous', synonyms: ['fibrous rings', 'central fibrous body', 'right fibrous trigone', 'left fibrous trigone', 'annulus'] }),

  // Blood pool --------------------------------------------------------------------
  s({ id: 'heart.ra.cavity', name: 'Cavity of right atrium', layer: 'blood', group: 'ra', tissue: 'blood-venous' }),
  s({ id: 'heart.rv.cavity', name: 'Cavity of right ventricle', layer: 'blood', group: 'rv', tissue: 'blood-venous' }),
  s({ id: 'heart.la.cavity', name: 'Cavity of left atrium', layer: 'blood', group: 'la', tissue: 'blood-arterial' }),
  s({ id: 'heart.lv.cavity', name: 'Cavity of left ventricle', layer: 'blood', group: 'lv', tissue: 'blood-arterial' })
];
