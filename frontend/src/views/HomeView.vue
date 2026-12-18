<script setup>
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
</script>

<template>
  <section class="card">
    <span class="badge badge-blue">Sprint 1 — Socle applicatif</span>
    <h1 class="page-title" style="margin-top: 0.75rem">
      Bienvenue sur AutoDrive
    </h1>
    <p class="page-subtitle">
      Plateforme de gestion d’agence de location de véhicules. Le catalogue public filtrable sera disponible au Sprint 2.
    </p>

    <div v-if="authStore.user" class="alert alert-success" style="margin-bottom: 0">
      Connecté en tant que <strong>{{ authStore.user.firstName }} {{ authStore.user.lastName }}</strong>
      ({{ authStore.user.email }}).
    </div>
    <div v-else style="display: flex; gap: 0.75rem; flex-wrap: wrap">
      <RouterLink to="/register" class="btn btn-primary">
        Créer un compte client
      </RouterLink>
    </div>
  </section>
</template>
