import * as THREE from 'three'
import { RIG_KEY, type RigMeta } from '../../models3D/types'

// ============================================================
// Animation des modèles 3D générés (bras robot, convoyeurs).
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
}

export interface MachineRig {
  readonly info: RigInfo
  // L'animation ne tourne que si la machine est en marche
  setRunning(running: boolean): void
  // Convoyeur réglable : hauteur du dessus de bande (m)
  setHeight(height: number): void
  // Convoyeur : vitesse de bande en m/s (négative = sens inverse)
  // Robot : vitesse en % (100 = normale)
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

export function createRig(root: THREE.Object3D, clips: THREE.AnimationClip[]): MachineRig | null {
  const meta = findRigMeta(root)
  if (!meta) return null

  let running = false

  // ---------------- Clip d'animation (robot) ----------------
  const clip = clips.find((c) => c.name === meta.clip) ?? clips[0]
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

  const info: RigInfo = { kind: meta.kind, variant: meta.variant }
  if (heightMeta && body) info.height = { min: heightMeta.min, max: heightMeta.max, default: heightMeta.default }
  if (beltTextures.size > 0) info.speed = beltSpeed

  return {
    info,

    setRunning(value) {
      running = value
      if (action) action.paused = !value
    },

    setHeight(value) {
      if (!heightMeta || !body) return
      const h = THREE.MathUtils.clamp(value, heightMeta.min, heightMeta.max)
      body.position.y = h
      for (const leg of legs) leg.scale.y = Math.max(0.001, h + heightMeta.topOffset - heightMeta.legBase)
    },

    setSpeed(value) {
      if (!Number.isFinite(value)) return
      if (beltTextures.size > 0) beltSpeed = value
      if (action) action.timeScale = Math.max(0, value) / 100
    },

    update(delta) {
      if (!running) return
      mixer?.update(delta)
      for (const texture of beltTextures) {
        texture.offset.x = (texture.offset.x - beltSpeed * uvPerMeter * delta) % 1
      }
    },

    dispose() {
      mixer?.stopAllAction()
      mixer?.uncacheRoot(root)
    },
  }
}
