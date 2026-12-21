import * as THREE from 'three'
import { RIG_KEY, type LampMeta, type RigMeta } from '../../models3D/types'
import type { ProgramCheck, RobotProgram } from '../../models3D/robotProgram'
import { RobotController, hasRobotNodes } from './robotRig'

// ============================================================
// Animation des modèles 3D générés (bras robot, convoyeurs, équipements).
// Les métadonnées sont lues dans les « extras » glTF du nœud racine.
// Un modèle .glb quelconque (sans métadonnées) n'a pas de rig :
// il est simplement affiché.
// ============================================================

export interface HeightRange {
  min: number
  max: number
  default: number
}

export interface RigInfo {
  kind: RigMeta['kind']
  variant?: RigMeta['variant']
  height?: HeightRange // présent si la hauteur est réglable
  speed?: number // présent pour les convoyeurs (m/s par défaut)
  programmable?: boolean // bras robot : programme de prise-dépose
  lamps?: boolean // colonne lumineuse qui suit le statut
}

export interface RobotRigControls {
  setProgram(program: RobotProgram): void
  setTargetsVisible(visible: boolean): void
  readonly status: ProgramCheck
}

export interface MachineRig {
  readonly info: RigInfo
  // Objets à ajouter à côté du modèle, dans le même repère (pièces, repères du robot)
  readonly overlay: THREE.Object3D | null
  readonly robot: RobotRigControls | null
  // Statut de la machine : l'animation ne tourne que « En marche », les voyants suivent le statut
  setStatus(status: string): void
  // Convoyeur réglable : hauteur du dessus de bande (m)
  setHeight(height: number): void
  // Convoyeur : vitesse de bande en m/s (négative = sens inverse)
  // Robot / équipement : vitesse en % (100 = normale)
  setSpeed(speed: number): void
  update(delta: number): void
  dispose(): void
}

export function findRigMeta(root: THREE.Object3D): RigMeta | null {
  let meta: RigMeta | null = null
  root.traverse((object) => {
    const candidate = object.userData?.[RIG_KEY] as RigMeta | undefined
    if (!meta && candidate?.kind) meta = candidate
  })
  return meta
}

const AXIS = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) }

export function createRig(root: THREE.Object3D, clips: THREE.AnimationClip[]): MachineRig | null {
  const meta = findRigMeta(root)
  if (!meta) return null

  let status = 'Stopped'
  let running = false
  let timeScale = 1
  let elapsed = 0

  // ---------------- Bras robot : programme de prise-dépose ----------------
  const robot = meta.kind === 'robot-arm' && hasRobotNodes(root) ? new RobotController(root) : null

  // ---------------- Clip d'animation (autres modèles animés) ----------------
  const clip = robot ? undefined : (clips.find((c) => c.name === meta.clip) ?? clips[0])
  const mixer = clip ? new THREE.AnimationMixer(root) : null
  const action = mixer && clip ? mixer.clipAction(clip) : null
  if (action) {
    action.play()
    action.paused = true
  }

  // ---------------- Bande (convoyeurs) ----------------
  const beltTextures = new Set<THREE.Texture>()
  if (meta.beltMaterial) {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh
      if (!mesh.isMesh) return
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const material of materials) {
        const map = (material as THREE.MeshStandardMaterial).map
        if (material.name === meta.beltMaterial && map) {
          map.wrapS = THREE.RepeatWrapping
          beltTextures.add(map)
        }
      }
    })
  }
  const uvPerMeter = meta.uvPerMeter ?? 1
  let beltSpeed = meta.speed ?? 0

  // ---------------- Hauteur réglable ----------------
  const heightMeta = meta.height
  const body = heightMeta ? root.getObjectByName(heightMeta.bodyNode) : undefined
  const legs: THREE.Object3D[] = []
  if (heightMeta) {
    root.traverse((object) => {
      if (object.name.startsWith(heightMeta.legPrefix)) legs.push(object)
    })
  }

  // ---------------- Équipements : pièces tournantes, va-et-vient, voyants ----------------
  const spinners = (meta.spinners ?? [])
    .map((s) => ({ ...s, object: root.getObjectByName(s.node) }))
    .filter((s): s is typeof s & { object: THREE.Object3D } => !!s.object)

  const sliders = (meta.sliders ?? [])
    .map((s) => ({ ...s, object: root.getObjectByName(s.node), rest: 0 }))
    .filter((s): s is typeof s & { object: THREE.Object3D } => !!s.object)
  for (const s of sliders) s.rest = s.object.position[s.axis]

  const lamps = collectLamps(root, meta.lamps ?? [])

  function refreshLamps() {
    const blinkOn = Math.floor(elapsed * 2) % 2 === 0
    for (const lamp of lamps) {
      const on = lamp.meta.statuses.includes(status) && (!lamp.meta.blink?.includes(status) || blinkOn)
      for (const material of lamp.materials) {
        material.emissive.setHex(on ? lamp.meta.color : 0x000000)
        material.emissiveIntensity = on ? 2.2 : 0
      }
    }
  }

  const info: RigInfo = { kind: meta.kind, variant: meta.variant }
  if (heightMeta && body) info.height = { min: heightMeta.min, max: heightMeta.max, default: heightMeta.default }
  if (beltTextures.size > 0) info.speed = beltSpeed
  if (robot) info.programmable = true
  if (lamps.length > 0) info.lamps = true

  refreshLamps()

  return {
    info,
    overlay: robot?.overlay ?? null,
    robot,

    setStatus(value) {
      status = value
      running = value === 'Running'
      if (action) action.paused = !running
      refreshLamps()
    },

    setHeight(value) {
      if (!heightMeta || !body) return
      const h = THREE.MathUtils.clamp(value, heightMeta.min, heightMeta.max)
      body.position.y = h
      for (const leg of legs) leg.scale.y = Math.max(0.001, h + heightMeta.topOffset - heightMeta.legBase)
    },

    setSpeed(value) {
      if (!Number.isFinite(value)) return
      if (beltTextures.size > 0) {
        beltSpeed = value
        return
      }
      timeScale = Math.max(0, value) / 100
      if (action) action.timeScale = timeScale
      if (robot) robot.timeScale = timeScale
    },

    update(delta) {
      elapsed += delta
      if (lamps.some((l) => l.meta.blink?.length)) refreshLamps()
      if (!running) return

      mixer?.update(delta)
      robot?.update(delta)
      for (const texture of beltTextures) {
        texture.offset.x = (texture.offset.x - beltSpeed * uvPerMeter * delta) % 1
      }
      for (const s of spinners) s.object.rotateOnAxis(AXIS[s.axis], s.speed * timeScale * delta)
      for (const s of sliders) {
        s.object.position[s.axis] = s.rest + Math.sin((elapsed * timeScale * Math.PI * 2) / s.period) * s.amplitude
      }
    },

    dispose() {
      mixer?.stopAllAction()
      mixer?.uncacheRoot(root)
      robot?.dispose()
    },
  }
}

// Matériaux des voyants (clonés : un voyant allumé n'éclaire pas les autres machines)
function collectLamps(root: THREE.Object3D, metas: LampMeta[]) {
  const lamps = metas.map((meta) => ({ meta, materials: [] as THREE.MeshStandardMaterial[] }))
  if (lamps.length === 0) return lamps

  root.traverse((object) => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material)) return
    const name = (mesh.material as THREE.Material).name
    const lamp = lamps.find((l) => l.meta.material === name)
    if (!lamp) return
    const material = (mesh.material as THREE.MeshStandardMaterial).clone()
    mesh.material = material
    lamp.materials.push(material)
  })
  return lamps.filter((l) => l.materials.length > 0)
}
