<template>
  <div class="users-page">
    <PrimeMessage v-if="errorMessage" severity="error" :closable="false">{{ errorMessage }}</PrimeMessage>
    <PrimeMessage v-if="successMessage" severity="success" :closable="false">{{ successMessage }}</PrimeMessage>

    <!-- Identifiants de première connexion à transmettre -->
    <section v-if="lastCreated" class="credentials">
      <div>
        <span class="kicker">Identifiants de première connexion</span>
        <p>
          À transmettre à <strong>{{ lastCreated.name }}</strong>. Le mot de passe est provisoire : il devra être
          changé à la première connexion. Il ne sera plus affiché.
        </p>
      </div>
      <dl>
        <dt>Identifiant</dt>
        <dd class="num">{{ lastCreated.email }}</dd>
        <dt>Mot de passe</dt>
        <dd class="num">{{ lastCreated.password }}</dd>
      </dl>
      <div class="credentials-actions">
        <PrimeButton label="Copier" icon="pi pi-copy" size="small" outlined @click="copyCredentials" />
        <PrimeButton label="Masquer" size="small" text severity="secondary" @click="lastCreated = null" />
      </div>
    </section>

    <div class="layout">
      <!-- Formulaire d'ajout -->
      <section class="panel">
        <header class="panel-head"><span class="kicker">Nouvel utilisateur</span></header>
        <form class="user-form" @submit.prevent="addUser">
          <div class="row">
            <label class="field">
              <span>Prénom</span>
              <PrimeInputText v-model="newUser.firstName" required maxlength="100" size="small" fluid />
            </label>
            <label class="field">
              <span>Nom</span>
              <PrimeInputText v-model="newUser.lastName" required maxlength="100" size="small" fluid />
            </label>
          </div>
          <label class="field">
            <span>E-mail (identifiant)</span>
            <PrimeInputText v-model="newUser.email" type="email" required size="small" fluid />
          </label>
          <label class="field">
            <span>Nom d'utilisateur</span>
            <PrimeInputText v-model="newUser.userName" required minlength="3" maxlength="100" size="small" fluid />
          </label>
          <label class="field">
            <span>Mot de passe provisoire</span>
            <div class="password-row">
              <PrimeInputText v-model="newUser.password" required minlength="12" size="small" class="num" fluid />
              <PrimeButton
                icon="pi pi-refresh"
                size="small"
                outlined
                severity="secondary"
                aria-label="Générer un mot de passe"
                v-tooltip.top="'Générer'"
                @click="newUser.password = generatePassword()"
              />
            </div>
            <small>12 caractères min., majuscule, minuscule, chiffre et symbole. À changer à la première connexion.</small>
          </label>
          <label class="check">
            <input v-model="newUser.isAdmin" type="checkbox" />
            Administrateur
          </label>
          <PrimeButton type="submit" label="Créer le compte" :loading="submitting" size="small" />
        </form>
      </section>

      <!-- Liste -->
      <section class="panel">
        <header class="panel-head">
          <span class="kicker">Comptes ({{ users.length }})</span>
          <PrimeButton
            icon="pi pi-refresh"
            text
            size="small"
            severity="secondary"
            aria-label="Actualiser"
            :loading="loading"
            @click="loadUsers"
          />
        </header>
        <p v-if="!loading && users.length === 0" class="empty">Aucun utilisateur.</p>
        <table v-else class="grid-table">
          <thead>
            <tr>
              <th>Nom</th>
              <th>E-mail</th>
              <th>Utilisateur</th>
              <th>Rôle</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr v-for="user in [...adminUsers, ...regularUsers]" :key="user.id">
              <td>{{ user.firstName }} {{ user.lastName }}</td>
              <td class="num">{{ user.email }}</td>
              <td>{{ user.userName }}</td>
              <td>
                <span class="role" :class="{ admin: user.roles?.includes('Admin') }">
                  {{ user.roles?.includes('Admin') ? 'Admin' : 'Opérateur' }}
                </span>
              </td>
              <td class="right">
                <PrimeButton
                  icon="pi pi-trash"
                  text
                  size="small"
                  severity="danger"
                  aria-label="Supprimer"
                  :loading="deletingId === user.id"
                  @click="deleteUser(user.id)"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import axios from 'axios'
import api from '@/services/api'

interface User {
  id: string
  email: string
  userName: string
  firstName: string
  lastName: string
  isActive: boolean
  roles: string[]
}

interface CreateUserRequest {
  firstName: string
  lastName: string
  email: string
  userName: string
  password: string
  isAdmin: boolean
}

const users = ref<User[]>([])
const loading = ref(false)
const submitting = ref(false)
const deletingId = ref<string | null>(null)
const errorMessage = ref('')
const successMessage = ref('')
// Identifiants du dernier compte créé (affichés une seule fois, pour être transmis)
const lastCreated = ref<{ name: string; email: string; password: string } | null>(null)

// Mot de passe provisoire conforme à la politique du serveur
function generatePassword(): string {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!#$%&*+-=?@']
  const all = sets.join('')
  const random = (max: number) => crypto.getRandomValues(new Uint32Array(1))[0]! % max
  const chars = sets.map((set) => set[random(set.length)]!)
  while (chars.length < 16) chars.push(all[random(all.length)]!)
  for (let i = chars.length - 1; i > 0; i--) {
    const j = random(i + 1)
    ;[chars[i], chars[j]] = [chars[j]!, chars[i]!]
  }
  return chars.join('')
}

async function copyCredentials() {
  if (!lastCreated.value) return
  const { email, password } = lastCreated.value
  try {
    await navigator.clipboard.writeText(`Identifiant : ${email}\nMot de passe provisoire : ${password}`)
    successMessage.value = 'Identifiants copiés.'
  } catch {
    errorMessage.value = 'Copie impossible : sélectionne le texte manuellement.'
  }
}

const newUser = reactive<CreateUserRequest>({
  firstName: '',
  lastName: '',
  email: '',
  userName: '',
  password: '',
  isAdmin: false,
})

const regularUsers = computed(() =>
  users.value.filter(user => !user.roles?.includes('Admin'))
)

const adminUsers = computed(() =>
  users.value.filter(user => user.roles?.includes('Admin'))
)

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data

    if (typeof data === 'string' && data.length > 0) {
      return data
    }

    if (typeof data?.message === 'string') {
      return data.message
    }

    if (typeof data?.title === 'string') {
      return data.title
    }

    if (data?.errors && typeof data.errors === 'object') {
      return Object.values(data.errors as Record<string, string[]>)
        .flat()
        .join(' ')
    }

    if (error.response?.status === 401) {
      return 'Tu dois être connecté pour effectuer cette action.'
    }

    if (error.response?.status === 403) {
      return 'Tu n’as pas les droits nécessaires pour effectuer cette action.'
    }

    return error.message || 'Une erreur est survenue lors de la requête.'
  }

  return 'Une erreur inattendue est survenue.'
}

async function loadUsers() {
  loading.value = true
  errorMessage.value = ''
  successMessage.value = ''

  try {
    const response = await api.get<User[]>('/users')
    users.value = response.data
  } catch (error: unknown) {
    errorMessage.value = getErrorMessage(error)
  } finally {
    loading.value = false
  }
}

async function addUser() {
  submitting.value = true
  errorMessage.value = ''
  successMessage.value = ''

  try {
    await api.post('/users', { ...newUser })

    lastCreated.value = {
      name: `${newUser.firstName} ${newUser.lastName}`.trim(),
      email: newUser.email,
      password: newUser.password,
    }
    successMessage.value = 'Utilisateur ajouté.'

    newUser.firstName = ''
    newUser.lastName = ''
    newUser.email = ''
    newUser.userName = ''
    newUser.password = ''
    newUser.isAdmin = false

    await loadUsers()
  } catch (error: unknown) {
    errorMessage.value = getErrorMessage(error)
  } finally {
    submitting.value = false
  }
}

async function deleteUser(id: string) {
  if (!confirm('Es-tu sûr de vouloir supprimer cet utilisateur ?')) {
    return
  }

  deletingId.value = id
  errorMessage.value = ''
  successMessage.value = ''

  try {
    await api.delete(`/users/${id}`)

    successMessage.value = 'Utilisateur supprimé avec succès.'
    await loadUsers()
  } catch (error: unknown) {
    errorMessage.value = getErrorMessage(error)
  } finally {
    deletingId.value = null
  }
}

onMounted(loadUsers)
</script>

<style scoped src="./UserComponent.css" />
