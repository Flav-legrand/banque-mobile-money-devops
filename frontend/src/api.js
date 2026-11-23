// Tous les appels passent par la passerelle Nginx (même adresse que l'interface).
// Exemple : fetch("/comptes") -> Nginx -> (vérifie le jeton auprès de "auth") -> conteneur "comptes".

// ---------- Session (jeton JWT) ----------
const CLE_SESSION = "legrand-session";
let session = null;
try {
  session = JSON.parse(sessionStorage.getItem(CLE_SESSION));
} catch {
  session = null;
}
let surDeconnexion = () => {};

export const auth = {
  session: () => session,
  ouvrir(nouvelle) {
    session = nouvelle;
    try {
      sessionStorage.setItem(CLE_SESSION, JSON.stringify(nouvelle));
    } catch {
      /* stockage indisponible : la session reste en mémoire */
    }
  },
  fermer() {
    session = null;
    try {
      sessionStorage.removeItem(CLE_SESSION);
    } catch {
      /* rien à faire */
    }
  },
  quandDeconnecte(fn) {
    surDeconnexion = fn;
  },
};

async function requete(chemin, options = {}) {
  const entetes = { "Content-Type": "application/json" };
  if (session?.jeton) entetes.Authorization = `Bearer ${session.jeton}`;
  const reponse = await fetch(chemin, { headers: entetes, ...options });
  // Jeton expiré ou compte désactivé : retour à l'écran de connexion
  if (reponse.status === 401 && session && chemin !== "/auth/connexion") {
    auth.fermer();
    surDeconnexion();
  }
  let donnees = null;
  try {
    donnees = await reponse.json();
  } catch {
    donnees = null;
  }
  if (reponse.status === 429) throw new Error("Trop de tentatives : patientez une minute");
  if (!reponse.ok) {
    const detail = donnees?.detail;
    const message = Array.isArray(detail)
      ? "Champs invalides : vérifiez le formulaire"
      : detail || `Erreur ${reponse.status}`;
    throw new Error(message);
  }
  return donnees;
}

const envoyer = (chemin, corps) =>
  requete(chemin, { method: "POST", body: JSON.stringify(corps) });

export const api = {
  connexion: (identifiant, mot_de_passe) => envoyer("/auth/connexion", { identifiant, mot_de_passe }),
  utilisateurs: () => requete("/auth/utilisateurs"),
  creerAgent: (identifiant, nom, mot_de_passe) =>
    envoyer("/auth/utilisateurs", { identifiant, nom, mot_de_passe }),
  desactiverAgent: (identifiant) =>
    envoyer(`/auth/utilisateurs/${encodeURIComponent(identifiant)}/desactiver`, {}),
  statut: () => requete("/statut"),
  listerComptes: () => requete("/comptes"),
  lireCompte: (numero) => requete(`/comptes/${encodeURIComponent(numero)}`),
  creerCompte: (numero, titulaire, solde_initial) =>
    envoyer("/comptes", { numero, titulaire, solde_initial }),
  virer: (source, destination, montant) =>
    envoyer("/virements", { source, destination, montant }),
  historiqueVirements: () => requete("/virements"),
  deposer: (op) => envoyer("/depots", op),
  retirer: (op) => envoyer("/retraits", op),
  operations: () => requete("/operations"),
};

// Montants en francs CFA (XAF)
export const fcfa = (n) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n ?? 0) + " FCFA";

export const dateCourte = (iso) =>
  iso
    ? new Date(iso).toLocaleString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

// Reconnaît l'opérateur comme le fait le service mobile-money
export function operateurDe(telephone) {
  if (/^06\d{7}$/.test(telephone)) return "MTN";
  if (/^05\d{7}$/.test(telephone)) return "AIRTEL";
  return null;
}

// Référence unique (dans la vraie vie, elle est fournie par l'opérateur)
export function nouvelleReference(operateur) {
  const prefixe = operateur === "AIRTEL" ? "AIR" : "MTN";
  return `${prefixe}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;
}
