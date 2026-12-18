import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import api from '@/services/api'

const TOKEN_KEY = 'autodrive_token'
const USER_KEY = 'autodrive_user'

function loadStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    localStorage.removeItem(USER_KEY)
    return null
  }
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem(TOKEN_KEY) || null)
  const user = ref(loadStoredUser())
  const flashError = ref('')
  const flashSuccess = ref('')

  const isAuthenticated = computed(() => Boolean(token.value && user.value))
  const userRole = computed(() => user.value?.role || null)

  function setSession(newToken, newUser) {
    token.value = newToken
    user.value = newUser
    if (newToken) {
      localStorage.setItem(TOKEN_KEY, newToken)
    } else {
      localStorage.removeItem(TOKEN_KEY)
    }
    if (newUser) {
      localStorage.setItem(USER_KEY, JSON.stringify(newUser))
    } else {
      localStorage.removeItem(USER_KEY)
    }
  }

  function setUser(updatedUser) {
    user.value = updatedUser
    if (updatedUser) {
      localStorage.setItem(USER_KEY, JSON.stringify(updatedUser))
    } else {
      localStorage.removeItem(USER_KEY)
    }
  }

  function setFlashError(message) {
    flashError.value = message || ''
  }

  function clearFlashError() {
    flashError.value = ''
  }

  function setFlashSuccess(message) {
    flashSuccess.value = message || ''
  }

  function clearFlashSuccess() {
    flashSuccess.value = ''
  }

  async function register(payload) {
    const { data } = await api.post('/auth/register', payload)
    setSession(data.token, data.user)
    return data
  }

  async function login(payload) {
    const { data } = await api.post('/auth/login', payload)
    setSession(data.token, data.user)
    return data
  }

  async function fetchMe() {
    if (!token.value) return null
    try {
      const { data } = await api.get('/auth/me')
      setUser(data.user)
      return data.user
    } catch (err) {
      const status = err.response?.status
      const code = err.response?.data?.error?.code
      if (status === 401 || (status === 403 && code === 'ACCOUNT_DISABLED')) {
        logout()
      }
      throw err
    }
  }

  async function updateProfile(payload) {
    const { data } = await api.patch('/auth/me', payload)
    setUser(data.user)
    return data.user
  }

  async function updatePassword(payload) {
    const { data } = await api.patch('/auth/me/password', payload)
    return data
  }

  function logout() {
    setSession(null, null)
  }

  return {
    token,
    user,
    flashError,
    flashSuccess,
    isAuthenticated,
    userRole,
    setSession,
    setUser,
    setFlashError,
    clearFlashError,
    setFlashSuccess,
    clearFlashSuccess,
    register,
    login,
    fetchMe,
    updateProfile,
    updatePassword,
    logout,
  }
})
