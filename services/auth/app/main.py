"""Service AUTH : connexion des agents Legrand$ et contrôle d'accès.

- Les mots de passe sont stockés HACHÉS (PBKDF2-SHA256, 600 000 itérations, sel unique).
- Une connexion réussie renvoie un jeton JWT signé, valable 8 heures.
- La passerelle Nginx appelle /auth/verifier AVANT chaque requête vers les autres
  services (directive auth_request) : sans jeton valide, la requête est refusée (401).
- Le compte « admin » est créé (ou son mot de passe mis à jour) au démarrage à partir
  de la variable ADMIN_PASSWORD. Sans cette variable, aucun admin n'est créé."""
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone

import jwt
import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException, Response
from pydantic import BaseModel, Field

DB_URL = os.environ["DATABASE_URL"]
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "")
DUREE_JETON = timedelta(hours=8)
ITERATIONS = 600_000

app = FastAPI(title="Service Auth")
CLE_JWT = ""  # chargée au démarrage (gardée dans la base pour survivre aux redémarrages)


def connexion():
    return psycopg.connect(DB_URL)


# ---------- Hachage des mots de passe ----------
def hacher(mot_de_passe: str) -> str:
    sel = secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac("sha256", mot_de_passe.encode(), bytes.fromhex(sel), ITERATIONS)
    return f"pbkdf2_sha256${ITERATIONS}${sel}${h.hex()}"


def verifier_mot_de_passe(mot_de_passe: str, stocke: str) -> bool:
    try:
        _, iterations, sel, attendu = stocke.split("$")
        h = hashlib.pbkdf2_hmac("sha256", mot_de_passe.encode(), bytes.fromhex(sel), int(iterations))
    except ValueError:
        return False
    return hmac.compare_digest(h.hex(), attendu)  # comparaison à temps constant


# Hachage factice : on fait le même calcul si l'identifiant n'existe pas,
# pour ne pas révéler par le temps de réponse quels identifiants existent.
HACHAGE_FACTICE = hacher(secrets.token_hex(8))


@app.on_event("startup")
def demarrage():
    global CLE_JWT
    with connexion() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS utilisateurs (
                identifiant  VARCHAR(50) PRIMARY KEY,
                nom          VARCHAR(100) NOT NULL,
                role         VARCHAR(10) NOT NULL CHECK (role IN ('admin', 'agent')),
                mot_de_passe TEXT NOT NULL,
                actif        BOOLEAN NOT NULL DEFAULT TRUE,
                cree_le      TIMESTAMP DEFAULT NOW()
            )""")
        conn.execute("CREATE TABLE IF NOT EXISTS config_auth (cle VARCHAR(30) PRIMARY KEY, valeur TEXT NOT NULL)")
        # Clé de signature des jetons : générée une seule fois, puis réutilisée
        conn.execute("INSERT INTO config_auth VALUES ('jwt', %s) ON CONFLICT (cle) DO NOTHING",
                     (secrets.token_hex(32),))
        CLE_JWT = conn.execute("SELECT valeur FROM config_auth WHERE cle = 'jwt'").fetchone()[0]
        if ADMIN_PASSWORD:
            conn.execute("""
                INSERT INTO utilisateurs (identifiant, nom, role, mot_de_passe)
                VALUES ('admin', 'Administrateur', 'admin', %s)
                ON CONFLICT (identifiant) DO UPDATE SET mot_de_passe = EXCLUDED.mot_de_passe, actif = TRUE""",
                (hacher(ADMIN_PASSWORD),))


# ---------- Jetons ----------
def creer_jeton(identifiant: str, nom: str, role: str) -> str:
    maintenant = datetime.now(timezone.utc)
    return jwt.encode({"sub": identifiant, "nom": nom, "role": role,
                       "iat": maintenant, "exp": maintenant + DUREE_JETON}, CLE_JWT, algorithm="HS256")


def utilisateur_courant(authorization: str = Header(default="")) -> dict:
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Connexion requise")
    try:
        donnees = jwt.decode(authorization[7:], CLE_JWT, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Session expirée, reconnectez-vous")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Jeton invalide")
    # Un compte désactivé perd l'accès immédiatement, même avec un jeton encore valide
    with connexion() as conn:
        ligne = conn.execute("SELECT actif FROM utilisateurs WHERE identifiant = %s",
                             (donnees["sub"],)).fetchone()
    if ligne is None or not ligne[0]:
        raise HTTPException(401, "Compte désactivé")
    return donnees


def admin_requis(u: dict = Depends(utilisateur_courant)) -> dict:
    if u["role"] != "admin":
        raise HTTPException(403, "Réservé à l'administrateur")
    return u


# ---------- Routes ----------
class Identifiants(BaseModel):
    identifiant: str
    mot_de_passe: str


class NouvelAgent(BaseModel):
    identifiant: str = Field(min_length=3, max_length=50, pattern=r"^[a-z0-9._-]+$")
    nom: str = Field(min_length=2, max_length=100)
    mot_de_passe: str = Field(min_length=10, max_length=200)


@app.get("/sante")
def sante():
    return {"statut": "ok", "service": "auth"}


@app.post("/auth/connexion")
def se_connecter(i: Identifiants):
    with connexion() as conn:
        ligne = conn.execute(
            "SELECT identifiant, nom, role, mot_de_passe, actif FROM utilisateurs WHERE identifiant = %s",
            (i.identifiant.strip().lower(),)).fetchone()
    stocke = ligne[3] if ligne else HACHAGE_FACTICE
    valide = verifier_mot_de_passe(i.mot_de_passe, stocke)
    if not ligne or not valide or not ligne[4]:
        raise HTTPException(401, "Identifiant ou mot de passe incorrect")  # même message dans tous les cas
    return {"jeton": creer_jeton(ligne[0], ligne[1], ligne[2]),
            "utilisateur": {"identifiant": ligne[0], "nom": ligne[1], "role": ligne[2]}}


@app.get("/auth/moi")
def moi(u: dict = Depends(utilisateur_courant)):
    return {"identifiant": u["sub"], "nom": u["nom"], "role": u["role"]}


@app.get("/auth/verifier")
def verifier(response: Response, u: dict = Depends(utilisateur_courant)):
    """Appelée par Nginx (auth_request) : 200 = accès autorisé, 401 = refusé."""
    response.headers["X-Utilisateur"] = u["sub"]
    return {"ok": True}


@app.get("/auth/utilisateurs")
def lister(_: dict = Depends(admin_requis)):
    with connexion() as conn:
        lignes = conn.execute(
            "SELECT identifiant, nom, role, actif, cree_le FROM utilisateurs ORDER BY cree_le").fetchall()
    return [{"identifiant": l[0], "nom": l[1], "role": l[2], "actif": l[3], "cree_le": l[4].isoformat()}
            for l in lignes]


@app.post("/auth/utilisateurs")
def creer_agent(a: NouvelAgent, _: dict = Depends(admin_requis)):
    with connexion() as conn:
        try:
            conn.execute(
                "INSERT INTO utilisateurs (identifiant, nom, role, mot_de_passe) VALUES (%s, %s, 'agent', %s)",
                (a.identifiant, a.nom.strip(), hacher(a.mot_de_passe)))
        except psycopg.errors.UniqueViolation:
            raise HTTPException(400, "Cet identifiant existe déjà")
    return {"message": f"Agent {a.identifiant} créé"}


@app.post("/auth/utilisateurs/{identifiant}/desactiver")
def desactiver(identifiant: str, _: dict = Depends(admin_requis)):
    if identifiant == "admin":
        raise HTTPException(400, "Le compte admin ne peut pas être désactivé")
    with connexion() as conn:
        r = conn.execute("UPDATE utilisateurs SET actif = FALSE WHERE identifiant = %s", (identifiant,))
        if r.rowcount == 0:
            raise HTTPException(404, "Utilisateur introuvable")
    return {"message": f"Agent {identifiant} désactivé"}
