import * as THREE from 'three'
import { cylinderZ, group, lathe, part, roundedBox } from '../helpers'
import { RIG_KEY, type LampMeta, type RigMeta, type SliderMeta, type SpinnerMeta } from '../types'

// ============================================================
// Pièces communes aux équipements de la salle blanche (ligne RAM).
// Unités : mètres. Origine au sol, au centre de la machine.
// Face avant (opérateur, ports de chargement) orientée vers +Z.
// ============================================================

export const LOAD_PORT_HEIGHT = 0.9 // hauteur standard SEMI d'un port de chargement
export const LAMP_GREEN = 'VoyantVert'
export const LAMP_ORANGE = 'VoyantOrange'
export const LAMP_RED = 'VoyantRouge'

function standard(name: string, color: number, metalness: number, roughness: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const material = new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra })
  material.name = name
  return material
}

// Palette des équipements (nouvelle palette par modèle)
export function fabMaterials() {
  return {
    shell: standard('Carrosserie', 0xe7e9ec, 0.15, 0.55),
    shellWarm: standard('Carrosserie claire', 0xf1efe9, 0.1, 0.6),
    panel: standard('Panneau', 0xc9ced4, 0.25, 0.5),
    trim: standard('Profil sombre', 0x30353b, 0.4, 0.5),
    kick: standard('Plinthe', 0x22262b, 0.2, 0.7),
    steel: standard('Inox', 0xbfc5cc, 0.75, 0.28),
    accent: standard('Bandeau', 0x1f5f8b, 0.3, 0.45),
    accentWarm: standard('Bandeau ambre', 0xd9480f, 0.25, 0.45),
    glass: standard('Vitre', 0x9fb8c8, 0.1, 0.05, { transparent: true, opacity: 0.32, depthWrite: false }),
    screen: standard('Écran', 0x0d1b2a, 0.1, 0.25, { emissive: new THREE.Color(0x163a5c), emissiveIntensity: 0.9 }),
    screenUi: standard('Écran interface', 0x2b6f9e, 0.0, 0.4, { emissive: new THREE.Color(0x3d8bc4), emissiveIntensity: 0.8 }),
    wafer: standard('Wafer', 0x3a4664, 0.85, 0.18),
    inside: standard('Intérieur', 0x868e96, 0.3, 0.6),
    quartz: standard('Quartz', 0xe8f1f5, 0.0, 0.08, { transparent: true, opacity: 0.55, depthWrite: false }),
    liquid: standard('Bain chimique', 0x5aa9d6, 0.1, 0.1, { transparent: true, opacity: 0.6, depthWrite: false }),
    copper: standard('Cuivre', 0xb87333, 0.8, 0.35),
    pad: standard('Tampon de polissage', 0x6f5a3d, 0.0, 0.9),
    pcb: standard('Circuit imprimé', 0x1e6b3a, 0.1, 0.5),
    chip: standard('Puce', 0x1b1d20, 0.3, 0.4),
    red: standard('Arrêt d\'urgence', 0xc92a2a, 0.1, 0.4),
    yellow: standard('Sécurité jaune', 0xf5c518, 0.1, 0.55),
    lampGreen: standard(LAMP_GREEN, 0x2b8a3e, 0.0, 0.3, { emissive: new THREE.Color(0x000000) }),
    lampOrange: standard(LAMP_ORANGE, 0xe67700, 0.0, 0.3, { emissive: new THREE.Color(0x000000) }),
    lampRed: standard(LAMP_RED, 0xc92a2a, 0.0, 0.3, { emissive: new THREE.Color(0x000000) }),
  }
}

export type FabMaterials = ReturnType<typeof fabMaterials>

// Voyants : vert = en marche, orange = arrêtée (fixe) / maintenance (clignote), rouge = erreur (clignote)
export const STATUS_LAMPS: LampMeta[] = [
  { material: LAMP_GREEN, color: 0x40c057, statuses: ['Running'] },
  { material: LAMP_ORANGE, color: 0xfd7e14, statuses: ['Stopped', 'Maintenance'], blink: ['Maintenance'] },
  { material: LAMP_RED, color: 0xfa5252, statuses: ['Error'], blink: ['Error'] },
]

export function equipmentMeta(
  variant: string,
  animations: { spinners?: SpinnerMeta[]; sliders?: SliderMeta[] } = {},
): RigMeta {
  return { kind: 'equipment', variant, version: 1, lamps: STATUS_LAMPS, ...animations }
}

export function setMeta(root: THREE.Object3D, meta: RigMeta) {
  root.userData[RIG_KEY] = meta
}

type V3 = [number, number, number]

// Caisson posé au sol (y de base à base + h), avec plinthe sombre
export function cabinet(
  parent: THREE.Object3D,
  m: FabMaterials,
  size: V3,
  position: V3 = [0, 0, 0],
  material: THREE.Material = m.shell,
  options: { kick?: boolean; radius?: number } = {},
): THREE.Mesh {
  const [w, h, d] = size
  const { kick = true, radius = 0.03 } = options
  const k = kick ? 0.08 : 0
  const body = part(roundedBox(w, h - k, d, radius), material, [position[0], position[1] + k + (h - k) / 2, position[2]])
  parent.add(body)
  if (kick) parent.add(part(roundedBox(w - 0.04, k, d - 0.04, 0.01), m.kick, [position[0], position[1] + k / 2, position[2]]))
  return body
}

// Caisson creux avec une ouverture en façade (+Z) : ce qui est posé dedans reste visible
// à travers la vitre. opening = centre x / centre y (absolu) / largeur / hauteur.
export function hollowCabinet(
  parent: THREE.Object3D,
  m: FabMaterials,
  size: V3,
  position: V3,
  opening: { x: number; y: number; w: number; h: number },
  material: THREE.Material = m.shell,
) {
  const [w, h, d] = size
  const [px, py, pz] = position
  const t = 0.03
  const k = 0.08
  const g = group('Caisson', parent, [px, py, pz])
  const box = (sx: number, sy: number, sz: number, x: number, y: number, z: number, mat = material) =>
    g.add(part(new THREE.BoxGeometry(sx, sy, sz), mat, [x, y, z]))

  g.add(part(roundedBox(w - 0.04, k, d - 0.04, 0.01), m.kick, [0, k / 2, 0]))
  box(w, t, d, 0, k + t / 2, 0) // fond
  box(w, t, d, 0, h - t / 2, 0) // dessus
  box(t, h - k, d, -w / 2 + t / 2, k + (h - k) / 2, 0) // côtés
  box(t, h - k, d, w / 2 - t / 2, k + (h - k) / 2, 0)
  box(w, h - k, t, 0, k + (h - k) / 2, -d / 2 + t / 2, m.inside) // dos (intérieur sombre)

  // Façade découpée autour de l'ouverture
  const ox0 = opening.x - opening.w / 2
  const ox1 = opening.x + opening.w / 2
  const oy0 = opening.y - opening.h / 2 - py
  const oy1 = opening.y + opening.h / 2 - py
  const z = d / 2 - t / 2
  box(w, oy0 - k, t, 0, k + (oy0 - k) / 2, z) // sous l'ouverture
  box(w, h - oy1, t, 0, oy1 + (h - oy1) / 2, z) // au-dessus
  box(ox0 + w / 2, oy1 - oy0, t, (-w / 2 + ox0) / 2, (oy0 + oy1) / 2, z) // à gauche
  box(w / 2 - ox1, oy1 - oy0, t, (ox1 + w / 2) / 2, (oy0 + oy1) / 2, z) // à droite
  // Paroi intérieure sombre derrière l'ouverture (profondeur limitée)
  box(opening.w + 0.1, 0.02, d - 0.1, opening.x, oy0 - 0.01, 0, m.inside)
  return g
}

// Joints de panneaux verticaux sur une face (z = face avant)
export function seams(parent: THREE.Object3D, m: FabMaterials, x0: number, x1: number, count: number, y0: number, y1: number, z: number) {
  for (let i = 1; i < count; i++) {
    const x = x0 + ((x1 - x0) * i) / count
    parent.add(part(new THREE.BoxGeometry(0.006, y1 - y0, 0.004), m.trim, [x, (y0 + y1) / 2, z]))
  }
}

// Grille d'aération (lamelles) sur une face avant
export function vent(parent: THREE.Object3D, m: FabMaterials, w: number, h: number, position: V3) {
  const g = group('Grille', parent, position)
  g.add(part(new THREE.BoxGeometry(w, h, 0.01), m.trim, [0, 0, 0]))
  const slats = Math.max(3, Math.round(h / 0.03))
  for (let i = 0; i < slats; i++) {
    g.add(part(new THREE.BoxGeometry(w - 0.02, 0.008, 0.012), m.panel, [0, -h / 2 + (i + 0.5) * (h / slats), 0.006]))
  }
  return g
}

// Vitre encadrée (plan XY, face vers +Z)
export function windowPane(parent: THREE.Object3D, m: FabMaterials, w: number, h: number, position: V3, frame = 0.025) {
  const g = group('Vitre', parent, position)
  const glass = part(new THREE.BoxGeometry(w, h, 0.008), m.glass)
  glass.castShadow = false
  g.add(glass)
  for (const [sx, sy, gw, gh] of [
    [0, h / 2, w + frame * 2, frame],
    [0, -h / 2, w + frame * 2, frame],
    [-w / 2, 0, frame, h],
    [w / 2, 0, frame, h],
  ] as const) {
    g.add(part(new THREE.BoxGeometry(gw, gh, 0.02), m.trim, [sx, sy, 0]))
  }
  return g
}

// Écran de contrôle avec quelques éléments d'interface (sans texture)
export function screen(parent: THREE.Object3D, m: FabMaterials, w: number, h: number, position: V3, tilt = 0) {
  const g = group('Ecran', parent, position)
  g.rotation.x = -tilt
  g.add(part(roundedBox(w + 0.03, h + 0.03, 0.03, 0.006), m.trim))
  g.add(part(new THREE.BoxGeometry(w, h, 0.004), m.screen, [0, 0, 0.016]))
  // Bandeau supérieur + jauges
  g.add(part(new THREE.BoxGeometry(w * 0.92, h * 0.08, 0.002), m.screenUi, [0, h * 0.4, 0.019]))
  for (let i = 0; i < 4; i++) {
    const bw = w * (0.18 + ((i * 37) % 30) / 100)
    g.add(part(new THREE.BoxGeometry(bw, h * 0.05, 0.002), m.screenUi, [-w * 0.42 + bw / 2, h * (0.2 - i * 0.12), 0.019]))
  }
  return g
}

// Colonne lumineuse (rouge / orange / vert) sur un mât
export function signalTower(parent: THREE.Object3D, m: FabMaterials, position: V3) {
  const g = group('ColonneLumineuse', parent, position)
  g.add(part(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 10), m.trim, [0, 0.08, 0]))
  g.add(part(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 20), m.trim, [0, 0.17, 0]))
  const lamps = [m.lampGreen, m.lampOrange, m.lampRed]
  lamps.forEach((material, i) => {
    g.add(part(new THREE.CylinderGeometry(0.028, 0.028, 0.05, 20), material, [0, 0.205 + i * 0.055, 0]))
    g.add(part(new THREE.CylinderGeometry(0.03, 0.03, 0.005, 20), m.trim, [0, 0.23 + i * 0.055, 0]))
  })
  g.add(part(new THREE.CylinderGeometry(0.022, 0.03, 0.02, 20), m.trim, [0, 0.355, 0]))
  return g
}

// Bouton d'arrêt d'urgence
export function emergencyStop(parent: THREE.Object3D, m: FabMaterials, position: V3) {
  const g = group('ArretUrgence', parent, position)
  g.add(part(new THREE.BoxGeometry(0.07, 0.07, 0.03), m.yellow))
  const button = part(lathe([[0, 0], [0.026, 0], [0.026, 0.014], [0.02, 0.022], [0, 0.024]], 20), m.red)
  button.rotation.x = Math.PI / 2
  button.position.z = 0.015
  g.add(button)
  return g
}

// Boîte FOUP (25 wafers de 300 mm), face avant vers +Z
export function foup(parent: THREE.Object3D, m: FabMaterials, position: V3) {
  const g = group('FOUP', parent, position)
  g.add(part(roundedBox(0.39, 0.3, 0.33, 0.04), m.panel, [0, 0.15, 0]))
  g.add(part(roundedBox(0.36, 0.27, 0.02, 0.01), m.shellWarm, [0, 0.15, 0.17]))
  // Poignée supérieure (bride de manutention)
  g.add(part(roundedBox(0.24, 0.02, 0.2, 0.008), m.trim, [0, 0.31, 0]))
  g.add(part(new THREE.BoxGeometry(0.05, 0.015, 0.05), m.trim, [0, 0.3, 0]))
  return g
}

// Port de chargement (plateau à 0,9 m + porte), avec ou sans FOUP posé dessus
export function loadPort(parent: THREE.Object3D, m: FabMaterials, x: number, frontZ: number, withFoup = true) {
  const g = group('PortChargement', parent, [x, 0, frontZ])
  g.add(part(roundedBox(0.46, LOAD_PORT_HEIGHT - 0.04, 0.12, 0.01), m.panel, [0, (LOAD_PORT_HEIGHT - 0.04) / 2, 0.06]))
  g.add(part(roundedBox(0.5, 0.04, 0.5, 0.01), m.trim, [0, LOAD_PORT_HEIGHT - 0.02, 0.25]))
  g.add(part(roundedBox(0.42, 0.42, 0.02, 0.01), m.shell, [0, LOAD_PORT_HEIGHT + 0.26, 0.01]))
  // Bouton de chargement
  g.add(part(cylinderZ(0.012, 0.01, 12), m.accent, [0.17, LOAD_PORT_HEIGHT - 0.12, 0.125]))
  if (withFoup) foup(g, m, [0, LOAD_PORT_HEIGHT, 0.24])
  return g
}

// Module frontal EFEM (robot de transfert atmosphérique) avec N ports de chargement
export function efem(parent: THREE.Object3D, m: FabMaterials, ports: number, position: V3, depth = 0.7) {
  const width = Math.max(1.1, ports * 0.52 + 0.3)
  const g = group('EFEM', parent, position)
  cabinet(g, m, [width, 2.0, depth], [0, 0, 0])
  // Filtre FFU sur le dessus
  g.add(part(roundedBox(width - 0.1, 0.18, depth - 0.1, 0.02), m.panel, [0, 2.09, 0]))
  vent(g, m, width - 0.3, 0.12, [0, 1.8, depth / 2 + 0.006])
  const z = depth / 2
  for (let i = 0; i < ports; i++) loadPort(g, m, (i - (ports - 1) / 2) * 0.52, z, i % 2 === 0)
  windowPane(g, m, width - 0.3, 0.35, [0, 1.45, z + 0.006])
  return { group: g, width }
}

// Wafer de 300 mm (disque fin)
export function wafer(parent: THREE.Object3D, m: FabMaterials, position: V3, radius = 0.15) {
  const w = part(new THREE.CylinderGeometry(radius, radius, 0.004, 40), m.wafer, position)
  parent.add(w)
  return w
}

// Ventilateur visible (pales), axe Y, nommé pour l'animation
export function fan(parent: THREE.Object3D, m: FabMaterials, name: string, radius: number, position: V3) {
  const housing = part(lathe([[radius * 1.1, 0], [radius * 1.15, 0], [radius * 1.15, 0.03], [radius * 1.1, 0.03]], 28), m.trim, position)
  parent.add(housing)
  const rotor = group(name, parent, [position[0], position[1] + 0.015, position[2]])
  for (let i = 0; i < 5; i++) {
    const blade = part(new THREE.BoxGeometry(radius * 0.9, 0.004, radius * 0.32), m.panel, [radius * 0.5, 0, 0])
    const holder = new THREE.Group()
    holder.rotation.y = (i / 5) * Math.PI * 2
    blade.rotation.x = 0.35
    holder.add(blade)
    rotor.add(holder)
  }
  rotor.add(part(new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, 0.02, 16), m.trim))
  return rotor
}

// Pieds réglables aux quatre coins
export function levelers(parent: THREE.Object3D, m: FabMaterials, w: number, d: number) {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parent.add(part(new THREE.CylinderGeometry(0.03, 0.035, 0.03, 12), m.trim, [sx * (w / 2 - 0.06), 0.015, sz * (d / 2 - 0.06)]))
    }
  }
}

// Tuyau / gaine entre deux points (sur le dessus des machines)
export function duct(parent: THREE.Object3D, material: THREE.Material, points: V3[], radius = 0.04) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.1)
  parent.add(part(new THREE.TubeGeometry(curve, 32, radius, 12), material))
}

