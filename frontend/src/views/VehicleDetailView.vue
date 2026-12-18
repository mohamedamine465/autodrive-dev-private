<script setup>
import { onMounted, reactive, ref } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import api from '@/services/api'

const route = useRoute()

const vehicle = ref(null)
const loading = ref(true)
const notFoundError = ref('')

const availability = reactive({
  available: null,
  daysCount: null,
  estimatedVehiclePrice: null,
  blockedRanges: [],
})

const checkDates = reactive({
  startDate: typeof route.query.startDate === 'string' ? route.query.startDate : '',
  endDate: typeof route.query.endDate === 'string' ? route.query.endDate : '',
})
const checkingAvailability = ref(false)
const availabilityError = ref('')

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
  MAINTENANCE: 'En maintenance',
  ARCHIVE: 'Archivé',
}

function statusBadgeClass(status) {
  if (status === 'DISPONIBLE') return 'badge badge-emerald'
  if (status === 'LOUE') return 'badge badge-blue'
  if (status === 'MAINTENANCE') return 'badge badge-amber'
  return 'badge badge-slate'
}

function formatNumber(val) {
  return new Intl.NumberFormat('fr-MA').format(Number(val || 0))
}

async function loadAvailability() {
  availabilityError.value = ''

  if ((checkDates.startDate && !checkDates.endDate) || (!checkDates.startDate && checkDates.endDate)) {
    availabilityError.value = 'Veuillez sélectionner une date de début et une date de fin.'
    return
  }

  if (checkDates.startDate && checkDates.endDate && checkDates.endDate <= checkDates.startDate) {
    availabilityError.value = 'La date de retour doit être postérieure à la date de départ.'
    return
  }

  checkingAvailability.value = true
  try {
    const params = {}
    if (checkDates.startDate && checkDates.endDate) {
      params.startDate = checkDates.startDate
      params.endDate = checkDates.endDate
    }
    const { data } = await api.get(`/vehicles/${route.params.id}/availability`, { params })
    availability.available = data.available
    availability.daysCount = data.daysCount
    availability.estimatedVehiclePrice = data.estimatedVehiclePrice
    availability.blockedRanges = data.blockedRanges || []
  } catch (err) {
    availabilityError.value =
      err.response?.data?.error?.message ||
      'Impossible de vérifier les disponibilités de ce véhicule.'
  } finally {
    checkingAvailability.value = false
  }
}

async function loadVehicle() {
  loading.value = true
  notFoundError.value = ''
  try {
    const { data } = await api.get(`/vehicles/${route.params.id}`)
    vehicle.value = data
    await loadAvailability()
  } catch (err) {
    notFoundError.value =
      err.response?.data?.error?.message || 'Véhicule introuvable.'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadVehicle()
})
</script>

<template>
  <div>
    <div style="margin-bottom: 1.1rem">
      <RouterLink to="/" class="btn btn-outline btn-sm">
        ← Retour au catalogue
      </RouterLink>
    </div>

    <div v-if="loading" class="card" style="text-align: center; padding: 2.5rem">
      Chargement de la fiche véhicule...
    </div>

    <div v-else-if="notFoundError" class="card auth-card" style="text-align: center">
      <span class="badge badge-slate">404</span>
      <h1 class="page-title" style="margin-top: 0.6rem">{{ notFoundError }}</h1>
      <p class="page-subtitle">
        Ce véhicule n’existe pas ou n’est plus proposé à la location.
      </p>
      <RouterLink to="/" class="btn btn-primary">Parcourir le catalogue</RouterLink>
    </div>

    <div v-else-if="vehicle" class="detail-layout">
      <!-- Colonne principale : Fiche technique -->
      <section class="card">
        <div class="detail-visual">
          <img
            v-if="vehicle.imageUrl"
            :src="vehicle.imageUrl"
            :alt="`${vehicle.brand} ${vehicle.model}`"
            class="detail-img"
          />
          <div v-else class="detail-placeholder">
            <svg viewBox="0 0 220 90" class="detail-svg" aria-hidden="true">
              <line
                x1="16"
                y1="76"
                x2="204"
                y2="76"
                stroke="#cbd5e1"
                stroke-width="2.5"
                stroke-linecap="round"
              />
              <path
                d="M28 70 L36 50 L62 34 L136 34 L162 48 L192 52 L196 70 Z"
                fill="#2563eb"
                opacity="0.14"
              />
              <path
                d="M28 70 L36 50 L62 34 L136 34 L162 48 L192 52 L196 70"
                stroke="#2563eb"
                stroke-width="3"
                fill="none"
                stroke-linejoin="round"
              />
              <circle cx="64" cy="70" r="10" fill="#0f172a" />
              <circle cx="64" cy="70" r="4" fill="#cbd5e1" />
              <circle cx="160" cy="70" r="10" fill="#0f172a" />
              <circle cx="160" cy="70" r="4" fill="#cbd5e1" />
            </svg>
          </div>
        </div>

        <div class="detail-title-row">
          <div>
            <span class="badge badge-blue">
              {{ categoryLabels[vehicle.category] || vehicle.category }}
            </span>
            <h1 class="page-title" style="margin: 0.45rem 0 0.15rem">
              {{ vehicle.brand }} {{ vehicle.model }} ({{ vehicle.year }})
            </h1>
            <span class="plate-label">Immatriculation : {{ vehicle.plateNumber }}</span>
          </div>

          <div class="detail-price-box">
            <span :class="statusBadgeClass(vehicle.status)">
              {{ statusLabels[vehicle.status] || vehicle.status }}
            </span>
            <div style="margin-top: 0.4rem">
              <span class="detail-price">{{ formatNumber(vehicle.dailyPrice) }} MAD</span>
              <span class="detail-price-unit">/ jour</span>
            </div>
          </div>
        </div>

        <h2 class="section-heading">Caractéristiques techniques</h2>
        <div class="specs-grid">
          <div class="spec-item">
            <span class="spec-label">Catégorie</span>
            <strong class="spec-value">
              {{ categoryLabels[vehicle.category] || vehicle.category }}
            </strong>
          </div>
          <div class="spec-item">
            <span class="spec-label">Motorisation</span>
            <strong class="spec-value">
              {{ fuelLabels[vehicle.fuelType] || vehicle.fuelType }}
            </strong>
          </div>
          <div class="spec-item">
            <span class="spec-label">Transmission</span>
            <strong class="spec-value">
              {{ transmissionLabels[vehicle.transmission] || vehicle.transmission }}
            </strong>
          </div>
          <div class="spec-item">
            <span class="spec-label">Capacité</span>
            <strong class="spec-value">{{ vehicle.seats }} places</strong>
          </div>
          <div class="spec-item">
            <span class="spec-label">Kilométrage actuel</span>
            <strong class="spec-value">{{ formatNumber(vehicle.mileage) }} km</strong>
          </div>
          <div class="spec-item">
            <span class="spec-label">Année</span>
            <strong class="spec-value">{{ vehicle.year }}</strong>
          </div>
        </div>

        <h2 class="section-heading">Description</h2>
        <p class="vehicle-description">
          {{
            vehicle.description ||
            'Véhicule entretenu régulièrement par notre agence AutoDrive, climatisé et prêt à prendre la route.'
          }}
        </p>
      </section>

      <!-- Colonne latérale : Disponibilités & créneaux bloqués -->
      <aside class="detail-sidebar">
        <section class="card">
          <h2 class="section-heading" style="margin-top: 0">Vérifier la disponibilité</h2>
          <p class="sidebar-hint">
            Sélectionnez vos dates pour vérifier la disponibilité et estimer le tarif du véhicule.
          </p>

          <div v-if="availabilityError" class="alert alert-error" role="alert">
            <strong>{{ availabilityError }}</strong>
          </div>

          <form class="form-grid" @submit.prevent="loadAvailability">
            <div class="form-group">
              <label class="form-label" for="avail-start">Date de départ</label>
              <input
                id="avail-start"
                v-model="checkDates.startDate"
                type="date"
                class="form-input"
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="avail-end">Date de retour</label>
              <input
                id="avail-end"
                v-model="checkDates.endDate"
                type="date"
                class="form-input"
              />
            </div>

            <button type="submit" class="btn btn-primary btn-block" :disabled="checkingAvailability">
              {{ checkingAvailability ? 'Vérification...' : 'Vérifier les dates' }}
            </button>
          </form>

          <div
            v-if="availability.daysCount !== null && !availabilityError"
            class="alert"
            :class="availability.available ? 'alert-success' : 'alert-error'"
            style="margin-top: 1rem; margin-bottom: 0"
          >
            <template v-if="availability.available">
              <div><strong>Véhicule disponible sur cette période</strong></div>
              <div style="margin-top: 0.25rem">
                Durée : <strong>{{ availability.daysCount }}</strong> jour{{
                  availability.daysCount > 1 ? 's' : ''
                }}
                • Tarif véhicule estimé :
                <strong>{{ formatNumber(availability.estimatedVehiclePrice) }} MAD</strong>
              </div>
            </template>
            <template v-else>
              <strong>Ce véhicule est indisponible sur les dates sélectionnées.</strong>
            </template>
          </div>
        </section>

        <section class="card">
          <h2 class="section-heading" style="margin-top: 0">Créneaux indisponibles</h2>
          <p class="sidebar-hint">
            Périodes déjà réservées ou planifiées en maintenance atelier :
          </p>

          <div v-if="availability.blockedRanges.length === 0" class="alert alert-success" style="margin-bottom: 0">
            Aucun créneau bloqué actuellement sur ce véhicule.
          </div>

          <ul v-else class="blocked-list">
            <li
              v-for="(range, idx) in availability.blockedRanges"
              :key="idx"
              class="blocked-item"
            >
              <div>
                <strong>Du {{ range.startDate }} au {{ range.endDate }}</strong>
              </div>
              <span
                class="badge"
                :class="range.reason === 'MAINTENANCE' ? 'badge-amber' : 'badge-blue'"
              >
                {{ range.reason === 'MAINTENANCE' ? 'Maintenance' : 'Réservation' }}
              </span>
            </li>
          </ul>
        </section>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.detail-layout {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
  align-items: start;
}

@media (min-width: 900px) {
  .detail-layout {
    grid-template-columns: 1.35fr 0.85fr;
  }
}

.detail-sidebar {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.detail-visual {
  height: 230px;
  border-radius: 10px;
  background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%);
  border: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  margin-bottom: 1.35rem;
}

.detail-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.detail-placeholder {
  width: 75%;
  max-width: 280px;
}

.detail-svg {
  width: 100%;
  height: auto;
  display: block;
}

.detail-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding-bottom: 1.25rem;
  border-bottom: 1px solid var(--border);
}

.plate-label {
  font-size: 0.85rem;
  color: var(--text-muted);
  font-weight: 500;
}

.detail-price-box {
  text-align: right;
}

.detail-price {
  font-size: 1.45rem;
  font-weight: 800;
  color: var(--primary);
}

.detail-price-unit {
  font-size: 0.85rem;
  color: var(--text-muted);
  margin-left: 0.2rem;
}

.section-heading {
  margin: 1.35rem 0 0.75rem;
  font-size: 1.08rem;
  font-weight: 700;
}

.specs-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.75rem;
}

@media (min-width: 560px) {
  .specs-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.spec-item {
  padding: 0.75rem 0.9rem;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.spec-label {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.spec-value {
  font-size: 0.92rem;
  color: var(--text);
}

.vehicle-description {
  margin: 0;
  color: #334155;
  font-size: 0.94rem;
  line-height: 1.65;
}

.sidebar-hint {
  margin: 0 0 1rem;
  font-size: 0.85rem;
  color: var(--text-muted);
}

.blocked-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.blocked-item {
  padding: 0.65rem 0.85rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: #f8fafc;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.85rem;
}
</style>
