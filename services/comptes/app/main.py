"""Service COMPTES : crée des comptes bancaires et consulte leur solde.
Étape 2 : les données sont dans PostgreSQL (elles survivent aux redémarrages)."""
import os
import psycopg
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

# L'adresse de la base vient d'une variable d'environnement (fournie par docker-compose)
DB_URL = os.environ["DATABASE_URL"]

app = FastAPI(title="Service Comptes")


def connexion():
    return psycopg.connect(DB_URL)


@app.on_event("startup")
def creer_table():
    with connexion() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS comptes (
                numero    VARCHAR(20) PRIMARY KEY,
                titulaire VARCHAR(100) NOT NULL,
                solde     NUMERIC(15,2) NOT NULL DEFAULT 0 CHECK (solde >= 0)
            )""")


class NouveauCompte(BaseModel):
    numero: str
    titulaire: str
    solde_initial: float = 0


@app.get("/sante")
def sante():
    return {"statut": "ok", "service": "comptes"}


@app.post("/comptes")
def creer_compte(c: NouveauCompte):
    with connexion() as conn:
        try:
            conn.execute(
                "INSERT INTO comptes (numero, titulaire, solde) VALUES (%s, %s, %s)",
                (c.numero, c.titulaire, c.solde_initial))
        except psycopg.errors.UniqueViolation:
            raise HTTPException(400, "Ce compte existe déjà")
    return {"message": "Compte créé", "numero": c.numero}


# ---------- Étape 8 : liste des comptes (utilisée par l'interface Legrand$) ----------
@app.get("/comptes")
def lister_comptes():
    with connexion() as conn:
        lignes = conn.execute(
            "SELECT numero, titulaire, solde FROM comptes ORDER BY numero").fetchall()
    return [{"numero": l[0], "titulaire": l[1], "solde": float(l[2])} for l in lignes]


@app.get("/comptes/{numero}")
def lire_compte(numero: str):
    with connexion() as conn:
        ligne = conn.execute(
            "SELECT numero, titulaire, solde FROM comptes WHERE numero = %s",
            (numero,)).fetchone()
    if ligne is None:
        raise HTTPException(404, "Compte introuvable")
    return {"numero": ligne[0], "titulaire": ligne[1], "solde": float(ligne[2])}


# ---------- Étape 3 : transfert atomique (appelé par le service virements) ----------
class Transfert(BaseModel):
    source: str
    destination: str
    montant: float


@app.post("/interne/transfert")
def transfert(t: Transfert):
    """Débit + crédit dans UNE SEULE transaction (ACID) :
    soit les deux réussissent, soit rien n'est fait (ROLLBACK)."""
    if t.montant <= 0:
        raise HTTPException(400, "Montant invalide")
    if t.source == t.destination:
        raise HTTPException(400, "Source et destination identiques")
    with connexion() as conn:  # le bloc 'with' = BEGIN ... COMMIT (ou ROLLBACK si erreur)
        # On VERROUILLE les deux comptes (FOR UPDATE) pour éviter deux virements simultanés
        lignes = conn.execute(
            "SELECT numero, solde FROM comptes WHERE numero IN (%s, %s) ORDER BY numero FOR UPDATE",
            (t.source, t.destination)).fetchall()
        soldes = {n: float(s) for n, s in lignes}
        if t.source not in soldes or t.destination not in soldes:
            raise HTTPException(404, "Compte source ou destination introuvable")
        if soldes[t.source] < t.montant:
            raise HTTPException(400, "Solde insuffisant")
        conn.execute("UPDATE comptes SET solde = solde - %s WHERE numero = %s", (t.montant, t.source))
        conn.execute("UPDATE comptes SET solde = solde + %s WHERE numero = %s", (t.montant, t.destination))
    return {"message": "Transfert effectué"}


# ---------- Étape 4 : crédit / débit simples (appelés par le service mobile-money) ----------
class Mouvement(BaseModel):
    numero: str
    montant: float


@app.post("/interne/credit")
def crediter(m: Mouvement):
    if m.montant <= 0:
        raise HTTPException(400, "Montant invalide")
    with connexion() as conn:
        r = conn.execute("UPDATE comptes SET solde = solde + %s WHERE numero = %s", (m.montant, m.numero))
        if r.rowcount == 0:
            raise HTTPException(404, "Compte introuvable")
    return {"message": "Compte crédité"}


@app.post("/interne/debit")
def debiter(m: Mouvement):
    if m.montant <= 0:
        raise HTTPException(400, "Montant invalide")
    with connexion() as conn:
        ligne = conn.execute("SELECT solde FROM comptes WHERE numero = %s FOR UPDATE", (m.numero,)).fetchone()
        if ligne is None:
            raise HTTPException(404, "Compte introuvable")
        if float(ligne[0]) < m.montant:
            raise HTTPException(400, "Solde insuffisant")
        conn.execute("UPDATE comptes SET solde = solde - %s WHERE numero = %s", (m.montant, m.numero))
    return {"message": "Compte débité"}
