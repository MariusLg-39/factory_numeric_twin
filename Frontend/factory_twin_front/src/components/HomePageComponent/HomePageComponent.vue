<script setup lang="ts">
import { useHomePage } from './HomePageComponent'

const { user, loading, errorMessage, kpis, lineRows, processSteps, missingSteps, statuses, statusLabel, openLine, go } =
  useHomePage()
</script>

<template>
  <div class="dashboard">
    <p class="greeting">
      Bonjour <strong>{{ user?.firstName }}</strong>.
      <span v-if="!loading">Voici l'état de l'usine.</span>
    </p>

    <PrimeMessage v-if="errorMessage" severity="error" :closable="false">{{ errorMessage }}</PrimeMessage>

    <!-- Indicateurs -->
    <dl class="kpis">
      <div v-for="kpi in kpis" :key="kpi.label" class="kpi" :class="kpi.tone">
        <dt class="kicker">{{ kpi.label }}</dt>
        <dd class="num">{{ loading ? '—' : kpi.value }}</dd>
      </div>
    </dl>

    <div class="columns">
      <!-- Lignes de production -->
      <section class="panel">
        <header class="panel-head">
          <span class="kicker">Lignes de production</span>
          <button type="button" class="text-link" @click="go('production-lines')">Gérer</button>
        </header>

        <p v-if="!loading && lineRows.length === 0" class="empty">
          Aucune ligne. <button type="button" class="text-link" @click="go('production-lines')">Créer une ligne</button>
        </p>

        <table v-else class="grid-table">
          <thead>
            <tr>
              <th>Ligne</th>
              <th class="right">Machines</th>
              <th v-for="status in statuses" :key="status" class="right">{{ statusLabel(status) }}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in lineRows" :key="row.line.id">
              <td>
                <strong>{{ row.line.name }}</strong>
              </td>
              <td class="right num">{{ row.total }}</td>
              <td v-for="status in statuses" :key="status" class="right num" :class="{ zero: !row.byStatus[status] }">
                <span class="dot" :class="status" />{{ row.byStatus[status] }}
              </td>
              <td class="right">
                <button type="button" class="text-link" @click="openLine(row.line.id)">Voir en 3D</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Couverture du procédé DRAM -->
      <section class="panel">
        <header class="panel-head">
          <span class="kicker">Procédé DRAM</span>
          <button v-if="missingSteps" type="button" class="text-link" @click="go('catalog')">
            {{ missingSteps }} équipement(s) à ajouter
          </button>
        </header>
        <ol class="steps">
          <li v-for="s in processSteps" :key="s.label" :class="{ missing: !s.inCatalog }">
            <span class="num step">{{ s.step.split('.')[0]?.padStart(2, '0') }}</span>
            <span class="step-label">{{ s.label }}</span>
            <span class="num placed">{{ s.inCatalog ? `× ${s.placed}` : '—' }}</span>
          </li>
        </ol>
      </section>
    </div>
  </div>
</template>

<style scoped src="./HomePageComponent.css" />
