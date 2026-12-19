import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import VehicleDetailView from '@/views/VehicleDetailView.vue'
import LoginView from '@/views/LoginView.vue'
import RegisterView from '@/views/RegisterView.vue'
import ProfileView from '@/views/ProfileView.vue'
import ClientReservationsView from '@/views/ClientReservationsView.vue'
import AgentDashboardView from '@/views/AgentDashboardView.vue'
import AdminDashboardView from '@/views/AdminDashboardView.vue'
import AdminVehiclesView from '@/views/AdminVehiclesView.vue'
import AdminMaintenancesView from '@/views/AdminMaintenancesView.vue'
import AdminUsersView from '@/views/AdminUsersView.vue'
import NotFoundView from '@/views/NotFoundView.vue'
import { useAuthStore } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/vehicles/:id',
      name: 'vehicle-detail',
      component: VehicleDetailView,
    },
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      meta: { guestOnly: true },
    },
    {
      path: '/register',
      name: 'register',
      component: RegisterView,
      meta: { guestOnly: true },
    },
    {
      path: '/profile',
      name: 'profile',
      component: ProfileView,
      meta: { requiresAuth: true, roles: ['CLIENT', 'AGENT', 'ADMIN'] },
    },
    {
      path: '/reservations',
      name: 'client-reservations',
      component: ClientReservationsView,
      meta: { requiresAuth: true, roles: ['CLIENT'] },
    },
    {
      path: '/agent',
      name: 'agent-dashboard',
      component: AgentDashboardView,
      meta: { requiresAuth: true, roles: ['AGENT', 'ADMIN'] },
    },
    {
      path: '/admin',
      name: 'admin-dashboard',
      component: AdminDashboardView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/vehicles',
      name: 'admin-vehicles',
      component: AdminVehiclesView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/maintenances',
      name: 'admin-maintenances',
      component: AdminMaintenancesView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/admin/users',
      name: 'admin-users',
      component: AdminUsersView,
      meta: { requiresAuth: true, roles: ['ADMIN'] },
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: NotFoundView,
    },
  ],
})

function getDefaultRouteForRole(role) {
  if (role === 'ADMIN') return '/admin'
  if (role === 'AGENT') return '/agent'
  return '/'
}

router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  if (authStore.token && !authStore.user) {
    try {
      await authStore.fetchMe()
    } catch {
      authStore.logout()
    }
  }

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    return {
      name: 'login',
      query: { redirect: to.fullPath },
    }
  }

  if (to.meta.guestOnly && authStore.isAuthenticated) {
    return { path: getDefaultRouteForRole(authStore.userRole) }
  }

  if (
    Array.isArray(to.meta.roles) &&
    to.meta.roles.length > 0 &&
    !to.meta.roles.includes(authStore.userRole)
  ) {
    authStore.setFlashError('Accès non autorisé')
    return { path: '/' }
  }

  return true
})

export default router
