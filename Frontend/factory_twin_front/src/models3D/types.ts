import type * as THREE from 'three'

// Modèle construit : la racine (à exporter en .glb) + ses clips d'animation
export interface BuiltModel {
  root: THREE.Object3D
  animations: THREE.AnimationClip[]
}

// ============================================================
// Métadonnées enregistrées dans le .glb (extras glTF du nœud racine,
// lues par machineRigs.ts pour animer le modèle dans l'éditeur)
// ============================================================

export interface HeightRigMeta {
  min: number
  max: number
  default: number
  bodyNode: string // nœud déplacé verticalement (le plateau du convoyeur)
  legPrefix: string // nœuds étirés verticalement (tubes intérieurs des pieds)
  legBase: number // hauteur (m) où commencent les tubes intérieurs
  topOffset: number // décalage entre le dessus de la bande et le haut des pieds
}

// Pièce tournante (plateau de CMP, mandrin, ventilateur…) : tourne quand la machine est en marche
export interface SpinnerMeta {
  node: string
  axis: 'x' | 'y' | 'z'
  speed: number // rad/s
}

// Pièce en va-et-vient (portique, tête de test, chariot…)
export interface SliderMeta {
  node: string
  axis: 'x' | 'y' | 'z'
  amplitude: number // m (de part et d'autre de la position de repos)
  period: number // s
}

// Voyant de la colonne lumineuse : allumé pour les statuts listés
export interface LampMeta {
  material: string // nom du matériau du voyant
  color: number // couleur allumée (hex)
  statuses: string[] // 'Running' | 'Stopped' | 'Maintenance' | 'Error'
  blink?: string[] // statuts pour lesquels le voyant clignote
}

export interface RigMeta {
  kind: 'robot-arm' | 'conveyor' | 'equipment'
  variant?: string // straight | incline | curve | adjustable, ou étape de la ligne RAM
  version: number
  clip?: string // nom du clip d'animation principal
  beltMaterial?: string // matériau de la bande (texture défilante)
  uvPerMeter?: number // répétitions de texture par mètre de bande
  speed?: number // vitesse par défaut de la bande (m/s)
  height?: HeightRigMeta
  spinners?: SpinnerMeta[]
  sliders?: SliderMeta[]
  lamps?: LampMeta[]
}

export const RIG_KEY = 'factoryTwin'
