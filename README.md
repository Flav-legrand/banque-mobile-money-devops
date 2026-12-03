# Legrand$ — Plateforme bancaire & Mobile Money (Docker puis Kubernetes)

Application bancaire de la marque **Legrand** : comptes, virements et passerelle Mobile Money
(MTN MoMo / Airtel Money, Congo-Brazzaville), construite en microservices avec une chaîne DevOps complète.

[![CI-CD](https://github.com/Flav-legrand/banque-mobile-money-devops/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/Flav-legrand/banque-mobile-money-devops/actions/workflows/ci-cd.yml)
[![Kubernetes](https://github.com/Flav-legrand/banque-mobile-money-devops/actions/workflows/deploy-k8s.yml/badge.svg)](https://github.com/Flav-legrand/banque-mobile-money-devops/actions/workflows/deploy-k8s.yml)

| Version | Adresse (HTTPS Let's Encrypt) | Hébergement |
|---|---|---|
| Projet 1 — Docker Compose | **https://legrand-banque.duckdns.org** | AWS EC2, Caddy en frontal |
| Projet 2 — Kubernetes (k3s) | **https://legrand-k8s.duckdns.org** | AWS EC2 t3.small, Traefik + cert-manager |

Le cluster k3s héberge aussi la démo de [Legrand GRC](https://github.com/Flav-legrand/legrand-grc) : https://grc.legrand-k8s.duckdns.org

![Tableau de bord Legrand$](docs/captures/02-tableau-de-bord.png)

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

10. Projet 2 : la même plateforme orchestrée avec **Kubernetes** (k3s sur AWS EC2) (fait)
11. HTTPS partout (fait) : Caddy + Let's Encrypt pour Docker, cert-manager pour k3s, noms DuckDNS mis à jour automatiquement

## Projet 2 — Kubernetes (`kubernetes/`)

Les mêmes images Docker (publiées sur GHCR) sont déployées sur un cluster **k3s** installé sur une EC2 t3.small.

| Fichier | Objets Kubernetes | Rôle |
|---|---|---|
| `00-namespace.yaml` | Namespace `legrand` | range tous les objets de l'application |
| `10-postgres.yaml` | StatefulSet + PersistentVolumeClaim + Service | base de données avec disque persistant (2 Gi) |
| `20` à `23-*.yaml` | Deployment + Service | auth, comptes, virements, mobile-money (sondes `/sante`, limites CPU/mémoire) |
| `30-interface.yaml` | Deployment + Service | interface React |
| `40-passerelle.yaml` | Deployment (2 copies) + Service + Ingress | Nginx (même `nginx.conf`, via ConfigMap) exposé par Traefik sur le port 80 |
| `50-autoscaling.yaml` | HorizontalPodAutoscaler | 1 à 3 copies de comptes et virements selon le CPU |

Les mots de passe sont dans un **Secret** Kubernetes créé par le pipeline à partir des secrets GitHub.

**Pipeline** (`.github/workflows/deploy-k8s.yml`) : quand le pipeline Docker a réussi sur `main`, il copie les manifestes
sur le serveur, remplace `IMAGE_TAG` par le SHA du commit (images immuables), applique avec `kubectl` et attend que
chaque déploiement soit prêt (`kubectl rollout status`).

Commandes utiles sur le serveur :

```bash
kubectl -n legrand get pods,svc,ingress,hpa      # état de l'application
kubectl -n legrand logs deploy/virements          # journaux d'un service
kubectl -n legrand rollout undo deploy/comptes    # revenir à la version précédente
kubectl -n legrand scale deploy/interface --replicas=2
```

## Captures

| | |
|---|---|
| ![Connexion](docs/captures/01-connexion.png) | ![Comptes](docs/captures/03-comptes.png) |
| ![Virements](docs/captures/04-virements.png) | ![Mobile Money](docs/captures/05-mobile-money.png) |
| ![Agents](docs/captures/06-agents.png) | ![GitHub Actions](docs/captures/07-github-actions.jpg) |
| ![Pipeline Docker](docs/captures/08-pipeline-ci-cd.jpg) | ![Pipeline Kubernetes](docs/captures/09-pipeline-k8s.jpg) |

Guide complet (Word/PDF) et présentation : `Legrand_Guide_CICD_Docker_Kubernetes` et `Legrand_Projet_DevOps_Presentation`.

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

Variable GitHub : `DOMAINE_DOCKER` (ex. `legrand-banque.duckdns.org`).
Secrets GitHub nécessaires : `DUCKDNS_TOKEN`, `EC2_HOST`, `EC2_SSH_KEY`, `POSTGRES_PASSWORD`, `ADMIN_PASSWORD`,
et `K8S_HOST` (adresse IP du serveur k3s) pour le projet 2
(mot de passe du compte `admin` ; lettres, chiffres, `-` `_` `.` uniquement).

---

**Auteur :** Elyse Flav-Legrand Mongouo — Ingénieur en Génie Numérique et Concepteur de solutions numériques · [Portfolio](https://mongouo-portfolio.mongouoflav.workers.dev/) · GitHub [Flav-legrand](https://github.com/Flav-legrand)
Projets liés : [Legrand GRC](https://github.com/Flav-legrand/legrand-grc) · [Legrand SOC](https://github.com/Flav-legrand/legrand-soc) · [Legrand$ Analytics](https://github.com/Flav-legrand/legrand-analytics)
