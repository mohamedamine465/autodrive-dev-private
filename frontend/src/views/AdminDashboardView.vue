<script setup>
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
</script>

<template>
  <section class="card">
    <span class="badge badge-purple">Administration — Gérance</span>
    <h1 class="page-title" style="margin-top: 0.75rem">
      Tableau de bord Administrateur
    </h1>
    <p class="page-subtitle">
      Bienvenue <strong>{{ authStore.user?.firstName }} {{ authStore.user?.lastName }}</strong>. Les indicateurs de performance (KPIs), la gestion du parc et des maintenances seront enrichis aux Sprints 2 et 3.
    </p>

    <div class="feature-grid">
      <div class="feature-box">
        <h3>Comptes utilisateurs</h3>
        <p>Administration des accès Clients, Agents et Administrateurs de l’agence.</p>
      </div>
      <div class="feature-box">
        <h3>Parc automobile</h3>
        <p>Gestion des véhicules, tarifs journaliers et archivage sécurisé (Sprint 2).</p>
      </div>
      <div class="feature-box">
        <h3>KPIs &amp; Maintenances</h3>
        <p>Suivi du taux d’occupation, des revenus encaissés et des interventions atelier (Sprint 3).</p>
      </div>
    </div>
  </section>
</template>
