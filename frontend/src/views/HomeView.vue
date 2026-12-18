<script setup>
import { RouterLink } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
</script>

<template>
  <section class="card">
    <span class="badge badge-blue">Sprint 1 — Catalogue en cours de déploiement</span>
    <h1 class="page-title" style="margin-top: 0.75rem">
      Bienvenue sur AutoDrive
    </h1>
    <p class="page-subtitle">
      Application de gestion de notre agence de location automobile. Le catalogue public des véhicules disponibles et le simulateur tarifaire arrivent au Sprint 2.
    </p>

    <div v-if="authStore.isAuthenticated" style="display: flex; flex-wrap: wrap; gap: 0.75rem">
      <RouterLink v-if="authStore.userRole === 'ADMIN'" to="/admin" class="btn btn-primary">
        Ouvrir l’espace Admin
      </RouterLink>
      <RouterLink
        v-if="authStore.userRole === 'AGENT' || authStore.userRole === 'ADMIN'"
        to="/agent"
        class="btn btn-outline"
      >
        Ouvrir l’espace Agent
      </RouterLink>
      <RouterLink to="/profile" class="btn btn-outline">
        Mon profil
      </RouterLink>
    </div>

    <div v-else style="display: flex; flex-wrap: wrap; gap: 0.75rem">
      <RouterLink to="/login" class="btn btn-primary">
        Se connecter
      </RouterLink>
      <RouterLink to="/register" class="btn btn-outline">
        Créer un compte client
      </RouterLink>
    </div>

    <div class="feature-grid">
      <div class="feature-box">
        <h3>Réservation anti-surbooking</h3>
        <p>Vérification temps réel des disponibilités et options sur mesure (Sprint 2).</p>
      </div>
      <div class="feature-box">
        <h3>Comptoir Agent</h3>
        <p>Validation des demandes, départs (check-out), retours (check-in) et règlement en agence.</p>
      </div>
      <div class="feature-box">
        <h3>Pilotage Administrateur</h3>
        <p>Gestion des utilisateurs, du parc automobile, des maintenances et des indicateurs clés.</p>
      </div>
    </div>
  </section>
</template>
