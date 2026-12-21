<script setup lang="ts">
import { useMainLayout } from './MainLayoutComponent'
import SidebarComponent from '../SidebarComponent/SidebarComponent.vue'

const { sidebarCollapsed, today, handleLogout } = useMainLayout()
</script>

<template>
  <main class="shell">
    <SidebarComponent v-model:collapsed="sidebarCollapsed" @logout="handleLogout" />

    <section class="main-content" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
      <header class="topbar">
        <div class="title">
          <span class="kicker">Factory Twin / {{ $route.meta.section ?? 'Usine' }}</span>
          <h1>{{ $route.meta.title }}</h1>
        </div>
        <p class="subtitle">{{ $route.meta.subtitle }}</p>
        <span class="date num">{{ today }}</span>
      </header>

      <router-view />
    </section>
  </main>
</template>

<style scoped src="./MainLayoutComponent.css" />
