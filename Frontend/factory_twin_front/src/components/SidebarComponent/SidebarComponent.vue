<script setup lang="ts">
import { useSidebar } from './SidebarComponent'

const props = defineProps<{
  collapsed: boolean
}>()

const emit = defineEmits<{
  (e: 'update:collapsed', value: boolean): void
  (e: 'logout'): void
}>()

const { user, initials, roleLabel, navGroups, toggleCollapsed, handleLogout, navigate, isActive, settingsItem } =
  useSidebar(props, emit)
</script>

<template>
  <aside class="sidebar" :class="{ collapsed }">
    <div class="brand">
      <span class="mark" aria-hidden="true">FT</span>
      <span v-if="!collapsed" class="brand-text">
        <strong>Factory Twin</strong>
        <span>Jumeau numérique</span>
      </span>
    </div>

    <nav class="nav">
      <div v-for="group in navGroups" :key="group.label" class="nav-group">
        <span v-if="!collapsed" class="nav-label">{{ group.label }}</span>
        <span v-else class="nav-rule" />
        <button
          v-for="item in group.items"
          :key="item.key"
          type="button"
          class="nav-item"
          :class="{ active: isActive(item) }"
          v-tooltip.right="collapsed ? item.label : ''"
          @click="navigate(item)"
        >
          <i :class="item.icon" />
          <span v-if="!collapsed">{{ item.label }}</span>
        </button>
      </div>
    </nav>

    <div class="footer">
      <div v-if="user" class="who" :title="user.email">
        <span class="avatar">{{ initials }}</span>
        <span v-if="!collapsed" class="who-text">
          <strong>{{ user.firstName }} {{ user.lastName }}</strong>
          <span>{{ roleLabel }}</span>
        </span>
      </div>
      <div class="footer-actions">
        <button
          type="button"
          class="icon-button"
          :class="{ active: isActive(settingsItem) }"
          :aria-label="settingsItem.label"
          v-tooltip.top="settingsItem.label"
          @click="navigate(settingsItem)"
        >
          <i :class="settingsItem.icon" />
        </button>
        <button type="button" class="icon-button" aria-label="Déconnexion" v-tooltip.top="'Déconnexion'" @click="handleLogout">
          <i class="pi pi-sign-out" />
        </button>
        <button
          type="button"
          class="icon-button"
          :aria-label="collapsed ? 'Déplier le menu' : 'Replier le menu'"
          @click="toggleCollapsed"
        >
          <i :class="collapsed ? 'pi pi-angle-double-right' : 'pi pi-angle-double-left'" />
        </button>
      </div>
    </div>
  </aside>
</template>

<style scoped src="./SidebarComponent.css" />
