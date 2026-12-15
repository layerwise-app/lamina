import type { StructureContent } from '../content-types';

/** Written content for heart structures, keyed by structure ID. */
export const heartDescriptions: Record<string, StructureContent> = {
  // Coverings ---------------------------------------------------------------
  'heart.pericardium.fibrous': {
    description:
      'The fibrous pericardium is the tough outer layer of the pericardial sac, a cone of dense connective tissue that encloses the heart and the roots of the great vessels. Superiorly it blends with the adventitia of the great vessels, inferiorly it is attached to the central tendon of the diaphragm (pericardiacophrenic ligament), and anteriorly it is attached to the posterior surface of the sternum by the sternopericardial ligaments. Its inner surface is lined by the parietal layer of serous pericardium, and the phrenic nerves with the pericardiacophrenic vessels descend on its lateral surfaces, between it and the mediastinal pleura.',
    supply:
      'Mainly the pericardiacophrenic arteries, branches of the internal thoracic arteries.',
    innervation:
      'Sensory fibers, including pain fibers, travel in the phrenic nerves (C3–C5), so pericardial pain may be referred to the skin of the supraclavicular region (top of the shoulder).',
    clinical:
      'Because the fibrous pericardium is inelastic, rapid accumulation of fluid or blood in the pericardial cavity compresses the heart and impairs ventricular filling (cardiac tamponade).',
    related: [
      'heart.pericardium.serous-parietal',
      'heart.epicardium',
      'heart.aorta.ascending',
      'heart.svc'
    ],
    synonyms: ['pericardial sac']
  },
  'heart.pericardium.serous-parietal': {
    description:
      'The parietal layer of serous pericardium is a thin serous membrane fused to the inner surface of the fibrous pericardium. At the roots of the great vessels it reflects to become continuous with the visceral layer (epicardium), and the potential space between the two layers is the pericardial cavity, which contains a thin film of serous fluid. Its reflections create the transverse pericardial sinus, posterior to the ascending aorta and pulmonary trunk and anterior to the superior vena cava, and the oblique pericardial sinus, a recess posterior to the left atrium bounded by the pulmonary veins and inferior vena cava.',
    innervation:
      'Like the fibrous pericardium, it receives sensory (including pain) fibers from the phrenic nerves (C3–C5).',
    clinical:
      'In acute pericarditis, inflammation roughens the serous surfaces, and their movement against each other can produce a pericardial friction rub on auscultation.',
    related: [
      'heart.pericardium.fibrous',
      'heart.epicardium',
      'heart.aorta.ascending',
      'heart.pulmonary-trunk',
      'heart.la.wall'
    ],
    synonyms: [
      'parietal pericardium',
      'pericardial cavity',
      'transverse pericardial sinus',
      'oblique pericardial sinus'
    ]
  },
  'heart.epicardium': {
    description:
      'The epicardium is the visceral layer of serous pericardium: a mesothelium with underlying connective tissue that adheres to the external surface of the myocardium and forms the outermost layer of the heart wall. At the roots of the great vessels it reflects to become continuous with the parietal layer, enclosing the pericardial cavity between the two layers. The coronary arteries, cardiac veins and subepicardial fat lie deep to it.',
    supply: 'The coronary arteries, which run in the subepicardial tissue.',
    innervation:
      'The epicardium is insensitive to pain, unlike the parietal pericardium, which receives sensory fibers from the phrenic nerves.',
    related: [
      'heart.pericardium.serous-parietal',
      'heart.epicardial-fat',
      'heart.lv.myocardium',
      'heart.rv.myocardium'
    ]
  },
  'heart.epicardial-fat': {
    description:
      'Subepicardial fat is adipose tissue lying between the epicardium and the myocardium, concentrated in the coronary (atrioventricular) groove and the anterior and posterior interventricular grooves. It surrounds the main coronary arteries and cardiac veins, including the right coronary artery, the circumflex and interventricular branches, the great cardiac vein and the coronary sinus. The amount of subepicardial fat varies considerably between individuals.',
    clinical:
      'Occasionally a segment of a coronary artery, most often the anterior interventricular branch, leaves the subepicardial fat and runs within the myocardium (myocardial bridge), where it may be compressed during systole.',
    related: [
      'heart.epicardium',
      'heart.coronary.rca',
      'heart.coronary.lad',
      'heart.coronary.circumflex',
      'heart.coronary-sinus'
    ]
  },

  // Great vessels -------------------------------------------------------------
  'heart.aorta.ascending': {
    description:
      'The ascending aorta begins at the aortic orifice of the left ventricle, behind the left half of the sternum, and runs superiorly, anteriorly and to the right to become the arch of aorta at the level of the second right sternocostal joint (sternal angle). Its only branches are the right and left coronary arteries, which arise from the aortic sinuses, dilations of the aortic wall just above the cusps of the aortic valve. It lies within the pericardial sac, enclosed with the pulmonary trunk in a common sheath of serous pericardium; the pulmonary trunk lies first anterior and then to its left, and the superior vena cava lies to its right.',
    clinical:
      'Aortic dissection involving the ascending aorta (Stanford type A) can cause aortic regurgitation, coronary artery occlusion or rupture into the pericardium with cardiac tamponade, and requires emergency surgery.',
    related: [
      'heart.aorta.arch',
      'heart.coronary.left-main',
      'heart.coronary.rca',
      'heart.aortic.right-cusp',
      'heart.pulmonary-trunk'
    ],
    synonyms: ['aortic root', 'aortic sinuses']
  },
  'heart.aorta.arch': {
    description:
      'The arch of aorta is the curved continuation of the ascending aorta, beginning posterior to the second right sternocostal joint at the level of the sternal angle. It arches superiorly, posteriorly and to the left, anterior to and then on the left of the trachea, passes over the root of the left lung and becomes the thoracic aorta at the level of the T4/T5 intervertebral disc. Its three branches, the brachiocephalic trunk, left common carotid artery and left subclavian artery, arise from its superior aspect. Its inferior surface is connected to the root of the left pulmonary artery by the ligamentum arteriosum, beside which the left recurrent laryngeal nerve hooks under the arch.',
    clinical:
      'Coarctation of the aorta usually occurs close to the attachment of the ligamentum arteriosum, just distal to the origin of the left subclavian artery; collateral flow through the internal thoracic and intercostal arteries can then notch the inferior borders of the ribs.',
    related: [
      'heart.aorta.ascending',
      'heart.aorta.descending',
      'heart.brachiocephalic-trunk',
      'heart.left-subclavian',
      'heart.pulmonary-artery.left'
    ],
    synonyms: ['aortic arch', 'ligamentum arteriosum']
  },
  'heart.aorta.descending': {
    description:
      'The thoracic aorta is the continuation of the arch of aorta, beginning at the level of the T4/T5 intervertebral disc on the left side of the vertebral column. It descends in the posterior mediastinum, gradually approaching the midline, with the esophagus at first on its right and then crossing anterior to it inferiorly. It leaves the thorax through the aortic hiatus of the diaphragm at the level of T12 to become the abdominal aorta. Along its course it gives off posterior intercostal and subcostal arteries and small visceral branches to the bronchi, esophagus, pericardium and mediastinum.',
    clinical:
      'Aortic dissection that spares the ascending aorta and involves only the descending aorta (Stanford type B) is usually managed medically unless complications develop.',
    related: [
      'heart.aorta.arch',
      'heart.left-subclavian',
      'heart.pulmonary-artery.left',
      'heart.pulmonary-vein.left-inferior'
    ],
    synonyms: ['descending thoracic aorta']
  },
  'heart.brachiocephalic-trunk': {
    description:
      'The brachiocephalic trunk is the first and largest branch of the arch of aorta, arising posterior to the manubrium of sternum. At its origin it lies anterior to the trachea and posterior to the left brachiocephalic vein. It ascends superolaterally to the right side of the trachea and divides posterior to the right sternoclavicular joint into the right common carotid and right subclavian arteries.',
    clinical:
      'A frequent variation of the arch is a common origin of the brachiocephalic trunk and left common carotid artery.',
    related: [
      'heart.aorta.arch',
      'heart.left-common-carotid',
      'heart.left-subclavian',
      'heart.svc'
    ],
    synonyms: ['innominate artery']
  },
  'heart.left-common-carotid': {
    description:
      'The left common carotid artery is the second branch of the arch of aorta, arising posterior to the manubrium just to the left of the brachiocephalic trunk. It ascends through the superior mediastinum, anterior to the left subclavian artery and at first anterior and then to the left of the trachea, and enters the neck posterior to the left sternoclavicular joint. Unlike the right common carotid artery, which arises from the brachiocephalic trunk behind the right sternoclavicular joint, it therefore has a thoracic as well as a cervical part.',
    related: [
      'heart.aorta.arch',
      'heart.brachiocephalic-trunk',
      'heart.left-subclavian'
    ]
  },
  'heart.left-subclavian': {
    description:
      'The left subclavian artery is the third branch of the arch of aorta, arising from its posterior part just behind the left common carotid artery. It ascends lateral to the trachea through the superior mediastinum, where it gives off no branches, and enters the root of the neck posterior to the left sternoclavicular joint. In the neck it arches laterally over the cervical pleura, gives off the vertebral and internal thoracic arteries among other branches, and becomes the axillary artery at the lateral border of the first rib.',
    clinical:
      'Stenosis of the subclavian artery proximal to the origin of the vertebral artery can reverse flow in the vertebral artery (subclavian steal), especially during exercise of the upper limb.',
    related: [
      'heart.aorta.arch',
      'heart.left-common-carotid',
      'heart.brachiocephalic-trunk',
      'heart.aorta.descending'
    ]
  },
  'heart.pulmonary-trunk': {
    description:
      'The pulmonary trunk carries deoxygenated blood from the right ventricle, beginning at the pulmonary valve at the apex of the conus arteriosus. It ascends posteriorly and to the left, at first anterior and then to the left of the ascending aorta, and divides in the concavity of the aortic arch into the right and left pulmonary arteries. Like the ascending aorta, it lies within the pericardial sac, enclosed with it in a common sheath of serous pericardium, with the transverse pericardial sinus posterior to both.',
    clinical:
      'A large pulmonary embolus may lodge at the bifurcation of the pulmonary trunk (saddle embolus), obstructing both pulmonary arteries.',
    related: [
      'heart.pulmonary-valve',
      'heart.rv.cavity',
      'heart.pulmonary-artery.right',
      'heart.pulmonary-artery.left',
      'heart.aorta.ascending'
    ],
    synonyms: ['main pulmonary artery']
  },
  'heart.pulmonary-artery.right': {
    description:
      'The right pulmonary artery is the longer of the two terminal branches of the pulmonary trunk and carries deoxygenated blood to the right lung. It passes horizontally to the right beneath the arch of aorta, posterior to the ascending aorta and superior vena cava and anterior to the right main bronchus, to reach the root of the right lung.',
    related: [
      'heart.pulmonary-trunk',
      'heart.pulmonary-artery.left',
      'heart.aorta.ascending',
      'heart.svc'
    ]
  },
  'heart.pulmonary-artery.left': {
    description:
      'The left pulmonary artery is the shorter of the two terminal branches of the pulmonary trunk and carries deoxygenated blood to the left lung. It passes to the left, anterior to the thoracic aorta, and arches over the left main bronchus to enter the root of the left lung. Its origin is connected to the inferior surface of the arch of aorta by the ligamentum arteriosum, the fibrous remnant of the fetal ductus arteriosus.',
    clinical:
      'If the ductus arteriosus fails to close after birth (patent ductus arteriosus), blood is shunted from the aorta into the pulmonary arteries.',
    related: [
      'heart.pulmonary-trunk',
      'heart.pulmonary-artery.right',
      'heart.aorta.arch',
      'heart.aorta.descending'
    ]
  },
  'heart.pulmonary-vein.right-superior': {
    description:
      'The right superior pulmonary vein usually drains the superior and middle lobes of the right lung, returning oxygenated blood to the left atrium. In the root of the lung it lies anterior and inferior to the right pulmonary artery. It passes posterior to the superior vena cava and right atrium to open into the posterior wall of the left atrium.',
    clinical:
      'A superior sinus venosus atrial septal defect, near the entry of the superior vena cava, is commonly associated with anomalous drainage of the right superior pulmonary vein into the superior vena cava or right atrium.',
    related: [
      'heart.pulmonary-vein.right-inferior',
      'heart.la.cavity',
      'heart.svc',
      'heart.pulmonary-artery.right'
    ]
  },
  'heart.pulmonary-vein.right-inferior': {
    description:
      'The right inferior pulmonary vein drains the inferior lobe of the right lung and returns oxygenated blood to the left atrium. It is the most inferior structure in the root of the right lung, lying at the upper end of the pulmonary ligament. It passes posterior to the right atrium to open into the posterior wall of the left atrium below the right superior pulmonary vein.',
    related: [
      'heart.pulmonary-vein.right-superior',
      'heart.la.cavity',
      'heart.ra.wall',
      'heart.ivc'
    ]
  },
  'heart.pulmonary-vein.left-superior': {
    description:
      'The left superior pulmonary vein drains the superior lobe of the left lung, including the lingula, and returns oxygenated blood to the left atrium. In the root of the lung it lies anterior and inferior to the left pulmonary artery. It passes anterior to the thoracic aorta to open into the posterior wall of the left atrium.',
    clinical:
      'Sleeves of left atrial myocardium extend into the proximal pulmonary veins and are the most common source of the ectopic beats that trigger atrial fibrillation; catheter ablation aims to isolate the pulmonary veins electrically.',
    related: [
      'heart.pulmonary-vein.left-inferior',
      'heart.la.cavity',
      'heart.la.wall',
      'heart.pulmonary-artery.left'
    ]
  },
  'heart.pulmonary-vein.left-inferior': {
    description:
      'The left inferior pulmonary vein drains the inferior lobe of the left lung and returns oxygenated blood to the left atrium. It is the most inferior structure in the root of the left lung, lying at the upper end of the pulmonary ligament, and passes anterior to the thoracic aorta to open into the posterior wall of the left atrium. The left superior and inferior pulmonary veins sometimes unite to form a common trunk before entering the atrium.',
    related: [
      'heart.pulmonary-vein.left-superior',
      'heart.la.cavity',
      'heart.aorta.descending'
    ]
  },
  'heart.svc': {
    description:
      'The superior vena cava returns venous blood from all structures superior to the diaphragm except the lungs and heart. It is formed by the union of the right and left brachiocephalic veins posterior to the inferior border of the first right costal cartilage and descends on the right side of the ascending aorta. Just before it enters the pericardial sac it receives the azygos vein, and it opens into the upper part of the right atrium at the level of the third right costal cartilage.',
    clinical:
      'Obstruction of the superior vena cava, most often by a malignant tumor such as bronchogenic carcinoma or lymphoma, causes swelling of the face and upper limbs and distension of the veins of the neck and chest wall (superior vena cava syndrome).',
    related: [
      'heart.ra.cavity',
      'heart.ra.wall',
      'heart.conduction.sa-node',
      'heart.aorta.ascending',
      'heart.pulmonary-artery.right'
    ],
    synonyms: ['SVC']
  },
  'heart.ivc': {
    description:
      'The inferior vena cava returns venous blood from the body below the diaphragm. It passes through the caval opening in the central tendon of the diaphragm at the level of T8 and, after a very short thoracic course, opens into the lowest part of the right atrium. Its orifice is bordered anteriorly by the rudimentary valve of the inferior vena cava, which in the fetus directs blood from the inferior vena cava toward the foramen ovale.',
    related: [
      'heart.ra.cavity',
      'heart.ra.wall',
      'heart.coronary-sinus',
      'heart.svc'
    ],
    synonyms: ['IVC']
  },

  // Coronary arteries and cardiac veins ---------------------------------------
  'heart.coronary.left-main': {
    description:
      'The left coronary artery arises from the left aortic sinus, above the left semilunar cusp of the aortic valve. Its short main stem passes between the pulmonary trunk and the left auricle to reach the coronary groove, where it divides into the anterior interventricular branch and the circumflex branch; in some hearts a third branch (ramus intermedius) arises between them. Through these branches it supplies the left atrium, most of the left ventricle, the anterior two-thirds of the interventricular septum and part of the right ventricle.',
    clinical:
      'Because the left coronary artery supplies most of the left ventricle, significant stenosis of its main stem (left main disease) places a large area of myocardium at risk.',
    related: [
      'heart.coronary.lad',
      'heart.coronary.circumflex',
      'heart.aortic.left-cusp',
      'heart.aorta.ascending'
    ]
  },
  'heart.coronary.lad': {
    description:
      'The anterior interventricular branch of the left coronary artery runs in the anterior interventricular groove toward the apex, accompanied by the great cardiac vein. It often turns around the apex onto the diaphragmatic surface, where it may anastomose with the posterior interventricular branch. Along its course it gives diagonal branches to the anterolateral wall of the left ventricle and septal branches that supply the anterior two-thirds of the interventricular septum.',
    clinical:
      'Occlusion of the anterior interventricular branch causes infarction of the anterior wall of the left ventricle and the anterior part of the interventricular septum. In coronary artery bypass surgery it is most often grafted with the left internal thoracic artery.',
    related: [
      'heart.coronary.left-main',
      'heart.coronary.diagonal',
      'heart.septum.muscular',
      'heart.vein.great-cardiac',
      'heart.coronary.posterior-interventricular'
    ],
    synonyms: ['anterior interventricular artery']
  },
  'heart.coronary.diagonal': {
    description:
      'The diagonal branches arise from the anterior interventricular branch of the left coronary artery and run obliquely downward and to the left across the sternocostal surface of the left ventricle. They supply the anterolateral wall of the left ventricle, and together with marginal branches of the circumflex branch they supply the anterior papillary muscle. Their number and size vary between individuals.',
    related: [
      'heart.coronary.lad',
      'heart.coronary.circumflex',
      'heart.lv.myocardium',
      'heart.lv.papillary.anterior'
    ],
    synonyms: ['diagonal artery']
  },
  'heart.coronary.circumflex': {
    description:
      'The circumflex branch of the left coronary artery follows the coronary groove around the left border of the heart to its posterior surface, accompanied by the great cardiac vein. It supplies the left atrium and, through its left marginal branch and other ventricular branches, the lateral and posterior walls of the left ventricle; in about 40% of hearts it also gives rise to the sinuatrial nodal branch. It usually ends before reaching the crux of the heart, but in a left-dominant heart (about 10%) it continues to give rise to the posterior interventricular branch.',
    related: [
      'heart.coronary.left-main',
      'heart.coronary.posterior-interventricular',
      'heart.la.wall',
      'heart.lv.myocardium',
      'heart.vein.great-cardiac'
    ],
    synonyms: ['left marginal branch', 'obtuse marginal branch']
  },
  'heart.coronary.rca': {
    description:
      'The right coronary artery arises from the right aortic sinus, above the right semilunar cusp of the aortic valve, and passes between the pulmonary trunk and the right auricle to run in the right part of the coronary groove. It follows the groove around the acute margin onto the diaphragmatic surface toward the crux of the heart, giving off the conus branch, the sinuatrial nodal branch (in about 60% of hearts), the right marginal branch and, at the crux, the atrioventricular nodal branch. In a right-dominant heart (about 70–80%) it also gives rise to the posterior interventricular branch and posterolateral branches to the left ventricle. It thus supplies the right atrium, most of the right ventricle and, usually, the diaphragmatic wall of the left ventricle and the posterior one-third of the interventricular septum.',
    clinical:
      'Occlusion of the right coronary artery typically causes inferior (diaphragmatic) myocardial infarction and, because it usually supplies the sinuatrial and atrioventricular nodes, may be accompanied by bradycardia or atrioventricular block.',
    related: [
      'heart.coronary.conus',
      'heart.coronary.right-marginal',
      'heart.coronary.posterior-interventricular',
      'heart.conduction.av-node',
      'heart.aortic.right-cusp'
    ]
  },
  'heart.coronary.conus': {
    description:
      'The conus branch is usually the first branch of the right coronary artery, although in some hearts it arises separately from the right aortic sinus (third coronary artery). It runs to the left around the conus arteriosus (infundibulum) of the right ventricle and supplies the right ventricular outflow tract. Its terminal twigs may anastomose with a similar branch of the anterior interventricular branch.',
    clinical:
      'Through this anastomosis, the conus branch can provide collateral flow when the anterior interventricular branch is occluded.',
    related: [
      'heart.coronary.rca',
      'heart.coronary.lad',
      'heart.rv.myocardium',
      'heart.rv.cavity'
    ],
    synonyms: ['conal branch', 'third coronary artery']
  },
  'heart.coronary.right-marginal': {
    description:
      'The right marginal branch arises from the right coronary artery where it reaches the acute (inferior) margin of the heart and runs along that margin toward the apex. It supplies the adjacent anterior and inferior walls of the right ventricle and is accompanied by the right marginal vein.',
    related: [
      'heart.coronary.rca',
      'heart.rv.myocardium',
      'heart.vein.right-marginal'
    ],
    synonyms: ['acute marginal branch']
  },
  'heart.coronary.posterior-interventricular': {
    description:
      'The posterior interventricular branch runs in the posterior interventricular groove on the diaphragmatic surface toward the apex, accompanied by the middle cardiac vein. It supplies the adjacent diaphragmatic walls of both ventricles and, through septal branches, the posterior one-third of the interventricular septum. The artery that gives rise to it defines coronary dominance: it arises from the right coronary artery in about 70–80% of hearts (right dominance), from the circumflex branch in about 10% (left dominance), and from both in the remainder (codominance).',
    clinical:
      'Occlusion of the artery that supplies this branch causes inferior (diaphragmatic) infarction, which may involve the posterior papillary muscle of the left ventricle.',
    related: [
      'heart.coronary.rca',
      'heart.coronary.circumflex',
      'heart.vein.middle-cardiac',
      'heart.septum.muscular',
      'heart.lv.papillary.posterior'
    ]
  },
  'heart.coronary.posterolateral': {
    description:
      'The right posterolateral branches (posterior left ventricular branches) arise from the right coronary artery after it passes the crux of the heart in a right-dominant heart. They run on the diaphragmatic surface of the left ventricle and supply its inferolateral (posterior) wall. Their size and extent vary reciprocally with the territory of the circumflex branch, which supplies this region in a left-dominant heart.',
    related: [
      'heart.coronary.rca',
      'heart.coronary.posterior-interventricular',
      'heart.coronary.circumflex',
      'heart.lv.myocardium'
    ],
    synonyms: ['posterolateral branch']
  },
  'heart.vein.great-cardiac': {
    description:
      'The great cardiac vein is the main tributary of the coronary sinus. It begins near the apex and ascends in the anterior interventricular groove with the anterior interventricular branch, then turns left in the coronary groove and runs with the circumflex branch around the left border of the heart to the posterior surface, where it continues as the coronary sinus. It drains the areas of the heart supplied by the left coronary artery.',
    related: [
      'heart.coronary-sinus',
      'heart.coronary.lad',
      'heart.coronary.circumflex',
      'heart.vein.middle-cardiac'
    ],
    synonyms: ['anterior interventricular vein']
  },
  'heart.vein.middle-cardiac': {
    description:
      'The middle cardiac vein begins near the apex and ascends in the posterior interventricular groove alongside the posterior interventricular branch. It drains the diaphragmatic parts of both ventricles and the posterior part of the interventricular septum. It opens into the coronary sinus close to the termination of the sinus in the right atrium.',
    related: [
      'heart.coronary-sinus',
      'heart.coronary.posterior-interventricular',
      'heart.vein.great-cardiac',
      'heart.vein.small-cardiac'
    ]
  },
  'heart.vein.small-cardiac': {
    description:
      'The small cardiac vein is a variable vein that runs in the right part of the coronary groove, between the right atrium and right ventricle, alongside the right coronary artery. It drains the posterior parts of the right atrium and right ventricle, often receives the right marginal vein, and usually opens into the right end of the coronary sinus.',
    related: [
      'heart.coronary-sinus',
      'heart.vein.right-marginal',
      'heart.coronary.rca',
      'heart.vein.middle-cardiac'
    ]
  },
  'heart.vein.right-marginal': {
    description:
      'The right marginal vein ascends along the acute (inferior) margin of the heart with the right marginal branch of the right coronary artery, draining the adjacent wall of the right ventricle. It ends either by joining the small cardiac vein or by opening directly into the right atrium.',
    related: [
      'heart.coronary.right-marginal',
      'heart.vein.small-cardiac',
      'heart.rv.myocardium',
      'heart.ra.cavity'
    ]
  },
  'heart.coronary-sinus': {
    description:
      'The coronary sinus is the main vein of the heart, a wide venous channel that runs from left to right in the posterior part of the coronary groove, between the left atrium and the left ventricle. It receives the great cardiac vein at its left end and the middle and small cardiac veins near its right end. It opens into the right atrium between the opening of the inferior vena cava and the right atrioventricular (tricuspid) orifice.',
    clinical:
      'The coronary sinus gives transvenous access to the surface of the left ventricle; in cardiac resynchronization therapy, a left ventricular pacing lead is passed through it into one of its tributaries on the lateral wall.',
    related: [
      'heart.vein.great-cardiac',
      'heart.vein.middle-cardiac',
      'heart.vein.small-cardiac',
      'heart.ra.cavity',
      'heart.conduction.av-node'
    ]
  },

  // Myocardium ------------------------------------------------------------------
  'heart.ra.wall': {
    description:
      'The wall of the right atrium forms the right border of the heart. Internally, the crista terminalis, a muscular ridge running between the openings of the superior and inferior venae cavae, separates the smooth-walled posterior part (sinus of venae cavae) from the anterior part, whose wall is ridged by pectinate muscles that extend into the right auricle. The crista corresponds externally to the sulcus terminalis, and the posteromedial (septal) wall is formed by the interatrial septum, which bears the oval fossa.',
    supply: 'Mainly atrial branches of the right coronary artery.',
    clinical:
      'Typical atrial flutter is a reentrant circuit around the tricuspid orifice within the right atrium; catheter ablation of the cavotricuspid isthmus, between the inferior vena cava and the tricuspid orifice, interrupts it.',
    related: [
      'heart.ra.cavity',
      'heart.conduction.sa-node',
      'heart.svc',
      'heart.ivc',
      'heart.coronary.rca'
    ],
    synonyms: [
      'right atrial appendage',
      'pectinate muscles',
      'sulcus terminalis',
      'oval fossa',
      'fossa ovalis',
      'interatrial septum'
    ]
  },
  'heart.la.wall': {
    description:
      'The left atrium forms most of the base (posterior surface) of the heart. Its wall is smooth except in the left auricle, a tubular muscular appendage whose wall is ridged by pectinate muscles; the auricle forms the upper part of the left border of the heart and overlaps the root of the pulmonary trunk. The four pulmonary veins enter its posterior wall, and posteriorly it lies directly in front of the esophagus, separated from it by the oblique pericardial sinus and the fibrous pericardium.',
    supply:
      'Mainly atrial branches of the circumflex branch of the left coronary artery.',
    clinical:
      'In atrial fibrillation, stasis of blood in the left auricle (left atrial appendage) predisposes to thrombus formation and systemic embolism, particularly stroke.',
    related: [
      'heart.la.cavity',
      'heart.pulmonary-vein.left-superior',
      'heart.pulmonary-vein.right-superior',
      'heart.coronary.circumflex',
      'heart.mitral.posterior-cusp'
    ]
  },
  'heart.rv.myocardium': {
    description:
      'The myocardium of the right ventricle forms the largest part of the anterior (sternocostal) surface of the heart, a small part of the diaphragmatic surface and almost the entire inferior border. Its free wall is much thinner than that of the left ventricle, reflecting the lower pressure of the pulmonary circulation, and it wraps around the interventricular septum so that the cavity appears crescent-shaped in cross-section. Its inner surface is ridged by trabeculae carneae in the inflow part, whereas the outflow part (conus arteriosus) is smooth-walled.',
    supply:
      'Mainly the right coronary artery through its conus and right marginal branches, with the anterior interventricular branch supplying the part adjoining the anterior interventricular groove.',
    clinical:
      'Proximal occlusion of the right coronary artery can cause right ventricular infarction, typically together with infarction of the inferior wall of the left ventricle.',
    related: [
      'heart.rv.cavity',
      'heart.septum.muscular',
      'heart.coronary.rca',
      'heart.coronary.right-marginal',
      'heart.septomarginal-trabecula'
    ]
  },
  'heart.lv.myocardium': {
    description:
      'The myocardium of the left ventricle forms the apex of the heart, nearly all of its left (pulmonary) surface and border, and most of the diaphragmatic surface. Its wall is two to three times as thick as that of the right ventricle, reflecting the higher pressure of the systemic circulation. Its inner surface is covered by a mesh of trabeculae carneae that are finer and more numerous than in the right ventricle, except in the smooth-walled aortic vestibule just below the aortic valve.',
    supply:
      'Mainly the left coronary artery through its anterior interventricular and circumflex branches; the diaphragmatic wall is supplied by the posterior interventricular and posterolateral branches, usually from the right coronary artery.',
    clinical:
      'Chronic pressure overload, as in systemic hypertension or aortic stenosis, leads to concentric hypertrophy of the left ventricular wall.',
    related: [
      'heart.lv.cavity',
      'heart.septum.muscular',
      'heart.coronary.lad',
      'heart.coronary.circumflex',
      'heart.lv.papillary.anterior'
    ]
  },
  'heart.septum.muscular': {
    description:
      'The muscular part of the interventricular septum forms most of the obliquely placed partition between the left and right ventricles, contributing to the walls of both. Because pressure is much higher in the left ventricle, it is as thick as the rest of the left ventricular wall and bulges into the cavity of the right ventricle. Superiorly and posteriorly it is continuous with the much smaller membranous part of the septum, and its position is marked externally by the anterior and posterior interventricular grooves. The atrioventricular bundle divides on its crest into the right and left bundle branches, which descend on its two surfaces.',
    supply:
      'The anterior two-thirds by septal branches of the anterior interventricular branch and the posterior one-third by septal branches of the posterior interventricular branch.',
    clinical:
      'Ventricular septal defects most often involve the membranous part of the septum, but defects also occur in the muscular part and, when small, often close spontaneously.',
    related: [
      'heart.lv.myocardium',
      'heart.rv.myocardium',
      'heart.conduction.av-bundle',
      'heart.coronary.lad',
      'heart.coronary.posterior-interventricular'
    ]
  },

  // Endocardium -------------------------------------------------------------------
  'heart.endocardium': {
    description:
      'The endocardium is the thin innermost layer of the heart wall, consisting of endothelium and subendothelial connective tissue that line the atria and ventricles. It covers the trabeculae carneae, papillary muscles and chordae tendineae, covers both surfaces of the valve cusps, and is continuous with the inner lining (tunica intima) of the great vessels. The subendocardial layer beneath it contains the terminal branches of the conduction system.',
    clinical:
      'Infective endocarditis most often affects the endocardium of the valves, producing vegetations that can destroy the cusps and embolize.',
    related: [
      'heart.conduction.purkinje',
      'heart.lv.myocardium',
      'heart.mitral.anterior-cusp',
      'heart.chordae.mitral'
    ]
  },

  // Conduction system -------------------------------------------------------------
  'heart.conduction.sa-node': {
    description:
      'The sinuatrial node is a small mass of specialized cardiac muscle lying subepicardially in the wall of the right atrium, at the junction with the superior vena cava near the upper end of the sulcus terminalis. It is the normal pacemaker of the heart: its cells depolarize spontaneously, and the impulse spreads through the atrial myocardium to the atrioventricular node.',
    supply:
      'The sinuatrial nodal branch arises from the right coronary artery in about 60% of hearts and from the circumflex branch of the left coronary artery in about 40%.',
    innervation:
      'Sympathetic fibers increase and parasympathetic (vagal) fibers decrease its rate of discharge; both reach it through the cardiac plexus.',
    clinical:
      'Dysfunction of the sinuatrial node (sick sinus syndrome) causes bradycardia or sinus pauses and is a common indication for a permanent pacemaker.',
    related: [
      'heart.ra.wall',
      'heart.svc',
      'heart.conduction.av-node',
      'heart.coronary.rca',
      'heart.coronary.circumflex'
    ]
  },
  'heart.conduction.av-node': {
    description:
      'The atrioventricular node is a small collection of specialized cardiac muscle in the posteroinferior part of the interatrial septum, beneath the endocardium of the right atrium. It lies toward the apex of the triangle of Koch, an area of the septal wall of the right atrium bounded by the tendon of Todaro, the attachment of the septal cusp of the tricuspid valve and the opening of the coronary sinus. It receives the impulse from the atrial myocardium and delays it before passing it to the atrioventricular bundle, allowing the atria to finish emptying before the ventricles contract.',
    supply:
      'The atrioventricular nodal branch usually arises from the dominant artery at the crux of the heart: the right coronary artery in about 80–90% of hearts, otherwise the circumflex branch.',
    innervation:
      'Sympathetic stimulation speeds and parasympathetic (vagal) stimulation slows conduction through the node.',
    clinical:
      'Disease or ischemia of the atrioventricular node causes heart block, ranging from prolonged conduction (first-degree) to complete failure of atrial impulses to reach the ventricles (third-degree).',
    related: [
      'heart.conduction.av-bundle',
      'heart.conduction.sa-node',
      'heart.coronary-sinus',
      'heart.tricuspid.septal-cusp',
      'heart.coronary.rca'
    ]
  },
  'heart.conduction.av-bundle': {
    description:
      'The atrioventricular bundle is the continuation of the atrioventricular node and the only normal conducting connection between the atrial and ventricular myocardium. It passes through the right fibrous trigone (central fibrous body) of the fibrous skeleton and runs along the membranous part of the interventricular septum. At the junction of the membranous and muscular parts of the septum it divides into the right and left bundle branches.',
    supply:
      'The atrioventricular nodal branch and septal branches of the anterior interventricular branch.',
    clinical:
      'Because it runs close to the membranous septum and the aortic valve, it can be injured during closure of a perimembranous ventricular septal defect or aortic valve replacement, causing complete heart block.',
    related: [
      'heart.conduction.av-node',
      'heart.conduction.right-bundle',
      'heart.conduction.left-bundle',
      'heart.fibrous-skeleton',
      'heart.septum.muscular'
    ]
  },
  'heart.conduction.right-bundle': {
    description:
      'The right bundle branch is a narrow, cord-like continuation of the atrioventricular bundle that descends beneath the endocardium on the right side of the muscular interventricular septum toward the apex. It enters the septomarginal trabecula (moderator band) to reach the base of the anterior papillary muscle of the right ventricle, then divides into subendocardial branches to the right ventricular wall.',
    supply: 'Mainly septal branches of the anterior interventricular branch.',
    clinical:
      'Right bundle branch block delays activation of the right ventricle, producing a broad QRS complex with an RSR′ pattern in the right precordial leads; it can occur in healthy people.',
    related: [
      'heart.conduction.av-bundle',
      'heart.septomarginal-trabecula',
      'heart.rv.papillary.anterior',
      'heart.conduction.purkinje',
      'heart.conduction.left-bundle'
    ]
  },
  'heart.conduction.left-bundle': {
    description:
      'The left bundle branch is a broad sheet of conducting fibers that leaves the atrioventricular bundle and descends beneath the endocardium on the left side of the interventricular septum. It fans out into an anterior and a posterior fascicle, which pass toward the bases of the anterior and posterior papillary muscles of the left ventricle and continue as subendocardial branches.',
    supply:
      'Septal branches of the anterior interventricular branch; the posterior fascicle also receives branches from the posterior interventricular branch.',
    clinical:
      'Left bundle branch block delays activation of the left ventricle and widens the QRS complex; it is often associated with underlying heart disease and complicates the electrocardiographic diagnosis of myocardial infarction.',
    related: [
      'heart.conduction.av-bundle',
      'heart.conduction.right-bundle',
      'heart.conduction.purkinje',
      'heart.lv.papillary.anterior',
      'heart.lv.papillary.posterior'
    ]
  },
  'heart.conduction.purkinje': {
    description:
      'The subendocardial branches (Purkinje fibers) are the terminal ramifications of the right and left bundle branches, forming a network beneath the endocardium of both ventricles. They are large, rapidly conducting cardiac muscle cells that spread the impulse quickly through the ventricular myocardium, so that contraction begins near the apex and spreads toward the base, driving blood toward the outflow tracts.',
    related: [
      'heart.conduction.right-bundle',
      'heart.conduction.left-bundle',
      'heart.endocardium',
      'heart.septomarginal-trabecula'
    ]
  },
  'heart.septomarginal-trabecula': {
    description:
      'The septomarginal trabecula (moderator band) is a curved muscular bundle that crosses the cavity of the right ventricle from the inferior part of the interventricular septum to the base of the anterior papillary muscle. It carries the right bundle branch of the atrioventricular bundle to the anterior papillary muscle. This shortcut across the cavity shortens conduction time, so the papillary muscle contracts in time with the rest of the ventricle.',
    clinical:
      'On echocardiography and other imaging, the septomarginal trabecula is a useful landmark for identifying the morphologic right ventricle, for example in congenital heart disease.',
    related: [
      'heart.conduction.right-bundle',
      'heart.rv.papillary.anterior',
      'heart.septum.muscular',
      'heart.rv.cavity'
    ]
  },

  // Valves and subvalvular apparatus ------------------------------------------------
  'heart.mitral.anterior-cusp': {
    description:
      'The anterior cusp is one of the two cusps of the mitral (left atrioventricular) valve, hanging between the mitral orifice and the aortic vestibule. Its base is in fibrous continuity with the left and posterior cusps of the aortic valve, so during ventricular systole it forms part of the wall of the left ventricular outflow tract. Chordae tendineae from both the anterior and posterior papillary muscles attach to its free margin and ventricular surface.',
    clinical:
      'In hypertrophic cardiomyopathy, systolic anterior motion of the anterior cusp toward the septum can obstruct the left ventricular outflow tract.',
    related: [
      'heart.mitral.posterior-cusp',
      'heart.chordae.mitral',
      'heart.aortic.posterior-cusp',
      'heart.aortic.left-cusp',
      'heart.lv.cavity'
    ],
    synonyms: ['left atrioventricular valve', 'bicuspid valve']
  },
  'heart.mitral.posterior-cusp': {
    description:
      'The posterior cusp of the mitral valve is attached along the posterior part of the left atrioventricular orifice, next to the walls of the left atrium and ventricle. It is narrower than the anterior cusp but attached along a longer part of the annulus, and small indentations usually divide its free edge into three scallops. During ventricular systole it meets the anterior cusp, and chordae tendineae from both papillary muscles prevent it from everting into the left atrium.',
    clinical:
      'Mitral valve prolapse, in which a cusp billows into the left atrium during systole, commonly involves the posterior cusp and can cause mitral regurgitation.',
    related: [
      'heart.mitral.anterior-cusp',
      'heart.chordae.mitral',
      'heart.lv.papillary.posterior',
      'heart.la.cavity',
      'heart.fibrous-skeleton'
    ]
  },
  'heart.tricuspid.anterior-cusp': {
    description:
      'The anterior cusp is the largest of the three cusps of the tricuspid (right atrioventricular) valve, attached to the anterior part of the right atrioventricular orifice. Its chordae tendineae come from the anterior and septal papillary muscles. With the posterior and septal cusps it closes the orifice during ventricular systole, preventing backflow into the right atrium.',
    clinical:
      'Infective endocarditis of the tricuspid valve is characteristically associated with injection drug use, and its vegetations can embolize to the lungs.',
    related: [
      'heart.tricuspid.posterior-cusp',
      'heart.tricuspid.septal-cusp',
      'heart.chordae.tricuspid',
      'heart.rv.papillary.anterior',
      'heart.rv.papillary.septal'
    ],
    synonyms: ['right atrioventricular valve']
  },
  'heart.tricuspid.posterior-cusp': {
    description:
      'The posterior cusp of the tricuspid valve is attached to the inferior part of the right atrioventricular orifice, next to the diaphragmatic wall of the right ventricle. Its chordae tendineae come from the anterior and posterior papillary muscles. With the anterior and septal cusps it closes the orifice during ventricular systole.',
    clinical:
      'Dilation of the right ventricle stretches the tricuspid annulus mainly along the attachments of the anterior and posterior cusps, because the septal part is anchored to the fibrous skeleton, causing functional tricuspid regurgitation.',
    related: [
      'heart.tricuspid.anterior-cusp',
      'heart.tricuspid.septal-cusp',
      'heart.chordae.tricuspid',
      'heart.rv.papillary.posterior',
      'heart.rv.papillary.anterior'
    ]
  },
  'heart.tricuspid.septal-cusp': {
    description:
      'The septal cusp of the tricuspid valve is attached along the interventricular septum, including part of its membranous portion. Its attachment lies slightly closer to the apex than that of the mitral valve, so a small part of the septum (atrioventricular septum) separates the right atrium from the left ventricle. Its chordae tendineae come from the posterior and septal papillary muscles, and some attach directly to the septal wall. Its attachment forms one border of the triangle of Koch, close to the atrioventricular node and bundle.',
    clinical:
      'In Ebstein anomaly, the septal and posterior cusps are displaced toward the apex, so part of the right ventricle functions as part of the right atrium.',
    related: [
      'heart.tricuspid.anterior-cusp',
      'heart.tricuspid.posterior-cusp',
      'heart.rv.papillary.septal',
      'heart.conduction.av-node',
      'heart.septum.muscular'
    ]
  },
  'heart.aortic.right-cusp': {
    description:
      'The right semilunar cusp is one of the three pocket-like cusps of the aortic valve, which guards the orifice between the aortic vestibule of the left ventricle and the ascending aorta. It lies anteriorly, facing the right ventricular outflow tract, and above it is the right aortic sinus, from which the right coronary artery arises. Like the other cusps, it has a thickened nodule at the midpoint of its free edge and thin lunules on either side, which meet the adjacent cusps when the valve closes in diastole.',
    clinical:
      'A bicuspid aortic valve, a common congenital anomaly, most often results from fusion of the right and left cusps and predisposes to aortic stenosis at an earlier age.',
    related: [
      'heart.aortic.left-cusp',
      'heart.aortic.posterior-cusp',
      'heart.coronary.rca',
      'heart.aorta.ascending',
      'heart.lv.cavity'
    ]
  },
  'heart.aortic.left-cusp': {
    description:
      'The left semilunar cusp of the aortic valve lies on the left side of the aortic orifice. Above it is the left aortic sinus, from which the left coronary artery arises. Its base is in fibrous continuity with the anterior cusp of the mitral valve.',
    clinical:
      'Age-related calcification of the aortic cusps causes aortic stenosis, which obstructs left ventricular outflow and leads to left ventricular hypertrophy.',
    related: [
      'heart.aortic.right-cusp',
      'heart.aortic.posterior-cusp',
      'heart.coronary.left-main',
      'heart.mitral.anterior-cusp'
    ]
  },
  'heart.aortic.posterior-cusp': {
    description:
      'The posterior semilunar cusp of the aortic valve lies posteriorly, facing the interatrial septum and the atria. No coronary artery arises from the aortic sinus above it, hence its clinical name, the non-coronary cusp. Its base is in fibrous continuity with the anterior cusp of the mitral valve, and at its junction with the right cusp it lies above the membranous part of the interventricular septum, close to the atrioventricular bundle.',
    related: [
      'heart.aortic.right-cusp',
      'heart.aortic.left-cusp',
      'heart.mitral.anterior-cusp',
      'heart.fibrous-skeleton',
      'heart.conduction.av-bundle'
    ]
  },
  'heart.pulmonary-valve': {
    description:
      'The pulmonary valve guards the orifice between the conus arteriosus of the right ventricle and the pulmonary trunk, and is the most anterior and superior of the four cardiac valves. It has three semilunar cusps (anterior, right and left), each with a nodule and lunules on its free edge. Above each cusp the wall of the trunk bulges slightly to form a pulmonary sinus, and blood filling these sinuses in diastole closes the valve.',
    clinical:
      'Pulmonary valve stenosis is usually congenital and obstructs right ventricular outflow, leading to right ventricular hypertrophy.',
    related: [
      'heart.pulmonary-trunk',
      'heart.rv.cavity',
      'heart.rv.myocardium',
      'heart.aortic.right-cusp'
    ],
    synonyms: ['pulmonary semilunar valve']
  },
  'heart.chordae.mitral': {
    description:
      'The chordae tendineae of the mitral valve are fibrous cords that connect the anterior and posterior papillary muscles of the left ventricle to the free margins and ventricular surfaces of the two mitral cusps. Each papillary muscle sends chordae to both cusps. During ventricular systole the tensed chordae hold the cusps together and prevent them from everting into the left atrium.',
    clinical:
      'Rupture of mitral chordae tendineae, for example from myxomatous degeneration or infective endocarditis, produces a flail cusp and acute mitral regurgitation.',
    related: [
      'heart.mitral.anterior-cusp',
      'heart.mitral.posterior-cusp',
      'heart.lv.papillary.anterior',
      'heart.lv.papillary.posterior'
    ]
  },
  'heart.chordae.tricuspid': {
    description:
      'The chordae tendineae of the tricuspid valve are fibrous cords that pass from the anterior, posterior and septal papillary muscles of the right ventricle to the margins and ventricular surfaces of the three tricuspid cusps. Each papillary muscle sends chordae to the adjacent margins of two cusps, and some chordae of the septal cusp arise directly from the interventricular septum. During ventricular systole they prevent the cusps from everting into the right atrium.',
    related: [
      'heart.tricuspid.anterior-cusp',
      'heart.tricuspid.posterior-cusp',
      'heart.tricuspid.septal-cusp',
      'heart.rv.papillary.anterior',
      'heart.rv.papillary.posterior'
    ]
  },
  'heart.lv.papillary.anterior': {
    description:
      'The anterior (anterolateral) papillary muscle is a conical muscular projection from the anterolateral wall of the left ventricle, larger than the papillary muscles of the right ventricle. Its chordae tendineae attach to the adjacent halves of both mitral cusps. Its contraction during ventricular systole tightens the chordae so that the cusps do not evert into the left atrium.',
    supply:
      'Usually a dual supply from diagonal branches of the anterior interventricular branch and marginal branches of the circumflex branch.',
    clinical:
      'Because of its dual blood supply, it ruptures after myocardial infarction much less often than the posterior papillary muscle.',
    related: [
      'heart.chordae.mitral',
      'heart.mitral.anterior-cusp',
      'heart.coronary.diagonal',
      'heart.coronary.circumflex',
      'heart.lv.papillary.posterior'
    ]
  },
  'heart.lv.papillary.posterior': {
    description:
      'The posterior (posteromedial) papillary muscle projects from the inferior (diaphragmatic) wall of the left ventricle. Its chordae tendineae attach to the adjacent halves of both mitral cusps, and its contraction during systole prevents the cusps from everting into the left atrium.',
    supply:
      'Usually a single supply from the posterior interventricular branch, which comes from the right coronary artery in a right-dominant heart and from the circumflex branch in a left-dominant heart.',
    clinical:
      'Its single blood supply makes it vulnerable to ischemic rupture after inferior myocardial infarction, causing acute severe mitral regurgitation.',
    related: [
      'heart.chordae.mitral',
      'heart.mitral.posterior-cusp',
      'heart.coronary.posterior-interventricular',
      'heart.lv.papillary.anterior',
      'heart.coronary.rca'
    ]
  },
  'heart.rv.papillary.anterior': {
    description:
      'The anterior papillary muscle is the largest and most prominent papillary muscle of the right ventricle, arising from the anterior wall. The septomarginal trabecula joins its base, bringing it the right bundle branch. Its chordae tendineae attach to the anterior and posterior cusps of the tricuspid valve.',
    related: [
      'heart.septomarginal-trabecula',
      'heart.conduction.right-bundle',
      'heart.tricuspid.anterior-cusp',
      'heart.tricuspid.posterior-cusp',
      'heart.chordae.tricuspid'
    ]
  },
  'heart.rv.papillary.posterior': {
    description:
      'The posterior papillary muscle of the right ventricle is smaller than the anterior and may consist of several parts. It arises from the inferior (diaphragmatic) wall of the right ventricle, and its chordae tendineae attach to the posterior and septal cusps of the tricuspid valve.',
    related: [
      'heart.tricuspid.posterior-cusp',
      'heart.tricuspid.septal-cusp',
      'heart.chordae.tricuspid',
      'heart.rv.papillary.anterior'
    ]
  },
  'heart.rv.papillary.septal': {
    description:
      'The septal papillary muscle arises from the interventricular septum, and its chordae tendineae attach to the anterior and septal cusps of the tricuspid valve. It is small and variable, and some chordae of the septal cusp arise directly from the septal wall instead.',
    related: [
      'heart.tricuspid.septal-cusp',
      'heart.tricuspid.anterior-cusp',
      'heart.chordae.tricuspid',
      'heart.septum.muscular'
    ]
  },
  'heart.fibrous-skeleton': {
    description:
      'The fibrous skeleton of the heart is a framework of dense collagen made up of four fibrous rings around the mitral, tricuspid, aortic and pulmonary orifices, joined by the right fibrous trigone (central fibrous body) and the left fibrous trigone. It keeps the orifices patent and provides attachment for the valve cusps and for the atrial and ventricular myocardium. It also electrically insulates the atria from the ventricles, so impulses normally pass only through the atrioventricular bundle, which penetrates the right fibrous trigone.',
    clinical:
      'An accessory atrioventricular pathway that bridges this insulation, as in Wolff–Parkinson–White syndrome, bypasses the atrioventricular node, causing ventricular pre-excitation and predisposing to reentrant tachycardia.',
    related: [
      'heart.conduction.av-bundle',
      'heart.mitral.anterior-cusp',
      'heart.tricuspid.septal-cusp',
      'heart.aortic.posterior-cusp',
      'heart.pulmonary-valve'
    ],
    synonyms: ['cardiac skeleton']
  },

  // Blood pool --------------------------------------------------------------------
  'heart.ra.cavity': {
    description:
      'The cavity of the right atrium receives deoxygenated blood from the superior vena cava, the inferior vena cava and the coronary sinus, and from small cardiac veins that open directly into it. The superior vena cava opens into its upper part, the inferior vena cava into its lowest part, and the coronary sinus between the opening of the inferior vena cava and the right atrioventricular orifice. Blood leaves through the right atrioventricular (tricuspid) orifice into the right ventricle.',
    clinical:
      'A patent foramen ovale persists in a sizable minority of adults and can let a venous thrombus pass from the right into the left atrium (paradoxical embolism).',
    related: [
      'heart.svc',
      'heart.ivc',
      'heart.coronary-sinus',
      'heart.tricuspid.anterior-cusp',
      'heart.rv.cavity'
    ]
  },
  'heart.rv.cavity': {
    description:
      'The cavity of the right ventricle receives deoxygenated blood from the right atrium through the right atrioventricular (tricuspid) orifice and ejects it through the pulmonary valve into the pulmonary trunk. Its inflow part has a trabeculated wall bearing the papillary muscles and is crossed by the septomarginal trabecula, whereas the outflow part, the conus arteriosus (infundibulum), is smooth-walled and leads superiorly to the pulmonary orifice. The two parts are separated by the supraventricular crest, a thick muscular ridge between the tricuspid and pulmonary orifices.',
    clinical:
      'In tetralogy of Fallot, narrowing of the right ventricular outflow tract, often at the level of the conus arteriosus, obstructs flow into the pulmonary trunk.',
    related: [
      'heart.rv.myocardium',
      'heart.pulmonary-valve',
      'heart.tricuspid.anterior-cusp',
      'heart.septomarginal-trabecula',
      'heart.ra.cavity'
    ],
    synonyms: [
      'conus arteriosus',
      'infundibulum',
      'right ventricular outflow tract',
      'RVOT',
      'supraventricular crest'
    ]
  },
  'heart.la.cavity': {
    description:
      'The cavity of the left atrium receives oxygenated blood from the lungs through the four pulmonary veins, which open without valves into its smooth posterior wall. Blood passes through the left atrioventricular (mitral) orifice into the left ventricle. The cavity extends into the left auricle, whose interior is ridged by pectinate muscles, and its septal wall shows a shallow depression marking the floor of the oval fossa.',
    clinical:
      'Mitral stenosis obstructs outflow from the left atrium, causing left atrial enlargement, pulmonary venous congestion and a tendency to atrial fibrillation.',
    related: [
      'heart.la.wall',
      'heart.pulmonary-vein.right-superior',
      'heart.pulmonary-vein.left-superior',
      'heart.mitral.anterior-cusp',
      'heart.lv.cavity'
    ]
  },
  'heart.lv.cavity': {
    description:
      'The cavity of the left ventricle receives oxygenated blood from the left atrium through the left atrioventricular (mitral) orifice and ejects it through the aortic valve into the ascending aorta. The mitral and aortic orifices lie side by side at the base, separated by the anterior cusp of the mitral valve, so blood flows toward the apex and then turns upward through the smooth-walled aortic vestibule just below the aortic valve. The cavity is conical and longer than that of the right ventricle, and the anterior and posterior papillary muscles project into it from its trabeculated walls.',
    clinical:
      'After a large anterior myocardial infarction, an akinetic apical segment may harbor a mural thrombus that can embolize to the systemic circulation.',
    related: [
      'heart.lv.myocardium',
      'heart.mitral.anterior-cusp',
      'heart.aortic.right-cusp',
      'heart.lv.papillary.anterior',
      'heart.la.cavity'
    ],
    synonyms: ['aortic vestibule', 'left ventricular outflow tract', 'LVOT']
  }
};
