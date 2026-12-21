<script setup lang="ts">
import { useFactoryEditor } from './FactoryEditorComponent'
import MachineConfigPanelComponent from '../MachineConfigPanelComponent/MachineConfigPanelComponent.vue'

const {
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
  statuses,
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
} = useFactoryEditor()
</script>

<template>
  <div class="editor-page">
    <!-- Barre d'outils -->
    <div class="toolbar">
      <div class="tool-group">
        <PrimeSelect
          v-model="viewLine"
          :options="viewOptions"
          option-label="name"
          option-value="id"
          size="small"
          class="line-select"
          v-tooltip.bottom="'Lignes affichées'"
        >
          <template #value="{ value }">
            <span class="line-value">
              <i :class="value === 'all' ? 'pi pi-building' : 'pi pi-sitemap'" />
              {{ viewOptions.find((l) => l.id === value)?.name }}
            </span>
          </template>
        </PrimeSelect>
        <span class="tool-separator" />
        <PrimeButton
          icon="pi pi-arrows-alt"
          label="Déplacer"
          size="small"
          :outlined="mode !== 'translate'"
          @click="mode = 'translate'"
        />
        <PrimeButton
          icon="pi pi-refresh"
          label="Pivoter"
          size="small"
          :outlined="mode !== 'rotate'"
          @click="mode = 'rotate'"
        />
        <span class="tool-separator" />
        <PrimeButton
          icon="pi pi-th-large"
          :label="snap ? 'Grille : on' : 'Grille : off'"
          size="small"
          severity="secondary"
          :outlined="!snap"
          v-tooltip.bottom="'Aimanter : 25 cm / 15°'"
          @click="snap = !snap"
        />
        <PrimeButton
          :icon="animationsEnabled ? 'pi pi-pause' : 'pi pi-play'"
          :label="animationsEnabled ? 'Animations : on' : 'Animations : off'"
          size="small"
          severity="secondary"
          :outlined="!animationsEnabled"
          v-tooltip.bottom="'Les machines « En marche » sont animées'"
          @click="animationsEnabled = !animationsEnabled"
        />
        <PrimeButton
          icon="pi pi-expand"
          size="small"
          severity="secondary"
          outlined
          aria-label="Recentrer la vue"
          v-tooltip.bottom="'Recentrer la vue'"
          @click="frameAll"
        />
      </div>

      <div class="tool-group">
        <span v-if="saveState === 'saving'" class="save-state">
          <i class="pi pi-spin pi-spinner" /> Enregistrement...
        </span>
        <span v-else-if="saveState === 'saved'" class="save-state saved">
          <i class="pi pi-check" /> Enregistré
        </span>
      </div>
    </div>

    <PrimeMessage v-if="errorMessage" severity="error" closable @close="errorMessage = ''">
      {{ errorMessage }}
    </PrimeMessage>

    <div class="workspace">
      <!-- Scène 3D -->
      <div
        class="viewport"
        :class="{ 'drop-active': dropActive }"
        @dragover="onViewportDragOver"
        @dragleave="dropActive = false"
        @drop="onViewportDrop"
      >
        <div ref="viewport" class="canvas-host" />
        <div v-if="loading" class="overlay">Chargement du jumeau numérique...</div>
        <div v-else-if="lines.length === 0" class="overlay empty-scene interactive">
          <i class="pi pi-sitemap" />
          <strong>Aucune ligne de production</strong>
          <span>Crée une ligne : chaque machine de l'usine y est rattachée.</span>
          <PrimeButton label="Créer une ligne" icon="pi pi-plus" size="small" @click="openLines" />
        </div>
        <div v-else-if="visibleMachines.length === 0" class="overlay empty-scene">
          <i class="pi pi-inbox" />
          <strong>{{ machines.length === 0 ? 'L\'usine est vide' : 'Aucune machine dans cette ligne' }}</strong>
          <span>Clique sur un modèle de la bibliothèque, ou glisse-le ici.</span>
        </div>
        <div v-if="pickingTarget" class="pick-hint">
          <span class="dot" :class="pickingTarget" />
          Clique sur la surface où {{ pickingTarget === 'pick' ? 'prendre' : 'poser' }} la pièce
          <kbd>Échap</kbd> pour annuler
        </div>
        <div v-if="dropActive" class="drop-hint"><i class="pi pi-download" /> Lâcher pour poser la machine</div>
        <div class="help">
          Clic : sélectionner · Glisser : tourner la vue · Clic droit : déplacer la vue · Molette : zoom ·
          Ctrl+D : dupliquer · Suppr : supprimer
        </div>
      </div>

      <!-- Inspecteur -->
      <aside ref="sidePanel" class="side-panel">
        <template v-if="selected">
          <div class="panel-header">
            <div class="panel-title">
              <span class="panel-kicker">Inspecteur</span>
              <PrimeInputText
                v-model="inspector.name"
                maxlength="100"
                class="name-input"
                aria-label="Nom de la machine"
                @blur="saveInspector"
                @keydown.enter="($event.target as HTMLInputElement).blur()"
              />
              <p>{{ selected.machineModelName }} · {{ selected.type || 'Sans type' }}</p>
            </div>
            <PrimeButton
              icon="pi pi-times"
              text
              rounded
              severity="secondary"
              aria-label="Fermer"
              @click="selectMachine(null)"
            />
          </div>

          <label class="field">
            Ligne de production
            <PrimeSelect
              v-model="inspector.productionLineId"
              :options="lines"
              option-label="name"
              option-value="id"
              size="small"
              fluid
              @change="saveInspector"
            />
          </label>

          <div class="status-row">
            <PrimeSelect
              v-model="inspector.status"
              :options="statuses"
              option-label="label"
              option-value="value"
              size="small"
              class="status-select"
              @change="saveInspector"
            >
              <template #value="{ value }">
                <PrimeTag :value="statusLabel(value)" :severity="statusSeverity(value)" />
              </template>
            </PrimeSelect>
            <PrimeTag v-if="!selected.hasModel3D" value="Pas de modèle 3D" severity="secondary" icon="pi pi-box" />
          </div>

          <div class="panel-actions">
            <PrimeButton label="Centrer" icon="pi pi-eye" size="small" text @click="selectMachine(selected.id, true)" />
            <PrimeButton
              label="Dupliquer"
              icon="pi pi-copy"
              size="small"
              text
              v-tooltip.bottom="'Ctrl+D'"
              @click="duplicateSelected"
            />
            <PrimeButton
              label="Supprimer"
              icon="pi pi-trash"
              size="small"
              severity="danger"
              text
              v-tooltip.bottom="'Suppr'"
              @click="deleteSelected"
            />
          </div>

          <section>
            <h3>Placement</h3>
            <div class="placement-grid">
              <label>
                X (m)
                <PrimeInputNumber
                  v-model="placement.positionX"
                  :max-fraction-digits="3"
                  size="small"
                  fluid
                  @blur="onPlacementInput"
                  @keydown.enter="onPlacementInput"
                />
              </label>
              <label>
                Z (m)
                <PrimeInputNumber
                  v-model="placement.positionZ"
                  :max-fraction-digits="3"
                  size="small"
                  fluid
                  @blur="onPlacementInput"
                  @keydown.enter="onPlacementInput"
                />
              </label>
              <label>
                Hauteur (m)
                <PrimeInputNumber
                  v-model="placement.positionY"
                  :max-fraction-digits="3"
                  size="small"
                  fluid
                  @blur="onPlacementInput"
                  @keydown.enter="onPlacementInput"
                />
              </label>
              <label>
                Rotation (°)
                <PrimeInputNumber
                  v-model="placement.rotationY"
                  :min="-360"
                  :max="360"
                  :max-fraction-digits="2"
                  size="small"
                  fluid
                  @blur="onPlacementInput"
                  @keydown.enter="onPlacementInput"
                />
              </label>
              <label>
                Échelle
                <PrimeInputNumber
                  v-model="placement.scale"
                  :min="0.001"
                  :max="1000"
                  :max-fraction-digits="3"
                  size="small"
                  fluid
                  @blur="onPlacementInput"
                  @keydown.enter="onPlacementInput"
                />
              </label>
              <PrimeButton
                label="Rotation 0°"
                icon="pi pi-undo"
                text
                size="small"
                class="reset-button"
                @click="resetRotation"
              />
            </div>
          </section>

          <section v-if="selectedHeightRange">
            <h3>Hauteur du convoyeur</h3>
            <div class="height-control">
              <PrimeSlider
                v-model="selectedHeight"
                :min="selectedHeightRange.min"
                :max="selectedHeightRange.max"
                :step="0.01"
                class="height-slider"
              />
              <PrimeInputNumber
                v-model="selectedHeight"
                :min="selectedHeightRange.min"
                :max="selectedHeightRange.max"
                :min-fraction-digits="2"
                :max-fraction-digits="2"
                suffix=" m"
                size="small"
                class="height-input"
              />
            </div>
            <p class="hint">Enregistrée dans la configuration « Hauteur » de cette machine.</p>
          </section>

          <section v-if="selectedRig?.programmable && selectedProgram" class="program">
            <div class="section-title-row">
              <h3>Programme prise / dépose</h3>
              <div class="program-tools">
                <PrimeButton
                  icon="pi pi-arrow-right-arrow-left"
                  text
                  size="small"
                  severity="secondary"
                  aria-label="Inverser prise et dépose"
                  v-tooltip.left="'Inverser prise et dépose'"
                  @click="swapProgramPoints"
                />
                <PrimeButton
                  icon="pi pi-replay"
                  text
                  size="small"
                  severity="secondary"
                  aria-label="Programme par défaut"
                  v-tooltip.left="'Programme par défaut'"
                  @click="resetProgram"
                />
              </div>
            </div>

            <div v-for="target in (['pick', 'place'] as const)" :key="target" class="program-point">
              <div class="point-header">
                <span class="dot" :class="target" />
                <strong>{{ target === 'pick' ? 'Prise' : 'Dépose' }}</strong>
                <PrimeButton
                  :label="pickingTarget === target ? 'Annuler' : 'Pointer dans la scène'"
                  :icon="pickingTarget === target ? 'pi pi-times' : 'pi pi-map-marker'"
                  size="small"
                  :outlined="pickingTarget !== target"
                  class="point-pick"
                  @click="pickProgramPoint(target)"
                />
              </div>
              <div class="program-grid">
                <label v-for="field in programFields[target]" :key="field.key">
                  {{ field.label }}
                  <PrimeInputNumber
                    :model-value="selectedProgram[field.key]"
                    :min="field.min"
                    :max="field.max"
                    :step="field.step"
                    :min-fraction-digits="field.unit === 'm' ? 2 : 0"
                    :max-fraction-digits="field.unit === 'm' ? 3 : 1"
                    :suffix="` ${field.unit}`"
                    size="small"
                    fluid
                    @update:model-value="setProgramValue(field.key, $event)"
                  />
                </label>
              </div>
              <p v-if="selectedProgramCheck?.[target]" class="program-error">
                <i class="pi pi-exclamation-triangle" /> {{ selectedProgramCheck[target] }}
              </p>
            </div>

            <label class="approach">
              {{ programFields.approach.label }}
              <PrimeInputNumber
                :model-value="selectedProgram.approach"
                :min="programFields.approach.min"
                :max="programFields.approach.max"
                :step="programFields.approach.step"
                :min-fraction-digits="2"
                :max-fraction-digits="3"
                suffix=" m"
                size="small"
                show-buttons
                fluid
                @update:model-value="setProgramValue('approach', $event)"
              />
            </label>
            <p class="hint">
              Coordonnées dans le repère du robot (X devant, Z sur le côté, Y = hauteur de la surface).
              Portée utile ≈ 1,3 m. Les points suivent le robot si tu le déplaces.
            </p>
          </section>

          <p v-if="selectedRig && selected.status !== 'Running'" class="hint">
            <i class="pi pi-info-circle" /> Passe la machine « En marche » pour voir son animation.
          </p>

          <section>
            <h3>Configuration de cette machine</h3>
            <MachineConfigPanelComponent
              :key="`${selected.id}-${configPanelKey}`"
              :machine-id="selected.id"
              :hidden-names="hiddenConfigNames"
              @changed="onConfigurationsChanged"
            />
            <p v-if="selectedRig" class="hint">
              {{
                selectedRig.kind === 'conveyor'
                  ? 'Un paramètre « Vitesse » (m/s, négatif = sens inverse) règle la bande.'
                  : selectedRig.lamps
                    ? 'La colonne lumineuse suit le statut. « Vitesse » (%) règle la cadence des animations.'
                    : 'Un paramètre « Vitesse » (%) règle la vitesse du robot.'
              }}
            </p>
          </section>
        </template>

        <!-- Hiérarchie de la scène -->
        <template v-else>
          <div>
            <span class="panel-kicker">Scène</span>
            <h2>
              {{ activeLine ? viewOptions.find((l) => l.id === activeLine)?.name : 'Usine' }}
              ({{ visibleMachines.length }} machine{{ visibleMachines.length > 1 ? 's' : '' }})
            </h2>
          </div>

          <p v-if="lines.length === 0" class="muted">Aucune ligne de production.</p>

          <div v-for="group in hierarchy" :key="group.line.id" class="hierarchy-group">
            <div class="group-header">
              <i class="pi pi-sitemap" />
              <span>{{ group.line.name }}</span>
              <span class="group-count">{{ group.machines.length }}</span>
            </div>
            <p v-if="group.machines.length === 0" class="muted group-empty">Aucune machine.</p>
            <ul v-else class="machine-list">
              <li v-for="m in group.machines" :key="m.id">
                <button
                  type="button"
                  :class="{ active: m.id === selectedId }"
                  @click="selectMachine(m.id, true)"
                >
                  <i :class="m.hasModel3D ? 'pi pi-box' : 'pi pi-stop'" />
                  <span class="name">{{ m.name }}</span>
                  <PrimeTag :value="statusLabel(m.status)" :severity="statusSeverity(m.status)" />
                </button>
              </li>
            </ul>
          </div>
        </template>
      </aside>
    </div>

    <!-- Bibliothèque : catalogue de modèles -->
    <section class="library" :class="{ closed: !libraryOpen }">
      <header class="library-header">
        <button type="button" class="library-toggle" @click="libraryOpen = !libraryOpen">
          <i :class="libraryOpen ? 'pi pi-chevron-down' : 'pi pi-chevron-up'" />
          <strong>Bibliothèque</strong>
          <span class="library-count">{{ models.length }} modèle(s)</span>
        </button>

        <div v-if="libraryOpen" class="library-tools">
          <span class="add-line">
            Ajouter dans
            <PrimeSelect
              v-model="addLineId"
              :options="lines"
              option-label="name"
              option-value="id"
              placeholder="Aucune ligne"
              size="small"
              :disabled="activeLine !== null"
              class="add-line-select"
            />
          </span>
          <span class="search">
            <i class="pi pi-search" />
            <PrimeInputText v-model="librarySearch" placeholder="Rechercher…" size="small" />
          </span>
          <PrimeButton label="Gérer le catalogue" icon="pi pi-book" size="small" text @click="openCatalog" />
        </div>
      </header>

      <div v-if="libraryOpen" class="library-body">
        <div v-if="models.length === 0" class="library-empty">
          <span class="muted">Le catalogue est vide.</span>
          <PrimeButton label="Créer un modèle" icon="pi pi-plus" size="small" @click="openCatalog" />
        </div>
        <p v-else-if="libraryModels.length === 0" class="muted library-empty">Aucun modèle ne correspond.</p>

        <div v-else class="asset-grid">
          <button
            v-for="m in libraryModels"
            :key="m.id"
            type="button"
            class="asset-card"
            :class="{ busy: addingModelId === m.id }"
            :disabled="addingModelId !== null"
            draggable="true"
            title="Cliquer ou glisser dans la scène pour poser une machine"
            @dragstart="onCardDragStart($event, m)"
            @click="placeModel(m)"
          >
            <span class="asset-thumb">
              <img v-if="thumbnails[m.id]" :src="thumbnails[m.id]" :alt="m.name" draggable="false" />
              <i v-else-if="m.hasModel3D" class="pi pi-spin pi-spinner" />
              <i v-else class="pi pi-box placeholder-icon" />

              <span v-if="countInView[m.id]" class="asset-badge">× {{ countInView[m.id] }}</span>
              <span class="asset-add">
                <i :class="addingModelId === m.id ? 'pi pi-spin pi-spinner' : 'pi pi-plus'" />
              </span>
            </span>
            <span class="asset-info">
              <strong>{{ m.name }}</strong>
              <span>{{ m.type || 'Sans type' }}</span>
            </span>
          </button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped src="./FactoryEditorComponent.css" />
