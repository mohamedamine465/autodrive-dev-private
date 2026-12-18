<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import api from '@/services/api'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

const users = ref([])
const loading = ref(false)
const listError = ref('')
const actionSuccess = ref('')
const actionError = ref('')
const updatingUserId = ref(null)

const filters = reactive({
  search: '',
  role: '',
  isActive: '',
  page: 1,
  limit: 10,
})

const meta = reactive({
  total: 0,
  page: 1,
  limit: 10,
  totalPages: 0,
})

const showCreateModal = ref(false)
const creating = ref(false)
const createError = ref('')
const createErrorDetails = ref([])

const createForm = reactive({
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  role: 'AGENT',
  password: '',
})

const displayTotalPages = computed(() => Math.max(1, meta.totalPages))

function isOwnAccount(user) {
  return authStore.user?.id === user.id
}

function roleBadgeClass(role) {
  if (role === 'ADMIN') return 'badge badge-purple'
  if (role === 'AGENT') return 'badge badge-amber'
  return 'badge badge-emerald'
}

function roleLabel(role) {
  const labels = {
    CLIENT: 'Client',
    AGENT: 'Agent',
    ADMIN: 'Admin',
  }
  return labels[role] || role
}

async function fetchUsers() {
  loading.value = true
  listError.value = ''
  try {
    const params = {
      page: filters.page,
      limit: filters.limit,
    }
    if (filters.role) params.role = filters.role
    if (filters.isActive !== '') params.isActive = filters.isActive
    if (filters.search.trim()) params.search = filters.search.trim()

    const { data } = await api.get('/users', { params })
    users.value = data.data || []
    meta.total = data.meta?.total ?? 0
    meta.page = data.meta?.page ?? filters.page
    meta.limit = data.meta?.limit ?? filters.limit
    meta.totalPages = data.meta?.totalPages ?? 0
  } catch (err) {
    listError.value =
      err.response?.data?.error?.message ||
      'Impossible de charger la liste des utilisateurs.'
  } finally {
    loading.value = false
  }
}

function applyFilters() {
  filters.page = 1
  fetchUsers()
}

function resetFilters() {
  filters.search = ''
  filters.role = ''
  filters.isActive = ''
  filters.page = 1
  fetchUsers()
}

function changePage(newPage) {
  if (newPage < 1 || newPage > displayTotalPages.value) return
  filters.page = newPage
  fetchUsers()
}

async function handleRoleChange(user, newRole) {
  if (isOwnAccount(user) || newRole === user.role) return
  actionSuccess.value = ''
  actionError.value = ''
  updatingUserId.value = user.id
  try {
    const { data } = await api.patch(`/users/${user.id}`, { role: newRole })
    user.role = data.user.role
    actionSuccess.value = `Le rôle de ${user.firstName} ${user.lastName} a été mis à jour (${roleLabel(data.user.role)}).`
  } catch (err) {
    actionError.value =
      err.response?.data?.error?.message ||
      'Erreur lors du changement de rôle.'
    await fetchUsers()
  } finally {
    updatingUserId.value = null
  }
}

async function handleToggleActive(user) {
  if (isOwnAccount(user)) return
  actionSuccess.value = ''
  actionError.value = ''
  updatingUserId.value = user.id
  const nextStatus = !user.isActive
  try {
    const { data } = await api.patch(`/users/${user.id}`, { isActive: nextStatus })
    user.isActive = data.user.isActive
    actionSuccess.value = data.user.isActive
      ? `Le compte de ${user.firstName} ${user.lastName} a été réactivé.`
      : `Le compte de ${user.firstName} ${user.lastName} a été désactivé.`
  } catch (err) {
    actionError.value =
      err.response?.data?.error?.message ||
      'Erreur lors de la modification du statut du compte.'
  } finally {
    updatingUserId.value = null
  }
}

function openCreateModal() {
  createError.value = ''
  createErrorDetails.value = []
  createForm.firstName = ''
  createForm.lastName = ''
  createForm.email = ''
  createForm.phone = ''
  createForm.role = 'AGENT'
  createForm.password = ''
  showCreateModal.value = true
}

function closeCreateModal() {
  showCreateModal.value = false
}

async function handleCreateSubmit() {
  createError.value = ''
  createErrorDetails.value = []

  const clientErrors = []
  if (!createForm.firstName.trim()) clientErrors.push('Le prénom est obligatoire.')
  if (!createForm.lastName.trim()) clientErrors.push('Le nom est obligatoire.')
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!createForm.email.trim() || !emailRegex.test(createForm.email.trim())) {
    clientErrors.push('Une adresse email valide est obligatoire.')
  }
  if (!['AGENT', 'ADMIN'].includes(createForm.role)) {
    clientErrors.push('Le rôle doit être AGENT ou ADMIN.')
  }
  if (!createForm.password || createForm.password.length < 8) {
    clientErrors.push('Le mot de passe doit contenir au moins 8 caractères.')
  }

  if (clientErrors.length > 0) {
    createError.value = 'Veuillez corriger les champs suivants :'
    createErrorDetails.value = clientErrors
    return
  }

  creating.value = true
  try {
    const { data } = await api.post('/users', {
      firstName: createForm.firstName.trim(),
      lastName: createForm.lastName.trim(),
      email: createForm.email.trim(),
      phone: createForm.phone.trim() || null,
      role: createForm.role,
      password: createForm.password,
    })
    showCreateModal.value = false
    actionSuccess.value = `Compte ${roleLabel(data.user.role)} créé avec succès pour ${data.user.firstName} ${data.user.lastName}.`
    filters.page = 1
    await fetchUsers()
  } catch (err) {
    const apiError = err.response?.data?.error
    if (apiError) {
      createError.value = apiError.message || 'Impossible de créer le compte.'
      createErrorDetails.value = Array.isArray(apiError.details)
        ? apiError.details.map((d) => (typeof d === 'string' ? d : d.message)).filter(Boolean)
        : []
    } else {
      createError.value = 'Impossible de joindre le serveur.'
    }
  } finally {
    creating.value = false
  }
}

onMounted(() => {
  fetchUsers()
})
</script>

<template>
  <div>
    <div class="users-header">
      <div>
        <h1 class="page-title">Gestion des comptes utilisateurs</h1>
        <p class="page-subtitle" style="margin-bottom: 0">
          Consultez les comptes de l’agence, créez des accès Agent/Admin et gérez leur statut.
        </p>
      </div>
      <button type="button" class="btn btn-primary" @click="openCreateModal">
        + Créer un compte Agent / Admin
      </button>
    </div>

    <div v-if="actionSuccess" class="alert alert-success alert-dismissible" role="status">
      <span>{{ actionSuccess }}</span>
      <button type="button" class="alert-close" @click="actionSuccess = ''">&times;</button>
    </div>

    <div v-if="actionError" class="alert alert-error alert-dismissible" role="alert">
      <span><strong>{{ actionError }}</strong></span>
      <button type="button" class="alert-close" @click="actionError = ''">&times;</button>
    </div>

    <!-- Barre de recherche et filtres -->
    <section class="card" style="margin-bottom: 1.25rem; padding: 1.25rem">
      <form class="filters-bar" @submit.prevent="applyFilters">
        <div class="form-group filter-search">
          <label class="form-label" for="filter-search">Recherche</label>
          <input
            id="filter-search"
            v-model="filters.search"
            type="text"
            class="form-input"
            placeholder="Nom, prénom, email ou téléphone..."
          />
        </div>

        <div class="form-group">
          <label class="form-label" for="filter-role">Rôle</label>
          <select id="filter-role" v-model="filters.role" class="form-select" @change="applyFilters">
            <option value="">Tous les rôles</option>
            <option value="CLIENT">Client</option>
            <option value="AGENT">Agent</option>
            <option value="ADMIN">Administrateur</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="filter-status">Statut</label>
          <select
            id="filter-status"
            v-model="filters.isActive"
            class="form-select"
            @change="applyFilters"
          >
            <option value="">Tous les statuts</option>
            <option value="true">Actif</option>
            <option value="false">Inactif</option>
          </select>
        </div>

        <div class="filter-actions">
          <button type="submit" class="btn btn-primary">Filtrer</button>
          <button type="button" class="btn btn-outline" @click="resetFilters">
            Réinitialiser
          </button>
        </div>
      </form>
    </section>

    <!-- Tableau des comptes -->
    <section class="card" style="padding: 0; overflow: hidden">
      <div v-if="listError" class="alert alert-error" style="margin: 1.25rem">
        <strong>{{ listError }}</strong>
      </div>

      <div class="table-wrapper">
        <table class="users-table">
          <thead>
            <tr>
              <th>Nom complet</th>
              <th>Email</th>
              <th>Téléphone</th>
              <th>Rôle</th>
              <th>Statut</th>
              <th style="text-align: right">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="6" class="empty-cell">Chargement des comptes...</td>
            </tr>
            <tr v-else-if="users.length === 0">
              <td colspan="6" class="empty-cell">
                Aucun compte utilisateur ne correspond aux critères sélectionnés.
              </td>
            </tr>
            <tr v-for="u in users" :key="u.id">
              <td>
                <div class="user-name-cell">
                  <strong>{{ u.firstName }} {{ u.lastName }}</strong>
                  <span v-if="isOwnAccount(u)" class="badge badge-blue">Vous</span>
                </div>
              </td>
              <td>{{ u.email }}</td>
              <td>{{ u.phone || '—' }}</td>
              <td>
                <div style="display: flex; align-items: center; gap: 0.5rem">
                  <span :class="roleBadgeClass(u.role)">{{ roleLabel(u.role) }}</span>
                  <select
                    class="form-select role-select"
                    :value="u.role"
                    :disabled="isOwnAccount(u) || updatingUserId === u.id"
                    :aria-label="`Changer le rôle de ${u.firstName} ${u.lastName}`"
                    @change="handleRoleChange(u, $event.target.value)"
                  >
                    <option value="CLIENT">CLIENT</option>
                    <option value="AGENT">AGENT</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
              </td>
              <td>
                <span v-if="u.isActive" class="badge badge-emerald">Actif</span>
                <span v-else class="badge badge-danger">Inactif</span>
              </td>
              <td style="text-align: right">
                <button
                  type="button"
                  class="btn btn-sm"
                  :class="u.isActive ? 'btn-danger-outline' : 'btn-outline'"
                  :disabled="isOwnAccount(u) || updatingUserId === u.id"
                  :title="isOwnAccount(u) ? 'Modification impossible sur votre propre compte' : ''"
                  @click="handleToggleActive(u)"
                >
                  {{ u.isActive ? 'Désactiver' : 'Activer' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div class="pagination-bar">
        <span class="pagination-info">
          Total : <strong>{{ meta.total }}</strong> compte{{ meta.total > 1 ? 's' : '' }} • Page
          <strong>{{ meta.page }}</strong> sur <strong>{{ displayTotalPages }}</strong>
        </span>
        <div class="pagination-controls">
          <button
            type="button"
            class="btn btn-outline btn-sm"
            :disabled="meta.page <= 1 || loading"
            @click="changePage(meta.page - 1)"
          >
            ← Précédent
          </button>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            :disabled="meta.page >= displayTotalPages || loading"
            @click="changePage(meta.page + 1)"
          >
            Suivant →
          </button>
        </div>
      </div>
    </section>

    <!-- Modale Création Agent / Admin -->
    <div
      v-if="showCreateModal"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-modal-title"
      @click.self="closeCreateModal"
    >
      <div class="modal-card card">
        <div class="modal-header">
          <h2 id="create-modal-title" class="modal-title">Créer un compte Agent / Admin</h2>
          <button
            type="button"
            class="alert-close"
            aria-label="Fermer la fenêtre"
            @click="closeCreateModal"
          >
            &times;
          </button>
        </div>

        <div v-if="createError" class="alert alert-error" role="alert">
          <div><strong>{{ createError }}</strong></div>
          <ul v-if="createErrorDetails.length" class="alert-list">
            <li v-for="(detail, index) in createErrorDetails" :key="index">{{ detail }}</li>
          </ul>
        </div>

        <form class="form-grid" @submit.prevent="handleCreateSubmit" novalidate>
          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="create-firstName">Prénom *</label>
              <input
                id="create-firstName"
                v-model="createForm.firstName"
                type="text"
                class="form-input"
                placeholder="Ex : Karim"
                required
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="create-lastName">Nom *</label>
              <input
                id="create-lastName"
                v-model="createForm.lastName"
                type="text"
                class="form-input"
                placeholder="Ex : Benali"
                required
              />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="create-email">Adresse email *</label>
            <input
              id="create-email"
              v-model="createForm.email"
              type="email"
              class="form-input"
              placeholder="agent@autodrive.ma"
              required
            />
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="create-phone">Téléphone</label>
              <input
                id="create-phone"
                v-model="createForm.phone"
                type="tel"
                class="form-input"
                placeholder="+212 6 00 00 00 00"
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="create-role">Rôle *</label>
              <select id="create-role" v-model="createForm.role" class="form-select" required>
                <option value="AGENT">Agent</option>
                <option value="ADMIN">Administrateur</option>
              </select>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="create-password">Mot de passe initial *</label>
            <input
              id="create-password"
              v-model="createForm.password"
              type="password"
              class="form-input"
              placeholder="Minimum 8 caractères"
              required
            />
          </div>

          <div class="modal-actions">
            <button
              type="button"
              class="btn btn-outline"
              :disabled="creating"
              @click="closeCreateModal"
            >
              Annuler
            </button>
            <button type="submit" class="btn btn-primary" :disabled="creating">
              {{ creating ? 'Création...' : 'Créer le compte' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.users-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.filters-bar {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.9rem;
  align-items: end;
}

@media (min-width: 860px) {
  .filters-bar {
    grid-template-columns: 1.8fr 1fr 1fr auto;
  }
}

.filter-actions {
  display: flex;
  gap: 0.5rem;
}

.table-wrapper {
  width: 100%;
  overflow-x: auto;
}

.users-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

.users-table th,
.users-table td {
  padding: 0.85rem 1.1rem;
  text-align: left;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}

.users-table th {
  background: #f8fafc;
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #475569;
}

.users-table tbody tr:hover {
  background: #f8fafc;
}

.user-name-cell {
  display: flex;
  align-items: center;
  gap: 0.45rem;
}

.role-select {
  width: auto;
  padding: 0.25rem 0.5rem;
  font-size: 0.8rem;
}

.badge-danger {
  background: var(--danger-bg);
  color: #991b1b;
  border-color: var(--danger-border);
}

.empty-cell {
  text-align: center !important;
  padding: 2rem 1rem !important;
  color: var(--text-muted);
}

.pagination-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.95rem 1.1rem;
  background: #f8fafc;
}

.pagination-info {
  font-size: 0.85rem;
  color: var(--text-muted);
}

.pagination-controls {
  display: flex;
  gap: 0.5rem;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 50;
}

.modal-card {
  width: 100%;
  max-width: 540px;
  max-height: 92vh;
  overflow-y: auto;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.15rem;
}

.modal-title {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 700;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
  margin-top: 0.5rem;
}
</style>
