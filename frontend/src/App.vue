<script setup>
import { onMounted } from 'vue'
import { RouterView } from 'vue-router'
import Navbar from '@/components/Navbar.vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

onMounted(() => {
  if (authStore.token) {
    authStore.fetchMe().catch(() => {})
  }
})
</script>

<template>
  <div class="app-shell">
    <Navbar />

    <main class="main-content">
      <div class="container">
        <div
          v-if="authStore.flashSuccess"
          class="alert alert-success alert-dismissible"
          role="status"
        >
          <span><strong>{{ authStore.flashSuccess }}</strong></span>
          <button
            type="button"
            class="alert-close"
            aria-label="Fermer la confirmation"
            @click="authStore.clearFlashSuccess()"
          >
            &times;
          </button>
        </div>

        <div
          v-if="authStore.flashError"
          class="alert alert-error alert-dismissible"
          role="alert"
        >
          <span><strong>{{ authStore.flashError }}</strong></span>
          <button
            type="button"
            class="alert-close"
            aria-label="Fermer l’alerte"
            @click="authStore.clearFlashError()"
          >
            &times;
          </button>
        </div>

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
