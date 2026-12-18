<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()

const loadingProfile = ref(false)
const savingProfile = ref(false)
const profileSuccess = ref('')
const profileError = ref('')
const profileErrorDetails = ref([])

const profileForm = reactive({
  email: '',
  firstName: '',
  lastName: '',
  phone: '',
  driverLicenseNumber: '',
})

const savingPassword = ref(false)
const passwordSuccess = ref('')
const passwordError = ref('')

const passwordForm = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const roleLabel = computed(() => {
  const labels = {
    CLIENT: 'Client',
    AGENT: 'Agent',
    ADMIN: 'Administrateur',
  }
  return labels[authStore.userRole] || authStore.userRole || ''
})

const roleBadgeClass = computed(() => {
  const classes = {
    CLIENT: 'badge badge-emerald',
    AGENT: 'badge badge-amber',
    ADMIN: 'badge badge-purple',
  }
  return classes[authStore.userRole] || 'badge badge-slate'
})

function populateForm(user) {
  if (!user) return
  profileForm.email = user.email || ''
  profileForm.firstName = user.firstName || ''
  profileForm.lastName = user.lastName || ''
  profileForm.phone = user.phone || ''
  profileForm.driverLicenseNumber = user.driverLicenseNumber || ''
}

onMounted(async () => {
  populateForm(authStore.user)
  loadingProfile.value = true
  try {
    const freshUser = await authStore.fetchMe()
    populateForm(freshUser)
  } catch (err) {
    profileError.value =
      err.response?.data?.error?.message ||
      'Impossible de charger les informations du profil.'
  } finally {
    loadingProfile.value = false
  }
})

async function handleProfileSubmit() {
  profileSuccess.value = ''
  profileError.value = ''
  profileErrorDetails.value = []

  if (!profileForm.firstName.trim() || !profileForm.lastName.trim()) {
    profileError.value = 'Le prénom et le nom sont obligatoires.'
    return
  }

  savingProfile.value = true
  try {
    const updated = await authStore.updateProfile({
      firstName: profileForm.firstName.trim(),
      lastName: profileForm.lastName.trim(),
      phone: profileForm.phone.trim() || null,
      driverLicenseNumber: profileForm.driverLicenseNumber.trim() || null,
    })
    populateForm(updated)
    profileSuccess.value = 'Vos informations personnelles ont été mises à jour.'
  } catch (err) {
    const apiError = err.response?.data?.error
    if (apiError) {
      profileError.value = apiError.message || 'Erreur lors de la mise à jour du profil.'
      profileErrorDetails.value = Array.isArray(apiError.details)
        ? apiError.details.map((d) => (typeof d === 'string' ? d : d.message)).filter(Boolean)
        : []
    } else {
      profileError.value = 'Impossible de joindre le serveur.'
    }
  } finally {
    savingProfile.value = false
  }
}

async function handlePasswordSubmit() {
  passwordSuccess.value = ''
  passwordError.value = ''

  if (!passwordForm.currentPassword) {
    passwordError.value = 'Veuillez saisir votre mot de passe actuel.'
    return
  }
  if (!passwordForm.newPassword || passwordForm.newPassword.length < 8) {
    passwordError.value = 'Le nouveau mot de passe doit contenir au moins 8 caractères.'
    return
  }
  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    passwordError.value = 'La confirmation ne correspond pas au nouveau mot de passe.'
    return
  }

  savingPassword.value = true
  try {
    const response = await authStore.updatePassword({
      currentPassword: passwordForm.currentPassword,
      newPassword: passwordForm.newPassword,
    })
    passwordSuccess.value = response.message || 'Mot de passe mis à jour avec succès.'
    passwordForm.currentPassword = ''
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
  } catch (err) {
    passwordError.value =
      err.response?.data?.error?.message ||
      'Erreur lors de la modification du mot de passe.'
  } finally {
    savingPassword.value = false
  }
}
</script>

<template>
  <div>
    <div class="profile-header">
      <div>
        <h1 class="page-title">Mon profil</h1>
        <p class="page-subtitle" style="margin-bottom: 0">
          Consultez et mettez à jour vos coordonnées et votre mot de passe.
        </p>
      </div>
      <span v-if="roleLabel" :class="roleBadgeClass">Rôle : {{ roleLabel }}</span>
    </div>

    <div class="profile-grid">
      <!-- Formulaire 1 : Informations personnelles -->
      <section class="card">
        <h2 class="section-title">Informations personnelles</h2>
        <p class="section-desc">
          L’adresse email et le rôle de votre compte ne sont pas modifiables depuis cet écran.
        </p>

        <div v-if="profileSuccess" class="alert alert-success" role="status">
          {{ profileSuccess }}
        </div>

        <div v-if="profileError" class="alert alert-error" role="alert">
          <div><strong>{{ profileError }}</strong></div>
          <ul v-if="profileErrorDetails.length" class="alert-list">
            <li v-for="(detail, index) in profileErrorDetails" :key="index">{{ detail }}</li>
          </ul>
        </div>

        <form class="form-grid" @submit.prevent="handleProfileSubmit" novalidate>
          <div class="form-group">
            <label class="form-label" for="profile-email">Adresse email</label>
            <input
              id="profile-email"
              :value="profileForm.email"
              type="email"
              class="form-input"
              readonly
              disabled
            />
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="profile-firstName">Prénom *</label>
              <input
                id="profile-firstName"
                v-model="profileForm.firstName"
                type="text"
                class="form-input"
                :disabled="loadingProfile"
                required
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="profile-lastName">Nom *</label>
              <input
                id="profile-lastName"
                v-model="profileForm.lastName"
                type="text"
                class="form-input"
                :disabled="loadingProfile"
                required
              />
            </div>
          </div>

          <div class="form-grid form-grid-2">
            <div class="form-group">
              <label class="form-label" for="profile-phone">Téléphone</label>
              <input
                id="profile-phone"
                v-model="profileForm.phone"
                type="tel"
                class="form-input"
                placeholder="+212 6 00 00 00 00"
                :disabled="loadingProfile"
              />
            </div>

            <div class="form-group">
              <label class="form-label" for="profile-license">N° de permis de conduire</label>
              <input
                id="profile-license"
                v-model="profileForm.driverLicenseNumber"
                type="text"
                class="form-input"
                placeholder="Ex : AB-849201"
                :disabled="loadingProfile"
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              class="btn btn-primary"
              :disabled="savingProfile || loadingProfile"
            >
              {{ savingProfile ? 'Enregistrement...' : 'Enregistrer les modifications' }}
            </button>
          </div>
        </form>
      </section>

      <!-- Formulaire 2 : Changement de mot de passe -->
      <section class="card">
        <h2 class="section-title">Modifier mon mot de passe</h2>
        <p class="section-desc">
          Choisissez un mot de passe robuste d’au moins 8 caractères.
        </p>

        <div v-if="passwordSuccess" class="alert alert-success" role="status">
          {{ passwordSuccess }}
        </div>

        <div v-if="passwordError" class="alert alert-error" role="alert">
          <strong>{{ passwordError }}</strong>
        </div>

        <form class="form-grid" @submit.prevent="handlePasswordSubmit" novalidate>
          <div class="form-group">
            <label class="form-label" for="current-password">Mot de passe actuel *</label>
            <input
              id="current-password"
              v-model="passwordForm.currentPassword"
              type="password"
              class="form-input"
              autocomplete="current-password"
              required
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="new-password">Nouveau mot de passe *</label>
            <input
              id="new-password"
              v-model="passwordForm.newPassword"
              type="password"
              class="form-input"
              placeholder="Minimum 8 caractères"
              autocomplete="new-password"
              required
            />
          </div>

          <div class="form-group">
            <label class="form-label" for="confirm-password">
              Confirmer le nouveau mot de passe *
            </label>
            <input
              id="confirm-password"
              v-model="passwordForm.confirmPassword"
              type="password"
              class="form-input"
              placeholder="Répétez le nouveau mot de passe"
              autocomplete="new-password"
              required
            />
          </div>

          <div>
            <button type="submit" class="btn btn-primary" :disabled="savingPassword">
              {{ savingPassword ? 'Mise à jour...' : 'Mettre à jour le mot de passe' }}
            </button>
          </div>
        </form>
      </section>
    </div>
  </div>
</template>

<style scoped>
.profile-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
}

.profile-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.25rem;
  align-items: start;
}

@media (min-width: 860px) {
  .profile-grid {
    grid-template-columns: 1.15fr 0.85fr;
  }
}

.section-title {
  margin: 0 0 0.25rem;
  font-size: 1.15rem;
  font-weight: 700;
}

.section-desc {
  margin: 0 0 1.25rem;
  font-size: 0.86rem;
  color: var(--text-muted);
}
</style>
