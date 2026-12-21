import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { createRig, type MachineRig, type RigInfo } from './machineRigs'
import type { Machine, MachinePlacement } from '@/services/machineService'
import type { ProgramCheck, RobotProgram } from '../../models3D/robotProgram'

// ============================================================
// Scène 3D de l'usine : sol, machines, sélection et déplacement.
// Aucune dépendance à Vue : le composant pilote cette classe.
// ============================================================

export type TransformMode = 'translate' | 'rotate'

export interface Point3 {
  x: number
  y: number
  z: number
}

export interface FactorySceneCallbacks {
  onSelect: (machineId: string | null) => void
  // Pendant le déplacement (mise à jour du panneau en direct)
  onTransformChange: (machineId: string, placement: MachinePlacement) => void
  // Fin du déplacement (enregistrement)
  onTransformEnd: (machineId: string, placement: MachinePlacement) => void
  // Modèle 3D animable chargé (bras robot, convoyeur…)
  onRigReady?: (machineId: string, info: RigInfo) => void
}

interface MachineEntry {
  machine: Machine
  root: THREE.Group // porte la position / rotation / échelle de la machine
  content: THREE.Object3D // modèle 3D ou boîte de remplacement
  label: CSS2DObject
  rig: MachineRig | null // animation / réglages du modèle (null pour un .glb quelconque)
}

const FLOOR_SIZE = 80 // mètres
const PLACEHOLDER_COLOR = 0xb5b0a4
const SELECTION_COLOR = 0xd9480f
const DEG = Math.PI / 180

export class FactoryScene {
  private readonly container: HTMLElement
  private readonly callbacks: FactorySceneCallbacks

  private readonly renderer: THREE.WebGLRenderer
  private readonly labelRenderer: CSS2DRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera: THREE.PerspectiveCamera
  private readonly orbit: OrbitControls
  private readonly transform: TransformControls
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointer = new THREE.Vector2()
  private readonly loader = new GLTFLoader()
  private readonly resizeObserver: ResizeObserver
  private selectionBox: THREE.BoxHelper | null = null

  private readonly entries = new Map<string, MachineEntry>()
  private selectedId: string | null = null
  private pointerDownAt: { x: number; y: number } | null = null
  private snap = true
  private frameId = 0
  private disposed = false
  private readonly timer = new THREE.Timer()
  private readonly spawning = new Map<string, number>() // machineId -> temps écoulé (s)
  private readonly floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private animationsEnabled = true
  private floor!: THREE.Mesh
  // Choix d'un point dans la scène (programme du robot)
  private pointPick: { resolve: (point: Point3 | null) => void; exclude: string } | null = null
  private readonly pickCursor = new THREE.Mesh(
    new THREE.SphereGeometry(0.03, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xe8590c, depthTest: false }),
  )

  constructor(container: HTMLElement, callbacks: FactorySceneCallbacks) {
    this.container = container
    this.callbacks = callbacks

    const { clientWidth: width, clientHeight: height } = container

    // Rendu WebGL
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(width, height)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    container.appendChild(this.renderer.domElement)

    // Rendu des étiquettes HTML (noms des machines)
    this.labelRenderer = new CSS2DRenderer()
    this.labelRenderer.setSize(width, height)
    this.labelRenderer.domElement.classList.add('label-layer')
    container.appendChild(this.labelRenderer.domElement)

    // Caméra
    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000)
    this.camera.position.set(18, 16, 22)

    // Navigation (clic gauche : tourner, clic droit : déplacer, molette : zoom)
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement)
    this.orbit.enableDamping = true
    this.orbit.maxPolarAngle = Math.PI / 2 - 0.05 // pas sous le sol
    this.orbit.target.set(0, 0, 0)

    // Gizmo de déplacement / rotation
    this.transform = new TransformControls(this.camera, this.renderer.domElement)
    this.transform.addEventListener('dragging-changed', (event) => {
      const dragging = (event as unknown as { value: boolean }).value
      this.orbit.enabled = !dragging
      if (!dragging && this.selectedId) {
        this.callbacks.onTransformEnd(this.selectedId, this.readPlacement(this.selectedId))
      }
    })
    this.transform.addEventListener('objectChange', () => {
      if (!this.selectedId) return
      this.selectionBox?.update()
      this.callbacks.onTransformChange(this.selectedId, this.readPlacement(this.selectedId))
    })
    this.scene.add(this.transform.getHelper())
    this.setMode('translate')
    this.setSnap(true)

    this.buildEnvironment()

    // Événements
    const canvas = this.renderer.domElement
    canvas.addEventListener('pointerdown', this.handlePointerDown)
    canvas.addEventListener('pointerup', this.handlePointerUp)
    canvas.addEventListener('pointermove', this.handlePointerMove)
    window.addEventListener('keydown', this.handleKeyDown)

    this.pickCursor.renderOrder = 20
    this.pickCursor.visible = false
    this.scene.add(this.pickCursor)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)

    this.animate()
  }

  // ============================================================
  // ENVIRONNEMENT
  // ============================================================

  private buildEnvironment() {
    this.scene.background = new THREE.Color(0xe9e7e1)
    this.scene.fog = new THREE.Fog(0xe9e7e1, 80, 200)

    // Reflets doux sur les métaux
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.55
    pmrem.dispose()

    const hemi = new THREE.HemisphereLight(0xffffff, 0xa8a398, 1.1)
    this.scene.add(hemi)

    const sun = new THREE.DirectionalLight(0xffffff, 2)
    sun.position.set(20, 35, 15)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const half = FLOOR_SIZE / 2
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, far: 120 })
    this.scene.add(sun)

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(FLOOR_SIZE, FLOOR_SIZE),
      new THREE.MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.95 }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    floor.name = 'floor'
    this.scene.add(floor)
    this.floor = floor

    // Grille : 1 carreau = 1 mètre
    const grid = new THREE.GridHelper(FLOOR_SIZE, FLOOR_SIZE, 0xa8a398, 0xdcd8cf)
    grid.position.y = 0.002
    this.scene.add(grid)
  }

  // ============================================================
  // MACHINES
  // ============================================================

  // Ajoute / met à jour les machines. Les modèles 3D sont chargés via loadModel.
  setMachines(machines: Machine[], loadModel: (machineId: string) => Promise<ArrayBuffer>) {
    const ids = new Set(machines.map((m) => m.id))

    // Retire les machines qui n'existent plus
    for (const id of this.entries.keys()) {
      if (!ids.has(id)) this.removeMachine(id)
    }

    machines.forEach((machine) => {
      const existing = this.entries.get(machine.id)
      if (existing) {
        existing.machine = machine
        existing.rig?.setStatus(machine.status)
        this.updateLabel(machine.id)
        return
      }

      const root = new THREE.Group()
      root.userData.machineId = machine.id
      this.applyToObject(root, machine)

      const content = this.createPlaceholder()
      root.add(content)

      const label = this.createLabel(machine)
      root.add(label)

      this.scene.add(root)
      const entry: MachineEntry = { machine, root, content, label, rig: null }
      this.entries.set(machine.id, entry)
      this.positionLabel(entry)

      if (machine.hasModel3D) this.loadModel(machine.id, loadModel)
    })
  }

  private async loadModel(machineId: string, loadModel: (machineId: string) => Promise<ArrayBuffer>) {
    const entry = this.entries.get(machineId)
    if (!entry) return

    entry.label.element.classList.add('loading')

    try {
      const buffer = await loadModel(machineId)
      const gltf = await this.loader.parseAsync(buffer, '')
      const current = this.entries.get(machineId)
      if (this.disposed || !current) return

      const model = gltf.scene
      model.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true
          obj.receiveShadow = true
        }
      })

      // Modèles générés : origine déjà au sol + animation. Autres .glb : on les centre au sol.
      const rig = createRig(model, gltf.animations)
      if (!rig) {
        const box = new THREE.Box3().setFromObject(model)
        const center = box.getCenter(new THREE.Vector3())
        model.position.sub(new THREE.Vector3(center.x, box.min.y, center.z))
      }

      const wrapper = new THREE.Group()
      wrapper.add(model)

      current.root.remove(current.content)
      disposeObject(current.content)
      current.root.add(wrapper)
      current.content = wrapper

      current.rig?.dispose()
      current.rig = rig
      if (rig) {
        // Pièces et repères du robot : même repère que le modèle, hors boîte de sélection
        if (rig.overlay) current.root.add(rig.overlay)
        rig.robot?.setTargetsVisible(this.selectedId === machineId)
        rig.setStatus(current.machine.status)
        this.callbacks.onRigReady?.(machineId, rig.info)
      }

      this.positionLabel(current)
      if (this.selectedId === machineId) this.refreshSelectionBox()
    } catch (error) {
      console.error(`Modèle 3D illisible pour la machine ${machineId}`, error)
      entry.label.element.classList.add('error')
    } finally {
      entry.label.element.classList.remove('loading')
    }
  }

  removeMachine(machineId: string) {
    const entry = this.entries.get(machineId)
    if (!entry) return

    if (this.selectedId === machineId) this.select(null)
    entry.rig?.dispose()
    entry.label.element.remove()
    this.scene.remove(entry.root)
    disposeObject(entry.root)
    this.entries.delete(machineId)
  }

  // Affiche seulement les machines des lignes choisies (null = toutes)
  filterByLine(productionLineId: string | null) {
    for (const entry of this.entries.values()) {
      const visible = !productionLineId || entry.machine.productionLineId === productionLineId
      entry.root.visible = visible
      entry.label.visible = visible
    }
    if (this.selectedId && !this.entries.get(this.selectedId)?.root.visible) this.select(null)
  }

  private createPlaceholder(): THREE.Object3D {
    // Boîte de 2 x 1,5 x 2 m tant qu'aucun modèle n'est chargé
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(2, 1.5, 2),
      new THREE.MeshStandardMaterial({ color: PLACEHOLDER_COLOR, roughness: 0.6, metalness: 0.1 }),
    )
    mesh.position.y = 0.75
    mesh.castShadow = true
    return mesh
  }

  private createLabel(machine: Machine): CSS2DObject {
    const element = document.createElement('div')
    element.className = 'machine-label'
    element.textContent = machine.name
    return new CSS2DObject(element)
  }

  private updateLabel(machineId: string) {
    const entry = this.entries.get(machineId)
    if (entry) entry.label.element.textContent = entry.machine.name
  }

  private positionLabel(entry: MachineEntry) {
    // Place l'étiquette juste au-dessus du contenu (en coordonnées locales)
    entry.root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(entry.content)
    const scale = entry.root.scale.y || 1
    const height = box.isEmpty() ? 1.5 : (box.max.y - entry.root.position.y) / scale
    entry.label.position.set(0, height + 0.4 / scale, 0)
  }

  // ============================================================
  // SÉLECTION ET PLACEMENT
  // ============================================================

  select(machineId: string | null) {
    this.selectedId = machineId && this.entries.has(machineId) ? machineId : null

    for (const [id, entry] of this.entries) {
      entry.label.element.classList.toggle('selected', id === this.selectedId)
      entry.rig?.robot?.setTargetsVisible(id === this.selectedId)
    }

    if (this.selectedId) {
      this.transform.attach(this.entries.get(this.selectedId)!.root)
    } else {
      this.transform.detach()
    }

    this.refreshSelectionBox()
  }

  // Centre la vue sur une machine et zoome à sa taille
  focus(machineId: string) {
    const entry = this.entries.get(machineId)
    if (!entry) return

    const box = new THREE.Box3().setFromObject(entry.root)
    this.frameBox(box.isEmpty() ? new THREE.Box3().setFromCenterAndSize(entry.root.position, new THREE.Vector3(2, 2, 2)) : box)
  }

  // Petite animation d'apparition quand une machine est posée depuis la bibliothèque
  playSpawn(machineId: string) {
    const entry = this.entries.get(machineId)
    if (!entry) return
    this.spawning.set(machineId, 0)
    entry.root.scale.setScalar(0.001)
  }

  // Point libre au sol, au plus près du centre de la vue (grille de 0,5 m)
  getSpawnPoint(): { x: number; z: number } {
    const target = this.orbit.target
    const occupied = [...this.entries.values()].map((e) => {
      const box = new THREE.Box3().setFromObject(e.root)
      const radius = box.isEmpty() ? 1 : Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2
      return { x: e.root.position.x, z: e.root.position.z, r: Math.max(radius, 0.8) }
    })
    const isFree = (x: number, z: number) => occupied.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 0.9)

    const snap = (v: number) => Math.round(v * 2) / 2
    const half = FLOOR_SIZE / 2 - 2
    for (let ring = 0; ring <= 30; ring++) {
      const steps = Math.max(1, ring * 8)
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2
        const x = THREE.MathUtils.clamp(snap(target.x + Math.cos(angle) * ring), -half, half)
        const z = THREE.MathUtils.clamp(snap(target.z + Math.sin(angle) * ring), -half, half)
        if (isFree(x, z)) return { x, z }
      }
    }
    return { x: snap(target.x), z: snap(target.z) }
  }

  // Point du sol sous le curseur (glisser-déposer depuis la bibliothèque)
  floorPointFromClient(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hit = this.raycaster.ray.intersectPlane(this.floorPlane, new THREE.Vector3())
    if (!hit) return null

    const half = FLOOR_SIZE / 2 - 1
    const snap = (v: number) => (this.snap ? Math.round(v * 4) / 4 : Math.round(v * 1000) / 1000)
    return {
      x: THREE.MathUtils.clamp(snap(hit.x), -half, half),
      z: THREE.MathUtils.clamp(snap(hit.z), -half, half),
    }
  }

  // Cadre toutes les machines visibles
  frameAll() {
    const box = new THREE.Box3()
    for (const entry of this.entries.values()) {
      if (!entry.root.visible) continue
      box.expandByObject(entry.root)
      box.expandByPoint(entry.root.position)
    }
    if (!box.isEmpty()) this.frameBox(box)
  }

  private frameBox(box: THREE.Box3) {
    const center = box.getCenter(new THREE.Vector3())
    const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 1.2)
    const fov = THREE.MathUtils.degToRad(this.camera.fov)
    const distance = (radius / Math.sin(fov / 2)) * 1.05

    // Garde l'angle de vue actuel
    const direction = this.camera.position.clone().sub(this.orbit.target).normalize()
    this.orbit.target.copy(center)
    this.camera.position.copy(center).addScaledVector(direction, distance)
  }

  setMode(mode: TransformMode) {
    this.transform.setMode(mode)
    // Déplacement sur le sol uniquement / rotation autour de l'axe vertical uniquement
    this.transform.showX = mode === 'translate'
    this.transform.showZ = mode === 'translate'
    this.transform.showY = mode === 'rotate'
  }

  setSnap(enabled: boolean) {
    this.snap = enabled
    this.transform.setTranslationSnap(enabled ? 0.25 : null)
    this.transform.setRotationSnap(enabled ? 15 * DEG : null)
  }

  // ============================================================
  // ANIMATION ET RÉGLAGES DES MODÈLES
  // ============================================================

  setAnimationsEnabled(enabled: boolean) {
    this.animationsEnabled = enabled
  }

  // Convoyeur réglable : hauteur du dessus de bande (m)
  setHeight(machineId: string, height: number) {
    const entry = this.entries.get(machineId)
    if (!entry?.rig?.info.height) return

    entry.rig.setHeight(height)
    this.positionLabel(entry)
    if (this.selectedId === machineId) this.selectionBox?.update()
  }

  // Convoyeur : m/s (négatif = sens inverse). Robot : % de la vitesse nominale.
  setSpeed(machineId: string, speed: number) {
    this.entries.get(machineId)?.rig?.setSpeed(speed)
  }

  // Bras robot : programme de prise-dépose (points dans le repère du robot)
  setRobotProgram(machineId: string, program: RobotProgram): ProgramCheck | null {
    const robot = this.entries.get(machineId)?.rig?.robot
    if (!robot) return null
    robot.setProgram(program)
    return robot.status
  }

  // Convertit un point de la scène dans le repère d'une machine (mètres du modèle)
  toMachineLocal(machineId: string, point: Point3): Point3 | null {
    const entry = this.entries.get(machineId)
    if (!entry) return null
    entry.root.updateMatrixWorld(true)
    const local = entry.root.worldToLocal(new THREE.Vector3(point.x, point.y, point.z))
    return { x: round(local.x, 3), y: round(local.y, 3), z: round(local.z, 3) }
  }

  // Attend un clic sur une surface de la scène (sol, convoyeur, machine…).
  // Résout null si l'utilisateur annule (Échap). La machine « exclude » est ignorée.
  pickPoint(exclude: string): Promise<Point3 | null> {
    this.cancelPointPick()
    this.transform.enabled = false
    this.renderer.domElement.style.cursor = 'crosshair'
    return new Promise((resolve) => {
      this.pointPick = { resolve, exclude }
    })
  }

  cancelPointPick() {
    this.finishPointPick(null)
  }

  private finishPointPick(point: Point3 | null) {
    const pick = this.pointPick
    if (!pick) return
    this.pointPick = null
    this.pickCursor.visible = false
    this.transform.enabled = true
    this.renderer.domElement.style.cursor = ''
    pick.resolve(point)
  }

  private surfaceUnder(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)

    const exclude = this.pointPick?.exclude
    const targets: THREE.Object3D[] = [this.floor]
    for (const [id, entry] of this.entries) {
      if (id !== exclude && entry.root.visible) targets.push(entry.content)
    }
    const hit = this.raycaster.intersectObjects(targets, true).find((h) => (h.object as THREE.Mesh).isMesh)
    return hit ? hit.point : null
  }

  getRigInfo(machineId: string): RigInfo | null {
    return this.entries.get(machineId)?.rig?.info ?? null
  }

  get snapEnabled() {
    return this.snap
  }

  // Applique un placement saisi au clavier dans le panneau
  applyPlacement(machineId: string, placement: MachinePlacement) {
    const entry = this.entries.get(machineId)
    if (!entry) return

    this.applyToObject(entry.root, placement)
    entry.machine = { ...entry.machine, ...placement }
    this.positionLabel(entry)
    if (this.selectedId === machineId) this.refreshSelectionBox()
  }

  readPlacement(machineId: string): MachinePlacement {
    const root = this.entries.get(machineId)!.root
    const rotation = THREE.MathUtils.euclideanModulo(root.rotation.y / DEG, 360)

    return {
      positionX: round(root.position.x, 3),
      positionY: round(root.position.y, 3),
      positionZ: round(root.position.z, 3),
      rotationY: round(rotation > 180 ? rotation - 360 : rotation, 2),
      // Pendant l'animation d'apparition, l'échelle affichée est l'échelle finale
      scale: round(this.spawning.has(machineId) ? this.entries.get(machineId)!.machine.scale || 1 : root.scale.x, 3),
    }
  }

  private applyToObject(object: THREE.Object3D, placement: MachinePlacement) {
    object.position.set(placement.positionX, placement.positionY, placement.positionZ)
    object.rotation.set(0, placement.rotationY * DEG, 0)
    object.scale.setScalar(placement.scale || 1)
  }

  private refreshSelectionBox() {
    if (this.selectionBox) {
      this.scene.remove(this.selectionBox)
      this.selectionBox.dispose()
      this.selectionBox = null
    }

    if (!this.selectedId) return

    const entry = this.entries.get(this.selectedId)!
    this.selectionBox = new THREE.BoxHelper(entry.content, SELECTION_COLOR)
    this.scene.add(this.selectionBox)
  }

  // ============================================================
  // ÉVÉNEMENTS
  // ============================================================

  private handlePointerDown = (event: PointerEvent) => {
    this.pointerDownAt = { x: event.clientX, y: event.clientY }
  }

  private handlePointerMove = (event: PointerEvent) => {
    if (!this.pointPick) return
    const point = this.surfaceUnder(event.clientX, event.clientY)
    this.pickCursor.visible = !!point
    if (point) this.pickCursor.position.copy(point)
  }

  private handlePointerUp = (event: PointerEvent) => {
    const start = this.pointerDownAt
    this.pointerDownAt = null

    if (this.pointPick) {
      if (!start || event.button !== 0 || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return
      const point = this.surfaceUnder(event.clientX, event.clientY)
      if (point) this.finishPointPick({ x: round(point.x, 3), y: round(point.y, 3), z: round(point.z, 3) })
      return
    }

    // Un glissé (rotation de caméra ou déplacement) n'est pas un clic
    if (!start || event.button !== 0 || this.transform.dragging) return
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) return

    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(this.pointer, this.camera)

    const roots = [...this.entries.values()].filter((e) => e.root.visible).map((e) => e.root)
    const hit = this.raycaster.intersectObjects(roots, true)[0]

    let machineId: string | null = null
    let object: THREE.Object3D | null = hit?.object ?? null
    while (object && !machineId) {
      machineId = (object.userData.machineId as string | undefined) ?? null
      object = object.parent
    }

    // Un clic dans le vide garde la sélection si on vient de cliquer sur le gizmo
    if (!machineId && hit === undefined && this.transform.axis) return

    this.select(machineId)
    this.callbacks.onSelect(machineId)
  }

  private handleKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return

    if (event.key === 'Escape' && this.pointPick) {
      this.cancelPointPick()
      return
    }

    if (event.key === 'Escape') {
      this.select(null)
      this.callbacks.onSelect(null)
    }
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.container
    if (width === 0 || height === 0) return

    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height)
    this.labelRenderer.setSize(width, height)
  }

  private animate = (timestamp?: number) => {
    if (this.disposed) return
    this.frameId = requestAnimationFrame(this.animate)
    this.timer.update(timestamp)
    const delta = Math.min(this.timer.getDelta(), 0.1)

    // Apparition (rebond léger)
    for (const [id, elapsed] of this.spawning) {
      const entry = this.entries.get(id)
      const t = Math.min(1, (elapsed + delta) / 0.35)
      if (!entry) {
        this.spawning.delete(id)
        continue
      }
      const c = 1.7
      const ease = 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
      entry.root.scale.setScalar((entry.machine.scale || 1) * Math.max(0.001, ease))
      if (this.selectedId === id) this.selectionBox?.update()
      if (t >= 1) this.spawning.delete(id)
      else this.spawning.set(id, elapsed + delta)
    }

    if (this.animationsEnabled) {
      for (const entry of this.entries.values()) entry.rig?.update(delta)
      // La boîte de sélection suit la machine animée
      if (this.selectedId && this.entries.get(this.selectedId)?.rig) this.selectionBox?.update()
    }

    this.orbit.update()
    this.renderer.render(this.scene, this.camera)
    this.labelRenderer.render(this.scene, this.camera)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    this.resizeObserver.disconnect()
    window.removeEventListener('keydown', this.handleKeyDown)

    const canvas = this.renderer.domElement
    canvas.removeEventListener('pointerdown', this.handlePointerDown)
    canvas.removeEventListener('pointerup', this.handlePointerUp)
    canvas.removeEventListener('pointermove', this.handlePointerMove)
    this.cancelPointPick()

    for (const entry of this.entries.values()) entry.rig?.dispose()
    this.timer.dispose()
    this.scene.environment?.dispose()
    this.transform.detach()
    this.transform.dispose()
    this.orbit.dispose()
    disposeObject(this.scene)
    this.renderer.dispose()
    canvas.remove()
    this.labelRenderer.domElement.remove()
  }
}

function round(value: number, digits: number) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

// Libère la mémoire GPU (géométries, matériaux, textures)
function disposeObject(object: THREE.Object3D) {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh) return

    mesh.geometry?.dispose()
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of materials) {
      if (!material) continue
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) value.dispose()
      }
      material.dispose()
    }
  })
}
