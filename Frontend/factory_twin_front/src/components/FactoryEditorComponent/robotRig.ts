import * as THREE from 'three'
import { WORKPIECE, type Joints } from '../../models3D/robotKinematics'
import {
  HOME,
  buildCycle,
  checkProgram,
  defaultProgram,
  gripPoint,
  segmentPose,
  type CycleEvent,
  type ProgramCheck,
  type RobotProgram,
  type Segment,
} from '../../models3D/robotProgram'

// ============================================================
// Pilotage du bras robot dans l'éditeur : joue en boucle le programme
// de prise-dépose (cinématique inverse), transporte une pièce et
// affiche les points de prise / dépose quand le robot est sélectionné.
// Fonctionne aussi avec les bras générés avant cette version
// (seuls les nœuds Axe1…Axe6 et les doigts sont utilisés).
// ============================================================

const AXES: [string, THREE.Vector3][] = [
  ['Axe1', new THREE.Vector3(0, 1, 0)],
  ['Axe2', new THREE.Vector3(0, 0, 1)],
  ['Axe3', new THREE.Vector3(0, 0, 1)],
  ['Axe4', new THREE.Vector3(1, 0, 0)],
  ['Axe5', new THREE.Vector3(0, 0, 1)],
  ['Axe6', new THREE.Vector3(1, 0, 0)],
]

const PICK_COLOR = 0x2f9e44
const PLACE_COLOR = 0x1c7ed6
const ERROR_COLOR = 0xe03131

export function hasRobotNodes(root: THREE.Object3D) {
  return AXES.every(([name]) => root.getObjectByName(name)) && !!root.getObjectByName('Pince')
}

export class RobotController {
  // Groupe ajouté par la scène à côté du modèle (même repère) : pièces + repères
  readonly overlay = new THREE.Group()

  private readonly joints: THREE.Object3D[]
  private readonly fingers: { node: THREE.Object3D; side: number }[] = []
  private readonly gripper: THREE.Object3D
  private readonly root: THREE.Object3D

  private program: RobotProgram = defaultProgram()
  private check: ProgramCheck = checkProgram(this.program)
  private cycle: Segment[] | null = null
  private segmentIndex = 0
  private segmentTime = 0
  private current: Joints = [...HOME]
  private finger = 0.055

  private readonly pieces: THREE.Mesh[]
  private waiting: THREE.Mesh | null = null // pièce sur le point de prise
  private held: THREE.Mesh | null = null // pièce dans la pince
  private placed: THREE.Mesh | null = null // pièce déposée

  private readonly markers: { pick: THREE.Group; place: THREE.Group }
  private readonly path: THREE.Line

  timeScale = 1

  constructor(root: THREE.Object3D) {
    this.root = root
    this.joints = AXES.map(([name]) => root.getObjectByName(name)!)
    this.gripper = root.getObjectByName('Pince')!
    for (const [name, side] of [
      ['DoigtGauche', 1],
      ['DoigtDroit', -1],
    ] as const) {
      const node = root.getObjectByName(name)
      if (node) this.fingers.push({ node, side })
    }

    this.overlay.name = 'ProgrammeRobot'
    this.pieces = [createPiece(), createPiece()]
    for (const piece of this.pieces) this.overlay.add(piece)

    this.markers = { pick: createMarker(PICK_COLOR), place: createMarker(PLACE_COLOR) }
    this.overlay.add(this.markers.pick, this.markers.place)

    this.path = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: 0x495057, dashSize: 0.05, gapSize: 0.04, depthTest: false }),
    )
    this.path.renderOrder = 10
    this.overlay.add(this.path)

    this.setTargetsVisible(false)
    this.restart()
  }

  get status(): ProgramCheck {
    return this.check
  }

  setProgram(program: RobotProgram) {
    // Même programme (ex : configurations rechargées) : on ne relance pas le cycle
    if (JSON.stringify(program) === JSON.stringify(this.program) && this.cycle) return
    this.program = program
    this.check = checkProgram(program)
    this.updateMarkers()
    this.restart()
  }

  setTargetsVisible(visible: boolean) {
    this.markers.pick.visible = visible
    this.markers.place.visible = visible
    this.path.visible = visible
  }

  // Repart du début du cycle depuis la pose actuelle (pas de saut)
  private restart() {
    this.cycle = buildCycle(this.program, this.current)
    this.segmentIndex = 0
    this.segmentTime = 0
    this.resetPieces()
    this.applyPose(this.current, this.finger)
  }

  private resetPieces() {
    for (const piece of this.pieces) {
      this.overlay.attach(piece)
      piece.visible = false
    }
    this.held = null
    this.placed = null
    this.waiting = this.check.pick ? null : this.pieces[0]!
    if (this.waiting) this.putOnPoint(this.waiting, 'pick')
  }

  private putOnPoint(piece: THREE.Mesh, where: 'pick' | 'place') {
    const surface = where === 'pick' ? this.program.pick : this.program.place
    const yaw = where === 'pick' ? this.program.pickYaw : this.program.placeYaw
    const p = gripPoint(surface)
    if (piece.parent !== this.overlay) this.overlay.attach(piece)
    piece.position.set(p.x, p.y, p.z)
    piece.rotation.set(0, THREE.MathUtils.degToRad(yaw), 0)
    piece.visible = true
  }

  private handleEvent(event: CycleEvent | undefined) {
    if (!event) return
    switch (event) {
      case 'grab':
        if (this.waiting) {
          this.root.updateMatrixWorld(true)
          this.overlay.updateMatrixWorld(true)
          this.gripper.attach(this.waiting)
          this.held = this.waiting
          this.waiting = null
        }
        break
      case 'feed': {
        // Une nouvelle pièce arrive sur le point de prise (alimentation)
        const free = this.pieces.find((p) => p !== this.held && p !== this.placed)
        if (free) {
          this.waiting = free
          this.putOnPoint(free, 'pick')
        }
        break
      }
      case 'release':
        if (this.held) {
          this.placed = this.held
          this.held = null
          this.putOnPoint(this.placed, 'place')
        }
        break
      case 'consume':
        // La pièce déposée part vers le poste suivant
        if (this.placed) {
          this.placed.visible = false
          this.placed = null
        }
        break
    }
  }

  update(delta: number) {
    if (!this.cycle) return

    let remaining = delta * this.timeScale
    // Boucle : plusieurs segments peuvent être franchis en une image (vitesse élevée)
    for (let guard = 0; guard < 20 && remaining > 0; guard++) {
      const cycle: Segment[] | null = this.cycle
      if (!cycle) return
      const segment = cycle[this.segmentIndex]!
      if (this.segmentTime === 0) this.handleEvent(segment.startEvent)

      const left = segment.duration - this.segmentTime
      if (remaining < left) {
        this.segmentTime += remaining
        remaining = 0
      } else {
        remaining -= left
        this.segmentTime = segment.duration
        const { joints, finger } = segmentPose(segment, 1)
        this.applyPose(joints, finger)
        this.handleEvent(segment.endEvent)
        this.segmentTime = 0
        this.segmentIndex = (this.segmentIndex + 1) % cycle.length
        if (this.segmentIndex === 0) {
          // Nouveau cycle : départ de la position de repos
          this.cycle = buildCycle(this.program, this.current)
          if (!this.cycle) return
        }
      }
    }

    if (!this.cycle) return
    const segment = this.cycle[this.segmentIndex]!
    const { joints, finger } = segmentPose(segment, this.segmentTime / segment.duration)
    this.applyPose(joints, finger)
  }

  private applyPose(joints: Joints, finger: number) {
    this.current = [...joints]
    this.finger = finger
    this.joints.forEach((node, i) => node.quaternion.setFromAxisAngle(AXES[i]![1], THREE.MathUtils.degToRad(joints[i]!)))
    for (const { node, side } of this.fingers) node.position.z = side * finger
  }

  private updateMarkers() {
    const { pick, place } = this.program
    placeMarker(this.markers.pick, pick, this.program.pickYaw, this.check.pick ? ERROR_COLOR : PICK_COLOR)
    placeMarker(this.markers.place, place, this.program.placeYaw, this.check.place ? ERROR_COLOR : PLACE_COLOR)

    const a = gripPoint(pick, this.program.approach)
    const b = gripPoint(place, this.program.approach)
    this.path.geometry.dispose()
    this.path.geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(pick.x, pick.y, pick.z),
      new THREE.Vector3(a.x, a.y, a.z),
      new THREE.Vector3(b.x, b.y, b.z),
      new THREE.Vector3(place.x, place.y, place.z),
    ])
    this.path.computeLineDistances()
  }

  dispose() {
    const objects = new Set<THREE.Object3D>([this.overlay, ...this.pieces])
    for (const object of objects) {
      object.removeFromParent()
      object.traverse((child) => {
        const mesh = child as THREE.Mesh
        mesh.geometry?.dispose()
        const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
        materials.forEach((m) => m.dispose())
      })
    }
  }
}

// Plateau de puces : boîtier gris, dessus vert (substrat) pour lire l'orientation
function createPiece(): THREE.Mesh {
  const { width, depth, height } = WORKPIECE
  // Largeur selon Z (axe des doigts), longueur selon X
  const geometry = new THREE.BoxGeometry(depth, height, width)
  const side = new THREE.MeshStandardMaterial({ color: 0x5c636a, roughness: 0.6, metalness: 0.2 })
  const top = new THREE.MeshStandardMaterial({ color: 0x2b8a3e, roughness: 0.45, metalness: 0.1 })
  const mesh = new THREE.Mesh(geometry, [side, side, top, side, side, side])
  mesh.name = 'Piece'
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.visible = false
  return mesh
}

function createMarker(color: number): THREE.Group {
  const group = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthTest: false })

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.085, 40), material)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.003
  ring.renderOrder = 11
  group.add(ring)

  // Flèche d'orientation de la pièce
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 3), material)
  arrow.rotation.z = -Math.PI / 2
  arrow.position.set(0.11, 0.004, 0)
  arrow.renderOrder = 11
  group.add(arrow)

  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.25, 6), material)
  pin.position.y = 0.125
  pin.renderOrder = 11
  group.add(pin)
  return group
}

function placeMarker(marker: THREE.Group, p: { x: number; y: number; z: number }, yaw: number, color: number) {
  marker.position.set(p.x, p.y, p.z)
  marker.rotation.set(0, THREE.MathUtils.degToRad(yaw), 0)
  marker.traverse((child) => {
    const material = (child as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined
    material?.color?.setHex(color)
  })
}
