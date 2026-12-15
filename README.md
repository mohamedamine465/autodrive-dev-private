# AutoDrive — Gestion d'une agence de location de voitures

Application web de gestion pour une agence unique de location de voitures (catalogue, réservations anti-surbooking, suivi des départs/retours, maintenances, contrat PDF et tableau de bord).

Projet réalisé dans le cadre du module **Projet Informatique Agile** — Filière Génie Informatique (4ème année / GINF2), **ENSA Tanger**.  
**Encadrant :** Pr. Badir

## Équipe et responsabilités

| Membre | Responsabilité |
| --- | --- |
| ELHOUTI Mohamed Amine | Coordination (Chef d'équipe) |
| ELJARID Hiba | Analyse |
| LAMRANI Youssef | Conception |
| EL GHAZOUANI Mohamed Reda | Développement |
| BASSKAR Khadija | Qualité / documentation |

## Stack technique

- **Frontend :** Vue.js 3, Vue Router, Pinia, Axios
- **Backend :** Node.js, Express.js
- **Base de données & ORM :** PostgreSQL 16, Prisma

## Structure du dépôt

- `docs/` : cahier des charges, contrat d'API REST, maquette fonctionnelle, diagrammes UML et routes frontend.
- `backend/` : API REST Express.js (`/api/v1`) et schéma Prisma (`backend/prisma/schema.prisma`).
- `frontend/` : application cliente Vue.js.
- `docker-compose.yml` : conteneur PostgreSQL prêt à l'emploi pour le développement local.

## Installation et lancement en local

### Prérequis
- Node.js (LTS)
- Git
- Docker Desktop *(ou une instance PostgreSQL locale)*

### 1. Base de données (PostgreSQL)
```bash
docker compose up -d