import axios from 'axios'

const TOKEN_KEY = 'autodrive_token'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

let interceptorsConfigured = false

export function setupApiInterceptors({ authStore, router }) {
  if (interceptorsConfigured) return
  interceptorsConfigured = true

  api.interceptors.response.use(
    (response) => response,
    (error) => {
      const status = error.response?.status
      const errorCode = error.response?.data?.error?.code
      const requestUrl = error.config?.url || ''
      const isPublicAuthAttempt =
        requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register')

      if (
        !isPublicAuthAttempt &&
        (status === 401 || (status === 403 && errorCode === 'ACCOUNT_DISABLED'))
      ) {
        authStore.logout()
        if (router.currentRoute.value.path !== '/login') {
          router.push({
            name: 'login',
            query: { redirect: router.currentRoute.value.fullPath },
          })
        }
      }

      return Promise.reject(error)
    }
  )
}

export default api
