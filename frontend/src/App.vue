<script setup>
import { RouterLink, RouterView } from 'vue-router'
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="container topbar-inner">
        <RouterLink to="/" class="brand">
          <span class="brand-mark">AD</span>
          <span>AutoDrive</span>
          <span class="brand-tag">Gestion d’Agence</span>
        </RouterLink>
        <nav style="display: flex; align-items: center; gap: 0.75rem">
          <RouterLink to="/" class="btn btn-outline">Accueil</RouterLink>
          <RouterLink to="/register" class="btn btn-primary">Inscription</RouterLink>
        </nav>
      </div>
    </header>

    <main class="main-content">
      <div class="container">
        <RouterView />
      </div>
    </main>

    <footer class="footer">
      <div class="container footer-inner">
        <span>© 2026 AutoDrive — Agence de location de véhicules</span>
        <span>Devise : MAD • Paiement sur place en agence</span>
      </div>
    </footer>
  </div>
</template>
