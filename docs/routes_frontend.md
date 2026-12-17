# Routes Frontend (Vue Router) — AutoDrive

Ce document définit l'ensemble des routes de l'application **Vue.js**, les rôles autorisés, le comportement des **navigation guards** (RBAC) et la correspondance avec les wireframes de **S1-03**.

---

## 1. Tableau des routes Vue Router

| Route | Vue / Page | Accès / Rôles autorisés | Sprint | Remarques |
| --- | --- | --- | --- | --- |
| `/` | `HomeView` *(Catalogue public)* | Public (`Visiteur`, `CLIENT`, `AGENT`, `ADMIN`) | S1 (placeholder) → S2 (catalogue) | En Sprint 1 : barre de navigation adaptée au rôle + message temporaire. En Sprint 2 : catalogue filtrable. |
| `/vehicles/:id` | `VehicleDetailView` | Public (`Visiteur`, `CLIENT`, `AGENT`, `ADMIN`) | S2 | Fiche détaillée du véhicule, créneaux bloqués (RG-01), choix des options et simulateur de prix (RG-03). |
| `/login` | `LoginView` | Public uniquement (`guestOnly`) | S1 | Redirige vers l'espace du rôle si l'utilisateur est déjà connecté. |
| `/register` | `RegisterView` | Public uniquement (`guestOnly`) | S1 | Inscription d'un nouveau compte `CLIENT` (avec numéro de permis). |
| `/profile` | `ProfileView` | Authentifié (`CLIENT`, `AGENT`, `ADMIN`) | S1 | Consultation et modification des informations personnelles et du mot de passe. |
| `/reservations` | `ClientReservationsView` | `CLIENT` uniquement | S2 | Historique des réservations du client, annulation (RG-04) et téléchargement du contrat PDF. |
| `/agent` | `AgentDashboardView` | `AGENT`, `ADMIN` | S1 (page protégée) → S3 (complète) | Espace comptoir : demandes à valider, check-out, check-in, paiements sur place et signalement maintenance. |
| `/admin` | `AdminDashboardView` | `ADMIN` uniquement | S1 (page protégée) → S3 (complète) | Tableau de bord KPIs (BF-20) et accès à l'administration. |
| `/admin/vehicles` | `AdminVehiclesView` | `ADMIN` uniquement | S2 | Ajout, modification et archivage des véhicules du parc. |
| `/admin/maintenances` | `AdminMaintenancesView` | `ADMIN` uniquement | S3 | Planification et suivi des interventions de maintenance. |
| `/admin/users` | `AdminUsersView` | `ADMIN` uniquement | S1 | Gestion des comptes (`CLIENT`, `AGENT`, `ADMIN`) et activation/désactivation. |
| `/:pathMatch(.*)*` | `NotFoundView` | Public | S1 | Page 404 avec lien de retour vers `/`. |

> **Note Sprint 1 :** La gestion des comptes (`/admin/users`) peut être intégrée directement dans `/admin` ou accessible en sous-route selon l'organisation choisie par les développeurs Frontend.

---

## 2. Règles des Navigation Guards (`router.beforeEach`)

Chaque route protégée utilise les métadonnées `meta` de Vue Router :

```js
meta: {
  requiresAuth: true,       // Exige un token JWT valide
  roles: ['AGENT', 'ADMIN'] // Optionnel : liste des rôles autorisés
}
```

Et pour `/login` et `/register` :

```js
meta: {
  guestOnly: true           // Réservé aux visiteurs non connectés
}
```

### Comportement attendu des redirections

1. **Utilisateur non connecté sur une route `requiresAuth: true` :**
   - Redirection automatique vers `/login` (avec `?redirect=<route_demandee>` si souhaité).
2. **Utilisateur connecté accédant à `/login` ou `/register` (`guestOnly: true`) :**
   - Redirection selon le rôle :
     - `ADMIN` → `/admin`
     - `AGENT` → `/agent`
     - `CLIENT` → `/`
3. **Utilisateur connecté sans le rôle requis (`!meta.roles.includes(user.role)`) :**
   - Accès bloqué et redirection vers `/` (ou page d'accès refusé) avec notification d'erreur (`Accès non autorisé`).
4. **Token expiré ou compte désactivé (réponse API `401` ou `403` sur `/auth/me`) :**
   - Nettoyage du store Pinia (`logout()`) et redirection vers `/login`.

---

## 3. Correspondance avec les 7 wireframes (S1-03)

| N° Wireframe | Écran | Routes couvertes |
| --- | --- | --- |
| 1 | Catalogue public | `/` |
| 2 | Fiche véhicule & tunnel de réservation | `/vehicles/:id` |
| 3 | Connexion & Inscription | `/login`, `/register` |
| 4 | Espace Client (Profil & Réservations) | `/profile`, `/reservations` |
| 5 | Espace Agent (Comptoir) | `/agent` |
| 6 | Tableau de bord Administrateur (KPIs) | `/admin` |
| 7 | Gestion Admin (Parc, Maintenances, Comptes) | `/admin/vehicles`, `/admin/maintenances`, `/admin/users` |
