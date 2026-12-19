<script setup>
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import api from '@/services/api'

const reservations = ref([])
const loading = ref(true)
const errorMessage = ref('')
const actionSuccess = ref('')

const cancelTarget = ref(null)
const cancellationReason = ref('')
const cancelling = ref(false)
const cancelError = ref('')
const downloadingPdfId = ref(null)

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

function canCancel(reservation) {
  return reservation.status === 'EN_ATTENTE' || reservation.status === 'CONFIRMEE'
}

function formatNumber(val) {
  return new Intl.NumberFormat('fr-MA').format(Number(val || 0))
}

async function handleDownloadPdf(res) {
  downloadingPdfId.value = res.id
  errorMessage.value = ''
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
    errorMessage.value = `Impossible de télécharger le contrat PDF pour ${res.reference}.`
  } finally {
    downloadingPdfId.value = null
  }
}

async function fetchReservations() {
  loading.value = true
  errorMessage.value = ''
  try {
    const { data } = await api.get('/reservations')
    reservations.value = Array.isArray(data) ? data : data.data || []
  } catch (err) {
    errorMessage.value =
      err.response?.data?.error?.message ||
      'Impossible de charger l’historique de vos réservations.'
  } finally {
    loading.value = false
  }
}

function openCancelModal(res) {
  cancelTarget.value = res
  cancellationReason.value = ''
  cancelError.value = ''
}

function closeCancelModal() {
  cancelTarget.value = null
  cancellationReason.value = ''
  cancelError.value = ''
}

async function confirmCancel() {
  if (!cancelTarget.value) return
  cancelling.value = true
  cancelError.value = ''
  actionSuccess.value = ''
  try {
    const target = cancelTarget.value
    const { data } = await api.patch(`/reservations/${target.id}/cancel`, {
      cancellationReason: cancellationReason.value.trim() || null,
    })

    const idx = reservations.value.findIndex((r) => r.id === target.id)
    if (idx !== -1) {
      reservations.value[idx] = data
    }

    actionSuccess.value = `Votre réservation ${target.reference} a bien été annulée.`
    closeCancelModal()
  } catch (err) {
    cancelError.value =
      err.response?.data?.error?.message ||
      'Impossible d’annuler cette réservation.'
  } finally {
    cancelling.value = false
  }
}

onMounted(() => {
  fetchReservations()
})
</script>

<template>
  <div>
    <div class="reservations-header">
      <div>
        <h1 class="page-title">Mes réservations</h1>
        <p class="page-subtitle" style="margin-bottom: 0">
          Retrouvez le suivi de vos demandes de location, vos tarifs figés et vos options.
        </p>
      </div>
      <RouterLink to="/" class="btn btn-primary">
        + Nouvelle réservation
      </RouterLink>
    </div>

    <div v-if="actionSuccess" class="alert alert-success alert-dismissible" role="status">
      <span>{{ actionSuccess }}</span>
      <button type="button" class="alert-close" @click="actionSuccess = ''">&times;</button>
    </div>

    <div v-if="errorMessage" class="alert alert-error" role="alert">
      <strong>{{ errorMessage }}</strong>
    </div>

    <div v-if="loading" class="card empty-box">
      Chargement de vos réservations...
    </div>

    <div v-else-if="reservations.length === 0" class="card empty-box">
      <h2 class="empty-title">Aucune réservation enregistrée</h2>
      <p class="empty-desc">
        Vous n’avez pas encore effectué de demande de location auprès de notre agence.
      </p>
      <RouterLink to="/" class="btn btn-primary">
        Parcourir les véhicules disponibles
      </RouterLink>
    </div>

    <div v-else class="reservations-list">
      <article v-for="res in reservations" :key="res.id" class="card reservation-card">
        <div class="res-top">
          <div class="res-meta">
            <span class="res-ref">{{ res.reference }}</span>
            <span :class="reservationStatusClass(res.status)">
              {{ statusLabels[res.status] || res.status }}
            </span>
            <span :class="paymentStatusClass(res.paymentStatus)">
              Paiement : {{ paymentLabels[res.paymentStatus] || res.paymentStatus }}
            </span>
          </div>

          <div class="res-amount-box">
            <span class="res-total">{{ formatNumber(res.totalPrice) }} MAD</span>
            <span class="res-days">{{ res.daysCount }} jour{{ res.daysCount > 1 ? 's' : '' }}</span>
          </div>
        </div>

        <div class="res-body">
          <div>
            <h2 class="res-vehicle-title">
              <RouterLink v-if="res.vehicle" :to="`/vehicles/${res.vehicle.id}`">
                {{ res.vehicle.brand }} {{ res.vehicle.model }} ({{ res.vehicle.year }})
              </RouterLink>
              <span v-else>Véhicule #{{ res.vehicleId }}</span>
            </h2>
            <p class="res-dates">
              Du <strong>{{ res.startDate }}</strong> au <strong>{{ res.endDate }}</strong>
              • Tarif véhicule : {{ formatNumber(res.dailyPriceSnapshot) }} MAD/jour
            </p>

            <div class="res-options">
              <span class="res-options-label">Options :</span>
              <template v-if="res.options && res.options.length > 0">
                <span
                  v-for="opt in res.options"
                  :key="opt.optionId"
                  class="option-chip"
                >
                  {{ opt.name || `Option #${opt.optionId}` }} ({{ formatNumber(opt.subtotal) }} MAD)
                </span>
              </template>
              <span v-else class="no-options">Aucune option</span>
            </div>

            <div v-if="res.refusalReason" class="reason-note reason-danger">
              <strong>Motif du refus :</strong> {{ res.refusalReason }}
            </div>

            <div v-if="res.status === 'ANNULEE' && res.cancellationReason" class="reason-note">
              <strong>Motif d’annulation :</strong> {{ res.cancellationReason }}
            </div>
          </div>

          <div class="res-actions" style="display: flex; flex-wrap: wrap; gap: 0.5rem">
            <button
              type="button"
              class="btn btn-outline btn-sm"
              :disabled="downloadingPdfId === res.id"
              @click="handleDownloadPdf(res)"
            >
              {{ downloadingPdfId === res.id ? 'Génération PDF...' : 'Télécharger contrat PDF' }}
            </button>
            <button
              v-if="canCancel(res)"
              type="button"
              class="btn btn-danger-outline btn-sm"
              @click="openCancelModal(res)"
            >
              Annuler la réservation
            </button>
          </div>
        </div>
      </article>
    </div>

    <!-- Modale d'annulation (RG-04) -->
    <div
      v-if="cancelTarget"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      @click.self="closeCancelModal"
    >
      <div class="modal-card card">
        <div class="modal-header">
          <h2 class="modal-title">Annuler la réservation {{ cancelTarget.reference }}</h2>
          <button type="button" class="alert-close" @click="closeCancelModal">&times;</button>
        </div>

        <p class="modal-text">
          Vous êtes sur le point d’annuler votre location du
          <strong>{{ cancelTarget.startDate }}</strong> au
          <strong>{{ cancelTarget.endDate }}</strong>.
          <template v-if="cancelTarget.status === 'CONFIRMEE'">
            Conformément à la règle <strong>RG-04</strong>, une réservation confirmée ne peut être annulée en ligne qu’au moins 24 h avant la date de départ.
          </template>
        </p>

        <div v-if="cancelError" class="alert alert-error" role="alert">
          <strong>{{ cancelError }}</strong>
        </div>

        <form class="form-grid" @submit.prevent="confirmCancel">
          <div class="form-group">
            <label class="form-label" for="cancel-reason">
              Motif d’annulation (optionnel)
            </label>
            <textarea
              id="cancel-reason"
              v-model="cancellationReason"
              rows="3"
              class="form-input"
              placeholder="Ex : Changement de programme..."
            ></textarea>
          </div>

          <div class="modal-actions">
            <button
              type="button"
              class="btn btn-outline"
              :disabled="cancelling"
              @click="closeCancelModal"
            >
              Conserver ma réservation
            </button>
            <button
              type="submit"
              class="btn btn-danger-outline"
              :disabled="cancelling"
            >
              {{ cancelling ? 'Annulation...' : 'Confirmer l’annulation' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.reservations-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.empty-box {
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
}

.reservations-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.reservation-card {
  padding: 1.35rem 1.5rem;
}

.res-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding-bottom: 0.9rem;
  border-bottom: 1px solid var(--border);
}

.res-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.res-ref {
  font-family: monospace;
  font-size: 0.92rem;
  font-weight: 800;
  color: var(--text);
  background: #f1f5f9;
  padding: 0.2rem 0.55rem;
  border-radius: 6px;
}

.res-amount-box {
  text-align: right;
}

.res-total {
  font-size: 1.2rem;
  font-weight: 800;
  color: var(--primary);
}

.res-days {
  display: inline-block;
  margin-left: 0.4rem;
  font-size: 0.8rem;
  color: var(--text-muted);
}

.res-body {
  padding-top: 0.95rem;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
}

.res-vehicle-title {
  margin: 0 0 0.25rem;
  font-size: 1.1rem;
  font-weight: 700;
}

.res-dates {
  margin: 0 0 0.65rem;
  font-size: 0.88rem;
  color: #334155;
}

.res-options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.82rem;
}

.res-options-label {
  font-weight: 600;
  color: var(--text-muted);
}

.option-chip {
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
  background: #eff6ff;
  color: #1d4ed8;
  font-weight: 600;
}

.no-options {
  color: var(--text-muted);
}

.reason-note {
  margin-top: 0.65rem;
  padding: 0.55rem 0.75rem;
  border-radius: 6px;
  background: #f8fafc;
  border: 1px solid var(--border);
  font-size: 0.83rem;
  color: #334155;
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
  max-width: 500px;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.85rem;
}

.modal-title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 700;
}

.modal-text {
  margin: 0 0 1rem;
  font-size: 0.9rem;
  color: #334155;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
}
</style>
