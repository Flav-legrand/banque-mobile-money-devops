import { useState } from "react";
import Logo from "../components/Logo.jsx";
import { Message } from "../components/Ui.jsx";
import { api } from "../api.js";

export default function Connexion({ connecte }) {
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [message, setMessage] = useState(null);
  const [envoi, setEnvoi] = useState(false);

  async function valider(e) {
    e.preventDefault();
    setEnvoi(true);
    setMessage(null);
    try {
      const r = await api.connexion(identifiant.trim().toLowerCase(), motDePasse);
      connecte({ jeton: r.jeton, ...r.utilisateur });
    } catch (err) {
      setMessage({ type: "erreur", texte: err.message });
      setMotDePasse("");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="ecran-connexion">
      <div className="boite-connexion">
        <div className="connexion-marque">
          <Logo taille={40} />
          <p className="slogan">Banque &amp; Mobile Money</p>
        </div>
        <form onSubmit={valider} className="formulaire">
          <h1>Espace agents</h1>
          <label>
            Identifiant
            <input
              value={identifiant}
              onChange={(e) => setIdentifiant(e.target.value)}
              autoComplete="username"
              autoFocus
              required
            />
          </label>
          <label>
            Mot de passe
            <input
              type="password"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          <button className="bouton" disabled={envoi}>{envoi ? "Connexion…" : "Se connecter"}</button>
          <Message message={message} />
        </form>
        <p className="aide">Accès réservé au personnel Legrand$. Session fermée à la fermeture de l'onglet.</p>
      </div>
    </div>
  );
}
