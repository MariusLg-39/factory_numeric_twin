<script setup lang="ts">
import { useProductionLinePage } from './ProductionLineComponent'

const {
  lines,
  loading,
  errorMessage,
  successMessage,
  formVisible,
  editing,
  form,
  formError,
  saving,
  openCreate,
  openEdit,
  submit,
  remove,
  openEditor,
  openMachines,
} = useProductionLinePage()
</script>

<template>
  <div class="production-line-page">
    <div class="page-header">
      <p class="intro">
        Les lignes regroupent les machines de l'usine. Dans l'éditeur 3D, on peut afficher toute l'usine
        ou une seule ligne.
      </p>
      <PrimeButton label="Nouvelle ligne" icon="pi pi-plus" @click="openCreate" />
    </div>

    <PrimeMessage v-if="errorMessage" severity="error" closable @close="errorMessage = ''">
      {{ errorMessage }}
    </PrimeMessage>
    <PrimeMessage v-if="successMessage" severity="success" :closable="false">
      {{ successMessage }}
    </PrimeMessage>

    <p v-if="loading" class="muted">Chargement des lignes…</p>

    <div v-else-if="lines.length === 0" class="empty">
      <i class="pi pi-sitemap" />
      <strong>Aucune ligne de production</strong>
      <span>Crée ta première ligne pour y poser des machines dans l'usine 3D.</span>
      <PrimeButton label="Nouvelle ligne" icon="pi pi-plus" @click="openCreate" />
    </div>

    <div v-else class="line-grid">
      <article v-for="line in lines" :key="line.id" class="line-card">
        <div class="line-top">
          <span class="line-icon"><i class="pi pi-sitemap" /></span>
          <div class="line-actions">
            <PrimeButton
              icon="pi pi-pencil"
              text
              rounded
              size="small"
              aria-label="Modifier"
              v-tooltip.top="'Modifier'"
              @click="openEdit(line)"
            />
            <PrimeButton
              icon="pi pi-trash"
              text
              rounded
              size="small"
              severity="danger"
              aria-label="Supprimer"
              v-tooltip.top="'Supprimer'"
              @click="remove(line)"
            />
          </div>
        </div>

        <h2>{{ line.name }}</h2>
        <p class="line-description">{{ line.description || 'Pas de description.' }}</p>

        <button type="button" class="machine-count" @click="openMachines(line)">
          <i class="pi pi-cog" /> {{ line.machineCount }} machine(s)
        </button>

        <PrimeButton
          label="Voir dans l'usine 3D"
          icon="pi pi-th-large"
          class="open-button"
          @click="openEditor(line)"
        />
      </article>
    </div>

    <PrimeDialog
      v-model:visible="formVisible"
      :header="editing ? 'Modifier la ligne' : 'Nouvelle ligne de production'"
      modal
      :closable="!saving"
      :style="{ width: '30rem' }"
      :breakpoints="{ '575px': '95vw' }"
    >
      <form class="line-form" @submit.prevent="submit">
        <label>
          Nom
          <PrimeInputText v-model="form.name" required maxlength="100" placeholder="ex : Ligne Wafer A" fluid />
        </label>
        <label>
          Description
          <PrimeInputText v-model="form.description" maxlength="500" placeholder="Facultatif" fluid />
        </label>

        <PrimeMessage v-if="formError" severity="error" :closable="false">{{ formError }}</PrimeMessage>

        <div class="form-footer">
          <PrimeButton label="Annuler" text severity="secondary" :disabled="saving" @click="formVisible = false" />
          <PrimeButton
            type="submit"
            :label="editing ? 'Enregistrer' : 'Créer'"
            :loading="saving"
          />
        </div>
      </form>
    </PrimeDialog>
  </div>
</template>

<style scoped src="./ProductionLineComponent.css" />
