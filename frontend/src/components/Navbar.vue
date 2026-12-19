<script setup>
import { computed } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()

const roleLabel = computed(() => {
  const labels = {
    CLIENT: 'Client',
    AGENT: 'Agent',
    ADMIN: 'Admin',
  }
  return labels[authStore.userRole] || ''
})

const roleBadgeClass = computed(() => {
  const classes = {
    CLIENT: 'badge badge-emerald',
    AGENT: 'badge badge-amber',
    ADMIN: 'badge badge-purple',
  }
  return classes[authStore.userRole] || 'badge badge-slate'
})

async function handleLogout() {
  authStore.clearFlashError()
  authStore.clearFlashSuccess()
  authStore.logout()
  await router.push('/login')
}
</script>

<template>
  <header class="topbar">
    <div class="container topbar-inner">
      <RouterLink to="/" class="brand">
        <span class="brand-mark">AD</span>
        <span>AutoDrive</span>
        <span class="brand-tag">Gestion d’Agence</span>
      </RouterLink>

      <nav class="nav-links" aria-label="Navigation principale">
        <RouterLink to="/" class="nav-link">Accueil</RouterLink>

        <template v-if="!authStore.isAuthenticated">
          <RouterLink to="/login" class="nav-link">Connexion</RouterLink>
          <RouterLink to="/register" class="btn btn-primary btn-sm">Inscription</RouterLink>
        </template>

        <template v-else-if="authStore.userRole === 'CLIENT'">
          <RouterLink to="/reservations" class="nav-link">Mes réservations</RouterLink>
          <RouterLink to="/profile" class="nav-link">Mon profil</RouterLink>
        </template>

        <template v-else-if="authStore.userRole === 'AGENT'">
          <RouterLink to="/agent" class="nav-link">Espace Agent</RouterLink>
          <RouterLink to="/profile" class="nav-link">Mon profil</RouterLink>
        </template>

        <template v-else-if="authStore.userRole === 'ADMIN'">
          <RouterLink to="/admin" class="nav-link">Espace Admin</RouterLink>
          <RouterLink to="/admin/vehicles" class="nav-link">Parc auto</RouterLink>
          <RouterLink to="/admin/maintenances" class="nav-link">Maintenances</RouterLink>
          <RouterLink to="/admin/users" class="nav-link">Utilisateurs</RouterLink>
          <RouterLink to="/agent" class="nav-link">Espace Agent</RouterLink>
          <RouterLink to="/profile" class="nav-link">Mon profil</RouterLink>
        </template>
      </nav>

      <div v-if="authStore.isAuthenticated" class="nav-user">
        <span class="nav-user-name">
          {{ authStore.user?.firstName }} {{ authStore.user?.lastName }}
        </span>
        <span :class="roleBadgeClass">{{ roleLabel }}</span>
        <button type="button" class="btn btn-outline btn-sm" @click="handleLogout">
          Déconnexion
        </button>
      </div>
    </div>
  </header>
</template>
