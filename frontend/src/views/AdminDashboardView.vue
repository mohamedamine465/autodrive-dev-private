<script setup>
import { RouterLink } from 'vue-router'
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
      Bienvenue <strong>{{ authStore.user?.firstName }} {{ authStore.user?.lastName }}</strong>. Gérez le parc automobile, les options de location et les accès de votre équipe.
    </p>

    <div style="display: flex; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 0.5rem">
      <RouterLink to="/admin/vehicles" class="btn btn-primary">
        Gérer le parc automobile
      </RouterLink>
      <RouterLink to="/admin/users" class="btn btn-outline">
        Gérer les comptes utilisateurs
      </RouterLink>
      <RouterLink to="/agent" class="btn btn-outline">
        Accéder à l’espace Agent
      </RouterLink>
    </div>

    <div class="feature-grid">
      <div class="feature-box">
        <h3>Parc automobile</h3>
        <p style="margin-bottom: 0.75rem">
          Ajout et modification des véhicules, suivi des tarifs journaliers et archivage sécurisé.
        </p>
        <RouterLink to="/admin/vehicles" class="btn btn-outline btn-sm">
          Ouvrir le parc automobile →
        </RouterLink>
      </div>
      <div class="feature-box">
        <h3>Comptes utilisateurs</h3>
        <p style="margin-bottom: 0.75rem">
          Création des comptes Agents/Admins, modification des rôles et activation/désactivation.
        </p>
        <RouterLink to="/admin/users" class="btn btn-outline btn-sm">
          Ouvrir la gestion des comptes →
        </RouterLink>
      </div>
      <div class="feature-box">
        <h3>KPIs &amp; Maintenances</h3>
        <p>Suivi du taux d’occupation, des revenus encaissés et des interventions atelier (Sprint 3).</p>
      </div>
    </div>
  </section>
</template>
