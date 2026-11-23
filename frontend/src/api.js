// Tous les appels passent par la passerelle Nginx (même adresse que l'interface).
// Exemple : fetch("/comptes") -> Nginx -> conteneur "comptes".

async function requete(chemin, options = {}) {
  const reponse = await fetch(chemin, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  let donnees = null;
  try {
    donnees = await reponse.json();
  } catch {
    donnees = null;
  }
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
