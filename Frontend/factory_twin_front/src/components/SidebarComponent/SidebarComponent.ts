import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../AuthComponent/useAuth'

export interface SidebarNavItem {
  key: string
  label: string
  icon: string
  routeName?: string
  group: 'Usine' | 'Référentiel' | 'Administration'
  adminOnly?: boolean
}

type SidebarEmit = {
  (e: 'update:collapsed', value: boolean): void
  (e: 'logout'): void
}

const allNavItems: SidebarNavItem[] = [
  { key: 'home', label: 'Tableau de bord', icon: 'pi pi-gauge', routeName: 'home', group: 'Usine' },
  { key: 'editor', label: 'Éditeur 3D', icon: 'pi pi-box', routeName: 'editor', group: 'Usine' },
  { key: 'lines', label: 'Lignes', icon: 'pi pi-sitemap', routeName: 'production-lines', group: 'Usine' },
  { key: 'machines', label: 'Machines', icon: 'pi pi-cog', routeName: 'machines', group: 'Usine' },
  { key: 'catalog', label: 'Catalogue', icon: 'pi pi-book', routeName: 'catalog', group: 'Référentiel' },
  { key: 'products', label: 'Produits', icon: 'pi pi-tag', routeName: 'products', group: 'Référentiel' },
  { key: 'users', label: 'Utilisateurs', icon: 'pi pi-users', routeName: 'users', group: 'Administration', adminOnly: true },
]

const settingsItem: SidebarNavItem = {
  key: 'settings',
  label: 'Paramètres',
  icon: 'pi pi-sliders-h',
  routeName: 'settings',
  group: 'Administration',
}

export function useSidebar(props: { collapsed: boolean }, emit: SidebarEmit) {
  const router = useRouter()
  const route = useRoute()
  const { user } = useAuth()

  const isAdmin = computed(() => user.value?.roles?.includes('Admin') ?? false)

  const navGroups = computed(() => {
    const items = allNavItems.filter((item) => !item.adminOnly || isAdmin.value)
    const groups: { label: string; items: SidebarNavItem[] }[] = []
    for (const item of items) {
      const group = groups.find((g) => g.label === item.group)
      if (group) group.items.push(item)
      else groups.push({ label: item.group, items: [item] })
    }
    return groups
  })

  const initials = computed(() => {
    const u = user.value
    if (!u) return '?'
    return `${u.firstName?.[0] ?? ''}${u.lastName?.[0] ?? ''}`.toUpperCase() || u.email[0]!.toUpperCase()
  })

  const roleLabel = computed(() => (isAdmin.value ? 'Administrateur' : 'Opérateur'))

  function toggleCollapsed() {
    emit('update:collapsed', !props.collapsed)
  }

  function handleLogout() {
    emit('logout')
  }

  function navigate(item: SidebarNavItem) {
    if (item.routeName) router.push({ name: item.routeName })
  }

  function isActive(item: SidebarNavItem) {
    return !!item.routeName && route.name === item.routeName
  }

  return {
    user,
    initials,
    roleLabel,
    navGroups,
    toggleCollapsed,
    handleLogout,
    navigate,
    isActive,
    settingsItem,
  }
}
