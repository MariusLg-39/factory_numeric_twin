import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  MACHINE_STATUSES,
  apiErrorMessage,
  deleteMachine,
  duplicateMachine,
  getMachines,
  getProductionLines,
  statusLabel,
  statusSeverity,
  updateMachine,
  type Machine,
  type MachineRequest,
  type ProductionLine,
} from '@/services/machineService'

const ALL_LINES = 'all'

// Machines réelles de toutes les lignes (instances des modèles du catalogue)
export function useMachinePage() {
  const router = useRouter()
  const route = useRoute()

  const machines = ref<Machine[]>([])
  const productionLines = ref<ProductionLine[]>([])
  const loading = ref(false)
  const errorMessage = ref('')
  const successMessage = ref('')

  const lineFilter = ref<string>(typeof route.query.ligne === 'string' ? route.query.ligne : ALL_LINES)
  const lineOptions = computed(() => [{ id: ALL_LINES, name: 'Toutes les lignes' }, ...productionLines.value])
  const activeLine = computed(() => (lineFilter.value === ALL_LINES ? null : lineFilter.value))

  const visibleMachines = computed(() =>
    machines.value.filter((m) => !activeLine.value || m.productionLineId === activeLine.value),
  )

  // Garde la ligne choisie dans l'URL
  watch(lineFilter, (value) => {
    router.replace({ query: value === ALL_LINES ? {} : { ligne: value } })
  })

  // ---------------- Modification ----------------
  const formVisible = ref(false)
  const editing = ref<Machine | null>(null)
  const form = reactive<MachineRequest>({ name: '', status: 'Stopped', productionLineId: '' })
  const formError = ref('')
  const saving = ref(false)

  const configMachine = ref<Machine | null>(null)

  function flash(message: string) {
    successMessage.value = message
    setTimeout(() => {
      if (successMessage.value === message) successMessage.value = ''
    }, 3500)
  }

  async function load() {
    loading.value = true
    errorMessage.value = ''
    try {
      const [machineList, lines] = await Promise.all([getMachines(), getProductionLines()])
      machines.value = machineList
      productionLines.value = lines
    } catch (error) {
      errorMessage.value = apiErrorMessage(error, 'Impossible de charger les machines.')
    } finally {
      loading.value = false
    }
  }

  function openEdit(machine: Machine) {
    editing.value = machine
    formError.value = ''
    Object.assign(form, {
      name: machine.name,
      status: machine.status,
      productionLineId: machine.productionLineId,
    })
    formVisible.value = true
  }

  async function submit() {
    if (!editing.value) return
    saving.value = true
    formError.value = ''
    try {
      await updateMachine(editing.value.id, { ...form, name: form.name.trim() })
      formVisible.value = false
      flash('Machine modifiée.')
      await load()
    } catch (error) {
      formError.value = apiErrorMessage(error, "Impossible d'enregistrer la machine.")
    } finally {
      saving.value = false
    }
  }

  async function duplicate(machine: Machine) {
    errorMessage.value = ''
    try {
      const copy = await duplicateMachine(machine.id)
      machines.value.push(copy)
      flash(`« ${copy.name} » créée (copie de « ${machine.name} »).`)
    } catch (error) {
      errorMessage.value = apiErrorMessage(error, 'Impossible de dupliquer la machine.')
    }
  }

  async function remove(machine: Machine) {
    if (!confirm(`Supprimer la machine « ${machine.name} » et sa configuration ?`)) return

    errorMessage.value = ''
    try {
      await deleteMachine(machine.id)
      machines.value = machines.value.filter((m) => m.id !== machine.id)
      flash('Machine supprimée.')
    } catch (error) {
      errorMessage.value = apiErrorMessage(error, 'Impossible de supprimer la machine.')
    }
  }

  function openInEditor(machine: Machine) {
    router.push({ name: 'editor', query: { ligne: machine.productionLineId, machine: machine.id } })
  }

  // Les machines se posent depuis l'éditeur 3D de la ligne
  function addFromEditor() {
    const line = activeLine.value ?? productionLines.value[0]?.id
    router.push({ name: 'editor', query: line ? { ligne: line } : {} })
  }

  onMounted(load)

  return {
    machines,
    visibleMachines,
    productionLines,
    lineOptions,
    lineFilter,
    statuses: MACHINE_STATUSES,
    loading,
    errorMessage,
    successMessage,
    formVisible,
    editing,
    form,
    formError,
    saving,
    configMachine,
    statusLabel,
    statusSeverity,
    openEdit,
    submit,
    duplicate,
    remove,
    openInEditor,
    addFromEditor,
  }
}
