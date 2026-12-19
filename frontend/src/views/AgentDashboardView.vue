<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import api from '@/services/api'

const reservations = ref([])
const loading = ref(false)
const listError = ref('')
const actionSuccess = ref('')
const actionError = ref('')
const processingId = ref(null)

const activeAgentTab = ref('RESERVATIONS')
const maintenances = ref([])
const fleetVehicles = ref([])
const loadingMaintenances = ref(false)
const reportingMaintenance = ref(false)
const reportError = ref('')
const reportForm = reactive({
  vehicleId: '',
  type: 'PNEUS',
  description: '',
})

const filters = reactive({
  search: '',
  status: '',
  paymentStatus: '',
  overdueOnly: false,
})

// Modale de refus motivé (S3-01)
const refuseTarget = ref(null)
const refusalReason = ref('')
const refusing = ref(false)
const refuseError = ref('')

// Modale de départ / check-out (S3-02)
const checkoutTarget = ref(null)
const checkoutForm = reactive({
  startMileage: 0,
  checkOutNotes: '',
})
const checkingOut = ref(false)
const checkoutError = ref('')

// Modale de retour / check-in (S3-03)
const checkinTarget = ref(null)
const checkinForm = reactive({
  actualReturnDate: '',
  endMileage: 0,
  checkInNotes: '',
})
const checkingIn = ref(false)
const checkinError = ref('')

// Modale de suivi de paiement sur place (S3-04)
const paymentTarget = ref(null)
const paymentForm = reactive({
  paymentStatus: 'NON_PAYE',
  amountPaid: 0,
})
const savingPayment = ref(false)
const paymentError = ref('')
const downloadingPdfId = ref(null)

const todayStr = computed(() => new Date().toISOString().slice(0, 10))

// Aperçu dynamique RG-05 des pénalités de retard au check-in
const checkinPreview = computed(() => {
  const target = checkinTarget.value
  if (!target || !checkinForm.actualReturnDate) {
    return { lateDays: 0, penaltyAmount: 0, finalTotal: 0, invalidDate: false }
  }

  const startMs = Date.parse(`${target.startDate}T00:00:00Z`)
  const endMs = Date.parse(`${target.endDate}T00:00:00Z`)
  const retMs = Date.parse(`${checkinForm.actualReturnDate}T00:00:00Z`)

  if (Number.isNaN(retMs) || retMs < startMs) {
    return { lateDays: 0, penaltyAmount: 0, finalTotal: Number(target.basePrice || 0), invalidDate: true }
  }

  const diffDays = Math.round((retMs - endMs) / 86400000)
  const lateDays = diffDays > 0 ? diffDays : 0
  const daily = Number(target.dailyPriceSnapshot || 0)
  const penaltyAmount = lateDays > 0 ? Number((lateDays * daily * 1.2).toFixed(2)) : 0
  const finalTotal = Number((Number(target.basePrice || 0) + penaltyAmount).toFixed(2))

  return {
    lateDays,
    penaltyAmount,
    finalTotal,
    invalidDate: false,
  }
})

const paymentRemaining = computed(() => {
  if (!paymentTarget.value) return 0
  const total = Number(paymentTarget.value.totalPrice || 0)
  const paid = Number(paymentForm.amountPaid || 0)
  return Math.max(0, Number((total - paid).toFixed(2)))
})

const statusLabels = {
  EN_ATTENTE: 'En attente',
  CONFIRMEE: 'Confirmée',
  EN_COURS: 'En cours',
  TERMINEE: 'Terminée',
  REFUSEE: 'Refusée',
  ANNULEE: 'Annulée',
}

const paymentLabels = {
  NON_PAYE: 'Non payé',
  PARTIELLEMENT_PAYE: 'Partiellement payé',
  PAYE: 'Payé',
}

const maintenanceTypeLabels = {
  VIDANGE: 'Vidange',
  REVISION: 'Révision',
  REPARATION: 'Réparation',
  CONTROLE_TECHNIQUE: 'Contrôle technique',
  PNEUS: 'Pneumatiques',
  CARROSSERIE: 'Carrosserie',
  AUTRE: 'Autre',
}

const maintenanceStatusLabels = {
  SIGNALEE: 'Signalée',
  PLANIFIEE: 'Planifiée',
  EN_COURS: 'En cours',
  TERMINEE: 'Terminée',
  ANNULEE: 'Annulée',
}

function maintenanceBadgeClass(status) {
  if (status === 'SIGNALEE') return 'badge badge-amber'
  if (status === 'PLANIFIEE') return 'badge badge-blue'
  if (status === 'EN_COURS') return 'badge badge-purple'
  if (status === 'TERMINEE') return 'badge badge-emerald'
  return 'badge badge-slate'
}

function reservationStatusClass(status) {
  if (status === 'EN_ATTENTE') return 'badge badge-amber'
  if (status === 'CONFIRMEE' || status === 'EN_COURS') return 'badge badge-blue'
  if (status === 'TERMINEE') return 'badge badge-emerald'
  return 'badge badge-danger'
}

function paymentStatusClass(paymentStatus) {
  if (paymentStatus === 'PAYE') return 'badge badge-emerald'
  if (paymentStatus === 'PARTIELLEMENT_PAYE') return 'badge badge-amber'
  return 'badge badge-slate'
}

function isOverdue(res) {
  return res.status === 'EN_COURS' && res.endDate < todayStr.value
}

function canEditPayment(res) {
  return res.status !== 'REFUSEE' && res.status !== 'ANNULEE'
}

function remainingAmount(res) {
  return Math.max(0, Number((Number(res.totalPrice || 0) - Number(res.amountPaid || 0)).toFixed(2)))
}

function formatNumber(val) {
  return new Intl.NumberFormat('fr-MA').format(Number(val || 0))
}

async function handleDownloadPdf(res) {
  downloadingPdfId.value = res.id
  actionError.value = ''
  try {
    const response = await api.get(`/reservations/${res.id}/pdf`, {
      responseType: 'blob',
    })
    const blob = new Blob([response.data], { type: 'application/pdf' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `contrat-${res.reference}.pdf`)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  } catch {
    actionError.value = `Impossible de générer le contrat PDF pour ${res.reference}.`
  } finally {
    downloadingPdfId.value = null
  }
}

function replaceReservationInList(updated) {
  const idx = reservations.value.findIndex((r) => r.id === updated.id)
  if (idx !== -1) {
    reservations.value[idx] = updated
  }
}

async function fetchReservations() {
  loading.value = true
  listError.value = ''
  try {
    const params = {}
    if (filters.status) params.status = filters.status
    if (filters.paymentStatus) params.paymentStatus = filters.paymentStatus
    if (filters.search.trim()) params.search = filters.search.trim()
    if (filters.overdueOnly) params.overdueOnly = 'true'

    const { data } = await api.get('/reservations', { params })
    reservations.value = Array.isArray(data) ? data : data.data || []
  } catch (err) {
    listError.value =
      err.response?.data?.error?.message ||
      'Impossible de charger les réservations de l’agence.'
  } finally {
    loading.value = false
  }
}

function resetFilters() {
  filters.search = ''
  filters.status = ''
  filters.paymentStatus = ''
  filters.overdueOnly = false
  fetchReservations()
}

async function handleConfirmReservation(res) {
  actionSuccess.value = ''
  actionError.value = ''
  processingId.value = res.id
  try {
    const { data } = await api.patch(`/reservations/${res.id}/validate`, {
      decision: 'CONFIRMEE',
    })
    replaceReservationInList(data)
    actionSuccess.value = `La réservation ${res.reference} a été confirmée avec succès.`
  } catch (err) {
    actionError.value =
      err.response?.data?.error?.message ||
      'Impossible de confirmer cette réservation.'
  } finally {
    processingId.value = null
  }
}

function openRefuseModal(res) {
  refuseTarget.value = res
  refusalReason.value = ''
  refuseError.value = ''
}

function closeRefuseModal() {
  refuseTarget.value = null
  refusalReason.value = ''
  refuseError.value = ''
}

async function submitRefusal() {
  if (!refuseTarget.value) return
  refuseError.value = ''

  if (!refusalReason.value.trim()) {
    refuseError.value = 'Veuillez saisir un motif de refus clair pour le client.'
    return
  }

  refusing.value = true
  try {
    const target = refuseTarget.value
    const { data } = await api.patch(`/reservations/${target.id}/validate`, {
      decision: 'REFUSEE',
      refusalReason: refusalReason.value.trim(),
    })
    replaceReservationInList(data)
    actionSuccess.value = `La demande ${target.reference} a été refusée.`
    closeRefuseModal()
  } catch (err) {
    refuseError.value =
      err.response?.data?.error?.message ||
      'Erreur lors du refus de la réservation.'
  } finally {
    refusing.value = false
  }
}

// Départ / Check-out (S3-02)
function openCheckoutModal(res) {
  checkoutTarget.value = res
  checkoutForm.startMileage = res.vehicle?.mileage ?? 0
  checkoutForm.checkOutNotes = ''
  checkoutError.value = ''
}

function closeCheckoutModal() {
  checkoutTarget.value = null
  checkoutError.value = ''
}

async function submitCheckout() {
  if (!checkoutTarget.value) return
  checkoutError.value = ''

  const minMileage = checkoutTarget.value.vehicle?.mileage ?? 0
  const parsedMileage = Number(checkoutForm.startMileage)

  if (!Number.isInteger(parsedMileage) || parsedMileage < minMileage) {
    checkoutError.value = `Le kilométrage de départ doit être un entier supérieur ou égal à ${formatNumber(minMileage)} km (RG-07).`
    return
  }

  checkingOut.value = true
  try {
    const target = checkoutTarget.value
    const { data } = await api.patch(`/reservations/${target.id}/checkout`, {
      startMileage: parsedMileage,
      checkOutNotes: checkoutForm.checkOutNotes.trim() || null,
    })
    replaceReservationInList(data)
    actionSuccess.value = `Départ (check-out) enregistré pour ${target.reference}. Véhicule passé en statut Loué.`
    closeCheckoutModal()
  } catch (err) {
    checkoutError.value =
      err.response?.data?.error?.message ||
      'Erreur lors de l’enregistrement du départ.'
  } finally {
    checkingOut.value = false
  }
}

// Retour / Check-in (S3-03)
function openCheckinModal(res) {
  checkinTarget.value = res
  const defaultReturn = todayStr.value >= res.startDate ? todayStr.value : res.endDate
  checkinForm.actualReturnDate = defaultReturn
  checkinForm.endMileage = res.startMileage ?? res.vehicle?.mileage ?? 0
  checkinForm.checkInNotes = ''
  checkinError.value = ''
}

function closeCheckinModal() {
  checkinTarget.value = null
  checkinError.value = ''
}

async function submitCheckin() {
  if (!checkinTarget.value) return
  checkinError.value = ''

  const target = checkinTarget.value
  const minMileage = target.startMileage ?? target.vehicle?.mileage ?? 0
  const parsedMileage = Number(checkinForm.endMileage)

  if (!checkinForm.actualReturnDate || checkinForm.actualReturnDate < target.startDate) {
    checkinError.value = 'La date réelle de retour doit être postérieure ou égale à la date de début.'
    return
  }

  if (!Number.isInteger(parsedMileage) || parsedMileage < minMileage) {
    checkinError.value = `Le kilométrage de retour doit être un entier supérieur ou égal à ${formatNumber(minMileage)} km (RG-07).`
    return
  }

  checkingIn.value = true
  try {
    const { data } = await api.patch(`/reservations/${target.id}/checkin`, {
      actualReturnDate: checkinForm.actualReturnDate,
      endMileage: parsedMileage,
      checkInNotes: checkinForm.checkInNotes.trim() || null,
    })
    replaceReservationInList(data)
    actionSuccess.value =
      data.lateDays > 0
        ? `Retour (check-in) enregistré pour ${target.reference} avec ${data.lateDays} jour(s) de retard (+${formatNumber(data.penaltyAmount)} MAD).`
        : `Retour (check-in) enregistré à temps pour ${target.reference}. Véhicule remis en disponibilité.`
    closeCheckinModal()
  } catch (err) {
    checkinError.value =
      err.response?.data?.error?.message ||
      'Erreur lors de l’enregistrement du retour.'
  } finally {
    checkingIn.value = false
  }
}

// Paiement sur place (S3-04)
function openPaymentModal(res) {
  paymentTarget.value = res
  paymentForm.paymentStatus = res.paymentStatus
  paymentForm.amountPaid = Number(res.amountPaid || 0)
  paymentError.value = ''
}

function closePaymentModal() {
  paymentTarget.value = null
  paymentError.value = ''
}

function handlePaymentStatusChange() {
  if (!paymentTarget.value) return
  if (paymentForm.paymentStatus === 'NON_PAYE') {
    paymentForm.amountPaid = 0
  } else if (paymentForm.paymentStatus === 'PAYE') {
    paymentForm.amountPaid = Number(paymentTarget.value.totalPrice)
  }
}

async function submitPayment() {
  if (!paymentTarget.value) return
  paymentError.value = ''

  const target = paymentTarget.value
  const total = Number(target.totalPrice)
  const amount = Number(paymentForm.amountPaid)

  if (Number.isNaN(amount) || amount < 0 || amount > total) {
    paymentError.value = `Le montant encaissé doit être compris entre 0 et ${formatNumber(total)} MAD.`
    return
  }

  savingPayment.value = true
  try {
    const { data } = await api.patch(`/reservations/${target.id}/payment`, {
      paymentStatus: paymentForm.paymentStatus,
      amountPaid: amount,
    })
    replaceReservationInList(data)
    actionSuccess.value = `Paiement mis à jour pour ${target.reference} (${paymentLabels[data.paymentStatus]} — ${formatNumber(data.amountPaid)} MAD).`
    closePaymentModal()
  } catch (err) {
    paymentError.value =
      err.response?.data?.error?.message ||
      'Erreur lors de la mise à jour du paiement.'
  } finally {
    savingPayment.value = false
  }
}

onMounted(() => {
  fetchReservations()
  fetchAgentMaintenances()
})

async function fetchAgentMaintenances() {
  loadingMaintenances.value = true
  try {
    const [maintRes, vehRes] = await Promise.all([
      api.get('/maintenances'),
      api.get('/vehicles', { params: { limit: 100 } }),
    ])
    maintenances.value = Array.isArray(maintRes.data) ? maintRes.data : maintRes.data.data || []
    fleetVehicles.value = vehRes.data.data || []
    if (!reportForm.vehicleId && fleetVehicles.value.length > 0) {
      reportForm.vehicleId = fleetVehicles.value[0].id
    }
  } catch {
    // Chargement silencieux en arrière-plan
  } finally {
    loadingMaintenances.value = false
  }
}

async function submitMaintenanceReport() {
  reportError.value = ''
  actionSuccess.value = ''

  if (!reportForm.vehicleId) {
    reportError.value = 'Veuillez sélectionner le véhicule concerné.'
    return
  }
  if (!reportForm.description.trim()) {
    reportError.value = 'Veuillez décrire l’anomalie ou le besoin de maintenance constaté.'
    return
  }

  reportingMaintenance.value = true
  try {
    const { data } = await api.post('/maintenances', {
      vehicleId: Number(reportForm.vehicleId),
      type: reportForm.type,
      description: reportForm.description.trim(),
    })
    maintenances.value = [data, ...maintenances.value]
    reportForm.description = ''
    actionSuccess.value = 'Signalement de maintenance transmis à l’administrateur.'
  } catch (err) {
    reportError.value =
      err.response?.data?.error?.message ||
      'Impossible d’enregistrer le signalement.'
  } finally {
    reportingMaintenance.value = false
  }
}
</script>

<template>
  <div>
    <div class="agent-header">
      <div>
        <span class="badge badge-amber">Opérations Comptoir</span>
        <h1 class="page-title" style="margin-top: 0.45rem">
          Espace Agent — Comptoir &amp; Suivi
        </h1>
        <p class="page-subtitle" style="margin-bottom: 0">
          Validez les demandes, gérez les départs/retours, les paiements sur place et signalez tout incident technique.
        </p>
      </div>
    </div>

    <div class="agent-tabs">
      <button
        type="button"
        class="agent-tab-btn"
        :class="{ active: activeAgentTab === 'RESERVATIONS' }"
        @click="activeAgentTab = 'RESERVATIONS'"
      >
        Dossiers de location ({{ reservations.length }})
      </button>
      <button
        type="button"
        class="agent-tab-btn"
        :class="{ active: activeAgentTab === 'MAINTENANCES' }"
        @click="activeAgentTab = 'MAINTENANCES'"
      >
        Signaler un incident / Maintenances ({{ maintenances.length }})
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

    <template v-if="activeAgentTab === 'RESERVATIONS'">

    <!-- Barre de filtres -->
    <section class="card" style="margin-bottom: 1.25rem; padding: 1.25rem">
      <form class="agent-filters" @submit.prevent="fetchReservations">
        <div class="form-group">
          <label class="form-label" for="ag-search">Recherche</label>
          <input
            id="ag-search"
            v-model="filters.search"
            type="text"
            class="form-input"
            placeholder="Référence RES-..., client, véhicule, plaque..."
          />
        </div>

        <div class="form-group">
          <label class="form-label" for="ag-status">Statut réservation</label>
          <select
            id="ag-status"
            v-model="filters.status"
            class="form-select"
            @change="fetchReservations"
          >
            <option value="">Tous les statuts</option>
            <option value="EN_ATTENTE">En attente</option>
            <option value="CONFIRMEE">Confirmée</option>
            <option value="EN_COURS">En cours</option>
            <option value="TERMINEE">Terminée</option>
            <option value="REFUSEE">Refusée</option>
            <option value="ANNULEE">Annulée</option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="ag-payment">Statut paiement</label>
          <select
            id="ag-payment"
            v-model="filters.paymentStatus"
            class="form-select"
            @change="fetchReservations"
          >
            <option value="">Tous</option>
            <option value="NON_PAYE">Non payé</option>
            <option value="PARTIELLEMENT_PAYE">Partiellement payé</option>
            <option value="PAYE">Payé</option>
          </select>
        </div>

        <div class="overdue-check-wrap">
          <label class="overdue-checkbox">
            <input
              v-model="filters.overdueOnly"
              type="checkbox"
              @change="fetchReservations"
            />
            <span>En retard uniquement</span>
          </label>
        </div>

        <div class="filter-btns">
          <button type="submit" class="btn btn-primary">Filtrer</button>
          <button type="button" class="btn btn-outline" @click="resetFilters">
            Réinitialiser
          </button>
        </div>
      </form>
    </section>

    <div v-if="listError" class="alert alert-error" role="alert">
      <strong>{{ listError }}</strong>
    </div>

    <div v-if="loading" class="card empty-box">
      Chargement des dossiers de location...
    </div>

    <div v-else-if="reservations.length === 0" class="card empty-box">
      <h2 class="empty-title">Aucune réservation trouvée</h2>
      <p class="empty-desc">
        Aucun dossier ne correspond aux filtres sélectionnés.
      </p>
    </div>

    <div v-else class="agent-list">
      <article v-for="res in reservations" :key="res.id" class="card agent-res-card">
        <div class="res-top">
          <div class="res-badges">
            <span class="res-ref">{{ res.reference }}</span>
            <span :class="reservationStatusClass(res.status)">
              {{ statusLabels[res.status] || res.status }}
            </span>
            <span :class="paymentStatusClass(res.paymentStatus)">
              {{ paymentLabels[res.paymentStatus] || res.paymentStatus }}
            </span>
            <span v-if="isOverdue(res)" class="badge badge-danger">
              Retard de restitution
            </span>
          </div>

          <div class="res-price-summary">
            <div class="res-total">{{ formatNumber(res.totalPrice) }} MAD</div>
            <div class="res-paid-sub">
              Encaissé : <strong>{{ formatNumber(res.amountPaid) }} MAD</strong>
              <template v-if="canEditPayment(res)">
                • Reste : <strong>{{ formatNumber(remainingAmount(res)) }} MAD</strong>
              </template>
            </div>
          </div>
        </div>

        <div class="res-grid">
          <div>
            <div class="info-label">Client</div>
            <div class="info-main">
              <strong>{{ res.user?.firstName }} {{ res.user?.lastName }}</strong>
            </div>
            <div class="info-sub">
              {{ res.user?.email }}
              <template v-if="res.user?.phone"> • {{ res.user.phone }}</template>
            </div>
            <div v-if="res.user?.driverLicenseNumber" class="info-sub">
              Permis : <strong>{{ res.user.driverLicenseNumber }}</strong>
            </div>
          </div>

          <div>
            <div class="info-label">Véhicule &amp; Kilométrage</div>
            <div class="info-main">
              <strong>{{ res.vehicle?.brand }} {{ res.vehicle?.model }}</strong>
              ({{ res.vehicle?.year }})
            </div>
            <div class="info-sub">
              Plaque : <strong>{{ res.vehicle?.plateNumber }}</strong> •
              Km parc : {{ formatNumber(res.vehicle?.mileage) }} km
            </div>
            <div v-if="res.startMileage !== null && res.startMileage !== undefined" class="info-sub">
              Km départ : <strong>{{ formatNumber(res.startMileage) }} km</strong>
              <template v-if="res.endMileage !== null && res.endMileage !== undefined">
                → Km retour : <strong>{{ formatNumber(res.endMileage) }} km</strong>
              </template>
            </div>
          </div>

          <div>
            <div class="info-label">Période &amp; Tarification</div>
            <div class="info-main">
              Du <strong>{{ res.startDate }}</strong> au <strong>{{ res.endDate }}</strong>
              ({{ res.daysCount }} j)
            </div>
            <div v-if="res.actualReturnDate" class="info-sub">
              Retour réel : <strong>{{ res.actualReturnDate }}</strong>
            </div>
            <div class="info-sub">
              Tarif figé : {{ formatNumber(res.dailyPriceSnapshot) }} MAD/j
              <template v-if="res.lateDays > 0">
                • <span style="color: #991b1b; font-weight: 700">Retard {{ res.lateDays }} j (+{{ formatNumber(res.penaltyAmount) }} MAD)</span>
              </template>
            </div>
          </div>
        </div>

        <div v-if="res.checkOutNotes" class="reason-banner">
          <strong>Notes départ (check-out) :</strong> {{ res.checkOutNotes }}
        </div>
        <div v-if="res.checkInNotes" class="reason-banner">
          <strong>Notes retour (check-in) :</strong> {{ res.checkInNotes }}
        </div>
        <div v-if="res.refusalReason" class="reason-banner reason-danger">
          <strong>Motif du refus :</strong> {{ res.refusalReason }}
        </div>
        <div v-if="res.cancellationReason" class="reason-banner">
          <strong>Motif d’annulation :</strong> {{ res.cancellationReason }}
        </div>

        <!-- Barre d'actions Agent -->
        <div class="res-actions-bar">
          <template v-if="res.status === 'EN_ATTENTE'">
            <button
              type="button"
              class="btn btn-primary btn-sm"
              :disabled="processingId === res.id"
              @click="handleConfirmReservation(res)"
            >
              {{ processingId === res.id ? 'Confirmation...' : 'Confirmer la demande' }}
            </button>
            <button
              type="button"
              class="btn btn-danger-outline btn-sm"
              :disabled="processingId === res.id"
              @click="openRefuseModal(res)"
            >
              Refuser
            </button>
          </template>

          <template v-else-if="res.status === 'CONFIRMEE'">
            <button
              type="button"
              class="btn btn-primary btn-sm"
              @click="openCheckoutModal(res)"
            >
              Départ (Check-out)
            </button>
          </template>

          <template v-else-if="res.status === 'EN_COURS'">
            <button
              type="button"
              class="btn btn-primary btn-sm"
              @click="openCheckinModal(res)"
            >
              Retour (Check-in)
            </button>
          </template>

          <button
            v-if="canEditPayment(res)"
            type="button"
            class="btn btn-outline btn-sm"
            @click="openPaymentModal(res)"
          >
            Paiement
          </button>

          <button
            type="button"
            class="btn btn-outline btn-sm"
            :disabled="downloadingPdfId === res.id"
            @click="handleDownloadPdf(res)"
          >
            {{ downloadingPdfId === res.id ? 'Génération PDF...' : 'Télécharger contrat PDF' }}
          </button>
        </div>
      </article>
    </div>
    </template>

    <!-- Onglet Signalement Maintenance (S3-06) -->
    <div v-else class="maint-agent-grid">
      <section class="card">
        <h2 style="margin: 0 0 0.35rem; font-size: 1.12rem">
          Signaler un incident / besoin de maintenance
        </h2>
        <p style="margin: 0 0 1.1rem; font-size: 0.86rem; color: var(--text-muted)">
          Tout signalement est créé avec le statut <strong>Signalée</strong> pour planification par l’administrateur.
        </p>

        <div v-if="reportError" class="alert alert-error" role="alert">
          <strong>{{ reportError }}</strong>
        </div>

        <form class="form-grid" @submit.prevent="submitMaintenanceReport" novalidate>
          <div class="form-group">
            <label class="form-label" for="rep-vehicle">Véhicule concerné *</label>
            <select id="rep-vehicle" v-model="reportForm.vehicleId" class="form-select" required>
              <option value="" disabled>Sélectionner un véhicule...</option>
              <option v-for="v in fleetVehicles" :key="v.id" :value="v.id">
                {{ v.brand }} {{ v.model }} — {{ v.plateNumber }}
              </option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label" for="rep-type">Type d’anomalie / entretien *</label>
            <select id="rep-type" v-model="reportForm.type" class="form-select">
              <option value="PNEUS">Pneumatiques</option>
              <option value="VIDANGE">Vidange</option>
              <option value="REVISION">Révision</option>
              <option value="REPARATION">Réparation mécanique</option>
              <option value="CARROSSERIE">Carrosserie</option>
              <option value="CONTROLE_TECHNIQUE">Contrôle technique</option>
              <option value="AUTRE">Autre</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label" for="rep-desc">Description constatée *</label>
            <textarea
              id="rep-desc"
              v-model="reportForm.description"
              rows="3"
              class="form-input"
              placeholder="Ex : Usure avancée pneu avant gauche constatée au retour..."
              required
            ></textarea>
          </div>

          <button type="submit" class="btn btn-primary" :disabled="reportingMaintenance">
            {{ reportingMaintenance ? 'Envoi...' : 'Transmettre le signalement' }}
          </button>
        </form>
      </section>

      <section class="card">
        <h2 style="margin: 0 0 1rem; font-size: 1.12rem">
          Historique des signalements &amp; maintenances
        </h2>

        <div v-if="loadingMaintenances" class="empty-desc">
          Chargement des signalements...
        </div>
        <div v-else-if="maintenances.length === 0" class="empty-desc">
          Aucun signalement ou maintenance enregistré pour le moment.
        </div>
        <div v-else class="maint-list">
          <div v-for="m in maintenances" :key="m.id" class="maint-item">
            <div class="maint-item-top">
              <strong>
                {{ m.vehicle?.brand }} {{ m.vehicle?.model }} ({{ m.vehicle?.plateNumber }})
              </strong>
              <span :class="maintenanceBadgeClass(m.status)">
                {{ maintenanceStatusLabels[m.status] || m.status }}
              </span>
            </div>
            <div class="info-sub">
              <strong>{{ maintenanceTypeLabels[m.type] || m.type }}</strong> — {{ m.description }}
            </div>
            <div class="info-sub">
              <template v-if="m.startDate && m.endDate">
                Planifiée du {{ m.startDate }} au {{ m.endDate }} •
              </template>
              Signalé par {{ m.reportedBy?.firstName }} {{ m.reportedBy?.lastName }}
            </div>
          </div>
        </div>
      </section>
    </div>

    <!-- Modale Refus motivé (S3-01) -->
    <div
      v-if="refuseTarget"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      @click.self="closeRefuseModal"
    >
      <div class="modal-card card">
        <div class="modal-header">
          <h2 class="modal-title">Refuser la demande {{ refuseTarget.reference }}</h2>
          <button type="button" class="alert-close" @click="closeRefuseModal">&times;</button>
        </div>

        <p class="modal-desc">
          Indiquez le motif du refus qui sera communiqué au client
          <strong>{{ refuseTarget.user?.firstName }} {{ refuseTarget.user?.lastName }}</strong>.
        </p>

        <div v-if="refuseError" class="alert alert-error" role="alert">
          <strong>{{ refuseError }}</strong>
        </div>

        <form class="form-grid" @submit.prevent="submitRefusal" novalidate>
          <div class="form-group">
            <label class="form-label" for="refusal-reason">Motif du refus *</label>
            <textarea
              id="refusal-reason"
              v-model="refusalReason"
              rows="3"
              class="form-input"
              placeholder="Ex : Véhicule immobilisé suite à un incident technique..."
              required
            ></textarea>
          </div>

          <div class="modal-actions">
            <button
              type="button"
              class="btn btn-outline"
              :disabled="refusing"
              @click="closeRefuseModal"
            >
              Annuler
            </button>
            <button type="submit" class="btn btn-danger-outline" :disabled="refusing">
              {{ refusing ? 'Enregistrement...' : 'Confirmer le refus' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modale Départ / Check-out (S3-02) -->
    <div
      v-if="checkoutTarget"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      @click.self="closeCheckoutModal"
    >
      <div class="modal-card card">
        <div class="modal-header">
          <h2 class="modal-title">
            Départ véhicule (Check-out) — {{ checkoutTarget.reference }}
          </h2>
          <button type="button" class="alert-close" @click="closeCheckoutModal">&times;</button>
        </div>

        <p class="modal-desc">
          Remise des clés pour
          <strong>{{ checkoutTarget.vehicle?.brand }} {{ checkoutTarget.vehicle?.model }}</strong>
          ({{ checkoutTarget.vehicle?.plateNumber }}). Kilométrage actuel enregistré :
          <strong>{{ formatNumber(checkoutTarget.vehicle?.mileage) }} km</strong>.
        </p>

        <div v-if="checkoutError" class="alert alert-error" role="alert">
          <strong>{{ checkoutError }}</strong>
        </div>

        <form class="form-grid" @submit.prevent="submitCheckout" novalidate>
          <div class="form-group">
            <label class="form-label" for="co-mileage">
              Kilométrage relevé au départ (km) *
            </label>
            <input
              id="co-mileage"
              v-model.number="checkoutForm.startMileage"
              type="number"
              :min="checkoutTarget.vehicle?.mileage ?? 0"
              step="1"
              class="form-input"
              required
            />
            <span class="form-hint">
              Doit être supérieur ou égal à {{ formatNumber(checkoutTarget.vehicle?.mileage) }} km (RG-07).
            </span>
          </div>

          <div class="form-group">
            <label class="form-label" for="co-notes">
              État des lieux / Notes de départ
            </label>
            <textarea
              id="co-notes"
              v-model="checkoutForm.checkOutNotes"
              rows="3"
              class="form-input"
              placeholder="Ex : Carrosserie intacte, niveau de carburant plein, documents remis..."
            ></textarea>
          </div>

          <div class="modal-actions">
            <button
              type="button"
              class="btn btn-outline"
              :disabled="checkingOut"
              @click="closeCheckoutModal"
            >
              Annuler
            </button>
            <button type="submit" class="btn btn-primary" :disabled="checkingOut">
              {{ checkingOut ? 'Enregistrement...' : 'Valider le départ' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modale Retour / Check-in (S3-03) -->
    <div
      v-if="checkinTarget"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      @click.self="closeCheckinModal"
    >
      <div class="modal-card card">
        <div class="modal-header">
          <h2 class="modal-title">
            Retour véhicule (Check-in) — {{ checkinTarget.reference }}
          </h2>
          <button type="button" class="alert-close" @click="closeCheckinModal">&times;</button>
        </div>

        <p class="modal-desc">
          Restitution de
          <strong>{{ checkinTarget.vehicle?.brand }} {{ checkinTarget.vehicle?.model }}</strong>
          ({{ checkinTarget.vehicle?.plateNumber }}). Retour prévu le
          <strong>{{ checkinTarget.endDate }}</strong> • Km départ :
          <strong>{{ formatNumber(checkinTarget.startMileage ?? checkinTarget.vehicle?.mileage) }} km</strong>.
        </p>

        <div v-if="checkinError" class="alert alert-error" role="alert">
          <strong>{{ checkinError }}</strong>
        </div>

        <form class="form-grid" @submit.prevent="submitCheckin" novalidate>
          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="ci-date">Date réelle de retour *</label>
              <input
                id="ci-date"
                v-model="checkinForm.actualReturnDate"
                type="date"
                :min="checkinTarget.startDate"
                class="form-input"
                required
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="ci-mileage">Kilométrage retour (km) *</label>
              <input
                id="ci-mileage"
                v-model.number="checkinForm.endMileage"
                type="number"
                :min="checkinTarget.startMileage ?? checkinTarget.vehicle?.mileage ?? 0"
                step="1"
                class="form-input"
                required
              />
            </div>
          </div>

          <!-- Aperçu dynamique pénalités RG-05 -->
          <div
            v-if="!checkinPreview.invalidDate"
            class="checkin-preview"
            :class="{ 'checkin-preview-late': checkinPreview.lateDays > 0 }"
          >
            <div class="preview-row">
              <span>Montant initial (véhicule + options)</span>
              <strong>{{ formatNumber(checkinTarget.basePrice) }} MAD</strong>
            </div>
            <div class="preview-row">
              <span>
                Jours de retard (RG-05 : +20% / jour =
                {{ formatNumber(Number(checkinTarget.dailyPriceSnapshot) * 1.2) }} MAD/j)
              </span>
              <strong>
                {{ checkinPreview.lateDays }} jour{{ checkinPreview.lateDays > 1 ? 's' : '' }}
                ({{ checkinPreview.lateDays > 0 ? `+${formatNumber(checkinPreview.penaltyAmount)} MAD` : '0 MAD' }})
              </strong>
            </div>
            <div class="preview-total">
              <span>Nouveau montant total</span>
              <strong>{{ formatNumber(checkinPreview.finalTotal) }} MAD</strong>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="ci-notes">
              État constaté au retour / Observations
            </label>
            <textarea
              id="ci-notes"
              v-model="checkinForm.checkInNotes"
              rows="3"
              class="form-input"
              placeholder="Ex : Véhicule restitué propre, RAS..."
            ></textarea>
          </div>

          <div class="modal-actions">
            <button
              type="button"
              class="btn btn-outline"
              :disabled="checkingIn"
              @click="closeCheckinModal"
            >
              Annuler
            </button>
            <button type="submit" class="btn btn-primary" :disabled="checkingIn">
              {{ checkingIn ? 'Enregistrement...' : 'Valider le retour' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- Modale Paiement sur place (S3-04) -->
    <div
      v-if="paymentTarget"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      @click.self="closePaymentModal"
    >
      <div class="modal-card card">
        <div class="modal-header">
          <h2 class="modal-title">
            Suivi du paiement — {{ paymentTarget.reference }}
          </h2>
          <button type="button" class="alert-close" @click="closePaymentModal">&times;</button>
        </div>

        <p class="modal-desc">
          Enregistrez le règlement sur place en agence pour le dossier de
          <strong>{{ paymentTarget.user?.firstName }} {{ paymentTarget.user?.lastName }}</strong>.
        </p>

        <div v-if="paymentError" class="alert alert-error" role="alert">
          <strong>{{ paymentError }}</strong>
        </div>

        <form class="form-grid" @submit.prevent="submitPayment" novalidate>
          <div class="payment-summary-box">
            <div class="preview-row">
              <span>Montant total à régler</span>
              <strong>{{ formatNumber(paymentTarget.totalPrice) }} MAD</strong>
            </div>
            <div class="preview-row">
              <span>Reste à payer</span>
              <strong style="color: var(--primary)">{{ formatNumber(paymentRemaining) }} MAD</strong>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="pay-status">Statut du paiement *</label>
            <select
              id="pay-status"
              v-model="paymentForm.paymentStatus"
              class="form-select"
              @change="handlePaymentStatusChange"
            >
              <option value="NON_PAYE">Non payé</option>
              <option value="PARTIELLEMENT_PAYE">Partiellement payé (acompte)</option>
              <option value="PAYE">Payé intégralement</option>
            </select>
          </div>

          <div class="form-group">
            <label class="form-label" for="pay-amount">Montant encaissé (MAD) *</label>
            <input
              id="pay-amount"
              v-model.number="paymentForm.amountPaid"
              type="number"
              min="0"
              :max="paymentTarget.totalPrice"
              step="0.01"
              class="form-input"
              :readonly="paymentForm.paymentStatus !== 'PARTIELLEMENT_PAYE'"
              required
            />
            <span class="form-hint">
              Compris entre 0 et {{ formatNumber(paymentTarget.totalPrice) }} MAD.
            </span>
          </div>

          <div class="modal-actions">
            <button
              type="button"
              class="btn btn-outline"
              :disabled="savingPayment"
              @click="closePaymentModal"
            >
              Annuler
            </button>
            <button type="submit" class="btn btn-primary" :disabled="savingPayment">
              {{ savingPayment ? 'Enregistrement...' : 'Enregistrer le paiement' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.agent-header {
  margin-bottom: 1rem;
}

.agent-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  border-bottom: 1px solid var(--border);
  margin-bottom: 1.25rem;
}

.agent-tab-btn {
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  padding: 0.65rem 1rem;
  font-family: inherit;
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--text-muted);
  cursor: pointer;
}

.agent-tab-btn.active {
  color: var(--primary);
  border-bottom-color: var(--primary);
}

.maint-agent-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
  align-items: start;
}

@media (min-width: 900px) {
  .maint-agent-grid {
    grid-template-columns: 0.95fr 1.05fr;
  }
}

.maint-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.maint-item {
  padding: 0.8rem 0.95rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: #f8fafc;
}

.maint-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.9rem;
  margin-bottom: 0.25rem;
}

.agent-filters {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.85rem;
  align-items: end;
}

@media (min-width: 960px) {
  .agent-filters {
    grid-template-columns: 1.6fr 1fr 1fr auto auto;
  }
}

.overdue-check-wrap {
  padding-bottom: 0.55rem;
}

.overdue-checkbox {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.86rem;
  font-weight: 600;
  color: #334155;
  cursor: pointer;
}

.filter-btns {
  display: flex;
  gap: 0.5rem;
}

.empty-box {
  text-align: center;
  padding: 2.5rem 1.5rem;
}

.empty-title {
  margin: 0 0 0.35rem;
  font-size: 1.18rem;
}

.empty-desc {
  margin: 0;
  color: var(--text-muted);
}

.agent-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.agent-res-card {
  padding: 1.3rem 1.5rem;
}

.res-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding-bottom: 0.85rem;
  border-bottom: 1px solid var(--border);
}

.res-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
}

.res-ref {
  font-family: monospace;
  font-size: 0.92rem;
  font-weight: 800;
  background: #f1f5f9;
  padding: 0.2rem 0.55rem;
  border-radius: 6px;
}

.res-price-summary {
  text-align: right;
}

.res-total {
  font-size: 1.18rem;
  font-weight: 800;
  color: var(--primary);
}

.res-paid-sub {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.res-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.9rem;
  padding-top: 0.95rem;
}

@media (min-width: 760px) {
  .res-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.info-label {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--text-muted);
  margin-bottom: 0.15rem;
}

.info-main {
  font-size: 0.92rem;
  color: var(--text);
}

.info-sub {
  font-size: 0.8rem;
  color: var(--text-muted);
  margin-top: 0.12rem;
}

.reason-banner {
  margin-top: 0.85rem;
  padding: 0.55rem 0.8rem;
  border-radius: 6px;
  background: #f8fafc;
  border: 1px solid var(--border);
  font-size: 0.83rem;
}

.reason-danger {
  background: var(--danger-bg);
  border-color: var(--danger-border);
  color: #991b1b;
}

.badge-danger {
  background: var(--danger-bg);
  color: #991b1b;
  border-color: var(--danger-border);
}

.res-actions-bar {
  margin-top: 1rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
}

.checkin-preview {
  padding: 0.85rem 1rem;
  border-radius: 8px;
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #065f46;
  font-size: 0.84rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.checkin-preview-late {
  background: #fffbeb;
  border-color: #fde68a;
  color: #92400e;
}

.payment-summary-box {
  padding: 0.85rem 1rem;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid var(--border);
  font-size: 0.88rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.preview-row {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

.preview-total {
  margin-top: 0.25rem;
  padding-top: 0.45rem;
  border-top: 1px solid rgba(0, 0, 0, 0.1);
  display: flex;
  justify-content: space-between;
  font-size: 0.95rem;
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
  margin-bottom: 0.75rem;
}

.modal-title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
}

.modal-desc {
  margin: 0 0 1rem;
  font-size: 0.88rem;
  color: #334155;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
}
</style>
