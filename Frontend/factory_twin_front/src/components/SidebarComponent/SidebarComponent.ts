import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../AuthComponent/useAuth'

export interface SidebarNavItem {
key: string
label: string
icon: string
routeName?: string
}

type SidebarEmit = {
(e: 'update:collapsed', value: boolean): void
(e: 'logout'): void
}

const allNavItems: SidebarNavItem[] = [
{ key: 'home', label: 'Dashboard', icon: 'pi pi-home', routeName: 'home' },
{ key: 'lines', label: 'Lignes', icon: 'pi pi-sitemap', routeName: 'production-lines' },
{ key: 'products', label: 'Produits', icon: 'pi pi-box', routeName: 'products' },
{ key: 'catalog', label: 'Catalogue', icon: 'pi pi-book', routeName: 'catalog' },
{ key: 'machines', label: 'Machines', icon: 'pi pi-cog', routeName: 'machines' },
{ key: 'editor', label: 'Éditeur 3D', icon: 'pi pi-th-large', routeName: 'editor' },
{ key: 'users', label: 'Utilisateurs', icon: 'pi pi-users', routeName: 'users' }
]

const settingsItem: SidebarNavItem = {
key: 'settings',
label: 'Paramètres',
icon: 'pi pi-sliders-h',
routeName: 'settings'
}

export function useSidebar(
props: { collapsed: boolean },
emit: SidebarEmit
) {
const router = useRouter()
const route = useRoute()
const { user } = useAuth()

const navItems = computed(() => {
const isAdmin = user.value?.roles?.includes('Admin') ?? false


return allNavItems.filter(item =>
  item.key !== 'users' || isAdmin
)


})

function toggleCollapsed() {
emit('update:collapsed', !props.collapsed)
}

function handleLogout() {
emit('logout')
}

function navigate(item: SidebarNavItem) {
if (item.routeName) {
router.push({ name: item.routeName })
}
}

function isActive(item: SidebarNavItem) {
return !!item.routeName && route.name === item.routeName
}

return {
navItems,
toggleCollapsed,
handleLogout,
navigate,
isActive,
settingsItem
}
}
