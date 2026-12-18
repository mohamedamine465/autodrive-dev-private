<script setup>
import { reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const authStore = useAuthStore()

const form = reactive({
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  driverLicenseNumber: '',
  password: '',
})

const loading = ref(false)
const errorMessage = ref('')
const errorDetails = ref([])

function validateForm() {
  const errors = []
  if (!form.firstName.trim()) {
    errors.push('Le prénom est obligatoire.')
  }
  if (!form.lastName.trim()) {
    errors.push('Le nom est obligatoire.')
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!form.email.trim() || !emailRegex.test(form.email.trim())) {
    errors.push('Veuillez saisir une adresse email valide.')
  }
  if (!form.password || form.password.length < 8) {
    errors.push('Le mot de passe doit comporter au moins 8 caractères.')
  }
  return errors
}

async function handleSubmit() {
  errorMessage.value = ''
  errorDetails.value = []

  const clientErrors = validateForm()
  if (clientErrors.length > 0) {
    errorMessage.value = 'Veuillez corriger les champs suivants :'
    errorDetails.value = clientErrors
    return
  }

  loading.value = true
  try {
    await authStore.register({
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim() || null,
      driverLicenseNumber: form.driverLicenseNumber.trim() || null,
      password: form.password,
    })
    await router.push('/')
  } catch (err) {
    const apiError = err.response?.data?.error
    if (apiError) {
      errorMessage.value = apiError.message || 'Une erreur est survenue lors de l’inscription.'
      errorDetails.value = Array.isArray(apiError.details)
        ? apiError.details.map((d) => (typeof d === 'string' ? d : d.message)).filter(Boolean)
        : []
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
    <h1 class="page-title">Inscription Client</h1>
    <p class="page-subtitle">
      Créez votre compte AutoDrive pour réserver un véhicule en agence.
    </p>

    <div v-if="errorMessage" class="alert alert-error" role="alert">
      <div><strong>{{ errorMessage }}</strong></div>
      <ul v-if="errorDetails.length" class="alert-list">
        <li v-for="(detail, index) in errorDetails" :key="index">{{ detail }}</li>
      </ul>
    </div>

    <form class="form-grid" @submit.prevent="handleSubmit" novalidate>
      <div class="form-grid form-grid-2">
        <div class="form-group">
          <label class="form-label" for="firstName">Prénom *</label>
          <input
            id="firstName"
            v-model="form.firstName"
            type="text"
            class="form-input"
            placeholder="Ex : Youssef"
            autocomplete="given-name"
            required
          />
        </div>

        <div class="form-group">
          <label class="form-label" for="lastName">Nom *</label>
          <input
            id="lastName"
            v-model="form.lastName"
            type="text"
            class="form-input"
            placeholder="Ex : Alami"
            autocomplete="family-name"
            required
          />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label" for="email">Adresse email *</label>
        <input
          id="email"
          v-model="form.email"
          type="email"
          class="form-input"
          placeholder="client@exemple.ma"
          autocomplete="email"
          required
        />
      </div>

      <div class="form-grid form-grid-2">
        <div class="form-group">
          <label class="form-label" for="phone">Téléphone</label>
          <input
            id="phone"
            v-model="form.phone"
            type="tel"
            class="form-input"
            placeholder="+212 6 00 00 00 00"
            autocomplete="tel"
          />
        </div>

        <div class="form-group">
          <label class="form-label" for="driverLicenseNumber">N° de permis de conduire</label>
          <input
            id="driverLicenseNumber"
            v-model="form.driverLicenseNumber"
            type="text"
            class="form-input"
            placeholder="Ex : AB-849201"
          />
        </div>
      </div>

      <div class="form-group">
        <label class="form-label" for="password">Mot de passe *</label>
        <input
          id="password"
          v-model="form.password"
          type="password"
          class="form-input"
          placeholder="Minimum 8 caractères"
          autocomplete="new-password"
          required
        />
        <span class="form-hint">Au moins 8 caractères requis.</span>
      </div>

      <button type="submit" class="btn btn-primary btn-block" :disabled="loading">
        {{ loading ? 'Création du compte...' : 'Créer mon compte' }}
      </button>
    </form>

    <div class="auth-footer">
      Déjà inscrit ?
      <RouterLink to="/login">Se connecter</RouterLink>
    </div>
  </section>
</template>
