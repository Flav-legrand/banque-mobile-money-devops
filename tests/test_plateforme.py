"""Tests d'intégration : on teste la plateforme COMPLÈTE à travers la passerelle,
exactement comme un vrai client. Lancés automatiquement par le pipeline CI."""
import os
import uuid
import httpx

URL = os.environ.get("URL_PLATEFORME", "http://localhost:8090")


def nouveau_compte(solde):
    numero = "T" + uuid.uuid4().hex[:8].upper()  # numéro unique à chaque test
    r = httpx.post(f"{URL}/comptes", json={"numero": numero, "titulaire": "Test", "solde_initial": solde})
    assert r.status_code == 200
    return numero


def solde(numero):
    return httpx.get(f"{URL}/comptes/{numero}").json()["solde"]


def test_accueil():
    assert httpx.get(f"{URL}/").status_code == 200


def test_statut():
    r = httpx.get(f"{URL}/statut")
    assert r.status_code == 200
    assert r.json()["statut"] == "ok"


def test_interface_legrand():
    # L'interface React est servie à la racine par la passerelle
    r = httpx.get(f"{URL}/")
    assert "Legrand$" in r.text
    assert '<div id="root">' in r.text


def test_liste_comptes():
    numero = nouveau_compte(1500)
    r = httpx.get(f"{URL}/comptes")
    assert r.status_code == 200
    assert any(c["numero"] == numero and c["solde"] == 1500 for c in r.json())


def test_virement_reussi():
    a, b = nouveau_compte(10000), nouveau_compte(0)
    r = httpx.post(f"{URL}/virements", json={"source": a, "destination": b, "montant": 4000})
    assert r.status_code == 200
    assert solde(a) == 6000 and solde(b) == 4000


def test_virement_solde_insuffisant():
    a, b = nouveau_compte(100), nouveau_compte(0)
    r = httpx.post(f"{URL}/virements", json={"source": a, "destination": b, "montant": 5000})
    assert r.status_code == 400
    assert solde(a) == 100  # rien n'a bougé (atomicité)


def test_routes_internes_bloquees():
    r = httpx.post(f"{URL}/interne/credit", json={"numero": "CG001", "montant": 1000000})
    assert r.status_code == 403


def test_depot_idempotent():
    c = nouveau_compte(0)
    ref = "MTN-" + uuid.uuid4().hex[:8]
    corps = {"reference": ref, "telephone": "069000000", "compte": c, "montant": 5000}
    httpx.post(f"{URL}/depots", json=corps)
    httpx.post(f"{URL}/depots", json=corps)  # doublon
    assert solde(c) == 5000  # crédité UNE seule fois


def test_retrait_avec_frais():
    c = nouveau_compte(10000)
    r = httpx.post(f"{URL}/retraits", json={"reference": "AIR-" + uuid.uuid4().hex[:8],
                                           "telephone": "055000000", "compte": c, "montant": 1000})
    assert r.status_code == 200
    assert solde(c) == 8990  # 1000 + 1 % de frais


def test_numero_invalide():
    c = nouveau_compte(0)
    r = httpx.post(f"{URL}/depots", json={"reference": "X-" + uuid.uuid4().hex[:8],
                                         "telephone": "12345", "compte": c, "montant": 100})
    assert r.status_code == 400
