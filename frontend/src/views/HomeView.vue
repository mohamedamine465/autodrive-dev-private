<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import api from '@/services/api'

const vehicles = ref([])
const loading = ref(false)
const errorMessage = ref('')

const filters = reactive({
  search: '',
  startDate: '',
  endDate: '',
  category: '',
  fuelType: '',
  transmission: '',
  minPrice: '',
  maxPrice: '',
  seats: '',
  sort: 'createdAt:desc',
  page: 1,
  limit: 12,
})

const meta = reactive({
  total: 0,
  page: 1,
  limit: 12,
  totalPages: 0,
})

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

function statusBadgeClass(status) {
  if (status === 'DISPONIBLE') return 'badge badge-emerald'
  if (status === 'LOUE') return 'badge badge-blue'
  if (status === 'MAINTENANCE') return 'badge badge-amber'
  return 'badge badge-slate'
}

function formatPrice(amount) {
  return new Intl.NumberFormat('fr-MA').format(Number(amount || 0))
}

const displayTotalPages = computed(() => Math.max(1, meta.totalPages))

function detailLink(vehicleId) {
  const query = {}
  if (filters.startDate && filters.endDate) {
    query.startDate = filters.startDate
    query.endDate = filters.endDate
  }
  return { path: `/vehicles/${vehicleId}`, query }
}

async function fetchVehicles() {
  errorMessage.value = ''

  if ((filters.startDate && !filters.endDate) || (!filters.startDate && filters.endDate)) {
    errorMessage.value = 'Veuillez renseigner à la fois la date de début et la date de fin.'
    return
  }

  if (filters.startDate && filters.endDate && filters.endDate <= filters.startDate) {
    errorMessage.value = 'La date de fin doit être postérieure à la date de début.'
    return
  }

  loading.value = true
  try {
    const params = {
      page: filters.page,
      limit: filters.limit,
      sort: filters.sort,
    }
    if (filters.search.trim()) params.search = filters.search.trim()
    if (filters.startDate && filters.endDate) {
      params.startDate = filters.startDate
      params.endDate = filters.endDate
    }
    if (filters.category) params.category = filters.category
    if (filters.fuelType) params.fuelType = filters.fuelType
    if (filters.transmission) params.transmission = filters.transmission
    if (filters.minPrice !== '' && filters.minPrice !== null) params.minPrice = filters.minPrice
    if (filters.maxPrice !== '' && filters.maxPrice !== null) params.maxPrice = filters.maxPrice
    if (filters.seats) params.seats = filters.seats

    const { data } = await api.get('/vehicles', { params })
    vehicles.value = data.data || []
    meta.total = data.meta?.total ?? 0
    meta.page = data.meta?.page ?? filters.page
    meta.limit = data.meta?.limit ?? filters.limit
    meta.totalPages = data.meta?.totalPages ?? 0
  } catch (err) {
    const apiError = err.response?.data?.error
    if (apiError?.details?.length) {
      const detailsText = apiError.details
        .map((d) => (typeof d === 'string' ? d : d.message))
        .filter(Boolean)
        .join(' ')
      errorMessage.value = detailsText || apiError.message
    } else {
      errorMessage.value =
        apiError?.message || 'Impossible de charger le catalogue des véhicules.'
    }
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
  filters.startDate = ''
  filters.endDate = ''
  filters.category = ''
  filters.fuelType = ''
  filters.transmission = ''
  filters.minPrice = ''
  filters.maxPrice = ''
  filters.seats = ''
  filters.sort = 'createdAt:desc'
  filters.page = 1
  fetchVehicles()
}

function changePage(newPage) {
  if (newPage < 1 || newPage > displayTotalPages.value) return
  filters.page = newPage
  fetchVehicles()
}

onMounted(() => {
  fetchVehicles()
})
</script>

<template>
  <div>
    <!-- En-tête catalogue -->
    <div class="catalog-hero">
      <div>
        <span class="badge badge-blue">Agence AutoDrive — Parc disponible</span>
        <h1 class="page-title" style="margin-top: 0.5rem">
          Trouvez le véhicule adapté à votre trajet
        </h1>
        <p class="page-subtitle" style="margin-bottom: 0">
          Filtrez notre flotte par dates de location, catégorie, motorisation ou budget journalier.
        </p>
      </div>
    </div>

    <!-- Panneau de recherche & filtres -->
    <section class="card" style="margin-bottom: 1.5rem; padding: 1.35rem">
      <form @submit.prevent="applyFilters">
        <div class="catalog-filters-grid">
          <div class="form-group filter-wide">
            <label class="form-label" for="cat-search">Recherche</label>
            <input
              id="cat-search"
              v-model="filters.search"
              type="text"
              class="form-input"
              placeholder="Marque, modèle ou immatriculation..."
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="cat-start">Date de départ</label>
            <input
              id="cat-start"
              v-model="filters.startDate"
              type="date"
              class="form-input"
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="cat-end">Date de retour</label>
            <input
              id="cat-end"
              v-model="filters.endDate"
              type="date"
              class="form-input"
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="cat-category">Catégorie</label>
            <select id="cat-category" v-model="filters.category" class="form-select">
              <option value="">Toutes</option>
              <option value="CITADINE">Citadine</option>
              <option value="BERLINE">Berline</option>
              <option value="SUV">SUV</option>
              <option value="UTILITAIRE">Utilitaire</option>
              <option value="LUXE">Luxe</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label" for="cat-fuel">Carburant</label>
            <select id="cat-fuel" v-model="filters.fuelType" class="form-select">
              <option value="">Tous</option>
              <option value="ESSENCE">Essence</option>
              <option value="DIESEL">Diesel</option>
              <option value="HYBRIDE">Hybride</option>
              <option value="ELECTRIQUE">Électrique</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label" for="cat-trans">Boîte de vitesses</label>
            <select id="cat-trans" v-model="filters.transmission" class="form-select">
              <option value="">Toutes</option>
              <option value="MANUELLE">Manuelle</option>
              <option value="AUTOMATIQUE">Automatique</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label" for="cat-seats">Places min.</label>
            <select id="cat-seats" v-model="filters.seats" class="form-select">
              <option value=""> indifférent</option>
              <option value="2">2+ places</option>
              <option value="4">4+ places</option>
              <option value="5">5+ places</option>
              <option value="7">7+ places</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label" for="cat-min-price">Prix min (MAD/j)</label>
            <input
              id="cat-min-price"
              v-model="filters.minPrice"
              type="number"
              min="0"
              class="form-input"
              placeholder="0"
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="cat-max-price">Prix max (MAD/j)</label>
            <input
              id="cat-max-price"
              v-model="filters.maxPrice"
              type="number"
              min="0"
              class="form-input"
              placeholder="Ex : 800"
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="cat-sort">Trier par</label>
            <select id="cat-sort" v-model="filters.sort" class="form-select">
              <option value="createdAt:desc">Ajouts récents</option>
              <option value="dailyPrice:asc">Prix croissant</option>
              <option value="dailyPrice:desc">Prix décroissant</option>
              <option value="year:desc">Année (plus récent)</option>
            </select>
          </div>
        </div>

        <div class="catalog-filter-actions">
          <span class="results-summary">
            <template v-if="!loading">
              <strong>{{ meta.total }}</strong> véhicule{{ meta.total > 1 ? 's' : '' }} trouvé{{
                meta.total > 1 ? 's' : ''
              }}
            </template>
          </span>
          <div style="display: flex; gap: 0.6rem; flex-wrap: wrap">
            <button type="button" class="btn btn-outline" @click="resetFilters">
              Réinitialiser
            </button>
            <button type="submit" class="btn btn-primary" :disabled="loading">
              {{ loading ? 'Recherche...' : 'Rechercher' }}
            </button>
          </div>
        </div>
      </form>
    </section>

    <div v-if="errorMessage" class="alert alert-error" role="alert">
      <strong>{{ errorMessage }}</strong>
    </div>

    <!-- État de chargement -->
    <div v-if="loading" class="card empty-state">
      <p>Chargement du catalogue en cours...</p>
    </div>

    <!-- État vide -->
    <div v-else-if="vehicles.length === 0" class="card empty-state">
      <h2 class="empty-title">Aucun véhicule disponible</h2>
      <p class="empty-desc">
        Aucun véhicule ne correspond actuellement à vos critères ou aux dates sélectionnées.
      </p>
      <button type="button" class="btn btn-outline" @click="resetFilters">
        Afficher tous les véhicules
      </button>
    </div>

    <!-- Grille des véhicules -->
    <template v-else>
      <div class="vehicles-grid">
        <article v-for="vehicle in vehicles" :key="vehicle.id" class="card vehicle-card">
          <div class="vehicle-visual">
            <img
              v-if="vehicle.imageUrl"
              :src="vehicle.imageUrl"
              :alt="`${vehicle.brand} ${vehicle.model}`"
              class="vehicle-img"
            />
            <div v-else class="vehicle-placeholder">
              <svg viewBox="0 0 200 84" class="vehicle-svg" aria-hidden="true">
                <line
                  x1="14"
                  y1="70"
                  x2="186"
                  y2="70"
                  stroke="#cbd5e1"
                  stroke-width="2"
                  stroke-linecap="round"
                />
                <path
                  d="M24 64 L32 48 L56 34 L122 34 L146 46 L176 50 L180 64 Z"
                  fill="#2563eb"
                  opacity="0.12"
                />
                <path
                  d="M24 64 L32 48 L56 34 L122 34 L146 46 L176 50 L180 64"
                  stroke="#2563eb"
                  stroke-width="2.5"
                  fill="none"
                  stroke-linejoin="round"
                />
                <circle cx="56" cy="64" r="9" fill="#0f172a" />
                <circle cx="56" cy="64" r="3.5" fill="#cbd5e1" />
                <circle cx="146" cy="64" r="9" fill="#0f172a" />
                <circle cx="146" cy="64" r="3.5" fill="#cbd5e1" />
              </svg>
            </div>
            <span class="vehicle-category-tag">
              {{ categoryLabels[vehicle.category] || vehicle.category }}
            </span>
          </div>

          <div class="vehicle-body">
            <div class="vehicle-header">
              <div>
                <h2 class="vehicle-title">{{ vehicle.brand }} {{ vehicle.model }}</h2>
                <span class="vehicle-year">Modèle {{ vehicle.year }}</span>
              </div>
              <span :class="statusBadgeClass(vehicle.status)">
                {{ statusLabels[vehicle.status] || vehicle.status }}
              </span>
            </div>

            <div class="vehicle-specs">
              <span class="spec-pill">
                {{ fuelLabels[vehicle.fuelType] || vehicle.fuelType }}
              </span>
              <span class="spec-pill">
                {{ transmissionLabels[vehicle.transmission] || vehicle.transmission }}
              </span>
              <span class="spec-pill">{{ vehicle.seats }} places</span>
            </div>

            <div class="vehicle-footer">
              <div>
                <span class="price-amount">{{ formatPrice(vehicle.dailyPrice) }} MAD</span>
                <span class="price-unit">/ jour</span>
              </div>
              <RouterLink :to="detailLink(vehicle.id)" class="btn btn-primary btn-sm">
                Voir détails →
              </RouterLink>
            </div>
          </div>
        </article>
      </div>

      <!-- Pagination -->
      <div v-if="meta.totalPages > 1" class="card catalog-pagination">
        <span class="pagination-text">
          Page <strong>{{ meta.page }}</strong> sur <strong>{{ displayTotalPages }}</strong> ({{
            meta.total
          }}
          véhicules)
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
    </template>
  </div>
</template>

<style scoped>
.catalog-hero {
  margin-bottom: 1.35rem;
}

.catalog-filters-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.9rem;
}

@media (min-width: 640px) {
  .catalog-filters-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .filter-wide {
    grid-column: span 2;
  }
}

@media (min-width: 980px) {
  .catalog-filters-grid {
    grid-template-columns: repeat(4, 1fr);
  }
  .filter-wide {
    grid-column: span 2;
  }
}

.catalog-filter-actions {
  margin-top: 1.1rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.results-summary {
  font-size: 0.88rem;
  color: var(--text-muted);
}

.vehicles-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
}

@media (min-width: 640px) {
  .vehicles-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 980px) {
  .vehicles-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.vehicle-card {
  padding: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.vehicle-visual {
  position: relative;
  height: 165px;
  background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
}

.vehicle-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.vehicle-placeholder {
  width: 82%;
  max-width: 220px;
}

.vehicle-svg {
  width: 100%;
  height: auto;
  display: block;
}

.vehicle-category-tag {
  position: absolute;
  top: 0.75rem;
  left: 0.75rem;
  background: rgba(15, 23, 42, 0.82);
  color: #ffffff;
  font-size: 0.72rem;
  font-weight: 700;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  letter-spacing: 0.02em;
}

.vehicle-body {
  padding: 1.2rem;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.vehicle-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.5rem;
}

.vehicle-title {
  margin: 0;
  font-size: 1.12rem;
  font-weight: 700;
}

.vehicle-year {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.vehicle-specs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.spec-pill {
  font-size: 0.76rem;
  font-weight: 600;
  padding: 0.2rem 0.55rem;
  border-radius: 6px;
  background: #f1f5f9;
  color: #334155;
}

.vehicle-footer {
  margin-top: auto;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.price-amount {
  font-size: 1.15rem;
  font-weight: 800;
  color: var(--text);
}

.price-unit {
  font-size: 0.8rem;
  color: var(--text-muted);
  margin-left: 0.15rem;
}

.empty-state {
  text-align: center;
  padding: 2.5rem 1.5rem;
}

.empty-title {
  margin: 0 0 0.4rem;
  font-size: 1.2rem;
}

.empty-desc {
  margin: 0 0 1.25rem;
  color: var(--text-muted);
  font-size: 0.92rem;
}

.catalog-pagination {
  margin-top: 1.25rem;
  padding: 0.95rem 1.25rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.pagination-text {
  font-size: 0.86rem;
  color: var(--text-muted);
}
</style>
