<script setup lang="ts">
import { useMachinePage } from './MachineComponent'
import MachineConfigPanelComponent from '../MachineConfigPanelComponent/MachineConfigPanelComponent.vue'

const {
  machines,
  visibleMachines,
  productionLines,
  lineOptions,
  lineFilter,
  statuses,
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
} = useMachinePage()
</script>

<template>
  <div class="machine-page">
    <div class="page-header">
      <div class="header-left">
        <PrimeSelect
          v-model="lineFilter"
          :options="lineOptions"
          option-label="name"
          option-value="id"
          class="line-select"
        />
        <span class="count">{{ visibleMachines.length }} machine(s)</span>
      </div>
      <PrimeButton
        label="Ajouter depuis l'éditeur 3D"
        icon="pi pi-th-large"
        :disabled="productionLines.length === 0"
        @click="addFromEditor"
      />
    </div>

    <PrimeMessage v-if="errorMessage" severity="error" closable @close="errorMessage = ''">
      {{ errorMessage }}
    </PrimeMessage>
    <PrimeMessage v-if="successMessage" severity="success" :closable="false">
      {{ successMessage }}
    </PrimeMessage>

    <PrimeMessage v-if="!loading && !errorMessage && productionLines.length === 0" severity="warn" :closable="false">
      Crée d'abord une ligne de production (page « Lignes ») : chaque machine de l'usine y est rattachée.
    </PrimeMessage>

    <div class="table-card">
      <PrimeDataTable
        :value="visibleMachines"
        :loading="loading"
        data-key="id"
        striped-rows
        size="small"
        scrollable
      >
        <template #empty>
          {{ machines.length === 0 ? 'Aucune machine. Pose-les depuis l\'éditeur 3D.' : 'Aucune machine dans cette ligne.' }}
        </template>

        <PrimeColumn field="name" header="Nom" sortable />
        <PrimeColumn field="machineModelName" header="Modèle" sortable>
          <template #body="{ data }">
            <span class="model-name">
              <i :class="data.hasModel3D ? 'pi pi-box' : 'pi pi-stop'" />
              {{ data.machineModelName }}
            </span>
          </template>
        </PrimeColumn>
        <PrimeColumn field="type" header="Type" sortable />
        <PrimeColumn field="productionLineName" header="Ligne" sortable />

        <PrimeColumn field="status" header="Statut" sortable>
          <template #body="{ data }">
            <PrimeTag :value="statusLabel(data.status)" :severity="statusSeverity(data.status)" />
          </template>
        </PrimeColumn>

        <PrimeColumn header="Actions" class="actions-column">
          <template #body="{ data }">
            <div class="actions">
              <PrimeButton
                icon="pi pi-sliders-h"
                text
                rounded
                aria-label="Configurations"
                v-tooltip.top="'Configurations'"
                @click="configMachine = data"
              />
              <PrimeButton
                icon="pi pi-th-large"
                text
                rounded
                aria-label="Voir dans l'usine 3D"
                v-tooltip.top="'Voir dans l\'usine 3D'"
                @click="openInEditor(data)"
              />
              <PrimeButton
                icon="pi pi-copy"
                text
                rounded
                aria-label="Dupliquer"
                v-tooltip.top="'Dupliquer'"
                @click="duplicate(data)"
              />
              <PrimeButton
                icon="pi pi-pencil"
                text
                rounded
                aria-label="Modifier"
                v-tooltip.top="'Modifier'"
                @click="openEdit(data)"
              />
              <PrimeButton
                icon="pi pi-trash"
                text
                rounded
                severity="danger"
                aria-label="Supprimer"
                v-tooltip.top="'Supprimer'"
                @click="remove(data)"
              />
            </div>
          </template>
        </PrimeColumn>
      </PrimeDataTable>
    </div>

    <!-- Modification -->
    <PrimeDialog
      v-model:visible="formVisible"
      header="Modifier la machine"
      modal
      :closable="!saving"
      :style="{ width: '28rem' }"
      :breakpoints="{ '575px': '95vw' }"
    >
      <form class="machine-form" @submit.prevent="submit">
        <p class="muted">Modèle : <strong>{{ editing?.machineModelName }}</strong></p>

        <label>
          Nom
          <PrimeInputText v-model="form.name" required maxlength="100" fluid />
        </label>

        <label>
          Ligne de production
          <PrimeSelect
            v-model="form.productionLineId"
            :options="productionLines"
            option-label="name"
            option-value="id"
            fluid
          />
        </label>

        <label>
          Statut
          <PrimeSelect v-model="form.status" :options="statuses" option-label="label" option-value="value" fluid />
        </label>

        <PrimeMessage v-if="formError" severity="error" :closable="false">{{ formError }}</PrimeMessage>

        <div class="form-footer">
          <PrimeButton label="Annuler" text severity="secondary" :disabled="saving" @click="formVisible = false" />
          <PrimeButton type="submit" label="Enregistrer" :loading="saving" />
        </div>
      </form>
    </PrimeDialog>

    <!-- Configurations de la machine -->
    <PrimeDialog
      :visible="configMachine !== null"
      :header="configMachine ? `Configurations – ${configMachine.name}` : ''"
      modal
      :style="{ width: '32rem' }"
      :breakpoints="{ '575px': '95vw' }"
      @update:visible="(v: boolean) => { if (!v) configMachine = null }"
    >
      <MachineConfigPanelComponent v-if="configMachine" :machine-id="configMachine.id" />
    </PrimeDialog>
  </div>
</template>

<style scoped src="./MachineComponent.css" />
