<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import api from '@/services/api'

const vehicles = ref([])
const loading = ref(false)
const listError = ref('')
const actionSuccess = ref('')
const actionError = ref('')

const filters = reactive({
  search: '',
  category: '',
  status: '',
  fuelType: '',
  page: 1,
  limit: 12,
})

const meta = reactive({
  total: 0,
  page: 1,
  limit: 12,
  totalPages: 0,
})

const showVehicleModal = ref(false)
const editingVehicleId = ref(null)
const savingVehicle = ref(false)
const modalError = ref('')
const modalErrorDetails = ref([])

const vehicleForm = reactive({
  brand: '',
  model: '',
  year: new Date().getFullYear(),
  plateNumber: '',
  category: 'SUV',
  fuelType: 'DIESEL',
  transmission: 'MANUELLE',
  seats: 5,
  dailyPrice: '',
  mileage: 0,
  status: 'DISPONIBLE',
  imageUrl: '',
  description: '',
})

const archiveTarget = ref(null)
const archiving = ref(false)
const archiveError = ref('')

const categoryLabels = {
  CITADINE: 'Citadine',
  BERLINE: 'Berline',
  SUV: 'SUV',
  UTILITAIRE: 'Utilitaire',
  LUXE: 'Luxe',
}

const fuelLabels = {
  ESSENCE: 'Essence',
  DIESEL: 'Diesel',
  HYBRIDE: 'Hybride',
  ELECTRIQUE: 'Électrique',
}

const transmissionLabels = {
  MANUELLE: 'Manuelle',
  AUTOMATIQUE: 'Automatique',
}

const statusLabels = {
  DISPONIBLE: 'Disponible',
  LOUE: 'Loué',
  MAINTENANCE: 'Maintenance',
  ARCHIVE: 'Archivé',
}

const displayTotalPages = computed(() => Math.max(1, meta.totalPages))

function statusBadgeClass(status) {
  if (status === 'DISPONIBLE') return 'badge badge-emerald'
  if (status === 'LOUE') return 'badge badge-blue'
  if (status === 'MAINTENANCE') return 'badge badge-amber'
  return 'badge badge-slate'
}

function formatNumber(val) {
  return new Intl.NumberFormat('fr-MA').format(Number(val || 0))
}

async function fetchVehicles() {
  loading.value = true
  listError.value = ''
  try {
    const params = {
      page: filters.page,
      limit: filters.limit,
    }
    if (filters.search.trim()) params.search = filters.search.trim()
    if (filters.category) params.category = filters.category
    if (filters.status) params.status = filters.status
    if (filters.fuelType) params.fuelType = filters.fuelType

    const { data } = await api.get('/vehicles', { params })
    vehicles.value = data.data || []
    meta.total = data.meta?.total ?? 0
    meta.page = data.meta?.page ?? filters.page
    meta.limit = data.meta?.limit ?? filters.limit
    meta.totalPages = data.meta?.totalPages ?? 0
  } catch (err) {
    listError.value =
      err.response?.data?.error?.message ||
      'Impossible de charger le parc automobile.'
  } finally {
    loading.value = false
  }
}

function applyFilters() {
  filters.page = 1
  fetchVehicles()
}

function resetFilters() {
  filters.search = ''
  filters.category = ''
  filters.status = ''
  filters.fuelType = ''
  filters.page = 1
  fetchVehicles()
}

function changePage(newPage) {
  if (newPage < 1 || newPage > displayTotalPages.value) return
  filters.page = newPage
  fetchVehicles()
}

function openCreateModal() {
  editingVehicleId.value = null
  modalError.value = ''
  modalErrorDetails.value = []
  vehicleForm.brand = ''
  vehicleForm.model = ''
  vehicleForm.year = new Date().getFullYear()
  vehicleForm.plateNumber = ''
  vehicleForm.category = 'SUV'
  vehicleForm.fuelType = 'DIESEL'
  vehicleForm.transmission = 'MANUELLE'
  vehicleForm.seats = 5
  vehicleForm.dailyPrice = ''
  vehicleForm.mileage = 0
  vehicleForm.status = 'DISPONIBLE'
  vehicleForm.imageUrl = ''
  vehicleForm.description = ''
  showVehicleModal.value = true
}

function openEditModal(v) {
  editingVehicleId.value = v.id
  modalError.value = ''
  modalErrorDetails.value = []
  vehicleForm.brand = v.brand
  vehicleForm.model = v.model
  vehicleForm.year = v.year
  vehicleForm.plateNumber = v.plateNumber
  vehicleForm.category = v.category
  vehicleForm.fuelType = v.fuelType
  vehicleForm.transmission = v.transmission
  vehicleForm.seats = v.seats
  vehicleForm.dailyPrice = v.dailyPrice
  vehicleForm.mileage = v.mileage
  vehicleForm.status = v.status
  vehicleForm.imageUrl = v.imageUrl || ''
  vehicleForm.description = v.description || ''
  showVehicleModal.value = true
}

function closeVehicleModal() {
  showVehicleModal.value = false
}

async function handleVehicleSubmit() {
  modalError.value = ''
  modalErrorDetails.value = []

  const clientErrors = []
  if (!vehicleForm.brand.trim()) clientErrors.push('La marque est obligatoire.')
  if (!vehicleForm.model.trim()) clientErrors.push('Le modèle est obligatoire.')
  if (!vehicleForm.plateNumber.trim()) clientErrors.push('L’immatriculation est obligatoire.')
  if (!vehicleForm.dailyPrice || Number(vehicleForm.dailyPrice) <= 0) {
    clientErrors.push('Le tarif journalier doit être supérieur à 0.')
  }

  if (clientErrors.length > 0) {
    modalError.value = 'Veuillez corriger les champs suivants :'
    modalErrorDetails.value = clientErrors
    return
  }

  savingVehicle.value = true
  try {
    const payload = {
      brand: vehicleForm.brand.trim(),
      model: vehicleForm.model.trim(),
      year: Number(vehicleForm.year),
      plateNumber: vehicleForm.plateNumber.trim(),
      category: vehicleForm.category,
      fuelType: vehicleForm.fuelType,
      transmission: vehicleForm.transmission,
      seats: Number(vehicleForm.seats),
      dailyPrice: Number(vehicleForm.dailyPrice),
      mileage: Number(vehicleForm.mileage),
      status: vehicleForm.status,
      imageUrl: vehicleForm.imageUrl.trim() || null,
      description: vehicleForm.description.trim() || null,
    }

    if (editingVehicleId.value) {
      await api.patch(`/vehicles/${editingVehicleId.value}`, payload)
      actionSuccess.value = `Le véhicule ${payload.brand} ${payload.model} (${payload.plateNumber}) a été mis à jour.`
    } else {
      await api.post('/vehicles', payload)
      actionSuccess.value = `Le véhicule ${payload.brand} ${payload.model} (${payload.plateNumber}) a été ajouté au parc.`
    }

    showVehicleModal.value = false
    await fetchVehicles()
  } catch (err) {
    const apiError = err.response?.data?.error
    if (apiError) {
      modalError.value = apiError.message || 'Erreur lors de l’enregistrement du véhicule.'
      modalErrorDetails.value = Array.isArray(apiError.details)
        ? apiError.details.map((d) => (typeof d === 'string' ? d : d.message)).filter(Boolean)
        : []
    } else {
      modalError.value = 'Impossible de joindre le serveur.'
    }
  } finally {
    savingVehicle.value = false
  }
}

function openArchiveConfirm(vehicle) {
  archiveTarget.value = vehicle
  archiveError.value = ''
}

function closeArchiveConfirm() {
  archiveTarget.value = null
  archiveError.value = ''
}

async function confirmArchive() {
  if (!archiveTarget.value) return
  archiving.value = true
  archiveError.value = ''
  actionError.value = ''
  try {
    const target = archiveTarget.value
    await api.patch(`/vehicles/${target.id}/archive`)
    actionSuccess.value = `Le véhicule ${target.brand} ${target.model} (${target.plateNumber}) a été archivé.`
    archiveTarget.value = null
    await fetchVehicles()
  } catch (err) {
    archiveError.value =
      err.response?.data?.error?.message ||
      'Impossible d’archiver ce véhicule.'
  } finally {
    archiving.value = false
  }
}

onMounted(() => {
  fetchVehicles()
})
</script>

<template>
  <div>
    <div class="admin-header">
      <div>
        <h1 class="page-title">Gestion du parc automobile</h1>
        <p class="page-subtitle" style="margin-bottom: 0">
          Administrez les véhicules de l’agence, leurs caractéristiques, tarifs et statuts.
        </p>
      </div>
      <button type="button" class="btn btn-primary" @click="openCreateModal">
        + Ajouter un véhicule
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

    <!-- Barre de filtres -->
    <section class="card" style="margin-bottom: 1.25rem; padding: 1.25rem">
      <form class="fleet-filters" @submit.prevent="applyFilters">
        <div class="form-group">
          <label class="form-label" for="fleet-search">Recherche</label>
          <input
            id="fleet-search"
            v-model="filters.search"
            type="text"
            class="form-input"
            placeholder="Marque, modèle ou immatriculation..."
          />
        </div>

        <div class="form-group">
          <label class="form-label" for="fleet-category">Catégorie</label>
          <select
            id="fleet-category"
            v-model="filters.category"
            class="form-select"
            @change="applyFilters"
          >
            <option value="">Toutes</option>
            <option value="CITADINE">Citadine</option>
            <option value="BERLINE">Berline</option>
            <option value="SUV">SUV</option>
            <option value="UTILITAIRE">Utilitaire</option>
            <option value="LUXE">Luxe</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="fleet-fuel">Carburant</label>
          <select
            id="fleet-fuel"
            v-model="filters.fuelType"
            class="form-select"
            @change="applyFilters"
          >
            <option value="">Tous</option>
            <option value="ESSENCE">Essence</option>
            <option value="DIESEL">Diesel</option>
            <option value="HYBRIDE">Hybride</option>
            <option value="ELECTRIQUE">Électrique</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="fleet-status">Statut (inclut Archivé)</label>
          <select
            id="fleet-status"
            v-model="filters.status"
            class="form-select"
            @change="applyFilters"
          >
            <option value="">Tous les statuts</option>
            <option value="DISPONIBLE">Disponible</option>
            <option value="LOUE">Loué</option>
            <option value="MAINTENANCE">Maintenance</option>
            <option value="ARCHIVE">Archivé</option>
          </select>
        </div>

        <div class="filter-btns">
          <button type="submit" class="btn btn-primary">Filtrer</button>
          <button type="button" class="btn btn-outline" @click="resetFilters">
            Réinitialiser
          </button>
        </div>
      </form>
    </section>

    <!-- Tableau du parc -->
    <section class="card" style="padding: 0; overflow: hidden">
      <div v-if="listError" class="alert alert-error" style="margin: 1.25rem">
        <strong>{{ listError }}</strong>
      </div>

      <div class="table-wrapper">
        <table class="fleet-table">
          <thead>
            <tr>
              <th>Véhicule</th>
              <th>Immatriculation</th>
              <th>Caractéristiques</th>
              <th>Kilométrage</th>
              <th>Tarif / jour</th>
              <th>Statut</th>
              <th style="text-align: right">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="7" class="empty-cell">Chargement du parc automobile...</td>
            </tr>
            <tr v-else-if="vehicles.length === 0">
              <td colspan="7" class="empty-cell">
                Aucun véhicule enregistré pour ces critères.
              </td>
            </tr>
            <tr v-for="v in vehicles" :key="v.id">
              <td>
                <strong>{{ v.brand }} {{ v.model }}</strong>
                <div class="sub-cell">Année {{ v.year }}</div>
              </td>
              <td>
                <span class="plate-badge">{{ v.plateNumber }}</span>
              </td>
              <td>
                <div>{{ categoryLabels[v.category] || v.category }} • {{ v.seats }} pl.</div>
                <div class="sub-cell">
                  {{ fuelLabels[v.fuelType] || v.fuelType }} •
                  {{ transmissionLabels[v.transmission] || v.transmission }}
                </div>
              </td>
              <td>{{ formatNumber(v.mileage) }} km</td>
              <td>
                <strong>{{ formatNumber(v.dailyPrice) }} MAD</strong>
              </td>
              <td>
                <span :class="statusBadgeClass(v.status)">
                  {{ statusLabels[v.status] || v.status }}
                </span>
              </td>
              <td style="text-align: right">
                <div class="row-actions">
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    @click="openEditModal(v)"
                  >
                    Modifier
                  </button>
                  <button
                    v-if="v.status !== 'ARCHIVE'"
                    type="button"
                    class="btn btn-danger-outline btn-sm"
                    @click="openArchiveConfirm(v)"
                  >
                    Archiver
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="pagination-bar">
        <span class="pagination-info">
          Total : <strong>{{ meta.total }}</strong> véhicule{{ meta.total > 1 ? 's' : '' }} • Page
          <strong>{{ meta.page }}</strong> sur <strong>{{ displayTotalPages }}</strong>
        </span>
        <div style="display: flex; gap: 0.5rem">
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

    <!-- Modale Ajout / Modification Véhicule -->
    <div
      v-if="showVehicleModal"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      @click.self="closeVehicleModal"
    >
      <div class="modal-card card">
        <div class="modal-header">
          <h2 class="modal-title">
            {{ editingVehicleId ? 'Modifier le véhicule' : 'Ajouter un véhicule au parc' }}
          </h2>
          <button type="button" class="alert-close" @click="closeVehicleModal">&times;</button>
        </div>

        <div v-if="modalError" class="alert alert-error" role="alert">
          <div><strong>{{ modalError }}</strong></div>
          <ul v-if="modalErrorDetails.length" class="alert-list">
            <li v-for="(d, idx) in modalErrorDetails" :key="idx">{{ d }}</li>
          </ul>
        </div>

        <form class="form-grid" @submit.prevent="handleVehicleSubmit" novalidate>
          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="v-brand">Marque *</label>
              <input
                id="v-brand"
                v-model="vehicleForm.brand"
                type="text"
                class="form-input"
                placeholder="Ex : Dacia"
                required
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="v-model">Modèle *</label>
              <input
                id="v-model"
                v-model="vehicleForm.model"
                type="text"
                class="form-input"
                placeholder="Ex : Duster"
                required
              />
            </div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="v-plate">Immatriculation *</label>
              <input
                id="v-plate"
                v-model="vehicleForm.plateNumber"
                type="text"
                class="form-input"
                placeholder="Ex : 12345-A-40"
                required
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="v-year">Année *</label>
              <input
                id="v-year"
                v-model="vehicleForm.year"
                type="number"
                min="1990"
                max="2100"
                class="form-input"
                required
              />
            </div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="v-cat">Catégorie *</label>
              <select id="v-cat" v-model="vehicleForm.category" class="form-select">
                <option value="CITADINE">Citadine</option>
                <option value="BERLINE">Berline</option>
                <option value="SUV">SUV</option>
                <option value="UTILITAIRE">Utilitaire</option>
                <option value="LUXE">Luxe</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label" for="v-fuel">Carburant *</label>
              <select id="v-fuel" v-model="vehicleForm.fuelType" class="form-select">
                <option value="ESSENCE">Essence</option>
                <option value="DIESEL">Diesel</option>
                <option value="HYBRIDE">Hybride</option>
                <option value="ELECTRIQUE">Électrique</option>
              </select>
            </div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="v-trans">Transmission *</label>
              <select id="v-trans" v-model="vehicleForm.transmission" class="form-select">
                <option value="MANUELLE">Manuelle</option>
                <option value="AUTOMATIQUE">Automatique</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label" for="v-seats">Nombre de places *</label>
              <input
                id="v-seats"
                v-model="vehicleForm.seats"
                type="number"
                min="1"
                max="20"
                class="form-input"
                required
              />
            </div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="v-price">Tarif journalier (MAD) *</label>
              <input
                id="v-price"
                v-model="vehicleForm.dailyPrice"
                type="number"
                min="1"
                step="0.01"
                class="form-input"
                placeholder="Ex : 400"
                required
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="v-mileage">Kilométrage (km) *</label>
              <input
                id="v-mileage"
                v-model="vehicleForm.mileage"
                type="number"
                min="0"
                class="form-input"
                required
              />
            </div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="v-status">Statut</label>
              <select id="v-status" v-model="vehicleForm.status" class="form-select">
                <option value="DISPONIBLE">Disponible</option>
                <option value="LOUE">Loué</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="ARCHIVE">Archivé</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label" for="v-image">URL image (optionnel)</label>
              <input
                id="v-image"
                v-model="vehicleForm.imageUrl"
                type="url"
                class="form-input"
                placeholder="https://..."
              />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="v-desc">Description</label>
            <textarea
              id="v-desc"
              v-model="vehicleForm.description"
              rows="3"
              class="form-input"
              placeholder="Équipements, état général, confort..."
            ></textarea>
          </div>

          <div class="modal-actions">
            <button
              type="button"
              class="btn btn-outline"
              :disabled="savingVehicle"
              @click="closeVehicleModal"
            >
              Annuler
            </button>
            <button type="submit" class="btn btn-primary" :disabled="savingVehicle">
              {{
                savingVehicle
                  ? 'Enregistrement...'
                  : editingVehicleId
                    ? 'Enregistrer'
                    : 'Créer le véhicule'
              }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modale Confirmation d'Archivage -->
    <div
      v-if="archiveTarget"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      @click.self="closeArchiveConfirm"
    >
      <div class="modal-card card" style="max-width: 460px">
        <div class="modal-header">
          <h2 class="modal-title">Confirmer l’archivage</h2>
          <button type="button" class="alert-close" @click="closeArchiveConfirm">&times;</button>
        </div>

        <p style="margin: 0 0 1rem; font-size: 0.92rem; color: #334155">
          Voulez-vous vraiment archiver le véhicule
          <strong>{{ archiveTarget.brand }} {{ archiveTarget.model }}</strong>
          ({{ archiveTarget.plateNumber }}) ? Il ne sera plus visible dans le catalogue public.
        </p>

        <div v-if="archiveError" class="alert alert-error" role="alert">
          <strong>{{ archiveError }}</strong>
        </div>

        <div class="modal-actions">
          <button
            type="button"
            class="btn btn-outline"
            :disabled="archiving"
            @click="closeArchiveConfirm"
          >
            Annuler
          </button>
          <button
            type="button"
            class="btn btn-danger-outline"
            :disabled="archiving"
            @click="confirmArchive"
          >
            {{ archiving ? 'Archivage...' : 'Confirmer l’archivage' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.admin-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.fleet-filters {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.85rem;
  align-items: end;
}

@media (min-width: 900px) {
  .fleet-filters {
    grid-template-columns: 1.6fr 1fr 1fr 1.1fr auto;
  }
}

.filter-btns {
  display: flex;
  gap: 0.5rem;
}

.table-wrapper {
  width: 100%;
  overflow-x: auto;
}

.fleet-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}

.fleet-table th,
.fleet-table td {
  padding: 0.85rem 1rem;
  text-align: left;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}

.fleet-table th {
  background: #f8fafc;
  font-size: 0.76rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #475569;
}

.fleet-table tbody tr:hover {
  background: #f8fafc;
}

.sub-cell {
  font-size: 0.78rem;
  color: var(--text-muted);
  margin-top: 0.1rem;
}

.plate-badge {
  display: inline-block;
  font-family: monospace;
  font-size: 0.82rem;
  font-weight: 700;
  padding: 0.2rem 0.55rem;
  border-radius: 6px;
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
}

.row-actions {
  display: inline-flex;
  gap: 0.45rem;
  justify-content: flex-end;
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
  max-width: 620px;
  max-height: 92vh;
  overflow-y: auto;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.1rem;
}

.modal-title {
  margin: 0;
  font-size: 1.18rem;
  font-weight: 700;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
  margin-top: 0.4rem;
}
</style>
