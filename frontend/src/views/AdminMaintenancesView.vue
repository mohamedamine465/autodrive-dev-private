<script setup>
import { onMounted, reactive, ref } from 'vue'
import api from '@/services/api'

const maintenances = ref([])
const vehicles = ref([])
const loading = ref(false)
const listError = ref('')
const actionSuccess = ref('')
const actionError = ref('')

const filters = reactive({
  vehicleId: '',
  status: '',
  upcomingOnly: false,
})

const showModal = ref(false)
const editingId = ref(null)
const saving = ref(false)
const modalError = ref('')
const modalErrorDetails = ref([])

const form = reactive({
  vehicleId: '',
  type: 'REVISION',
  status: 'PLANIFIEE',
  startDate: '',
  endDate: '',
  cost: '',
  description: '',
})

const typeLabels = {
  VIDANGE: 'Vidange',
  REVISION: 'Révision périodique',
  REPARATION: 'Réparation mécanique',
  CONTROLE_TECHNIQUE: 'Contrôle technique',
  PNEUS: 'Pneumatiques',
  CARROSSERIE: 'Carrosserie',
  AUTRE: 'Autre intervention',
}

const statusLabels = {
  SIGNALEE: 'Signalée',
  PLANIFIEE: 'Planifiée',
  EN_COURS: 'En cours (atelier)',
  TERMINEE: 'Terminée',
  ANNULEE: 'Annulée',
}

function statusBadgeClass(status) {
  if (status === 'SIGNALEE') return 'badge badge-amber'
  if (status === 'PLANIFIEE') return 'badge badge-blue'
  if (status === 'EN_COURS') return 'badge badge-purple'
  if (status === 'TERMINEE') return 'badge badge-emerald'
  return 'badge badge-slate'
}

function formatNumber(val) {
  return new Intl.NumberFormat('fr-MA').format(Number(val || 0))
}

async function fetchVehicles() {
  try {
    const { data } = await api.get('/vehicles', { params: { limit: 100 } })
    vehicles.value = (data.data || []).filter((v) => v.status !== 'ARCHIVE')
  } catch {
    vehicles.value = []
  }
}

async function fetchMaintenances() {
  loading.value = true
  listError.value = ''
  try {
    const params = {}
    if (filters.vehicleId) params.vehicleId = filters.vehicleId
    if (filters.status) params.status = filters.status
    if (filters.upcomingOnly) params.upcomingOnly = 'true'

    const { data } = await api.get('/maintenances', { params })
    maintenances.value = Array.isArray(data) ? data : data.data || []
  } catch (err) {
    listError.value =
      err.response?.data?.error?.message ||
      'Impossible de charger les interventions de maintenance.'
  } finally {
    loading.value = false
  }
}

function resetFilters() {
  filters.vehicleId = ''
  filters.status = ''
  filters.upcomingOnly = false
  fetchMaintenances()
}

function openCreateModal() {
  editingId.value = null
  modalError.value = ''
  modalErrorDetails.value = []
  form.vehicleId = vehicles.value[0]?.id || ''
  form.type = 'REVISION'
  form.status = 'PLANIFIEE'
  form.startDate = ''
  form.endDate = ''
  form.cost = ''
  form.description = ''
  showModal.value = true
}

function openEditModal(m) {
  editingId.value = m.id
  modalError.value = ''
  modalErrorDetails.value = []
  form.vehicleId = m.vehicleId
  form.type = m.type
  form.status = m.status
  form.startDate = m.startDate || ''
  form.endDate = m.endDate || ''
  form.cost = m.cost !== null && m.cost !== undefined ? m.cost : ''
  form.description = m.description || ''
  showModal.value = true
}

function closeModal() {
  showModal.value = false
}

async function handleSubmit() {
  modalError.value = ''
  modalErrorDetails.value = []

  const clientErrors = []
  if (!editingId.value && !form.vehicleId) {
    clientErrors.push('Veuillez sélectionner un véhicule.')
  }
  if (!form.description.trim()) {
    clientErrors.push('La description de l’intervention est obligatoire.')
  }
  if (form.status === 'PLANIFIEE' || form.status === 'EN_COURS') {
    if (!form.startDate || !form.endDate) {
      clientErrors.push('Les dates de début et de fin sont obligatoires pour ce statut.')
    } else if (form.endDate < form.startDate) {
      clientErrors.push('La date de fin doit être supérieure ou égale à la date de début.')
    }
  }

  if (clientErrors.length > 0) {
    modalError.value = 'Veuillez corriger les champs suivants :'
    modalErrorDetails.value = clientErrors
    return
  }

  saving.value = true
  try {
    const payload = {
      type: form.type,
      status: form.status,
      description: form.description.trim(),
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      cost: form.cost !== '' && form.cost !== null ? Number(form.cost) : null,
    }

    if (editingId.value) {
      await api.patch(`/maintenances/${editingId.value}`, payload)
      actionSuccess.value = 'L’intervention de maintenance a été mise à jour.'
    } else {
      await api.post('/maintenances', {
        ...payload,
        vehicleId: Number(form.vehicleId),
      })
      actionSuccess.value = 'L’intervention de maintenance a été enregistrée.'
    }

    showModal.value = false
    await fetchMaintenances()
  } catch (err) {
    const apiError = err.response?.data?.error
    if (apiError) {
      modalError.value = apiError.message || 'Erreur lors de l’enregistrement.'
      modalErrorDetails.value = Array.isArray(apiError.details)
        ? apiError.details.map((d) => (typeof d === 'string' ? d : d.message)).filter(Boolean)
        : []
    } else {
      modalError.value = 'Impossible de joindre le serveur.'
    }
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  await Promise.all([fetchVehicles(), fetchMaintenances()])
})
</script>

<template>
  <div>
    <div class="maint-header">
      <div>
        <h1 class="page-title">Gestion des maintenances atelier</h1>
        <p class="page-subtitle" style="margin-bottom: 0">
          Traitez les signalements remontés par les agents, planifiez les immobilisations et suivez les coûts en MAD.
        </p>
      </div>
      <button type="button" class="btn btn-primary" @click="openCreateModal">
        + Planifier une maintenance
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

    <!-- Filtres -->
    <section class="card" style="margin-bottom: 1.25rem; padding: 1.25rem">
      <form class="maint-filters" @submit.prevent="fetchMaintenances">
        <div class="form-group">
          <label class="form-label" for="m-vehicle">Véhicule</label>
          <select
            id="m-vehicle"
            v-model="filters.vehicleId"
            class="form-select"
            @change="fetchMaintenances"
          >
            <option value="">Tous les véhicules</option>
            <option v-for="v in vehicles" :key="v.id" :value="v.id">
              {{ v.brand }} {{ v.model }} ({{ v.plateNumber }})
            </option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label" for="m-status">Statut</label>
          <select
            id="m-status"
            v-model="filters.status"
            class="form-select"
            @change="fetchMaintenances"
          >
            <option value="">Tous les statuts</option>
            <option value="SIGNALEE">Signalée</option>
            <option value="PLANIFIEE">Planifiée</option>
            <option value="EN_COURS">En cours</option>
            <option value="TERMINEE">Terminée</option>
            <option value="ANNULEE">Annulée</option>
          </select>
        </div>

        <div class="upcoming-wrap">
          <label class="checkbox-label">
            <input
              v-model="filters.upcomingOnly"
              type="checkbox"
              @change="fetchMaintenances"
            />
            <span>En cours / À venir uniquement</span>
          </label>
        </div>

        <div style="display: flex; gap: 0.5rem">
          <button type="submit" class="btn btn-primary">Filtrer</button>
          <button type="button" class="btn btn-outline" @click="resetFilters">
            Réinitialiser
          </button>
        </div>
      </form>
    </section>

    <!-- Tableau -->
    <section class="card" style="padding: 0; overflow: hidden">
      <div v-if="listError" class="alert alert-error" style="margin: 1.25rem">
        <strong>{{ listError }}</strong>
      </div>

      <div class="table-wrapper">
        <table class="maint-table">
          <thead>
            <tr>
              <th>Véhicule</th>
              <th>Type &amp; Description</th>
              <th>Période prévue</th>
              <th>Coût</th>
              <th>Signalé par</th>
              <th>Statut</th>
              <th style="text-align: right">Action</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="7" class="empty-cell">Chargement des interventions...</td>
            </tr>
            <tr v-else-if="maintenances.length === 0">
              <td colspan="7" class="empty-cell">
                Aucune intervention de maintenance trouvée.
              </td>
            </tr>
            <tr v-for="m in maintenances" :key="m.id">
              <td>
                <strong>{{ m.vehicle?.brand }} {{ m.vehicle?.model }}</strong>
                <div class="sub-cell">{{ m.vehicle?.plateNumber }}</div>
              </td>
              <td>
                <strong>{{ typeLabels[m.type] || m.type }}</strong>
                <div class="sub-cell desc-cell">{{ m.description }}</div>
              </td>
              <td>
                <template v-if="m.startDate && m.endDate">
                  Du <strong>{{ m.startDate }}</strong><br />
                  au <strong>{{ m.endDate }}</strong>
                </template>
                <span v-else class="sub-cell">À planifier</span>
              </td>
              <td>
                <strong v-if="m.cost !== null && m.cost !== undefined">
                  {{ formatNumber(m.cost) }} MAD
                </strong>
                <span v-else class="sub-cell">—</span>
              </td>
              <td>
                {{ m.reportedBy?.firstName }} {{ m.reportedBy?.lastName }}
                <div class="sub-cell">{{ m.reportedBy?.role }}</div>
              </td>
              <td>
                <span :class="statusBadgeClass(m.status)">
                  {{ statusLabels[m.status] || m.status }}
                </span>
              </td>
              <td style="text-align: right">
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  @click="openEditModal(m)"
                >
                  Gérer / Planifier
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Modale Création / Modification Maintenance -->
    <div
      v-if="showModal"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      @click.self="closeModal"
    >
      <div class="modal-card card">
        <div class="modal-header">
          <h2 class="modal-title">
            {{
              editingId
                ? 'Gérer l’intervention de maintenance'
                : 'Planifier une nouvelle maintenance'
            }}
          </h2>
          <button type="button" class="alert-close" @click="closeModal">&times;</button>
        </div>

        <div v-if="modalError" class="alert alert-error" role="alert">
          <div><strong>{{ modalError }}</strong></div>
          <ul v-if="modalErrorDetails.length" class="alert-list">
            <li v-for="(d, idx) in modalErrorDetails" :key="idx">{{ d }}</li>
          </ul>
        </div>

        <form class="form-grid" @submit.prevent="handleSubmit" novalidate>
          <div v-if="!editingId" class="form-group">
            <label class="form-label" for="mf-vehicle">Véhicule concerné *</label>
            <select id="mf-vehicle" v-model="form.vehicleId" class="form-select" required>
              <option value="" disabled>Choisir un véhicule...</option>
              <option v-for="v in vehicles" :key="v.id" :value="v.id">
                {{ v.brand }} {{ v.model }} — {{ v.plateNumber }} ({{ v.status }})
              </option>
            </select>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="mf-type">Type d’intervention *</label>
              <select id="mf-type" v-model="form.type" class="form-select">
                <option value="VIDANGE">Vidange</option>
                <option value="REVISION">Révision</option>
                <option value="REPARATION">Réparation</option>
                <option value="CONTROLE_TECHNIQUE">Contrôle technique</option>
                <option value="PNEUS">Pneumatiques</option>
                <option value="CARROSSERIE">Carrosserie</option>
                <option value="AUTRE">Autre</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label" for="mf-status">Statut *</label>
              <select id="mf-status" v-model="form.status" class="form-select">
                <option value="SIGNALEE">Signalée</option>
                <option value="PLANIFIEE">Planifiée (bloque réservations)</option>
                <option value="EN_COURS">En cours (véhicule en atelier)</option>
                <option v-if="editingId" value="TERMINEE">Terminée (libère véhicule)</option>
                <option v-if="editingId" value="ANNULEE">Annulée</option>
              </select>
            </div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="mf-start">
                Date de début {{ form.status === 'PLANIFIEE' || form.status === 'EN_COURS' ? '*' : '' }}
              </label>
              <input
                id="mf-start"
                v-model="form.startDate"
                type="date"
                class="form-input"
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="mf-end">
                Date de fin {{ form.status === 'PLANIFIEE' || form.status === 'EN_COURS' ? '*' : '' }}
              </label>
              <input
                id="mf-end"
                v-model="form.endDate"
                type="date"
                :min="form.startDate || undefined"
                class="form-input"
              />
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="mf-cost">Coût de l’intervention (MAD)</label>
            <input
              id="mf-cost"
              v-model="form.cost"
              type="number"
              min="0"
              step="0.01"
              class="form-input"
              placeholder="Ex : 1650"
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="mf-desc">Description détaillée *</label>
            <textarea
              id="mf-desc"
              v-model="form.description"
              rows="3"
              class="form-input"
              placeholder="Nature des travaux, pièces à remplacer, observations..."
              required
            ></textarea>
          </div>

          <div class="modal-actions">
            <button
              type="button"
              class="btn btn-outline"
              :disabled="saving"
              @click="closeModal"
            >
              Annuler
            </button>
            <button type="submit" class="btn btn-primary" :disabled="saving">
              {{ saving ? 'Enregistrement...' : 'Enregistrer' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.maint-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.5rem;
}

.maint-filters {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.85rem;
  align-items: end;
}

@media (min-width: 900px) {
  .maint-filters {
    grid-template-columns: 1.4fr 1fr auto auto;
  }
}

.upcoming-wrap {
  padding-bottom: 0.55rem;
}

.checkbox-label {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.86rem;
  font-weight: 600;
  color: #334155;
  cursor: pointer;
}

.table-wrapper {
  width: 100%;
  overflow-x: auto;
}

.maint-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}

.maint-table th,
.maint-table td {
  padding: 0.85rem 1rem;
  text-align: left;
  border-bottom: 1px solid var(--border);
  vertical-align: middle;
}

.maint-table th {
  background: #f8fafc;
  font-size: 0.76rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #475569;
}

.maint-table tbody tr:hover {
  background: #f8fafc;
}

.sub-cell {
  font-size: 0.78rem;
  color: var(--text-muted);
  margin-top: 0.1rem;
}

.desc-cell {
  max-width: 280px;
}

.empty-cell {
  text-align: center !important;
  padding: 2rem 1rem !important;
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
  max-width: 560px;
  max-height: 92vh;
  overflow-y: auto;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.modal-title {
  margin: 0;
  font-size: 1.16rem;
  font-weight: 700;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
  margin-top: 0.35rem;
}
</style>
