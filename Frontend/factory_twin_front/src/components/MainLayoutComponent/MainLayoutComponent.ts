import { ref } from 'vue'
import { useRouter } from 'vue-router'

import { useAuth } from '../AuthComponent/useAuth'

export function useMainLayout() {
  const router = useRouter()
  const { user, logout } = useAuth()

  const sidebarCollapsed = ref(false)

  const today = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date())

  async function handleLogout() {
    await logout()
    await router.push({ name: 'login' })
  }

  return {
    user,
    sidebarCollapsed,
    today,
    handleLogout,
  }
}
