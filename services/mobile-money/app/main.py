"""Service MOBILE MONEY : simule la passerelle avec les opérateurs du Congo.
  - DÉPÔT   : Mobile Money  ->  compte bancaire   (le client envoie depuis son téléphone)
  - RETRAIT : compte bancaire ->  Mobile Money    (la banque envoie vers le téléphone)
Opérateurs simulés : MTN MoMo (numéros 06...) et Airtel Money (numéros 05...)."""
import os
import re
import httpx
import psycopg
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

DB_URL = os.environ["DATABASE_URL"]
URL_COMPTES = os.environ["URL_COMPTES"]
FRAIS = 0.01          # 1 % de frais sur les retraits vers Mobile Money

app = FastAPI(title="Service Mobile Money")

def connexion():
    return psycopg.connect(DB_URL)

@app.on_event("startup")
def creer_table():
    with connexion() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS operations_momo (
                reference   VARCHAR(40) PRIMARY KEY,   -- UNIQUE : empêche le double traitement
                type        VARCHAR(10) NOT NULL,      -- DEPOT ou RETRAIT
                operateur   VARCHAR(10) NOT NULL,      -- MTN ou AIRTEL
                telephone   VARCHAR(15) NOT NULL,
                compte      VARCHAR(20) NOT NULL,
                montant     NUMERIC(15,2) NOT NULL,
                frais       NUMERIC(15,2) NOT NULL DEFAULT 0,
                statut      VARCHAR(10) NOT NULL,
                date        TIMESTAMP DEFAULT NOW()
            )""")

def operateur(telephone: str) -> str:
    """Reconnaît l'opérateur à partir du numéro (format congolais : 9 chiffres)."""
    if not re.fullmatch(r"0[56]\d{7}", telephone):
        raise HTTPException(400, "Numéro invalide (format attendu : 06XXXXXXX ou 05XXXXXXX)")
    return "MTN" if telephone.startswith("06") else "AIRTEL"

class Operation(BaseModel):
    reference: str        # identifiant unique fourni par l'opérateur
    telephone: str
    compte: str
    montant: float

def deja_traitee(ref: str):
    with connexion() as conn:
        return conn.execute("SELECT type, statut FROM operations_momo WHERE reference = %s", (ref,)).fetchone()

def enregistrer(o, type_, op, frais, statut):
    with connexion() as conn:
        conn.execute(
            "INSERT INTO operations_momo (reference, type, operateur, telephone, compte, montant, frais, statut) "
            "VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
            (o.reference, type_, op, o.telephone, o.compte, o.montant, frais, statut))

@app.get("/sante")
def sante():
    return {"statut": "ok", "service": "mobile-money"}

@app.post("/depots")
def depot(o: Operation):
    op = operateur(o.telephone)
    # IDEMPOTENCE : si l'opérateur renvoie 2 fois la même notification, on ne crédite qu'UNE fois
    if (ancien := deja_traitee(o.reference)):
        return {"message": "Opération déjà traitée", "reference": o.reference, "statut": ancien[1]}
    r = httpx.post(f"{URL_COMPTES}/interne/credit", json={"numero": o.compte, "montant": o.montant}, timeout=5)
    statut = "REUSSI" if r.status_code == 200 else "ECHOUE"
    enregistrer(o, "DEPOT", op, 0, statut)
    if statut == "ECHOUE":
        raise HTTPException(r.status_code, r.json().get("detail"))
    return {"message": f"Dépôt {op} réussi", "reference": o.reference, "montant": o.montant}

@app.post("/retraits")
def retrait(o: Operation):
    op = operateur(o.telephone)
    if (ancien := deja_traitee(o.reference)):
        return {"message": "Opération déjà traitée", "reference": o.reference, "statut": ancien[1]}
    frais = round(o.montant * FRAIS, 2)
    r = httpx.post(f"{URL_COMPTES}/interne/debit", json={"numero": o.compte, "montant": o.montant + frais}, timeout=5)
    statut = "REUSSI" if r.status_code == 200 else "ECHOUE"
    enregistrer(o, "RETRAIT", op, frais, statut)
    if statut == "ECHOUE":
        raise HTTPException(r.status_code, r.json().get("detail"))
    # Ici, en vrai, on appellerait l'API de MTN / Airtel pour envoyer l'argent au téléphone
    return {"message": f"Retrait vers {op} réussi", "reference": o.reference,
            "montant": o.montant, "frais": frais, "total_debite": o.montant + frais}

@app.get("/operations")
def operations():
    with connexion() as conn:
        lignes = conn.execute(
            "SELECT reference, type, operateur, telephone, compte, montant, frais, statut, date "
            "FROM operations_momo ORDER BY date DESC").fetchall()
    cles = ["reference", "type", "operateur", "telephone", "compte", "montant", "frais", "statut", "date"]
    return [dict(zip(cles, [*l[:5], float(l[5]), float(l[6]), l[7], l[8].isoformat()])) for l in lignes]
