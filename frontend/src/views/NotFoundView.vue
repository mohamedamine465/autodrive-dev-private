<script setup>
import { RouterLink } from 'vue-router'
</script>

<template>
  <section class="card auth-card" style="text-align: center">
    <span class="badge badge-slate">Erreur 404</span>
    <h1 class="page-title" style="margin-top: 0.75rem">Page introuvable</h1>
    <p class="page-subtitle">
      La page que vous recherchez n’existe pas ou a été déplacée.
    </p>
    <RouterLink to="/" class="btn btn-primary">
      Retour à l’accueil
    </RouterLink>
  </section>
</template>
