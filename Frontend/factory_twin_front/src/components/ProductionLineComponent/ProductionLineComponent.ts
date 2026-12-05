import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  apiErrorMessage,
  createProductionLine,
  deleteProductionLine,
  getProductionLines,
  updateProductionLine,
  type ProductionLine,
  type ProductionLineRequest,
} from '@/services/machineService'

// Lignes de production : regroupements de machines dans l'usine (une seule scène 3D)
export function useProductionLinePage() {
  const router = useRouter()

  const lines = ref<ProductionLine[]>([])
  const loading = ref(false)
  const errorMessage = ref('')
  const successMessage = ref('')

  const formVisible = ref(false)
  const editing = ref<ProductionLine | null>(null)
  const form = reactive<ProductionLineRequest>({ name: '', description: '' })
  const formError = ref('')
  const saving = ref(false)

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
      lines.value = await getProductionLines()
    } catch (error) {
      errorMessage.value = apiErrorMessage(error, 'Impossible de charger les lignes de production.')
    } finally {
      loading.value = false
    }
  }

  function openForm(line: ProductionLine | null) {
    editing.value = line
    formError.value = ''
    Object.assign(form, { name: line?.name ?? '', description: line?.description ?? '' })
    formVisible.value = true
  }

  async function submit() {
    saving.value = true
    formError.value = ''
    const request = { name: form.name.trim(), description: form.description.trim() }

    try {
      if (editing.value) {
        await updateProductionLine(editing.value.id, request)
        flash('Ligne modifiée.')
        formVisible.value = false
        await load()
      } else {
        const created = await createProductionLine(request)
        formVisible.value = false
        flash(`Ligne « ${created.name} » créée.`)
        await load()
      }
    } catch (error) {
      formError.value = apiErrorMessage(error, "Impossible d'enregistrer la ligne.")
    } finally {
      saving.value = false
    }
  }

  async function remove(line: ProductionLine) {
    const warning = line.machineCount
      ? `\n\nSes ${line.machineCount} machine(s) seront supprimées avec leurs configurations.`
      : ''
    if (!confirm(`Supprimer la ligne « ${line.name} » ?${warning}`)) return

    errorMessage.value = ''
    try {
      await deleteProductionLine(line.id)
      lines.value = lines.value.filter((l) => l.id !== line.id)
      flash('Ligne supprimée.')
    } catch (error) {
      errorMessage.value = apiErrorMessage(error, 'Impossible de supprimer la ligne.')
    }
  }

  function openEditor(line: ProductionLine) {
    router.push({ name: 'editor', query: { ligne: line.id } })
  }

  function openMachines(line: ProductionLine) {
    router.push({ name: 'machines', query: { ligne: line.id } })
  }

  onMounted(load)

  return {
    lines,
    loading,
    errorMessage,
    successMessage,
    formVisible,
    editing,
    form,
    formError,
    saving,
    openCreate: () => openForm(null),
    openEdit: (line: ProductionLine) => openForm(line),
    submit,
    remove,
    openEditor,
    openMachines,
  }
}
