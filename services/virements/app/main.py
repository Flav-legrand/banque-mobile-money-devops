"""Service VIREMENTS : reçoit une demande de virement, demande au service
COMPTES de déplacer l'argent, puis garde l'historique de chaque virement."""
import os
import httpx
import psycopg
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

DB_URL = os.environ["DATABASE_URL"]
URL_COMPTES = os.environ["URL_COMPTES"]   # ex : http://comptes:8000  (nom du conteneur !)

app = FastAPI(title="Service Virements")

def connexion():
    return psycopg.connect(DB_URL)

@app.on_event("startup")
def creer_table():
    with connexion() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS virements (
                id          SERIAL PRIMARY KEY,
                source      VARCHAR(20) NOT NULL,
                destination VARCHAR(20) NOT NULL,
                montant     NUMERIC(15,2) NOT NULL,
                statut      VARCHAR(10) NOT NULL,       -- REUSSI ou ECHOUE
                motif       TEXT,
                date        TIMESTAMP DEFAULT NOW()
            )""")

class DemandeVirement(BaseModel):
    source: str
    destination: str
    montant: float

def historiser(d, statut, motif=None):
    with connexion() as conn:
        conn.execute(
            "INSERT INTO virements (source, destination, montant, statut, motif) VALUES (%s,%s,%s,%s,%s)",
            (d.source, d.destination, d.montant, statut, motif))

@app.get("/sante")
def sante():
    return {"statut": "ok", "service": "virements"}

@app.post("/virements")
def faire_virement(d: DemandeVirement):
    # Appel HTTP d'un microservice à un autre
    r = httpx.post(f"{URL_COMPTES}/interne/transfert", json=d.model_dump(), timeout=5)
    if r.status_code != 200:
        motif = r.json().get("detail", "Erreur")
        historiser(d, "ECHOUE", motif)
        raise HTTPException(r.status_code, motif)
    historiser(d, "REUSSI")
    return {"message": "Virement réussi", **d.model_dump()}

@app.get("/virements")
def historique():
    with connexion() as conn:
        lignes = conn.execute(
            "SELECT id, source, destination, montant, statut, motif, date FROM virements ORDER BY id DESC").fetchall()
    return [{"id": l[0], "source": l[1], "destination": l[2], "montant": float(l[3]),
             "statut": l[4], "motif": l[5], "date": l[6].isoformat()} for l in lignes]
