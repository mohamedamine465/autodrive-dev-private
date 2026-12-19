# AutoDrive — Gestion d'une agence de location de voitures

Application web complète permettant de gérer l'activité quotidienne d'une agence de location de voitures : catalogue public, simulation de devis, réservation avec protection anti-surbooking, opérations comptoir (validation, check-out, check-in avec pénalités de retard, paiement sur place, contrat PDF), gestion des maintenances et tableau de bord KPIs.

Projet réalisé dans le cadre du module **Génie Logiciel / Méthodologie Agile** (4ème année — Filière Génie Informatique, GINF2, ENSA Tanger), encadré par **Pr. Badir**.

## Équipe et responsabilités

| Membre | Responsabilité |
| --- | --- |
| ELHOUTI Mohamed Amine | Coordination (Chef d'équipe) |
| ELJARID Hiba | Analyse |
| LAMRANI Youssef | Conception |
| EL GHAZOUANI Mohamed Reda | Développement |
| BASSKAR Khadija | Qualité / documentation |

## Architecture et stack technique

| Couche | Technologies |
| --- | --- |
| Frontend | Vue.js 3 (Vite), Vue Router, Pinia, Axios |
| Backend | Node.js, Express.js 5, Prisma ORM 6, JWT, bcryptjs, PDFKit |
| Base de données | PostgreSQL 16 (conteneurisé via Docker Compose) |
| Tests unitaires | Runner natif `node --test` (`node:test`, `node:assert/strict`) |
| Suivi Agile & Git | Jira (Kanban 4 colonnes), GitHub (`main` / `dev` / `feature/*`) |

### Structure du dépôt

```text
autodrive-location-voitures/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        # Modèle de données PostgreSQL (6 entités, 10 enums)
│   │   └── seed.js              # Jeu de données initial idempotent (comptes, options, véhicules)
│   ├── src/
│   │   ├── controllers/         # auth, user, vehicle, option, reservation, maintenance, dashboard
│   │   ├── middlewares/         # authenticate, optionalAuthenticate, authorize, errorHandler
│   │   ├── routes/              # Routes REST montées sous /api/v1
│   │   ├── utils/               # apiError, jwt, sanitizeUser, dateUtils, businessRules, pdfGenerator
│   │   ├── app.js               # Configuration Express
│   │   └── server.js            # Point d'entrée serveur
│   └── tests/
│       └── businessRules.test.js # Tests unitaires RG-01 à RG-07
├── frontend/
│   └── src/
│       ├── components/          # Navbar adaptative selon le rôle
│       ├── router/              # Routes Vue Router + navigation guards RBAC
│       ├── services/            # Client Axios avec intercepteur JWT
│       ├── stores/              # Store Pinia d'authentification
│       └── views/               # Écrans Visiteur, Client, Agent et Administrateur
├── docs/                        # Cahier des charges, UML, wireframes, contrat API, tests, bilan
└── docker-compose.yml           # Service PostgreSQL 16
```

## Fonctionnalités par rôle

- **Visiteur (non authentifié)** : consultation du catalogue filtrable (catégorie, carburant, transmission, prix, dates de disponibilité), fiche détaillée d'un véhicule, créneaux bloqués, simulation de devis en temps réel (RG-03), inscription et connexion.
- **Client (`CLIENT`)** : gestion du profil et du mot de passe, création de réservations protégées contre le surbooking (RG-01, RG-02), suivi de ses réservations, annulation gratuite en attente ou jusqu'à 24 h avant le départ si confirmée (RG-04), téléchargement du contrat/facture PDF (BF-19).
- **Agent d'agence (`AGENT`)** : tableau de bord comptoir (`/agent`), filtres multi-critères et filtre retards, confirmation ou refus motivé des demandes, enregistrement du départ (check-out, contrôle kilométrique RG-07), enregistrement du retour (check-in, calcul automatique des pénalités de retard +20 %/jour RG-05), suivi du paiement sur place, téléchargement du contrat PDF et signalement d'incidents de maintenance.
- **Administrateur / Gérant (`ADMIN`)** : tableau de bord KPIs filtrable par période (`/admin`, BF-20), gestion complète du parc automobile et des options de location (`/admin/vehicles`), planification et suivi des maintenances avec blocage anti-conflit (`/admin/maintenances`), gestion des comptes utilisateurs et activation/désactivation (`/admin/users`).

## Installation et lancement en local

### Prérequis

- Node.js 20.19+ (ou 22 LTS) et npm
- Docker et Docker Compose

### 1. Cloner le dépôt et démarrer PostgreSQL

```bash
git clone https://github.com/mohamedamine465/autodrive-location-voitures.git
cd autodrive-location-voitures
docker compose up -d
```

### 2. Configurer et démarrer le Backend

```bash
cd backend
cp .env.example .env
npm install
npx prisma migrate deploy
npm run seed
npm run dev
```

Le backend démarre par défaut sur `http://localhost:3000` (API préfixée par `/api/v1`).

### 3. Configurer et démarrer le Frontend

Dans un second terminal, depuis la racine du projet :

```bash
cd frontend
npm install
npm run dev
```

L'interface Vue.js est accessible sur `http://localhost:5173`.

## Jeu de données de démonstration (`seed.js`)

Le script `npm run seed` est idempotent (`upsert`) et crée :

- **4 comptes utilisateurs** : 1 Administrateur, 1 Agent d'agence et 2 Clients (adresses définies dans `backend/prisma/seed.js`, mot de passe commun : `Password123!`).
- **4 options de location** : GPS Navigation (30 MAD/jour), Siège bébé (60 MAD forfait), Conducteur additionnel (100 MAD forfait), Assurance confort+ (80 MAD/jour).
- **6 véhicules** : Dacia Sandero (`CITADINE`), Dacia Duster (`SUV`), Renault Clio 5 (`CITADINE`), Peugeot 2008 (`SUV`), Volkswagen Passat (`BERLINE`), Mercedes Classe C (`LUXE`).

## Exécution des tests unitaires

Les règles métier critiques (RG-01 à RG-07 : chevauchement, cohérence des dates, calcul de devis, délai d'annulation 24 h, pénalités de retard +20 %, transitions de statuts et contrôle kilométrique) sont couvertes par des tests unitaires exécutables sans base de données :

```bash
cd backend
npm test
```

## Stratégie Git et démarche Agile

- **`main`** : branche stable contenant uniquement les incréments validés à la clôture de chaque Sprint.
- **`dev`** : branche d'intégration continue recevant les Pull Requests validées.
- **`feature/SX-XX-<nom>`** : une branche dédiée par ticket Jira, créée depuis `dev` et intégrée par Pull Request après relecture.
- **Tableau Kanban (Jira)** : suivi en 4 colonnes (`À faire`, `En cours`, `À tester`, `Terminé`) réparti sur 3 Sprints.

## Documentation du projet (`docs/`)

| Document | Contenu |
| --- | --- |
| `docs/Cahier_des_Charges_AutoDrive.pdf` | Contexte, périmètre, besoins fonctionnels/non fonctionnels, règles de gestion RG-01 à RG-07 |
| `docs/api-contract.md` | Contrat d'API REST complet (routes, payloads JSON, codes HTTP) |
| `docs/routes-frontend.md` | Cartographie des routes Vue Router et règles des navigation guards RBAC |
| `docs/Wireframes_AutoDrive_S1-03.pdf` | Wireframes des 7 écrans principaux |
| `docs/Plan_de_Travail_Sprints_2_et_3_AutoDrive.pdf` | Découpage et planification des tickets Sprints 2 et 3 |
| `docs/tests-sprint1.md` | Plan de tests fonctionnels et recette — Sprint 1 (Auth & RBAC) |
| `docs/tests-sprint2.md` | Plan de tests fonctionnels et recette — Sprint 2 (Catalogue, Parc & Réservations) |
| `docs/tests-sprint3.md` | Plan de tests fonctionnels, recette et tests unitaires — Sprint 3 (Comptoir, PDF, Maintenances & KPIs) |
| `docs/bilan-final.md` | Revues de Sprints, rétrospective finale, guide d'utilisation, limites et perspectives |
