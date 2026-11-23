"""Tests d'intégration : on teste la plateforme COMPLÈTE à travers la passerelle,
exactement comme un vrai client. Lancés automatiquement par le pipeline CI."""
import os
import uuid
import httpx

URL = os.environ.get("URL_PLATEFORME", "http://localhost:8090")
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "ci_admin_test_only")


def connecter(identifiant, mot_de_passe):
    r = httpx.post(f"{URL}/auth/connexion", json={"identifiant": identifiant, "mot_de_passe": mot_de_passe})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['jeton']}"}


# Une seule connexion admin pour tous les tests (la connexion est limitée en débit)
ADMIN = connecter("admin", ADMIN_PASSWORD)
api = httpx.Client(base_url=URL, headers=ADMIN)


def nouveau_compte(solde):
    numero = "T" + uuid.uuid4().hex[:8].upper()  # numéro unique à chaque test
    r = api.post("/comptes", json={"numero": numero, "titulaire": "Test", "solde_initial": solde})
    assert r.status_code == 200
    return numero


def solde(numero):
    return api.get(f"/comptes/{numero}").json()["solde"]


# ---------- Interface et passerelle ----------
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


def test_routes_internes_bloquees():
    r = api.post("/interne/credit", json={"numero": "CG001", "montant": 1000000})
    assert r.status_code == 403


# ---------- Authentification ----------
def test_acces_refuse_sans_jeton():
    for chemin in ["/comptes", "/virements", "/operations"]:
        r = httpx.get(f"{URL}{chemin}")
        assert r.status_code == 401
        assert r.json()["detail"] == "Connexion requise"


def test_jeton_falsifie_refuse():
    r = httpx.get(f"{URL}/comptes", headers={"Authorization": "Bearer faux.jeton.signe"})
    assert r.status_code == 401


def test_mauvais_mot_de_passe():
    r = httpx.post(f"{URL}/auth/connexion", json={"identifiant": "admin", "mot_de_passe": "mauvais"})
    assert r.status_code == 401


def test_moi():
    r = api.get("/auth/moi")
    assert r.status_code == 200
    assert r.json()["role"] == "admin"


def test_agent_cree_par_admin_sans_droits_admin():
    identifiant = "agent-" + uuid.uuid4().hex[:6]
    mdp = "Agent-" + uuid.uuid4().hex
    r = api.post("/auth/utilisateurs", json={"identifiant": identifiant, "nom": "Agent Test", "mot_de_passe": mdp})
    assert r.status_code == 200
    agent = connecter(identifiant, mdp)
    # L'agent peut travailler...
    assert httpx.get(f"{URL}/comptes", headers=agent).status_code == 200
    # ...mais ne peut pas créer d'autres utilisateurs
    r = httpx.post(f"{URL}/auth/utilisateurs", headers=agent,
                   json={"identifiant": "pirate", "nom": "Pirate", "mot_de_passe": "x" * 12})
    assert r.status_code == 403
    # Désactivé par l'admin, il perd l'accès immédiatement
    assert api.post(f"/auth/utilisateurs/{identifiant}/desactiver").status_code == 200
    assert httpx.get(f"{URL}/comptes", headers=agent).status_code == 401


# ---------- Métier ----------
def test_liste_comptes():
    numero = nouveau_compte(1500)
    r = api.get("/comptes")
    assert r.status_code == 200
    assert any(c["numero"] == numero and c["solde"] == 1500 for c in r.json())


def test_virement_reussi():
    a, b = nouveau_compte(10000), nouveau_compte(0)
    r = api.post("/virements", json={"source": a, "destination": b, "montant": 4000})
    assert r.status_code == 200
    assert solde(a) == 6000 and solde(b) == 4000


def test_virement_solde_insuffisant():
    a, b = nouveau_compte(100), nouveau_compte(0)
    r = api.post("/virements", json={"source": a, "destination": b, "montant": 5000})
    assert r.status_code == 400
    assert solde(a) == 100  # rien n'a bougé (atomicité)


def test_depot_idempotent():
    c = nouveau_compte(0)
    ref = "MTN-" + uuid.uuid4().hex[:8]
    corps = {"reference": ref, "telephone": "069000000", "compte": c, "montant": 5000}
    api.post("/depots", json=corps)
    api.post("/depots", json=corps)  # doublon
    assert solde(c) == 5000  # crédité UNE seule fois


def test_retrait_avec_frais():
    c = nouveau_compte(10000)
    r = api.post("/retraits", json={"reference": "AIR-" + uuid.uuid4().hex[:8],
                                    "telephone": "055000000", "compte": c, "montant": 1000})
    assert r.status_code == 200
    assert solde(c) == 8990  # 1000 + 1 % de frais


def test_numero_invalide():
    c = nouveau_compte(0)
    r = api.post("/depots", json={"reference": "X-" + uuid.uuid4().hex[:8],
                                  "telephone": "12345", "compte": c, "montant": 100})
    assert r.status_code == 400
