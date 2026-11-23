# Legrand$ — Plateforme bancaire & Mobile Money (Projet 1 : Docker)

Application bancaire de la marque **Legrand** : comptes, virements et passerelle Mobile Money
(MTN MoMo / Airtel Money, Congo-Brazzaville), construite en microservices avec une chaîne DevOps complète.

**En production :** http://13.60.228.137 (AWS EC2, région eu-north-1)

## Architecture

```
Navigateur ──> [Nginx : passerelle API, port 8090 en local / 80 en production]
                 ├──> /                     interface Legrand$ (React + Vite, servie par Nginx)
                 ├──> /auth/*               service-auth (FastAPI) : connexion, jetons JWT, agents
                 ├──> /comptes              service-comptes (FastAPI) ──> PostgreSQL
                 ├──> /virements            service-virements (FastAPI) ──> appelle service-comptes
                 ├──> /depots /retraits     service-mobile-money (FastAPI) ──> simule MTN MoMo / Airtel Money
                 ├──> /statut               état de la plateforme
                 └──> /interne/*            BLOQUÉ (403) : routes réservées aux microservices
```

Les routes métier (`/comptes`, `/virements`, `/depots`, `/retraits`, `/operations`) exigent un jeton :
Nginx interroge le service auth (`auth_request`) avant chaque requête. Sans jeton valide : 401.

## Étapes

1. Service « comptes » + Dockerfile (fait)
2. PostgreSQL + docker-compose (fait)
3. Service « virements » (fait)
4. Service « mobile-money » (fait)
5. Passerelle Nginx (fait)
6. Pipeline CI/CD (GitHub Actions) (fait)
7. Déploiement sur AWS EC2 (fait) : déploiement automatique à chaque `git push` sur `main`
8. Interface graphique Legrand$ (React) (fait) : tableau de bord, comptes, virements, Mobile Money
9. Authentification (fait) : connexion des agents, jetons JWT (8 h), rôles admin / agent,
   mots de passe hachés (PBKDF2), limitation des tentatives de connexion (Nginx)

Prochain projet : la même plateforme orchestrée avec **Kubernetes**.

## Lancer en local

```bash
# 1. Créer le fichier .env
echo "POSTGRES_USER=banque" > .env
echo "POSTGRES_PASSWORD=changez_moi" >> .env
echo "POSTGRES_DB=banque" >> .env
echo "ADMIN_PASSWORD=choisissez_un_mot_de_passe_long" >> .env

# 2. Démarrer toute la plateforme
docker compose up -d --build

# 3. Ouvrir http://localhost:8090 et se connecter avec l'identifiant « admin »
```

Pour modifier l'interface avec rechargement instantané : `cd frontend && npm install && npm run dev`
(puis http://localhost:5173 ; les appels d'API sont redirigés vers la passerelle sur le port 8090).

## Pipeline CI/CD (`.github/workflows/ci-cd.yml`)

1. **tests** : construit toute la plateforme avec Docker Compose et lance les tests d'intégration (`tests/`).
2. **publier-images** : publie les 5 images (`auth`, `comptes`, `virements`, `mobile-money`, `interface`) sur GitHub Container Registry.
3. **deployer-ec2** : se connecte en SSH au serveur EC2, télécharge les nouvelles images et redémarre la plateforme.

Secrets GitHub nécessaires : `EC2_HOST`, `EC2_SSH_KEY`, `POSTGRES_PASSWORD`, `ADMIN_PASSWORD`
(mot de passe du compte `admin` ; lettres, chiffres, `-` `_` `.` uniquement).
