import {
  FINGER_CLOSED,
  ROBOT_GEOMETRY,
  WORKPIECE,
  describeIkError,
  lerpJoints,
  solveIK,
  type Joints,
  type Vec3,
} from './robotKinematics'

// ============================================================
// Programme de prise-dépose du bras robot.
// Les points sont exprimés dans le repère du robot (X devant, Y haut, Z côté) :
// déplacer ou tourner le robot dans l'usine emporte son programme avec lui.
// « Y » est la hauteur de la surface où la pièce est posée (dessus d'un convoyeur…).
//
// Le programme est enregistré dans les configurations de la machine
// (une configuration par valeur), sans changement de base de données.
// ============================================================

export interface RobotProgram {
  pick: Vec3
  pickYaw: number // orientation de la pièce à la prise (°)
  place: Vec3
  placeYaw: number // orientation de la pièce à la dépose (°)
  approach: number // hauteur d'approche au-dessus des points (m)
}

export type ProgramKey = 'pickX' | 'pickY' | 'pickZ' | 'pickYaw' | 'placeX' | 'placeY' | 'placeZ' | 'placeYaw' | 'approach'

export interface ProgramField {
  key: ProgramKey
  name: string // nom de la configuration enregistrée
  label: string
  unit: string
  min: number
  max: number
  step: number
  default: number
}

const REACH = 1.6

export const PROGRAM_FIELDS: ProgramField[] = [
  { key: 'pickX', name: 'Prise X', label: 'X (avant)', unit: 'm', min: -REACH, max: REACH, step: 0.01, default: 0.52 },
  { key: 'pickY', name: 'Prise Y', label: 'Y (hauteur)', unit: 'm', min: 0, max: 2, step: 0.01, default: 0.85 },
  { key: 'pickZ', name: 'Prise Z', label: 'Z (côté)', unit: 'm', min: -REACH, max: REACH, step: 0.01, default: -0.74 },
  { key: 'pickYaw', name: 'Prise rotation', label: 'Orientation', unit: '°', min: -180, max: 180, step: 5, default: 0 },
  { key: 'placeX', name: 'Dépose X', label: 'X (avant)', unit: 'm', min: -REACH, max: REACH, step: 0.01, default: 0.52 },
  { key: 'placeY', name: 'Dépose Y', label: 'Y (hauteur)', unit: 'm', min: 0, max: 2, step: 0.01, default: 0.85 },
  { key: 'placeZ', name: 'Dépose Z', label: 'Z (côté)', unit: 'm', min: -REACH, max: REACH, step: 0.01, default: 0.74 },
  { key: 'placeYaw', name: 'Dépose rotation', label: 'Orientation', unit: '°', min: -180, max: 180, step: 5, default: 90 },
  { key: 'approach', name: 'Approche', label: 'Hauteur d\'approche', unit: 'm', min: 0.05, max: 0.6, step: 0.01, default: 0.15 },
]

export const PROGRAM_CONFIG_NAMES = PROGRAM_FIELDS.map((f) => f.name)

export type FlatProgram = Record<ProgramKey, number>

export function defaultFlatProgram(): FlatProgram {
  return Object.fromEntries(PROGRAM_FIELDS.map((f) => [f.key, f.default])) as FlatProgram
}

export function toProgram(flat: FlatProgram): RobotProgram {
  return {
    pick: { x: flat.pickX, y: flat.pickY, z: flat.pickZ },
    pickYaw: flat.pickYaw,
    place: { x: flat.placeX, y: flat.placeY, z: flat.placeZ },
    placeYaw: flat.placeYaw,
    approach: flat.approach,
  }
}

export function defaultProgram(): RobotProgram {
  return toProgram(defaultFlatProgram())
}

// Lit le programme dans les configurations d'une machine (valeurs manquantes = défaut)
export function programFromConfigurations(configurations: { name: string; value: number }[]): FlatProgram {
  const flat = defaultFlatProgram()
  for (const field of PROGRAM_FIELDS) {
    const config = configurations.find((c) => c.name.trim().toLowerCase() === field.name.toLowerCase())
    if (config && Number.isFinite(config.value)) flat[field.key] = config.value
  }
  return flat
}

// Configurations par défaut d'un bras robot (catalogue)
export function programDefaultConfigurations() {
  return PROGRAM_FIELDS.map((f) => ({ name: f.name, value: f.default, unit: f.unit, minValue: f.min, maxValue: f.max }))
}

// Point de serrage (centre de la pièce) pour une surface donnée
export function gripPoint(surface: Vec3, lift = 0): Vec3 {
  return { x: surface.x, y: surface.y + WORKPIECE.height / 2 + lift, z: surface.z }
}

export interface ProgramCheck {
  pick: string // '' si atteignable, sinon le message d'erreur
  place: string
  ok: boolean
}

export function checkProgram(program: RobotProgram): ProgramCheck {
  const test = (surface: Vec3, yaw: number) => {
    for (const lift of [0, program.approach]) {
      const result = solveIK(gripPoint(surface, lift), yaw)
      if (!result.ok) return describeIkError(result.reason)
    }
    return ''
  }
  const pick = test(program.pick, program.pickYaw)
  const place = test(program.place, program.placeYaw)
  return { pick, place, ok: !pick && !place }
}

// ============================================================
// CYCLE : suite de segments joués en boucle par le rig du robot
// ============================================================

export type CycleEvent = 'grab' | 'release' | 'feed' | 'consume'

export interface Segment {
  duration: number // secondes à 100 % de vitesse
  kind: 'joint' | 'linear' | 'hold'
  from: Joints
  to: Joints
  // Segments linéaires : trajectoire du point de serrage (descente / remontée verticale)
  fromPoint?: Vec3
  toPoint?: Vec3
  yaw?: number
  grip: [number, number] // position d'un doigt au début / à la fin du segment
  startEvent?: CycleEvent
  endEvent?: CycleEvent
}

export const HOME: Joints = [0, -10, 20, 0, -100, 0]

export function buildCycle(program: RobotProgram, start: Joints = HOME): Segment[] | null {
  if (!checkProgram(program).ok) return null

  const open = ROBOT_GEOMETRY.fingerOpen
  const closed = FINGER_CLOSED
  const pickLow = gripPoint(program.pick)
  const pickHigh = gripPoint(program.pick, program.approach)
  const placeLow = gripPoint(program.place)
  const placeHigh = gripPoint(program.place, program.approach)

  const ik = (p: Vec3, yaw: number) => solveIK(p, yaw).joints
  const qPickLow = ik(pickLow, program.pickYaw)
  const qPickHigh = ik(pickHigh, program.pickYaw)
  const qPlaceLow = ik(placeLow, program.placeYaw)
  const qPlaceHigh = ik(placeHigh, program.placeYaw)

  // Durée des grands mouvements proportionnelle à l'amplitude de la tourelle
  const travel = (a: Joints, b: Joints) => {
    const sweep = Math.max(...a.map((v, i) => Math.abs(lerpJoints(a, b, 1)[i]! - v)))
    return Math.min(2.4, Math.max(0.8, sweep / 90))
  }
  const linear = (from: Vec3, to: Vec3) => Math.max(0.35, (Math.abs(to.y - from.y) / 0.15) * 0.55)

  return [
    { kind: 'joint', duration: travel(start, qPickHigh), from: start, to: qPickHigh, grip: [open, open] },
    { kind: 'linear', duration: linear(pickHigh, pickLow), from: qPickHigh, to: qPickLow, fromPoint: pickHigh, toPoint: pickLow, yaw: program.pickYaw, grip: [open, open] },
    { kind: 'hold', duration: 0.35, from: qPickLow, to: qPickLow, grip: [open, closed], endEvent: 'grab' },
    { kind: 'linear', duration: linear(pickLow, pickHigh), from: qPickLow, to: qPickHigh, fromPoint: pickLow, toPoint: pickHigh, yaw: program.pickYaw, grip: [closed, closed] },
    { kind: 'joint', duration: travel(qPickHigh, qPlaceHigh), from: qPickHigh, to: qPlaceHigh, grip: [closed, closed], startEvent: 'feed' },
    { kind: 'linear', duration: linear(placeHigh, placeLow), from: qPlaceHigh, to: qPlaceLow, fromPoint: placeHigh, toPoint: placeLow, yaw: program.placeYaw, grip: [closed, closed] },
    { kind: 'hold', duration: 0.35, from: qPlaceLow, to: qPlaceLow, grip: [closed, open], startEvent: 'release' },
    { kind: 'linear', duration: linear(placeLow, placeHigh), from: qPlaceLow, to: qPlaceHigh, fromPoint: placeLow, toPoint: placeHigh, yaw: program.placeYaw, grip: [open, open] },
    { kind: 'joint', duration: travel(qPlaceHigh, HOME), from: qPlaceHigh, to: HOME, grip: [open, open] },
    { kind: 'hold', duration: 0.6, from: HOME, to: HOME, grip: [open, open], endEvent: 'consume' },
  ]
}

export function smoothstep(t: number) {
  return t * t * (3 - 2 * t)
}

// Pose du robot à l'instant t d'un segment (0 → 1)
export function segmentPose(segment: Segment, t: number): { joints: Joints; finger: number } {
  const e = smoothstep(Math.min(1, Math.max(0, t)))
  const finger = segment.grip[0] + (segment.grip[1] - segment.grip[0]) * e

  if (segment.kind === 'linear' && segment.fromPoint && segment.toPoint) {
    const p = {
      x: segment.fromPoint.x + (segment.toPoint.x - segment.fromPoint.x) * e,
      y: segment.fromPoint.y + (segment.toPoint.y - segment.fromPoint.y) * e,
      z: segment.fromPoint.z + (segment.toPoint.z - segment.fromPoint.z) * e,
    }
    const result = solveIK(p, segment.yaw ?? 0)
    if (result.ok) return { joints: result.joints, finger }
  }

  return { joints: lerpJoints(segment.from, segment.to, e), finger }
}
