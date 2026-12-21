import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { FactoryScene, type TransformMode } from './FactoryScene'
import type { RigInfo } from './machineRigs'
import {
  PROGRAM_CONFIG_NAMES,
  PROGRAM_FIELDS,
  defaultFlatProgram,
  programFromConfigurations,
  toProgram,
  type FlatProgram,
  type ProgramCheck,
  type ProgramKey,
} from '../../models3D/robotProgram'
import {
  MACHINE_STATUSES,
  apiErrorMessage,
  createConfiguration,
  createMachine,
  deleteMachine,
  duplicateMachine,
  getConfigurations,
  getMachines,
  getProductionLines,
  statusLabel,
  statusSeverity,
  updateConfiguration,
  updateMachine,
  updatePlacement,
  type Machine,
  type MachineConfiguration,
  type MachinePlacement,
  type MachineStatus,
  type ProductionLine,
} from '@/services/machineService'
import {
  downloadModel3D,
  getMachineModels,
  thumbnailKey,
  type MachineModel,
} from '@/services/machineModelService'

// ============================================================
// Éditeur du jumeau numérique de l'usine (une seule scène, toutes les lignes).
// Bibliothèque = catalogue de modèles : chaque clic / glisser-déposer
// crée une nouvelle machine, rattachée à la ligne choisie.
// ============================================================

export const ALL_LINES = 'all'

export function useFactoryEditor() {
  const route = useRoute()
  const router = useRouter()

  const viewport = ref<HTMLElement | null>(null)
  const sidePanel = ref<HTMLElement | null>(null)
  const scene = shallowRef<FactoryScene | null>(null)

  // ---------------- Lignes de production ----------------
  const lines = ref<ProductionLine[]>([])

  // Lignes affichées dans la scène (filtre)
  const viewLine = ref<string>(typeof route.query.ligne === 'string' ? route.query.ligne : ALL_LINES)
  const activeLine = computed(() => (viewLine.value === ALL_LINES ? null : viewLine.value))
  const viewOptions = computed(() => [{ id: ALL_LINES, name: 'Toute l\'usine' }, ...lines.value])

  // Ligne à laquelle sont rattachées les nouvelles machines
  const addLineId = ref<string | null>(null)

  const machines = ref<Machine[]>([])
  const models = ref<MachineModel[]>([])
  const loading = ref(false)
  const errorMessage = ref('')
  const saveState = ref<'idle' | 'saving' | 'saved'>('idle')

  const selectedId = ref<string | null>(null)
  const mode = ref<TransformMode>('translate')
  const snap = ref(true)
  const placement = reactive<MachinePlacement>({
    positionX: 0,
    positionY: 0,
    positionZ: 0,
    rotationY: 0,
    scale: 1,
  })

  const selected = computed(() => machines.value.find((m) => m.id === selectedId.value) ?? null)

  const inView = (m: Machine) => !activeLine.value || m.productionLineId === activeLine.value
  const visibleMachines = computed(() => machines.value.filter(inView))

  // Hiérarchie : machines regroupées par ligne
  const hierarchy = computed(() =>
    lines.value
      .filter((l) => !activeLine.value || l.id === activeLine.value)
      .map((line) => ({ line, machines: machines.value.filter((m) => m.productionLineId === line.id) })),
  )

  // Nom / statut / ligne modifiables dans l'inspecteur
  const inspector = reactive<{ name: string; status: MachineStatus; productionLineId: string }>({
    name: '',
    status: 'Stopped',
    productionLineId: '',
  })

  // ============================================================
  // BIBLIOTHÈQUE (catalogue de modèles)
  // ============================================================

  const libraryOpen = ref(true)
  const librarySearch = ref('')
  const thumbnails = ref<Record<string, string>>({})
  const dropActive = ref(false)
  const addingModelId = ref<string | null>(null)

  const libraryModels = computed(() => {
    const search = librarySearch.value.trim().toLowerCase()
    return models.value.filter((m) => !search || `${m.name} ${m.type}`.toLowerCase().includes(search))
  })

  // Nombre de machines de chaque modèle dans l'usine (ou la ligne affichée)
  const countInView = computed(() => {
    const counts: Record<string, number> = {}
    for (const m of visibleMachines.value) counts[m.machineModelId] = (counts[m.machineModelId] ?? 0) + 1
    return counts
  })

  // Les fichiers 3D sont téléchargés une fois par modèle, quel que soit le nombre de machines
  const modelBuffers = new Map<string, Promise<ArrayBuffer>>()
  function loadModelBuffer(modelId: string) {
    if (!modelBuffers.has(modelId)) {
      const request = downloadModel3D(modelId)
      request.catch(() => modelBuffers.delete(modelId))
      modelBuffers.set(modelId, request)
    }
    return modelBuffers.get(modelId)!
  }

  // La scène charge les modèles par machine : on retrouve le modèle de la machine
  function loadModelForMachine(machineId: string) {
    const machine = machines.value.find((m) => m.id === machineId)
    if (!machine) return Promise.reject(new Error('Machine inconnue'))
    return loadModelBuffer(machine.machineModelId)
  }

  async function loadThumbnails(list: MachineModel[]) {
    const pending = list.filter((m) => m.hasModel3D && !thumbnails.value[m.id])
    if (pending.length === 0) return

    const { cachedThumbnail } = await import('../../models3D/thumbnails')
    for (const model of pending) {
      cachedThumbnail(thumbnailKey(model), () => loadModelBuffer(model.id))
        .then((url) => (thumbnails.value[model.id] = url))
        .catch(() => undefined)
    }
  }

  function replaceMachine(updated: Machine) {
    const index = machines.value.findIndex((m) => m.id === updated.id)
    if (index !== -1) machines.value[index] = updated
  }

  function syncScene() {
    scene.value?.setMachines(machines.value, loadModelForMachine)
    scene.value?.filterByLine(activeLine.value)
  }

  function addToScene(machine: Machine) {
    machines.value.push(machine)
    syncScene()
    scene.value?.playSpawn(machine.id)
    selectMachine(machine.id)
  }

  // Pose une nouvelle machine du modèle choisi (au centre de la vue ou au point de dépôt)
  async function placeModel(model: MachineModel, point?: { x: number; z: number }) {
    if (!scene.value || addingModelId.value) return
    if (!addLineId.value) {
      errorMessage.value = 'Crée d\'abord une ligne de production : chaque machine y est rattachée.'
      return
    }

    const spot = point ?? scene.value.getSpawnPoint()
    addingModelId.value = model.id
    errorMessage.value = ''

    try {
      const machine = await createMachine({
        machineModelId: model.id,
        productionLineId: addLineId.value,
        placement: { positionX: spot.x, positionY: 0, positionZ: spot.z, rotationY: 0, scale: 1 },
      })
      addToScene(machine)
      model.machineCount++
      markSaved()
    } catch (error) {
      errorMessage.value = apiErrorMessage(error, "Impossible d'ajouter la machine.")
    } finally {
      addingModelId.value = null
    }
  }

  async function duplicateSelected() {
    const machine = selected.value
    if (!machine) return

    try {
      addToScene(await duplicateMachine(machine.id))
      markSaved()
    } catch (error) {
      errorMessage.value = apiErrorMessage(error, 'Impossible de dupliquer la machine.')
    }
  }

  async function deleteSelected() {
    const machine = selected.value
    if (!machine) return
    if (!confirm(`Supprimer « ${machine.name} » de la ligne ?\nSes configurations seront perdues.`)) return

    try {
      await deleteMachine(machine.id)
      selectMachine(null)
      machines.value = machines.value.filter((m) => m.id !== machine.id)
      syncScene()
    } catch (error) {
      errorMessage.value = apiErrorMessage(error, 'Impossible de supprimer la machine.')
    }
  }

  // Nom et statut (inspecteur)
  async function saveInspector() {
    const machine = selected.value
    if (!machine) return

    const name = inspector.name.trim()
    if (!name) {
      inspector.name = machine.name
      return
    }
    const { status, productionLineId } = inspector
    if (name === machine.name && status === machine.status && productionLineId === machine.productionLineId) return

    saveState.value = 'saving'
    try {
      await updateMachine(machine.id, { name, status, productionLineId })
      const productionLineName = lines.value.find((l) => l.id === productionLineId)?.name ?? null
      replaceMachine({ ...machine, name, status, productionLineId, productionLineName })
      syncScene() // met à jour l'étiquette et l'animation (en marche / arrêtée)
      markSaved()
    } catch (error) {
      saveState.value = 'idle'
      errorMessage.value = apiErrorMessage(error, "Impossible d'enregistrer la machine.")
    }
  }

  // Glisser-déposer d'une carte de la bibliothèque vers la scène
  const DRAG_TYPE = 'application/x-machine-model'

  function onCardDragStart(event: DragEvent, model: MachineModel) {
    if (!event.dataTransfer) return
    event.dataTransfer.setData(DRAG_TYPE, model.id)
    event.dataTransfer.effectAllowed = 'copy'
  }

  function onViewportDragOver(event: DragEvent) {
    if (!event.dataTransfer?.types.includes(DRAG_TYPE)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    dropActive.value = true
  }

  function onViewportDrop(event: DragEvent) {
    dropActive.value = false
    const id = event.dataTransfer?.getData(DRAG_TYPE)
    const model = models.value.find((m) => m.id === id)
    if (!model || !scene.value) return
    event.preventDefault()

    const point = scene.value.floorPointFromClient(event.clientX, event.clientY)
    placeModel(model, point ?? undefined)
  }

  function openCatalog() {
    router.push({ name: 'catalog' })
  }

  function openLines() {
    router.push({ name: 'production-lines' })
  }

  // ============================================================
  // MODÈLES ANIMÉS / RÉGLABLES
  // ============================================================

  const animationsEnabled = ref(true)
  const rigInfos = ref<Record<string, RigInfo>>({})
  const heights = ref<Record<string, number>>({})
  const heightConfigs: Record<string, MachineConfiguration> = {}
  const configPanelKey = ref(0) // force le rechargement du panneau de configuration
  let heightSaveTimer: ReturnType<typeof setTimeout> | undefined

  const selectedRig = computed(() => (selected.value ? (rigInfos.value[selected.value.id] ?? null) : null))
  const selectedHeightRange = computed(() => selectedRig.value?.height ?? null)

  const selectedHeight = computed({
    get: () => {
      const id = selectedId.value
      if (!id || !selectedHeightRange.value) return 0
      return heights.value[id] ?? selectedHeightRange.value.default
    },
    set: (value: number) => {
      const id = selectedId.value
      if (!id || !selectedHeightRange.value || !Number.isFinite(value)) return
      heights.value[id] = value
      scene.value?.setHeight(id, value)

      // Enregistre la hauteur dans la configuration « Hauteur » quand l'utilisateur s'arrête
      clearTimeout(heightSaveTimer)
      heightSaveTimer = setTimeout(() => saveHeight(id), 500)
    },
  })

  // Les configurations « Hauteur » (m) et « Vitesse » (m/s pour un convoyeur, % pour un robot)
  // pilotent le modèle 3D
  function applyConfigurations(machineId: string, configurations: MachineConfiguration[]) {
    const info = rigInfos.value[machineId]
    if (!info) return

    const find = (pattern: RegExp) => configurations.find((c) => pattern.test(c.name.trim()))

    const height = find(/^hauteur/i)
    if (height) heightConfigs[machineId] = height
    else delete heightConfigs[machineId]

    if (info.height) {
      const value = height?.value ?? info.height.default
      heights.value[machineId] = value
      scene.value?.setHeight(machineId, value)
    }

    // Programme en cours de saisie : les valeurs à l'écran priment sur celles rechargées
    if (info.programmable && !pendingPrograms.has(machineId)) {
      const flat = programFromConfigurations(configurations)
      programs.value[machineId] = flat
      programConfigs[machineId] = Object.fromEntries(
        PROGRAM_FIELDS.map((f) => [f.key, configurations.find((c) => c.name.trim().toLowerCase() === f.name.toLowerCase())]),
      ) as Partial<Record<ProgramKey, MachineConfiguration>>
      applyProgram(machineId)
    }

    const speed = find(/^vitesse/i)
    // Convoyeur : m/s ; robot et équipements : % de la cadence nominale
    scene.value?.setSpeed(machineId, speed ? speed.value : info.kind === 'conveyor' ? (info.speed ?? 0) : 100)
  }

  // Recadrage unique après le chargement des premiers modèles (sauf si une machine est visée)
  let framePending = false
  let frameTimer: ReturnType<typeof setTimeout> | undefined
  function scheduleFrame() {
    if (!framePending || route.query.machine) return
    clearTimeout(frameTimer)
    frameTimer = setTimeout(() => {
      framePending = false
      if (!selectedId.value) scene.value?.frameAll()
    }, 400)
  }

  async function onRigReady(machineId: string, info: RigInfo) {
    rigInfos.value[machineId] = info
    scheduleFrame()
    try {
      applyConfigurations(machineId, await getConfigurations(machineId))
    } catch {
      // Pas bloquant : le modèle garde ses valeurs par défaut
    }
  }

  async function saveHeight(machineId: string) {
    const range = rigInfos.value[machineId]?.height
    const value = heights.value[machineId]
    if (!range || value === undefined) return

    saveState.value = 'saving'
    try {
      const existing = heightConfigs[machineId]
      const request = {
        name: existing?.name ?? 'Hauteur',
        unit: existing?.unit || 'm',
        minValue: range.min,
        maxValue: range.max,
        value: Math.round(value * 1000) / 1000,
      }
      heightConfigs[machineId] = existing
        ? await updateConfiguration(machineId, existing.id, request)
        : await createConfiguration(machineId, request)

      if (selectedId.value === machineId) configPanelKey.value++
      markSaved()
    } catch (error) {
      saveState.value = 'idle'
      errorMessage.value = apiErrorMessage(error, "Impossible d'enregistrer la hauteur.")
    }
  }

  // ============================================================
  // BRAS ROBOT : PROGRAMME DE PRISE-DÉPOSE
  // ============================================================

  const programs = ref<Record<string, FlatProgram>>({})
  const programChecks = ref<Record<string, ProgramCheck>>({})
  const programConfigs: Record<string, Partial<Record<ProgramKey, MachineConfiguration>>> = {}
  const pickingTarget = ref<'pick' | 'place' | null>(null)
  const pendingPrograms = new Set<string>() // modifié, pas encore enregistré
  let programSaveTimer: ReturnType<typeof setTimeout> | undefined

  const selectedProgram = computed(() => (selectedId.value ? (programs.value[selectedId.value] ?? null) : null))
  const selectedProgramCheck = computed(() =>
    selectedId.value ? (programChecks.value[selectedId.value] ?? null) : null,
  )
  const programFields = {
    pick: PROGRAM_FIELDS.filter((f) => f.key.startsWith('pick')),
    place: PROGRAM_FIELDS.filter((f) => f.key.startsWith('place')),
    approach: PROGRAM_FIELDS.find((f) => f.key === 'approach')!,
  }
  // Les valeurs du programme ne sont pas répétées dans la liste générique des configurations
  const hiddenConfigNames = computed(() => (selectedRig.value?.programmable ? PROGRAM_CONFIG_NAMES : []))

  function applyProgram(machineId: string) {
    const flat = programs.value[machineId]
    if (!flat || !scene.value) return
    const check = scene.value.setRobotProgram(machineId, toProgram(flat))
    if (check) programChecks.value[machineId] = check
  }

  function setProgramValue(key: ProgramKey, value: number | null) {
    const id = selectedId.value
    const flat = id ? programs.value[id] : null
    const field = PROGRAM_FIELDS.find((f) => f.key === key)
    if (!id || !flat || !field || value === null || !Number.isFinite(value)) return

    flat[key] = Math.round(clamp(value, field.min, field.max) * 1000) / 1000
    applyProgram(id)
    scheduleProgramSave(id)
  }

  function scheduleProgramSave(machineId: string) {
    pendingPrograms.add(machineId)
    clearTimeout(programSaveTimer)
    programSaveTimer = setTimeout(() => saveProgram(machineId), 600)
  }

  // Enregistre les valeurs modifiées (une configuration par valeur du programme)
  async function saveProgram(machineId: string) {
    const flat = programs.value[machineId]
    if (!flat) return
    const stored = (programConfigs[machineId] ??= {})

    const changed = PROGRAM_FIELDS.filter((f) => {
      const config = stored[f.key]
      return !config || Math.abs(config.value - flat[f.key]) > 1e-6
    })
    if (changed.length === 0) {
      pendingPrograms.delete(machineId)
      return
    }

    saveState.value = 'saving'
    try {
      for (const field of changed) {
        const existing = stored[field.key]
        const request = {
          name: existing?.name ?? field.name,
          unit: field.unit,
          minValue: Math.min(field.min, existing?.minValue ?? field.min),
          maxValue: Math.max(field.max, existing?.maxValue ?? field.max),
          value: flat[field.key],
        }
        stored[field.key] = existing
          ? await updateConfiguration(machineId, existing.id, request)
          : await createConfiguration(machineId, request)
      }
      pendingPrograms.delete(machineId)
      if (selectedId.value === machineId) configPanelKey.value++
      markSaved()
    } catch (error) {
      pendingPrograms.delete(machineId)
      saveState.value = 'idle'
      errorMessage.value = apiErrorMessage(error, "Impossible d'enregistrer le programme du robot.")
    }
  }

  // Clic dans la scène : le point touché devient le point de prise / dépose
  async function pickProgramPoint(target: 'pick' | 'place') {
    const id = selectedId.value
    if (!id || !scene.value) return
    if (pickingTarget.value === target) {
      scene.value.cancelPointPick()
      return
    }

    pickingTarget.value = target
    const point = await scene.value.pickPoint(id)
    pickingTarget.value = null
    if (!point || selectedId.value !== id) return

    const local = scene.value.toMachineLocal(id, point)
    if (!local) return
    setProgramValue(`${target}X`, local.x)
    setProgramValue(`${target}Y`, Math.max(0, local.y))
    setProgramValue(`${target}Z`, local.z)
  }

  function resetProgram() {
    const id = selectedId.value
    if (!id || !programs.value[id]) return
    programs.value[id] = defaultFlatProgram()
    applyProgram(id)
    scheduleProgramSave(id)
  }

  function swapProgramPoints() {
    const id = selectedId.value
    const flat = id ? programs.value[id] : null
    if (!id || !flat) return
    for (const axis of ['X', 'Y', 'Z', 'Yaw'] as const) {
      const a = flat[`pick${axis}`]
      flat[`pick${axis}`] = flat[`place${axis}`]
      flat[`place${axis}`] = a
    }
    applyProgram(id)
    scheduleProgramSave(id)
  }

  function onConfigurationsChanged(configurations: MachineConfiguration[]) {
    if (selectedId.value) applyConfigurations(selectedId.value, configurations)
  }

  // ============================================================
  // CHARGEMENT, SÉLECTION, PLACEMENT
  // ============================================================

  async function loadMachines() {
    const list = await getMachines()
    machines.value = list
    syncScene()

    // Premier affichage : cadre l'usine, puis recadre quand les modèles 3D sont chargés
    scene.value?.frameAll()
    framePending = true

    // Arrivée depuis la page Machines : ?machine=<id>
    const target = route.query.machine
    if (typeof target === 'string' && list.some((m) => m.id === target)) selectMachine(target, true)
  }

  async function load() {
    loading.value = true
    errorMessage.value = ''

    try {
      const [lineList, modelList] = await Promise.all([getProductionLines(), getMachineModels()])
      lines.value = lineList
      models.value = modelList
      loadThumbnails(modelList)

      if (viewLine.value !== ALL_LINES && !lineList.some((l) => l.id === viewLine.value)) viewLine.value = ALL_LINES
      addLineId.value = activeLine.value ?? lineList[0]?.id ?? null
      await loadMachines()
    } catch (error) {
      errorMessage.value = apiErrorMessage(error, 'Impossible de charger le jumeau numérique.')
    } finally {
      loading.value = false
    }
  }

  function selectMachine(machineId: string | null, focus = false) {
    if (machineId !== selectedId.value) {
      sidePanel.value?.scrollTo({ top: 0 })
      scene.value?.cancelPointPick()
      // Enregistre tout de suite le programme en cours d'édition de la machine quittée
      if (selectedId.value && programSaveTimer) {
        clearTimeout(programSaveTimer)
        programSaveTimer = undefined
        saveProgram(selectedId.value)
      }
    }
    selectedId.value = machineId
    scene.value?.select(machineId)

    const machine = machines.value.find((m) => m.id === machineId)
    if (machine) {
      inspector.name = machine.name
      inspector.status = machine.status
      inspector.productionLineId = machine.productionLineId
    }

    if (machineId && scene.value) {
      Object.assign(placement, scene.value.readPlacement(machineId))
      if (focus) scene.value.focus(machineId)
    }
  }

  function markSaved() {
    saveState.value = 'saved'
    setTimeout(() => {
      if (saveState.value === 'saved') saveState.value = 'idle'
    }, 1500)
  }

  // Enregistre la position (fin d'un déplacement ou saisie dans l'inspecteur)
  async function savePlacement(machineId: string, value: MachinePlacement): Promise<boolean> {
    saveState.value = 'saving'
    errorMessage.value = ''

    try {
      replaceMachine(await updatePlacement(machineId, value))
      markSaved()
      return true
    } catch (error) {
      saveState.value = 'idle'
      errorMessage.value = apiErrorMessage(error, "Impossible d'enregistrer la position.")
      return false
    }
  }

  // Saisie manuelle dans le panneau (Entrée puis perte du focus : un seul enregistrement)
  function onPlacementInput() {
    if (!selectedId.value || !scene.value) return
    if (!placement.scale || placement.scale <= 0) placement.scale = 1

    const current = scene.value.readPlacement(selectedId.value)
    const unchanged = (Object.keys(current) as (keyof MachinePlacement)[]).every(
      (key) => Math.abs(current[key] - placement[key]) < 1e-6,
    )
    if (unchanged) return

    scene.value.applyPlacement(selectedId.value, { ...placement })
    savePlacement(selectedId.value, { ...placement })
  }

  function resetRotation() {
    placement.rotationY = 0
    onPlacementInput()
  }

  function frameAll() {
    scene.value?.frameAll()
  }

  // Raccourcis : Suppr = supprimer, Ctrl+D = dupliquer
  function onKeyDown(event: KeyboardEvent) {
    const target = event.target as HTMLElement | null
    if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return
    if (!selectedId.value) return

    if (event.key === 'Delete') {
      event.preventDefault()
      deleteSelected()
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
      event.preventDefault()
      duplicateSelected()
    }
  }

  watch(mode, (value) => scene.value?.setMode(value))
  watch(snap, (value) => scene.value?.setSnap(value))
  watch(animationsEnabled, (value) => scene.value?.setAnimationsEnabled(value))

  // Filtre d'affichage par ligne (les nouvelles machines vont dans la ligne affichée)
  watch(activeLine, (value) => {
    router.replace({ query: value ? { ligne: value } : {} })
    scene.value?.filterByLine(value)
    if (value) addLineId.value = value
    if (selected.value && value && selected.value.productionLineId !== value) selectMachine(null)
    scene.value?.frameAll()
  })

  onMounted(() => {
    if (!viewport.value) return

    scene.value = new FactoryScene(viewport.value, {
      onSelect: (machineId) => selectMachine(machineId),
      onTransformChange: (_machineId, value) => Object.assign(placement, value),
      onTransformEnd: (machineId, value) => {
        Object.assign(placement, value)
        savePlacement(machineId, value)
      },
      onRigReady,
    })

    window.addEventListener('keydown', onKeyDown)
    load()
  })

  onBeforeUnmount(() => {
    clearTimeout(heightSaveTimer)
    clearTimeout(frameTimer)
    if (programSaveTimer && selectedId.value) saveProgram(selectedId.value)
    clearTimeout(programSaveTimer)
    window.removeEventListener('keydown', onKeyDown)
    scene.value?.dispose()
    scene.value = null
  })

  return {
    viewport,
    sidePanel,
    lines,
    viewLine,
    viewOptions,
    activeLine,
    addLineId,
    hierarchy,
    machines,
    visibleMachines,
    models,
    loading,
    errorMessage,
    saveState,
    selected,
    selectedId,
    inspector,
    statuses: MACHINE_STATUSES,
    mode,
    snap,
    placement,
    statusLabel,
    statusSeverity,
    selectMachine,
    saveInspector,
    onPlacementInput,
    resetRotation,
    frameAll,
    animationsEnabled,
    selectedRig,
    selectedHeightRange,
    selectedHeight,
    configPanelKey,
    onConfigurationsChanged,
    selectedProgram,
    selectedProgramCheck,
    programFields,
    hiddenConfigNames,
    pickingTarget,
    setProgramValue,
    pickProgramPoint,
    resetProgram,
    swapProgramPoints,
    libraryOpen,
    librarySearch,
    libraryModels,
    countInView,
    thumbnails,
    dropActive,
    addingModelId,
    placeModel,
    duplicateSelected,
    deleteSelected,
    onCardDragStart,
    onViewportDragOver,
    onViewportDrop,
    openCatalog,
    openLines,
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}
