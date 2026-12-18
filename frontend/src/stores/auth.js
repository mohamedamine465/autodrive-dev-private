import { ref } from 'vue'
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

  async function register(payload) {
    const { data } = await api.post('/auth/register', payload)
    setSession(data.token, data.user)
    return data
  }

  return {
    token,
    user,
    setSession,
    register,
  }
})
