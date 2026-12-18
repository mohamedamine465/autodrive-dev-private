<script setup>
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
</script>

<template>
  <section class="card">
    <span class="badge badge-amber">Espace Comptoir — Agent</span>
    <h1 class="page-title" style="margin-top: 0.75rem">
      Espace Agent
    </h1>
    <p class="page-subtitle">
      Bonjour <strong>{{ authStore.user?.firstName }} {{ authStore.user?.lastName }}</strong>. Cet espace protégé accueillera au Sprint 3 les opérations quotidiennes du comptoir.
    </p>

    <div class="feature-grid">
      <div class="feature-box">
        <h3>Validation des réservations</h3>
        <p>Confirmation ou refus motivé des demandes clients en attente.</p>
      </div>
      <div class="feature-box">
        <h3>Départs &amp; Retours</h3>
        <p>Enregistrement du kilométrage (check-out / check-in) et calcul automatique des retards.</p>
      </div>
      <div class="feature-box">
        <h3>Paiements &amp; Signalements</h3>
        <p>Suivi des règlements sur place en MAD et remontée des besoins de maintenance.</p>
      </div>
    </div>
  </section>
</template>
