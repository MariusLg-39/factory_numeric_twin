<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAuth } from './useAuth'
import { PASSWORD_RULES } from './passwordRules'

const props = defineProps<{
  // first : première connexion (mot de passe provisoire) · settings : changement volontaire
  mode: 'first' | 'settings'
}>()

const emit = defineEmits<{ (e: 'done'): void }>()

const { changePassword } = useAuth()

const current = ref('')
const next = ref('')
const confirm = ref('')
const loading = ref(false)
const error = ref('')
const success = ref(false)

const rules = computed(() => PASSWORD_RULES.map((r) => ({ label: r.label, ok: r.test(next.value) })))
const matches = computed(() => next.value.length > 0 && next.value === confirm.value)
const differs = computed(() => next.value.length > 0 && next.value !== current.value)
const valid = computed(() => rules.value.every((r) => r.ok) && matches.value && differs.value && current.value.length > 0)

async function submit() {
  error.value = ''
  success.value = false
  if (!valid.value) {
    error.value = 'Le nouveau mot de passe ne respecte pas toutes les règles.'
    return
  }

  loading.value = true
  try {
    await changePassword(current.value, next.value)
    current.value = next.value = confirm.value = ''
    success.value = props.mode === 'settings'
    emit('done')
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Impossible de changer le mot de passe.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <form class="password-form" @submit.prevent="submit">
    <PrimeMessage v-if="error" severity="error" :closable="false">{{ error }}</PrimeMessage>
    <PrimeMessage v-if="success" severity="success" :closable="false">Mot de passe modifié.</PrimeMessage>

    <label class="field">
      <span>{{ mode === 'first' ? 'Mot de passe provisoire' : 'Mot de passe actuel' }}</span>
      <PrimePassword
        v-model="current"
        :feedback="false"
        toggle-mask
        autocomplete="current-password"
        :disabled="loading"
        fluid
      />
    </label>

    <label class="field">
      <span>Nouveau mot de passe</span>
      <PrimePassword v-model="next" :feedback="false" toggle-mask autocomplete="new-password" :disabled="loading" fluid />
    </label>

    <label class="field">
      <span>Confirmation</span>
      <PrimePassword v-model="confirm" :feedback="false" toggle-mask autocomplete="new-password" :disabled="loading" fluid />
    </label>

    <ul class="rules">
      <li v-for="rule in rules" :key="rule.label" :class="{ ok: rule.ok }">
        <i :class="rule.ok ? 'pi pi-check' : 'pi pi-minus'" /> {{ rule.label }}
      </li>
      <li :class="{ ok: matches }"><i :class="matches ? 'pi pi-check' : 'pi pi-minus'" /> confirmation identique</li>
      <li :class="{ ok: differs }"><i :class="differs ? 'pi pi-check' : 'pi pi-minus'" /> différent de l'actuel</li>
    </ul>

    <PrimeButton
      type="submit"
      :label="mode === 'first' ? 'Enregistrer et continuer' : 'Changer le mot de passe'"
      :loading="loading"
      :disabled="loading"
      fluid
    />
  </form>
</template>

<style scoped>
.password-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.field > span {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--ink-soft);
}

.rules {
  margin: 0;
  padding: 0.65rem 0.8rem;
  list-style: none;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.25rem 1rem;
  border: 1px solid var(--line);
  background: var(--surface);
  font-size: 0.78rem;
  color: var(--faint);
}

.rules li {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.rules i {
  font-size: 0.7rem;
}

.rules li.ok {
  color: var(--ok);
}
</style>
