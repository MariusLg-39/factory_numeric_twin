import {
  createRouter,
  createWebHistory
} from 'vue-router'

import LoginComponent from '../components/AuthComponent/LoginComponent.vue'
import FirstLoginComponent from '../components/AuthComponent/FirstLoginComponent.vue'

import { useAuth } from '../components/AuthComponent/useAuth'
import HomePageComponent from '@/components/HomePageComponent/HomePageComponent.vue'
import ProductionLineComponent from '@/components/ProductionLineComponent/ProductionLineComponent.vue'
import MainLayoutComponent from '@/components/MainLayoutComponent/MainLayoutComponent.vue'
import ProductComponent from '@/components/ProductComponent/ProductComponent.vue'
import MachineComponent from '@/components/MachineComponent/MachineComponent.vue'
import CatalogComponent from '@/components/CatalogComponent/CatalogComponent.vue'
import UserComponent from '@/components/UserComponent/UserComponent.vue'
import SettingsComponent from '@/components/SettingsComponent/SettingsComponent.vue'


const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),

  routes: [
    {
      path: '/login',
      name: 'login',
      component: LoginComponent,
      meta: { guestOnly: true }
    },

    {
      // Première connexion : remplacement obligatoire du mot de passe provisoire
      path: '/premiere-connexion',
      name: 'change-password',
      component: FirstLoginComponent,
      meta: { requiresAuth: true }
    },

    {
      path: '/',
      component: MainLayoutComponent,
      meta: { requiresAuth: true }, // hérité par tous les enfants
      children: [
        {
          path: '',
          name: 'home',
          component: HomePageComponent,
          meta: {
            title: 'Tableau de bord',
            subtitle: "Vue d'ensemble de l'usine",
            section: 'Usine'
          }
        },
        {
          path: 'production-lines',
          name: 'production-lines',
          component: ProductionLineComponent,
          meta: {
            title: 'Lignes de production',
            section: 'Usine',
            subtitle: 'Les lignes de l\'usine'
          }
        },
        {
          path: 'products',
          name: 'products',
          component: ProductComponent,
          meta: {
            title: 'Produits',
            section: 'Référentiel',
            subtitle: 'Gérez vos produits'
          }
        },
        {
          path: 'catalogue',
          name: 'catalog',
          component: CatalogComponent,
          meta: {
            title: 'Catalogue de machines',
            section: 'Référentiel',
            subtitle: 'Modèles 3D et configurations par défaut'
          }
        },
        {
          path: 'machines',
          name: 'machines',
          component: MachineComponent,
          meta: {
            title: 'Machines',
            section: 'Usine',
            subtitle: 'Les machines de l\'usine'
          }
        },
        {
          path: 'editor',
          name: 'editor',
          // Chargé à la demande : three.js n'est téléchargé que pour l'éditeur
          component: () => import('@/components/FactoryEditorComponent/FactoryEditorComponent.vue'),
          meta: {
            title: 'Éditeur 3D',
            section: 'Usine',
            subtitle: 'Jumeau numérique de l\'usine'
          }
        },
        {
          path: 'users',
          name: 'users',
          component: UserComponent,
          meta: {
            title: 'Utilisateurs',
            section: 'Administration',
            subtitle: 'Gérez vos utilisateurs'
          },
        },
        {
          path: 'settings',
          name: 'settings',
          component: SettingsComponent,
          meta: {
            title: 'Paramètres',
            section: 'Compte',
            subtitle: 'Gérez vos paramètres'
          },
        }
      ]
    }
  ]
})

router.beforeEach((to) => {
  const { isAuthenticated, mustChangePassword } = useAuth()

  if (
    to.meta.requiresAuth &&
    !isAuthenticated.value
  ) {
    return {
      name: 'login'
    }
  }

  // Mot de passe provisoire : rien d'autre n'est accessible avant de l'avoir changé
  if (isAuthenticated.value && mustChangePassword.value && to.name !== 'change-password') {
    return { name: 'change-password' }
  }

  if (to.name === 'change-password' && !mustChangePassword.value) {
    return { name: 'home' }
  }

  if (
    to.meta.guestOnly &&
    isAuthenticated.value
  ) {
    return {
      name: 'home'
    }
  }

  return true
})

// Le serveur refuse les requêtes tant que le mot de passe provisoire n'est pas changé
window.addEventListener('auth:password-change-required', () => {
  if (router.currentRoute.value.name !== 'change-password') router.push({ name: 'change-password' })
})

export default router
