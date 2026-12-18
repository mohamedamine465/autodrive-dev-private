<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import api from '@/services/api'
import { useAuthStore } from '@/stores/auth'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const vehicle = ref(null)
const loading = ref(true)
const notFoundError = ref('')

const availableOptions = ref([])

const availability = reactive({
  available: null,
  daysCount: null,
  estimatedVehiclePrice: null,
  blockedRanges: [],
})

const bookingForm = reactive({
  startDate: typeof route.query.startDate === 'string' ? route.query.startDate : '',
  endDate: typeof route.query.endDate === 'string' ? route.query.endDate : '',
  optionIds: [],
})

const quote = ref(null)
const loadingQuote = ref(false)
const simulatorError = ref('')

const submittingReservation = ref(false)
const bookingError = ref('')

const todayStr = computed(() => new Date().toISOString().slice(0, 10))
const isStaffRole = computed(
  () => authStore.userRole === 'AGENT' || authStore.userRole === 'ADMIN'
)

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

async function loadBlockedRangesOnly() {
  try {
    const { data } = await api.get(`/vehicles/${route.params.id}/availability`)
    availability.blockedRanges = data.blockedRanges || []
    if (!bookingForm.startDate || !bookingForm.endDate) {
      availability.available = null
      availability.daysCount = null
      availability.estimatedVehiclePrice = null
    }
  } catch {
    // Ignoré si le véhicule n'existe pas encore
  }
}

async function loadOptions() {
  try {
    const { data } = await api.get('/options')
    availableOptions.value = Array.isArray(data) ? data : data.data || []
  } catch {
    availableOptions.value = []
  }
}

async function refreshSimulator() {
  simulatorError.value = ''
  bookingError.value = ''

  if (!vehicle.value) return

  const { startDate, endDate, optionIds } = bookingForm
  if (!startDate && !endDate) {
    quote.value = null
    availability.available = null
    availability.daysCount = null
    return
  }

  if ((startDate && !endDate) || (!startDate && endDate)) {
    quote.value = null
    availability.available = null
    return
  }

  if (endDate <= startDate) {
    quote.value = null
    availability.available = null
    simulatorError.value = 'La date de retour doit être strictement postérieure à la date de départ.'
    return
  }

  loadingQuote.value = true
  try {
    const [availRes, quoteRes] = await Promise.all([
      api.get(`/vehicles/${vehicle.value.id}/availability`, {
        params: { startDate, endDate },
      }),
      api.post('/reservations/quote', {
        vehicleId: vehicle.value.id,
        startDate,
        endDate,
        optionIds,
      }),
    ])

    availability.available = availRes.data.available
    availability.daysCount = availRes.data.daysCount
    availability.estimatedVehiclePrice = availRes.data.estimatedVehiclePrice
    availability.blockedRanges = availRes.data.blockedRanges || []

    quote.value = quoteRes.data
  } catch (err) {
    quote.value = null
    simulatorError.value =
      err.response?.data?.error?.message ||
      'Impossible de calculer le devis pour ces dates.'
  } finally {
    loadingQuote.value = false
  }
}

async function handleReserveClick() {
  bookingError.value = ''

  if (!authStore.isAuthenticated) {
    await router.push({
      path: '/login',
      query: { redirect: `/vehicles/${route.params.id}` },
    })
    return
  }

  if (isStaffRole.value) {
    return
  }

  if (!bookingForm.startDate || !bookingForm.endDate) {
    bookingError.value = 'Veuillez sélectionner vos dates de départ et de retour avant de réserver.'
    return
  }

  if (bookingForm.startDate < todayStr.value) {
    bookingError.value = 'La date de départ ne peut pas être antérieure à aujourd’hui.'
    return
  }

  if (bookingForm.endDate <= bookingForm.startDate) {
    bookingError.value = 'La date de retour doit être postérieure à la date de départ.'
    return
  }

  submittingReservation.value = true
  try {
    const { data } = await api.post('/reservations', {
      vehicleId: vehicle.value.id,
      startDate: bookingForm.startDate,
      endDate: bookingForm.endDate,
      optionIds: bookingForm.optionIds,
    })

    authStore.setFlashSuccess(
      `Réservation enregistrée avec succès sous la référence ${data.reference} (statut : En attente de validation).`
    )
    await router.push('/reservations')
  } catch (err) {
    const apiError = err.response?.data?.error
    if (err.response?.status === 409 || apiError?.code === 'OVERBOOKING_CONFLICT') {
      bookingError.value =
        apiError?.message ||
        'Ce véhicule vient d’être réservé ou planifié en maintenance sur ces dates.'
      await refreshSimulator()
    } else if (apiError?.details?.length) {
      bookingError.value = apiError.details
        .map((d) => (typeof d === 'string' ? d : d.message))
        .filter(Boolean)
        .join(' ')
    } else {
      bookingError.value =
        apiError?.message ||
        'Impossible d’enregistrer votre réservation. Veuillez réessayer.'
    }
  } finally {
    submittingReservation.value = false
  }
}

watch(
  () => [bookingForm.startDate, bookingForm.endDate, [...bookingForm.optionIds]],
  () => {
    refreshSimulator()
  }
)

async function loadPage() {
  loading.value = true
  notFoundError.value = ''
  try {
    const [vehicleRes] = await Promise.all([
      api.get(`/vehicles/${route.params.id}`),
      loadOptions(),
    ])
    vehicle.value = vehicleRes.data
    await loadBlockedRangesOnly()
    if (bookingForm.startDate && bookingForm.endDate) {
      await refreshSimulator()
    }
  } catch (err) {
    notFoundError.value =
      err.response?.data?.error?.message || 'Véhicule introuvable.'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadPage()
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
      <!-- Colonne principale : Fiche technique + créneaux indisponibles -->
      <div class="detail-main">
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

        <section class="card">
          <h2 class="section-heading" style="margin-top: 0">Créneaux indisponibles</h2>
          <p class="sidebar-hint">
            Périodes déjà réservées ou planifiées en maintenance atelier :
          </p>

          <div
            v-if="availability.blockedRanges.length === 0"
            class="alert alert-success"
            style="margin-bottom: 0"
          >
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
      </div>

      <!-- Colonne latérale : Simulateur de tarif (RG-03) & Réservation (RG-01) -->
      <aside class="detail-sidebar">
        <section class="card">
          <h2 class="section-heading" style="margin-top: 0">Simulateur &amp; Réservation</h2>
          <p class="sidebar-hint">
            Choisissez vos dates et options pour calculer votre devis et réserver ce véhicule.
          </p>

          <div v-if="simulatorError" class="alert alert-error" role="alert">
            <strong>{{ simulatorError }}</strong>
          </div>

          <div v-if="bookingError" class="alert alert-error" role="alert">
            <strong>{{ bookingError }}</strong>
          </div>

          <div class="form-grid">
            <div class="form-grid form-grid-2">
              <div class="form-group">
                <label class="form-label" for="sim-start">Date de départ</label>
                <input
                  id="sim-start"
                  v-model="bookingForm.startDate"
                  type="date"
                  :min="todayStr"
                  class="form-input"
                />
              </div>

              <div class="form-group">
                <label class="form-label" for="sim-end">Date de retour</label>
                <input
                  id="sim-end"
                  v-model="bookingForm.endDate"
                  type="date"
                  :min="bookingForm.startDate || todayStr"
                  class="form-input"
                />
              </div>
            </div>

            <!-- Options actives -->
            <div v-if="availableOptions.length > 0" class="options-box">
              <span class="form-label">Options complémentaires</span>
              <div class="options-list">
                <label
                  v-for="opt in availableOptions"
                  :key="opt.id"
                  class="option-item"
                >
                  <div class="option-left">
                    <input
                      v-model="bookingForm.optionIds"
                      type="checkbox"
                      :value="opt.id"
                    />
                    <div>
                      <div class="option-name">{{ opt.name }}</div>
                      <div v-if="opt.description" class="option-desc">
                        {{ opt.description }}
                      </div>
                    </div>
                  </div>
                  <span class="option-price">
                    +{{ formatNumber(opt.price) }} MAD{{
                      opt.pricingType === 'PER_DAY' ? '/j' : ''
                    }}
                  </span>
                </label>
              </div>
            </div>
          </div>

          <!-- Statut de disponibilité sur les dates choisies -->
          <div
            v-if="availability.available !== null && !simulatorError"
            class="alert"
            :class="availability.available ? 'alert-success' : 'alert-error'"
            style="margin-top: 1rem; margin-bottom: 0"
          >
            <strong v-if="availability.available">
              Disponible du {{ bookingForm.startDate }} au {{ bookingForm.endDate }}
            </strong>
            <strong v-else>
              Véhicule indisponible sur cette période (conflit avec un créneau bloqué).
            </strong>
          </div>

          <!-- Récapitulatif détaillé du devis -->
          <div v-if="loadingQuote" class="quote-loading">
            Calcul du devis en cours...
          </div>

          <div v-else-if="quote" class="quote-summary">
            <div class="quote-line">
              <span>
                Véhicule ({{ formatNumber(quote.dailyPrice) }} MAD &times;
                {{ quote.daysCount }} jour{{ quote.daysCount > 1 ? 's' : '' }})
              </span>
              <strong>{{ formatNumber(quote.baseVehiclePrice) }} MAD</strong>
            </div>

            <template v-if="quote.options.length > 0">
              <div
                v-for="opt in quote.options"
                :key="opt.optionId"
                class="quote-line quote-line-muted"
              >
                <span>
                  + {{ opt.name }}
                  ({{
                    opt.pricingType === 'PER_DAY'
                      ? `${formatNumber(opt.unitPrice)} MAD × ${quote.daysCount} j`
                      : 'forfait'
                  }})
                </span>
                <span>{{ formatNumber(opt.subtotal) }} MAD</span>
              </div>
              <div class="quote-line">
                <span>Sous-total options</span>
                <strong>{{ formatNumber(quote.optionsTotal) }} MAD</strong>
              </div>
            </template>

            <div class="quote-total">
              <span>Total estimé</span>
              <span class="quote-total-amount">{{ formatNumber(quote.totalPrice) }} MAD</span>
            </div>
            <div class="quote-footnote">
              Règlement uniquement sur place en agence au départ ou au retour.
            </div>
          </div>

          <div v-else-if="!simulatorError" class="quote-placeholder">
            Sélectionnez une date de départ et une date de retour pour afficher le détail du tarif.
          </div>

          <!-- Action Réserver ce véhicule -->
          <div class="booking-action-area">
            <div v-if="isStaffRole" class="staff-notice">
              La réservation client est réservée aux comptes <strong>Clients</strong>.
            </div>

            <button
              v-else
              type="button"
              class="btn btn-primary btn-block"
              :disabled="
                submittingReservation ||
                loadingQuote ||
                (authStore.isAuthenticated && availability.available === false)
              "
              @click="handleReserveClick"
            >
              <template v-if="!authStore.isAuthenticated">
                Se connecter pour réserver ce véhicule
              </template>
              <template v-else-if="submittingReservation">
                Confirmation en cours...
              </template>
              <template v-else>
                Réserver ce véhicule
              </template>
            </button>
          </div>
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

@media (min-width: 920px) {
  .detail-layout {
    grid-template-columns: 1.25fr 0.95fr;
  }
}

.detail-main,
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

.options-box {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 0.25rem;
}

.options-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.option-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.65rem 0.8rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: #f8fafc;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.option-item:hover {
  border-color: #93c5fd;
  background: #ffffff;
}

.option-left {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
}

.option-left input {
  margin-top: 0.22rem;
}

.option-name {
  font-size: 0.88rem;
  font-weight: 600;
}

.option-desc {
  font-size: 0.76rem;
  color: var(--text-muted);
}

.option-price {
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--primary);
  white-space: nowrap;
}

.quote-loading,
.quote-placeholder {
  margin-top: 1rem;
  padding: 0.9rem;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px dashed #cbd5e1;
  font-size: 0.85rem;
  color: var(--text-muted);
  text-align: center;
}

.quote-summary {
  margin-top: 1rem;
  padding: 1rem;
  border-radius: 10px;
  background: #f8fafc;
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.quote-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.88rem;
}

.quote-line-muted {
  color: var(--text-muted);
  font-size: 0.83rem;
}

.quote-total {
  margin-top: 0.35rem;
  padding-top: 0.65rem;
  border-top: 1px solid #cbd5e1;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  font-weight: 700;
}

.quote-total-amount {
  font-size: 1.3rem;
  font-weight: 800;
  color: var(--primary);
}

.quote-footnote {
  font-size: 0.76rem;
  color: var(--text-muted);
}

.booking-action-area {
  margin-top: 1.1rem;
}

.staff-notice {
  padding: 0.8rem 0.95rem;
  border-radius: 8px;
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  font-size: 0.85rem;
  color: #334155;
  text-align: center;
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
