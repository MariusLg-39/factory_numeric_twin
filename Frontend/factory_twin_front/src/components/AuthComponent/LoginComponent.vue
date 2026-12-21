<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

import { useAuth } from './useAuth'
import { PROCESS_STEPS } from './passwordRules'

const router = useRouter()
const { login } = useAuth()

const email = ref('')
const password = ref('')
const loading = ref(false)
const error = ref('')
const isDev = import.meta.env.DEV

async function handleLogin() {
  error.value = ''

  if (!email.value || !password.value) {
    error.value = 'Renseignez votre adresse e-mail et votre mot de passe.'
    return
  }

  loading.value = true
  try {
    await login(email.value, password.value)
    // Le routeur redirige vers la première connexion si le mot de passe est provisoire
    await router.push({ name: 'home' })
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Une erreur est survenue lors de la connexion.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="auth-page">
    <aside class="auth-side">
      <div class="side-brand">
        <span class="mark">FT</span>
        <span>Factory Twin</span>
      </div>

      <div class="side-body">
        <p class="kicker side-kicker">Jumeau numérique</p>
        <h1>Ligne de production<br />de mémoire DRAM</h1>
        <ol class="process">
          <li v-for="(step, index) in PROCESS_STEPS" :key="step">
            <span class="num">{{ String(index + 1).padStart(2, '0') }}</span>{{ step }}
          </li>
        </ol>
      </div>

      <p class="side-foot num">v1 · salle blanche · 300 mm</p>
    </aside>

    <section class="auth-main">
      <form class="auth-form" @submit.prevent="handleLogin">
        <header>
          <p class="kicker">Connexion</p>
          <h2>Accès opérateur</h2>
        </header>

        <PrimeMessage v-if="error" severity="error" :closable="false">{{ error }}</PrimeMessage>

        <label class="field" for="email">
          <span>Adresse e-mail</span>
          <PrimeInputText
            id="email"
            v-model="email"
            name="email"
            type="email"
            autocomplete="username"
            :disabled="loading"
            fluid
          />
        </label>

        <label class="field" for="password">
          <span>Mot de passe</span>
          <PrimePassword
            id="password"
            v-model="password"
            name="password"
            autocomplete="current-password"
            :feedback="false"
            toggle-mask
            :disabled="loading"
            fluid
          />
        </label>

        <PrimeButton type="submit" label="Se connecter" :loading="loading" :disabled="loading" fluid />

        <p class="first-login">
          Première connexion : utilisez l'identifiant et le mot de passe provisoire fournis par l'administrateur.
          Vous choisirez ensuite votre propre mot de passe.
        </p>

        <p v-if="isDev" class="dev-hint">
          <span class="kicker">Dev</span>
          Compte initial <code>admin@factory-twin.com</code> — mot de passe dans
          <code>Backend/appsettings.Development.json</code> (InitialAdmin).
        </p>
      </form>
    </section>
  </main>
</template>

<style scoped src="./LoginComponent.css" />
