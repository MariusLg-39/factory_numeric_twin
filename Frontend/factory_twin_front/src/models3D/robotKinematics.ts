// ============================================================
// Cinématique du bras robot 6 axes généré par robotArm.ts.
// Fichier sans dépendance (ni three.js, ni DOM) : utilisable dans
// l'éditeur, le catalogue et les tests.
//
// Repère du robot (identique au nœud racine « BrasRobot ») :
//   X = devant le robot, Y = vers le haut, Z = côté (règle de la main droite)
//   origine = centre de la base, au sol. Unité : mètre.
// ============================================================

// ---------------- Géométrie (doit rester cohérente avec robotArm.ts) ----------------
export const ROBOT_GEOMETRY = {
  baseHeight: 0.16, // Base -> Axe1
  shoulderOffset: 0.08, // Axe1 -> Axe2, radial
  shoulderHeight: 0.45, // Axe1 -> Axe2, vertical
  upperArm: 0.7, // Axe2 -> Axe3
  forearm: 0.13 + 0.52, // Axe3 -> Axe4 -> Axe5
  // Axe5 -> point de serrage (centre des patins des doigts) : 0,075 + 0,016 + 0,13
  tool: 0.075 + 0.016 + 0.13,
  fingerOpen: 0.055, // position Z d'un doigt, pince ouverte
  // Distance doigt -> face intérieure du patin (patin à 11 mm de l'axe du doigt, 6 mm d'épaisseur)
  fingerPadInset: 0.011 + 0.003,
}

// Butées articulaires (degrés)
export const JOINT_LIMITS: [number, number][] = [
  [-185, 185], // A1 tourelle
  [-110, 85], // A2 épaule
  [-155, 140], // A3 coude
  [-185, 185], // A4 avant-bras
  [-130, 130], // A5 poignet
  [-360, 360], // A6 bride
]

// Pièce manipulée (boîtier / plateau de puces) : dimensions en mètres
export const WORKPIECE = { width: 0.04, depth: 0.09, height: 0.06 }

// Position Z d'un doigt quand la pince serre la pièce
export const FINGER_CLOSED = WORKPIECE.width / 2 + ROBOT_GEOMETRY.fingerPadInset

export type Joints = [number, number, number, number, number, number] // A1..A6 en degrés

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface IkResult {
  joints: Joints
  ok: boolean
  reason?: 'trop-loin' | 'trop-pres' | 'butee'
}

const RAD = Math.PI / 180
const DEG = 180 / Math.PI

export function normalizeAngle(deg: number): number {
  let a = ((deg + 180) % 360 + 360) % 360 - 180
  if (a === -180) a = 180
  return a
}

// Position de l'épaule (axe 2) dans le plan vertical du bras : [radial, hauteur]
function shoulder(): [number, number] {
  const g = ROBOT_GEOMETRY
  return [g.shoulderOffset, g.baseHeight + g.shoulderHeight]
}

// ============================================================
// Cinématique inverse : pince verticale (outil vers le bas),
// point de serrage sur la cible, pièce tournée de « yaw » degrés
// autour de la verticale (repère du robot).
// ============================================================
export function solveIK(target: Vec3, yaw = 0): IkResult {
  const g = ROBOT_GEOMETRY
  const radial = Math.hypot(target.x, target.z)

  // Tourelle : le bras se tourne vers la cible
  const a1 = radial < 1e-6 ? 0 : Math.atan2(-target.z, target.x) * DEG

  // Centre du poignet : au-dessus du point de serrage (outil vertical)
  const [sr, sy] = shoulder()
  const dr = radial - sr
  const dy = target.y + g.tool - sy
  const d = Math.hypot(dr, dy)
  const l1 = g.upperArm
  const l2 = g.forearm

  let reason: IkResult['reason']
  let dist = d
  if (d > l1 + l2 - 1e-6) {
    reason = 'trop-loin'
    dist = l1 + l2 - 1e-6
  } else if (d < Math.abs(l1 - l2) + 1e-6) {
    reason = 'trop-pres'
    dist = Math.abs(l1 - l2) + 1e-6
  }

  // Triangle épaule / coude / poignet, coude vers le haut
  const gamma = Math.atan2(dy, dr)
  const beta = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist))))
  const phi1 = gamma + beta // angle absolu du bras
  const ex = l1 * Math.cos(phi1)
  const ey = l1 * Math.sin(phi1)
  const wx = dist * Math.cos(gamma)
  const wy = dist * Math.sin(gamma)
  const phi2 = Math.atan2(wy - ey, wx - ex) // angle absolu de l'avant-bras

  const a2 = phi1 * DEG - 90
  const a3 = (phi2 - phi1) * DEG + 90
  const a5 = -90 - phi2 * DEG
  // Outil vers le bas : la bride compense la rotation de la tourelle
  const a6 = normalizeAngle(a1 - yaw)

  const joints: Joints = [a1, a2, a3, 0, a5, a6]
  if (!reason && joints.some((v, i) => v < JOINT_LIMITS[i]![0] || v > JOINT_LIMITS[i]![1])) reason = 'butee'

  return { joints, ok: !reason, reason }
}

// ============================================================
// Cinématique directe (point de serrage), pour les tests et les contrôles
// ============================================================
export function forwardKinematics(joints: Joints): Vec3 {
  const g = ROBOT_GEOMETRY
  const [a1, a2, a3, , a5] = joints.map((v) => v * RAD) as Joints
  const [sr, sy] = shoulder()
  const phi1 = Math.PI / 2 + a2
  const phi2 = a2 + a3
  const phi3 = a2 + a3 + a5

  const r = sr + g.upperArm * Math.cos(phi1) + g.forearm * Math.cos(phi2) + g.tool * Math.cos(phi3)
  const y = sy + g.upperArm * Math.sin(phi1) + g.forearm * Math.sin(phi2) + g.tool * Math.sin(phi3)
  return { x: r * Math.cos(a1), y, z: -r * Math.sin(a1) }
}

// Portée horizontale maximale à une hauteur donnée (point de serrage, outil vertical)
export function maxReachAt(height: number): number {
  const g = ROBOT_GEOMETRY
  const [sr, sy] = shoulder()
  const dy = height + g.tool - sy
  const span = g.upperArm + g.forearm
  if (Math.abs(dy) >= span) return 0
  return sr + Math.sqrt(span * span - dy * dy)
}

export function describeIkError(reason: IkResult['reason']): string {
  switch (reason) {
    case 'trop-loin':
      return 'Hors de portée : point trop éloigné du robot.'
    case 'trop-pres':
      return 'Point trop proche de la base du robot.'
    case 'butee':
      return 'Position impossible : une articulation atteint sa butée.'
    default:
      return ''
  }
}

// Interpolation angulaire par le chemin le plus court (A1, A6)
export function lerpJoints(a: Joints, b: Joints, t: number): Joints {
  return a.map((v, i) => {
    let delta = b[i]! - v
    if (i === 0 || i === 5) delta = normalizeAngle(delta)
    return v + delta * t
  }) as Joints
}
