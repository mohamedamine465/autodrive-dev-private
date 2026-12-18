<script setup>
import { reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const form = reactive({
  email: '',
  password: '',
})

const loading = ref(false)
const errorMessage = ref('')

function getDefaultRouteForRole(role) {
  if (role === 'ADMIN') return '/admin'
  if (role === 'AGENT') return '/agent'
  return '/'
}

async function handleSubmit() {
  errorMessage.value = ''

  if (!form.email.trim() || !form.password) {
    errorMessage.value = 'Veuillez renseigner votre adresse email et votre mot de passe.'
    return
  }

  loading.value = true
  try {
    const data = await authStore.login({
      email: form.email.trim(),
      password: form.password,
    })

    const redirectQuery = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    if (redirectQuery && redirectQuery.startsWith('/') && !redirectQuery.startsWith('//')) {
      await router.push(redirectQuery)
    } else {
      await router.push(getDefaultRouteForRole(data.user?.role))
    }
  } catch (err) {
    const apiError = err.response?.data?.error
    if (apiError?.message) {
      errorMessage.value = apiError.message
    } else {
      errorMessage.value = 'Impossible de joindre le serveur. Veuillez réessayer.'
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="card auth-card">
    <h1 class="page-title">Connexion</h1>
    <p class="page-subtitle">
      Accédez à votre espace AutoDrive (Client, Agent ou Administrateur).
    </p>

    <div v-if="errorMessage" class="alert alert-error" role="alert">
      <strong>{{ errorMessage }}</strong>
    </div>

    <form class="form-grid" @submit.prevent="handleSubmit" novalidate>
      <div class="form-group">
        <label class="form-label" for="login-email">Adresse email</label>
        <input
          id="login-email"
          v-model="form.email"
          type="email"
          class="form-input"
          placeholder="votre.email@autodrive.ma"
          autocomplete="email"
          required
        />
      </div>

      <div class="form-group">
        <label class="form-label" for="login-password">Mot de passe</label>
        <input
          id="login-password"
          v-model="form.password"
          type="password"
          class="form-input"
          placeholder="Votre mot de passe"
          autocomplete="current-password"
          required
        />
      </div>

      <button type="submit" class="btn btn-primary btn-block" :disabled="loading">
        {{ loading ? 'Connexion en cours...' : 'Se connecter' }}
      </button>
    </form>

    <div class="auth-footer">
      Pas encore de compte client ?
      <RouterLink to="/register">Créer un compte</RouterLink>
    </div>
  </section>
</template>
