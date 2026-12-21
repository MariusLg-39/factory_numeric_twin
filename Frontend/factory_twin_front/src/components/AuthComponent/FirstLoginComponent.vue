<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAuth } from './useAuth'
import ChangePasswordForm from './ChangePasswordForm.vue'
import { PROCESS_STEPS } from './passwordRules'

const router = useRouter()
const { user, logout } = useAuth()

async function done() {
  await router.push({ name: 'home' })
}

async function cancel() {
  await logout()
  await router.push({ name: 'login' })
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
        <p class="kicker side-kicker">Première connexion</p>
        <h1>Choisissez votre<br />mot de passe</h1>
        <ol class="process">
          <li v-for="(step, index) in PROCESS_STEPS" :key="step">
            <span class="num">{{ String(index + 1).padStart(2, '0') }}</span>{{ step }}
          </li>
        </ol>
      </div>
      <p class="side-foot num">v1 · salle blanche · 300 mm</p>
    </aside>

    <section class="auth-main">
      <div class="auth-form">
        <header>
          <p class="kicker">Étape obligatoire</p>
          <h2>Bonjour {{ user?.firstName }}</h2>
          <p class="lead">
            Le mot de passe utilisé pour cette connexion est provisoire. Remplacez-le pour accéder à l'application.
          </p>
        </header>

        <ChangePasswordForm mode="first" @done="done" />

        <button type="button" class="link-button" @click="cancel">
          <i class="pi pi-sign-out" /> Se déconnecter
        </button>
      </div>
    </section>
  </main>
</template>

<style scoped src="./LoginComponent.css" />
