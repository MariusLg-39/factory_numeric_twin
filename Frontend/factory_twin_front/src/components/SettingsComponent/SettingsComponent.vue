<script setup lang="ts">
import { useAuth } from '../AuthComponent/useAuth'
import ChangePasswordForm from '../AuthComponent/ChangePasswordForm.vue'

const { user } = useAuth()
</script>

<template>
  <div class="settings-page">
    <section class="panel">
      <header class="panel-head">
        <span class="kicker">Compte</span>
      </header>
      <dl class="facts">
        <dt>Nom</dt>
        <dd>{{ user?.firstName }} {{ user?.lastName }}</dd>
        <dt>E-mail</dt>
        <dd class="num">{{ user?.email }}</dd>
        <dt>Rôle</dt>
        <dd>{{ user?.roles?.includes('Admin') ? 'Administrateur' : 'Opérateur' }}</dd>
      </dl>
    </section>

    <section class="panel">
      <header class="panel-head">
        <span class="kicker">Mot de passe</span>
      </header>
      <div class="panel-body">
        <ChangePasswordForm mode="settings" />
      </div>
    </section>
  </div>
</template>

<style scoped src="./SettingsComponent.css" />
