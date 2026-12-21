import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../AuthComponent/useAuth'
import {
  apiErrorMessage,
  getMachines,
  getProductionLines,
  statusLabel,
  type Machine,
  type ProductionLine,
} from '@/services/machineService'
import { getMachineModels, type MachineModel } from '@/services/machineModelService'
import { MODEL_TYPES } from '@/models3D/catalog'

const STATUSES = ['Running', 'Stopped', 'Maintenance', 'Error'] as const

export function useHomePage() {
  const { user } = useAuth()
  const router = useRouter()

  const lines = ref<ProductionLine[]>([])
  const machines = ref<Machine[]>([])
  const models = ref<MachineModel[]>([])
  const loading = ref(true)
  const errorMessage = ref('')

  const count = (status: string) => machines.value.filter((m) => m.status === status).length

  const kpis = computed(() => [
    { label: 'Lignes', value: lines.value.length },
    { label: 'Machines', value: machines.value.length },
    { label: 'En marche', value: count('Running'), tone: 'ok' },
    { label: 'Maintenance', value: count('Maintenance'), tone: 'warn' },
    { label: 'En erreur', value: count('Error'), tone: 'danger' },
    { label: 'Modèles', value: models.value.length },
  ])

  // Une ligne du tableau par ligne de production
  const lineRows = computed(() =>
    lines.value.map((line) => {
      const list = machines.value.filter((m) => m.productionLineId === line.id)
      return {
        line,
        total: list.length,
        byStatus: Object.fromEntries(STATUSES.map((s) => [s, list.filter((m) => m.status === s).length])) as Record<
          (typeof STATUSES)[number],
          number
        >,
      }
    }),
  )

  // Étapes du procédé DRAM couvertes par le catalogue (par nom de modèle)
  const processSteps = computed(() => {
    const names = new Set(models.value.map((m) => m.name.trim().toLowerCase()))
    return MODEL_TYPES.filter((t) => t.group === 'Ligne RAM').map((t) => ({
      step: t.step ?? '',
      label: t.label,
      inCatalog: names.has(t.label.toLowerCase()),
      placed: machines.value.filter((m) => m.machineModelName?.toLowerCase() === t.label.toLowerCase()).length,
    }))
  })
  const missingSteps = computed(() => processSteps.value.filter((s) => !s.inCatalog).length)

  async function load() {
    loading.value = true
    errorMessage.value = ''
    try {
      const [lineList, machineList, modelList] = await Promise.all([
        getProductionLines(),
        getMachines(),
        getMachineModels(),
      ])
      lines.value = lineList
      machines.value = machineList
      models.value = modelList
    } catch (error) {
      errorMessage.value = apiErrorMessage(error, 'Impossible de charger les données de l\'usine.')
    } finally {
      loading.value = false
    }
  }

  function openLine(lineId: string) {
    router.push({ name: 'editor', query: { ligne: lineId } })
  }

  function go(name: string) {
    router.push({ name })
  }

  onMounted(load)

  return {
    user,
    loading,
    errorMessage,
    kpis,
    lineRows,
    processSteps,
    missingSteps,
    statuses: STATUSES,
    statusLabel,
    openLine,
    go,
  }
}
