import { useCallback, useEffect, useState } from "react";
import { Carte, Message, Vide } from "../components/Ui.jsx";
import { api, dateCourte } from "../api.js";

export default function Agents() {
  const [agents, setAgents] = useState([]);
  const [form, setForm] = useState({ identifiant: "", nom: "", mot_de_passe: "" });
  const [message, setMessage] = useState(null);
  const [envoi, setEnvoi] = useState(false);

  const charger = useCallback(async () => {
    try {
      setAgents(await api.utilisateurs());
    } catch (err) {
      setMessage({ type: "erreur", texte: err.message });
    }
  }, []);

  useEffect(() => {
    charger();
  }, [charger]);

  const champ = (nom) => (e) => setForm({ ...form, [nom]: e.target.value });

  async function creer(e) {
    e.preventDefault();
    setEnvoi(true);
    setMessage(null);
    try {
      const identifiant = form.identifiant.trim().toLowerCase();
      await api.creerAgent(identifiant, form.nom.trim(), form.mot_de_passe);
      setMessage({ type: "ok", texte: `Agent « ${identifiant} » créé. Communiquez-lui son mot de passe en main propre.` });
      setForm({ identifiant: "", nom: "", mot_de_passe: "" });
      charger();
    } catch (err) {
      setMessage({ type: "erreur", texte: err.message });
    } finally {
      setEnvoi(false);
    }
  }

  async function desactiver(identifiant) {
    try {
      await api.desactiverAgent(identifiant);
      charger();
    } catch (err) {
      setMessage({ type: "erreur", texte: err.message });
    }
  }

  return (
    <div className="grille-2 grille-form">
      <Carte titre="Nouvel agent">
        <form onSubmit={creer} className="formulaire">
          <label>
            Identifiant
            <input
              value={form.identifiant}
              onChange={champ("identifiant")}
              placeholder="prenom.nom"
              pattern="[a-zA-Z0-9._\-]{3,50}"
              title="3 à 50 caractères : lettres, chiffres, point, tiret"
              required
            />
          </label>
          <label>
            Nom complet
            <input value={form.nom} onChange={champ("nom")} minLength={2} maxLength={100} required />
          </label>
          <label>
            Mot de passe provisoire
            <input
              type="password"
              value={form.mot_de_passe}
              onChange={champ("mot_de_passe")}
              minLength={10}
              autoComplete="new-password"
              required
            />
          </label>
          <p className="aide">10 caractères minimum.</p>
          <button className="bouton" disabled={envoi}>{envoi ? "Création…" : "Créer l'agent"}</button>
          <Message message={message} />
        </form>
      </Carte>

      <Carte titre={`Utilisateurs (${agents.length})`}>
        {agents.length === 0 ? (
          <Vide texte="Aucun utilisateur." />
        ) : (
          <div className="table-defile">
            <table>
              <thead>
                <tr><th>Identifiant</th><th>Nom</th><th>Rôle</th><th>Créé le</th><th>État</th></tr>
              </thead>
              <tbody>
                {agents.map((a) => (
                  <tr key={a.identifiant}>
                    <td><code>{a.identifiant}</code></td>
                    <td>{a.nom}</td>
                    <td>{a.role === "admin" ? "Administrateur" : "Agent"}</td>
                    <td className="sous">{dateCourte(a.cree_le)}</td>
                    <td>
                      {a.actif ? (
                        a.role === "admin" ? (
                          <span className="badge badge-ok">Actif</span>
                        ) : (
                          <button className="lien danger" onClick={() => desactiver(a.identifiant)}>
                            Désactiver
                          </button>
                        )
                      ) : (
                        <span className="badge badge-ko">Désactivé</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Carte>
    </div>
  );
}
