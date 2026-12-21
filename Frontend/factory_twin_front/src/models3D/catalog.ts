// Catalogue des modèles générables. Fichier léger (sans three.js) :
// la génération elle-même est dans generate.ts, chargé à la demande.

import { programDefaultConfigurations } from './robotProgram'

export type ModelKind =
  | 'robot-arm'
  | 'conveyor-straight'
  | 'conveyor-incline'
  | 'conveyor-curve'
  | 'conveyor-adjustable'
  // Ligne de production de RAM (dans l'ordre du procédé)
  | 'crystal-puller'
  | 'wafer-stocker'
  | 'wet-bench'
  | 'diffusion-furnace'
  | 'deposition-cluster'
  | 'litho-scanner'
  | 'etch-cluster'
  | 'ion-implanter'
  | 'cmp-polisher'
  | 'metrology'
  | 'wafer-prober'
  | 'dicing-saw'
  | 'die-bonder'
  | 'final-tester'
  | 'smt-placer'
  | 'reflow-oven'
  | 'module-tester'

export interface ModelParam {
  key: string
  label: string
  unit: string
  min: number
  max: number
  step: number
  default: number
}

export type ModelGroup = 'Manutention' | 'Ligne RAM'

export interface ModelType {
  kind: ModelKind
  label: string
  description: string
  params: ModelParam[]
  group: ModelGroup
  step?: string // étape du procédé (ligne RAM)
}

const length = (value: number, min = 0.6): ModelParam => ({
  key: 'length',
  label: 'Longueur',
  unit: 'm',
  min,
  max: 8,
  step: 0.1,
  default: value,
})

const width: ModelParam = { key: 'width', label: 'Largeur de bande', unit: 'm', min: 0.2, max: 1.2, step: 0.05, default: 0.5 }
const height: ModelParam = { key: 'height', label: 'Hauteur de bande', unit: 'm', min: 0.4, max: 1.5, step: 0.05, default: 0.85 }

export const MODEL_TYPES: ModelType[] = [
  {
    kind: 'robot-arm',
    group: 'Manutention',
    label: 'Bras robot 6 axes',
    description:
      'Robot industriel articulé (portée ~1,3 m) avec pince. Les points de prise et de dépose se règlent dans l\'éditeur 3D.',
    params: [],
  },
  {
    kind: 'conveyor-straight',
    group: 'Manutention',
    label: 'Convoyeur droit',
    description: 'Convoyeur à bande horizontal sur pieds fixes.',
    params: [length(2), width, height],
  },
  {
    kind: 'conveyor-incline',
    group: 'Manutention',
    label: 'Convoyeur incliné',
    description: 'Monte de la hauteur basse vers la haute. Tourne-le de 180° (ou vitesse négative) pour qu\'il descende.',
    params: [
      length(2.5, 1),
      width,
      { key: 'heightLow', label: 'Hauteur basse', unit: 'm', min: 0.3, max: 1.5, step: 0.05, default: 0.6 },
      { key: 'heightHigh', label: 'Hauteur haute', unit: 'm', min: 0.4, max: 2.5, step: 0.05, default: 1.3 },
    ],
  },
  {
    kind: 'conveyor-curve',
    group: 'Manutention',
    label: 'Convoyeur courbe',
    description: 'Virage à bande. L\'angle et le rayon intérieur sont réglables.',
    params: [
      { key: 'angle', label: 'Angle', unit: '°', min: 15, max: 180, step: 15, default: 90 },
      { key: 'innerRadius', label: 'Rayon intérieur', unit: 'm', min: 0.2, max: 3, step: 0.05, default: 0.5 },
      width,
      height,
    ],
  },
  {
    kind: 'conveyor-adjustable',
    group: 'Manutention',
    label: 'Convoyeur plat réglable',
    description: 'Pieds télescopiques : la hauteur (0,5 à 1,4 m) se règle ensuite dans l\'éditeur 3D.',
    params: [length(2), width],
  },
  ...RAM_LINE_TYPES(),
]

// Équipements de la ligne RAM, dans l'ordre du procédé (README)
function RAM_LINE_TYPES(): ModelType[] {
  const ram = (kind: ModelKind, label: string, step: string, description: string, params: ModelParam[] = []): ModelType => ({
    kind,
    label,
    description,
    params,
    group: 'Ligne RAM',
    step,
  })
  const chambers: ModelParam = { key: 'chambers', label: 'Chambres de procédé', unit: '', min: 1, max: 5, step: 1, default: 4 }

  return [
    ram('crystal-puller', 'Four de tirage Czochralski', '1. Silicium', 'Tire un lingot de silicium monocristallin à partir du bain fondu.'),
    ram('wafer-stocker', 'Stockeur de FOUP', '2. Fabrication du wafer', 'Stock tampon des boîtes de wafers (FOUP) entre deux étapes, avec grue interne.'),
    ram('wet-bench', 'Poste de nettoyage humide', '3. Nettoyage', 'Bains chimiques (RCA) et rinçage. Un portique déplace la cassette de bain en bain.', [
      { key: 'length', label: 'Longueur', unit: 'm', min: 2.5, max: 7, step: 0.1, default: 4 },
    ]),
    ram('diffusion-furnace', 'Four vertical d\'oxydation', '4. Oxydation', 'Four tubulaire en quartz : croissance de l\'oxyde et recuits.'),
    ram('deposition-cluster', 'Cluster de dépôt CVD / PVD', '5. Dépôt / métallisation', 'Chambre de transfert sous vide entourée de chambres de dépôt.', [chambers]),
    ram('litho-scanner', 'Scanner de photolithographie', '6. Photolithographie', 'Scanner DUV couplé à sa piste d\'enduction / développement.'),
    ram('etch-cluster', 'Graveur plasma', '7. Gravure', 'Cluster de gravure sèche : dômes céramiques et bobines RF.', [{ ...chambers, default: 3 }]),
    ram('ion-implanter', 'Implanteur ionique', '8. Implantation ionique', 'Source, aimant d\'analyse, ligne de faisceau et disque porte-wafers.'),
    ram('cmp-polisher', 'Polisseuse CMP', '9. CMP', 'Polissage mécano-chimique sur trois plateaux tournants.'),
    ram('metrology', 'Station de métrologie', '10. Contrôles métrologiques', 'Mesure d\'épaisseur, de cotes critiques et inspection des défauts.'),
    ram('wafer-prober', 'Testeur sous pointes', '11. Test du wafer', 'Prober et tête de test : chaque puce est testée sur le wafer.'),
    ram('dicing-saw', 'Scie de découpe', '12. Découpe du wafer', 'Découpe du wafer en puces individuelles (lame diamant, arrosage).'),
    ram('die-bonder', 'Report et câblage des puces', '13. Packaging', 'Report des puces sur substrat et câblage avant encapsulation.'),
    ram('final-tester', 'Testeur final', '14. Test final', 'Manipulateur de composants et baie de test (vitesse, température).'),
    ram('smt-placer', 'Placeuse CMS', '15. Assemblage des modules', 'Pose les boîtiers DRAM sur les circuits des barrettes.'),
    ram('reflow-oven', 'Four de refusion', '15. Assemblage des modules', 'Brasage des composants posés, zones de chauffe successives.', [
      { key: 'length', label: 'Longueur', unit: 'm', min: 3, max: 7, step: 0.1, default: 4.2 },
    ]),
    ram('module-tester', 'Banc de test des barrettes', '16. Test du module', 'Test fonctionnel des barrettes de RAM terminées.'),
  ]
}

export function getModelType(kind: ModelKind): ModelType {
  return MODEL_TYPES.find((t) => t.kind === kind) ?? MODEL_TYPES[0]!
}

export function defaultParams(kind: ModelKind): Record<string, number> {
  return Object.fromEntries(getModelType(kind).params.map((p) => [p.key, p.default]))
}

// Ramène chaque paramètre dans ses bornes (et complète les manquants)
export function normalizeParams(kind: ModelKind, params: Record<string, number>): Record<string, number> {
  return Object.fromEntries(
    getModelType(kind).params.map((p) => {
      const value = Number(params[p.key])
      return [p.key, Number.isFinite(value) ? Math.min(p.max, Math.max(p.min, value)) : p.default]
    }),
  )
}

export function modelFileName(kind: ModelKind, params: Record<string, number>): string {
  const n = (v: number | undefined) => String(Math.round((v ?? 0) * 100) / 100).replace('.', ',')
  switch (kind) {
    case 'robot-arm':
      return 'bras-robot-6-axes.glb'
    case 'conveyor-straight':
      return `convoyeur-droit-${n(params.length)}m.glb`
    case 'conveyor-incline':
      return `convoyeur-incline-${n(params.length)}m.glb`
    case 'conveyor-curve':
      return `convoyeur-courbe-${n(params.angle)}deg.glb`
    case 'conveyor-adjustable':
      return `convoyeur-plat-reglable-${n(params.length)}m.glb`
    case 'wet-bench':
    case 'reflow-oven':
      return `${kind}-${n(params.length)}m.glb`
    case 'deposition-cluster':
    case 'etch-cluster':
      return `${kind}-${n(params.chambers)}ch.glb`
    default:
      return `${kind}.glb`
  }
}

// Devine le type de modèle à partir du type saisi pour la machine
export function guessModelKind(machineType: string): ModelKind {
  const t = machineType.toLowerCase()
  if (/czochralski|tirage|lingot/.test(t)) return 'crystal-puller'
  if (/stock|foup/.test(t)) return 'wafer-stocker'
  if (/nettoyage|wet|bain/.test(t)) return 'wet-bench'
  if (/oxyd|diffusion/.test(t)) return 'diffusion-furnace'
  if (/d[ée]p[ôo]t|cvd|pvd|m[ée]tallis/.test(t)) return 'deposition-cluster'
  if (/litho|scanner|insol/.test(t)) return 'litho-scanner'
  if (/gravure|graveur|etch/.test(t)) return 'etch-cluster'
  if (/implant/.test(t)) return 'ion-implanter'
  if (/cmp|polis/.test(t)) return 'cmp-polisher'
  if (/m[ée]trolog|mesure|inspection/.test(t)) return 'metrology'
  if (/prober|pointes|test.*wafer/.test(t)) return 'wafer-prober'
  if (/d[ée]coupe|dicing|scie/.test(t)) return 'dicing-saw'
  if (/bond|report|packag|c[âa]bl/.test(t)) return 'die-bonder'
  if (/test.*final|handler/.test(t)) return 'final-tester'
  if (/cms|smt|placeuse/.test(t)) return 'smt-placer'
  if (/refusion|reflow/.test(t)) return 'reflow-oven'
  if (/barrette|module/.test(t)) return 'module-tester'
  if (/robot|bras/.test(t)) return 'robot-arm'
  if (/courb|virage|tourn/.test(t)) return 'conveyor-curve'
  if (/inclin|mont|descen/.test(t)) return 'conveyor-incline'
  if (/r[ée]glable|plat/.test(t)) return 'conveyor-adjustable'
  return 'conveyor-straight'
}

// Configurations par défaut proposées pour un modèle généré
// (« Vitesse » et « Hauteur » pilotent l'animation dans le jumeau 3D)
export function suggestedConfigurations(
  kind: ModelKind,
): { name: string; value: number; unit: string; minValue: number; maxValue: number }[] {
  switch (kind) {
    case 'robot-arm':
      return [
        { name: 'Vitesse', value: 100, unit: '%', minValue: 0, maxValue: 200 },
        { name: 'Charge max', value: 10, unit: 'kg', minValue: 0, maxValue: 20 },
        ...programDefaultConfigurations(),
      ]
    case 'conveyor-adjustable':
      return [
        { name: 'Vitesse', value: 0.25, unit: 'm/s', minValue: -1, maxValue: 1 },
        { name: 'Hauteur', value: 0.85, unit: 'm', minValue: 0.5, maxValue: 1.4 },
      ]
    case 'conveyor-straight':
    case 'conveyor-incline':
    case 'conveyor-curve':
      return [{ name: 'Vitesse', value: 0.25, unit: 'm/s', minValue: -1, maxValue: 1 }]
    default:
      return [CADENCE, ...(PROCESS_CONFIGS[kind] ?? [])]
  }
}

type SuggestedConfig = { name: string; value: number; unit: string; minValue: number; maxValue: number }
const cfg = (name: string, value: number, unit: string, minValue: number, maxValue: number): SuggestedConfig => ({
  name,
  value,
  unit,
  minValue,
  maxValue,
})

// « Vitesse » (%) règle la cadence des animations des équipements
const CADENCE = cfg('Vitesse', 100, '%', 0, 300)

// Paramètres de procédé typiques (valeurs indicatives)
const PROCESS_CONFIGS: Partial<Record<ModelKind, SuggestedConfig[]>> = {
  'crystal-puller': [cfg('Température du bain', 1420, '°C', 1400, 1450), cfg('Vitesse de tirage', 1, 'mm/min', 0.3, 3), cfg('Diamètre du lingot', 300, 'mm', 200, 300)],
  'wafer-stocker': [cfg('Capacité', 120, 'FOUP', 20, 400), cfg('Taux de remplissage', 65, '%', 0, 100)],
  'wet-bench': [cfg('Température SC1', 75, '°C', 20, 90), cfg('Temps de bain', 600, 's', 30, 1800), cfg('Débit eau DI', 20, 'L/min', 0, 60)],
  'diffusion-furnace': [cfg('Température', 1000, '°C', 600, 1200), cfg('Durée du palier', 60, 'min', 1, 600), cfg('Débit O2', 10, 'L/min', 0, 30)],
  'deposition-cluster': [cfg('Pression', 5, 'mTorr', 0.1, 1000), cfg('Température substrat', 400, '°C', 20, 700), cfg('Épaisseur visée', 200, 'nm', 1, 2000)],
  'litho-scanner': [cfg('Dose', 30, 'mJ/cm²', 5, 100), cfg('Mise au point', 0, 'nm', -200, 200), cfg('Wafers par heure', 250, 'wph', 50, 300)],
  'etch-cluster': [cfg('Puissance RF', 1500, 'W', 100, 5000), cfg('Pression', 20, 'mTorr', 1, 200), cfg('Temps de gravure', 90, 's', 5, 900)],
  'ion-implanter': [cfg('Énergie', 80, 'keV', 1, 3000), cfg('Dose', 10, '×10¹⁴ at/cm²', 0.01, 100), cfg('Courant de faisceau', 5, 'mA', 0.01, 30)],
  'cmp-polisher': [cfg('Vitesse plateau', 90, 'tr/min', 20, 150), cfg('Pression tête', 3, 'psi', 0.5, 8), cfg('Débit slurry', 200, 'mL/min', 50, 500)],
  metrology: [cfg('Points de mesure', 49, '', 1, 500), cfg('Tolérance épaisseur', 2, '%', 0.1, 10)],
  'wafer-prober': [cfg('Température du mandrin', 85, '°C', -40, 150), cfg('Surcourse', 50, 'µm', 0, 150)],
  'dicing-saw': [cfg('Vitesse de broche', 30000, 'tr/min', 10000, 60000), cfg('Avance', 50, 'mm/s', 1, 300), cfg('Largeur de trait', 30, 'µm', 15, 100)],
  'die-bonder': [cfg('Force de report', 2, 'N', 0.1, 50), cfg('Température', 150, '°C', 20, 400), cfg('Cadence', 8000, 'UPH', 500, 20000)],
  'final-tester': [cfg('Température de test', 85, '°C', -40, 125), cfg('Fréquence', 3200, 'MT/s', 800, 8800), cfg('Sites en parallèle', 16, '', 1, 64)],
  'smt-placer': [cfg('Cadence', 40000, 'CPH', 1000, 120000), cfg('Précision', 25, 'µm', 10, 100)],
  'reflow-oven': [cfg('Température de pic', 245, '°C', 200, 270), cfg('Vitesse du convoyeur', 0.9, 'm/min', 0.3, 2)],
  'module-tester': [cfg('Fréquence', 3200, 'MT/s', 800, 8800), cfg('Durée du test', 120, 's', 10, 1800)],
}
