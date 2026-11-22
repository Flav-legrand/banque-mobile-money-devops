# Projet 1 — Plateforme bancaire & Mobile Money (Docker)

Architecture cible (construite étape par étape) :

    Client ──> [Nginx : passerelle API, port 8090]
                 ├──> service-comptes      (FastAPI) ──> PostgreSQL
                 ├──> service-virements    (FastAPI) ──> appelle service-comptes
                 └──> service-mobile-money (FastAPI) ──> simule Airtel Money / MTN MoMo

Étapes :
1. Service « comptes » + Dockerfile            (fait)
2. PostgreSQL + docker-compose               (fait)
3. Service « virements »                     (fait)
4. Service « mobile-money »                  (fait)
5. Passerelle Nginx                           (fait)
6. Pipeline CI/CD (GitHub Actions)           (fait)
7. Déploiement sur AWS EC2                    <- ÉTAPE ACTUELLE
