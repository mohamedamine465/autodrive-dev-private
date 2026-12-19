<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import api from '@/services/api'

function getCurrentMonthBounds() {
  const now = new Date()
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth()
  const from = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10)
  const to = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10)
  return { from, to }
}

const defaultBounds = getCurrentMonthBounds()

const periodForm = reactive({
  from: defaultBounds.from,
  to: defaultBounds.to,
})

const loading = ref(true)
const errorMessage = ref('')
const stats = ref(null)

const reservationStatusMeta = [
  { key: 'EN_ATTENTE', label: 'En attente', color: '#d97706' },
  { key: 'CONFIRMEE', label: 'Confirmées', color: '#2563eb' },
  { key: 'EN_COURS', label: 'En cours', color: '#4f46e5' },
  { key: 'TERMINEE', label: 'Terminées', color: '#059669' },
  { key: 'REFUSEE', label: 'Refusées', color: '#dc2626' },
  { key: 'ANNULEE', label: 'Annulées', color: '#64748b' },
]

const fleetStatusMeta = [
  { key: 'DISPONIBLE', label: 'Disponibles', color: '#059669' },
  { key: 'LOUE', label: 'En location (Loués)', color: '#2563eb' },
  { key: 'MAINTENANCE', label: 'En maintenance atelier', color: '#d97706' },
  { key: 'ARCHIVE', label: 'Archivés', color: '#94a3b8' },
]

const totalFleetWithArchived = computed(() => {
  if (!stats.value?.fleet?.byStatus) return 0
  const b = stats.value.fleet.byStatus
  return (b.DISPONIBLE || 0) + (b.LOUE || 0) + (b.MAINTENANCE || 0) + (b.ARCHIVE || 0)
})

function formatNumber(val) {
  return new Intl.NumberFormat('fr-MA').format(Number(val || 0))
}

function percentWidth(count, total) {
  if (!total || total <= 0) return '0%'
  return `${Math.round((Number(count || 0) / total) * 100)}%`
}

async function fetchStats() {
  errorMessage.value = ''

  if (!periodForm.from || !periodForm.to) {
    errorMessage.value = 'Veuillez renseigner les dates de début et de fin de la période.'
    return
  }

  if (periodForm.to < periodForm.from) {
    errorMessage.value = 'La date de fin doit être supérieure ou égale à la date de début.'
    return
  }

  loading.value = true
  try {
    const { data } = await api.get('/dashboard/stats', {
      params: {
        from: periodForm.from,
        to: periodForm.to,
      },
    })
    stats.value = data
  } catch (err) {
    errorMessage.value =
      err.response?.data?.error?.message ||
      'Impossible de charger les indicateurs du tableau de bord.'
  } finally {
    loading.value = false
  }
}

function resetCurrentMonth() {
  const bounds = getCurrentMonthBounds()
  periodForm.from = bounds.from
  periodForm.to = bounds.to
  fetchStats()
}

onMounted(() => {
  fetchStats()
})
</script>

<template>
  <div>
    <!-- En-tête + accès rapides -->
    <div class="dash-header">
      <div>
        <span class="badge badge-purple">Pilotage &amp; KPIs (BF-20)</span>
        <h1 class="page-title" style="margin-top: 0.45rem">
          Tableau de bord Administrateur
        </h1>
        <p class="page-subtitle" style="margin-bottom: 0">
          Vue synthétique de l’activité des réservations, de la trésorerie et de l’état du parc automobile.
        </p>
      </div>

      <div class="quick-links">
        <RouterLink to="/admin/vehicles" class="btn btn-primary btn-sm">
          Parc &amp; Options
        </RouterLink>
        <RouterLink to="/admin/maintenances" class="btn btn-outline btn-sm">
          Maintenances
        </RouterLink>
        <RouterLink to="/admin/users" class="btn btn-outline btn-sm">
          Utilisateurs
        </RouterLink>
        <RouterLink to="/agent" class="btn btn-outline btn-sm">
          Espace Comptoir
        </RouterLink>
      </div>
    </div>

    <!-- Sélecteur de période -->
    <section class="card" style="margin-bottom: 1.35rem; padding: 1.15rem 1.35rem">
      <form class="period-bar" @submit.prevent="fetchStats">
        <div class="period-label-box">
          <strong>Période analysée</strong>
          <span v-if="stats" class="period-sub">
            Du {{ stats.period.from }} au {{ stats.period.to }}
          </span>
        </div>

        <div class="period-inputs">
          <div class="form-group">
            <label class="form-label" for="kpi-from">Du</label>
            <input
              id="kpi-from"
              v-model="periodForm.from"
              type="date"
              class="form-input"
              required
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="kpi-to">Au</label>
            <input
              id="kpi-to"
              v-model="periodForm.to"
              type="date"
              :min="periodForm.from"
              class="form-input"
              required
            />
          </div>

          <div class="period-btns">
            <button type="submit" class="btn btn-primary" :disabled="loading">
              {{ loading ? 'Actualisation...' : 'Actualiser' }}
            </button>
            <button
              type="button"
              class="btn btn-outline"
              :disabled="loading"
              @click="resetCurrentMonth"
            >
              Mois en cours
            </button>
          </div>
        </div>
      </form>
    </section>

    <div v-if="errorMessage" class="alert alert-error" role="alert">
      <strong>{{ errorMessage }}</strong>
    </div>

    <div v-if="loading && !stats" class="card" style="text-align: center; padding: 2.5rem">
      Calcul des indicateurs de performance...
    </div>

    <template v-else-if="stats">
      <!-- Grille principale de cartes KPIs -->
      <div class="kpi-grid">
        <article class="card kpi-card">
          <span class="kpi-label">Chiffre d’affaires estimé</span>
          <div class="kpi-value">{{ formatNumber(stats.revenue.estimatedTotal) }} MAD</div>
          <div class="kpi-foot">
            Encaissé : <strong style="color: #059669">{{ formatNumber(stats.revenue.collectedTotal) }} MAD</strong>
          </div>
        </article>

        <article class="card kpi-card">
          <span class="kpi-label">Reste à encaisser</span>
          <div class="kpi-value" style="color: #2563eb">
            {{ formatNumber(stats.revenue.pendingTotal) }} MAD
          </div>
          <div class="kpi-foot">
            Dont pénalités retard : <strong>{{ formatNumber(stats.revenue.penaltiesTotal) }} MAD</strong>
          </div>
        </article>

        <article class="card kpi-card">
          <span class="kpi-label">Réservations sur la période</span>
          <div class="kpi-value">{{ stats.reservations.total }}</div>
          <div class="kpi-foot">
            Retards actifs :
            <strong :style="{ color: stats.reservations.activeLateReturnsCount > 0 ? '#dc2626' : 'inherit' }">
              {{ stats.reservations.activeLateReturnsCount }}
            </strong>
            • Retards clos : <strong>{{ stats.reservations.completedLateReturnsCount }}</strong>
          </div>
        </article>

        <article class="card kpi-card">
          <span class="kpi-label">Taux d’occupation du parc</span>
          <div class="kpi-value">{{ stats.fleet.occupancyRatePercent }} %</div>
          <div class="occupancy-track">
            <div
              class="occupancy-fill"
              :style="{ width: `${Math.min(100, stats.fleet.occupancyRatePercent)}%` }"
            ></div>
          </div>
          <div class="kpi-foot">
            <strong>{{ stats.fleet.totalActiveVehicles }}</strong> véhicules actifs dans la flotte
          </div>
        </article>
      </div>

      <!-- Répartitions visuelles + Maintenances -->
      <div class="breakdown-grid">
        <!-- Répartition des réservations par statut -->
        <section class="card">
          <h2 class="panel-title">Répartition des réservations par statut</h2>
          <div class="bars-list">
            <div v-for="item in reservationStatusMeta" :key="item.key" class="bar-row">
              <div class="bar-header">
                <span>{{ item.label }}</span>
                <strong>{{ stats.reservations.byStatus[item.key] || 0 }}</strong>
              </div>
              <div class="bar-track">
                <div
                  class="bar-fill"
                  :style="{
                    width: percentWidth(stats.reservations.byStatus[item.key], stats.reservations.total),
                    backgroundColor: item.color,
                  }"
                ></div>
              </div>
            </div>
          </div>
        </section>

        <!-- État du parc + Synthèse maintenances -->
        <div class="right-column">
          <section class="card">
            <h2 class="panel-title">État opérationnel du parc automobile</h2>
            <div class="bars-list">
              <div v-for="item in fleetStatusMeta" :key="item.key" class="bar-row">
                <div class="bar-header">
                  <span>{{ item.label }}</span>
                  <strong>{{ stats.fleet.byStatus[item.key] || 0 }}</strong>
                </div>
                <div class="bar-track">
                  <div
                    class="bar-fill"
                    :style="{
                      width: percentWidth(stats.fleet.byStatus[item.key], totalFleetWithArchived),
                      backgroundColor: item.color,
                    }"
                  ></div>
                </div>
              </div>
            </div>
          </section>

          <section class="card">
            <div class="maint-panel-head">
              <h2 class="panel-title" style="margin-bottom: 0">Suivi Atelier &amp; Maintenances</h2>
              <RouterLink to="/admin/maintenances" class="btn btn-outline btn-sm">
                Ouvrir →
              </RouterLink>
            </div>

            <div class="maint-stats-grid">
              <div class="maint-stat-box">
                <span class="maint-stat-num" style="color: #d97706">
                  {{ stats.maintenances.reportedCount }}
                </span>
                <span class="maint-stat-lbl">Signalées</span>
              </div>
              <div class="maint-stat-box">
                <span class="maint-stat-num" style="color: #2563eb">
                  {{ stats.maintenances.upcomingCount }}
                </span>
                <span class="maint-stat-lbl">Planifiées</span>
              </div>
              <div class="maint-stat-box">
                <span class="maint-stat-num" style="color: #6d28d9">
                  {{ stats.maintenances.inProgressCount }}
                </span>
                <span class="maint-stat-lbl">En cours</span>
              </div>
            </div>

            <div class="maint-cost-row">
              <span>Coût total des maintenances sur la période</span>
              <strong>{{ formatNumber(stats.maintenances.totalCost) }} MAD</strong>
            </div>
          </section>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.dash-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.35rem;
}

.quick-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.period-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
}

.period-label-box {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.period-sub {
  font-size: 0.82rem;
  color: var(--text-muted);
}

.period-inputs {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.75rem;
}

.period-btns {
  display: flex;
  gap: 0.5rem;
}

.kpi-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
  margin-bottom: 1.25rem;
}

@media (min-width: 640px) {
  .kpi-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1020px) {
  .kpi-grid {
    grid-template-columns: repeat(4, 1fr);
  }
}

.kpi-card {
  padding: 1.25rem 1.35rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.kpi-label {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--text-muted);
}

.kpi-value {
  font-size: 1.55rem;
  font-weight: 800;
  color: var(--text);
  letter-spacing: -0.02em;
}

.kpi-foot {
  margin-top: auto;
  font-size: 0.82rem;
  color: var(--text-muted);
}

.occupancy-track {
  height: 7px;
  border-radius: 999px;
  background: #e2e8f0;
  overflow: hidden;
}

.occupancy-fill {
  height: 100%;
  background: var(--primary);
  border-radius: 999px;
}

.breakdown-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
  align-items: start;
}

@media (min-width: 900px) {
  .breakdown-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.right-column {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.panel-title {
  margin: 0 0 1.1rem;
  font-size: 1.06rem;
  font-weight: 700;
}

.bars-list {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.bar-row {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.bar-header {
  display: flex;
  justify-content: space-between;
  font-size: 0.86rem;
}

.bar-track {
  height: 8px;
  border-radius: 999px;
  background: #f1f5f9;
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.25s ease;
}

.maint-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.maint-stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.75rem;
}

.maint-stat-box {
  padding: 0.8rem;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid var(--border);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.maint-stat-num {
  font-size: 1.35rem;
  font-weight: 800;
}

.maint-stat-lbl {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--text-muted);
}

.maint-cost-row {
  margin-top: 0.95rem;
  padding-top: 0.85rem;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.88rem;
}
</style>
