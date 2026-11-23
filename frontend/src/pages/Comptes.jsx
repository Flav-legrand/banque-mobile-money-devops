import { useState } from "react";
import { Carte, Message, Vide } from "../components/Ui.jsx";
import { api, fcfa } from "../api.js";

export default function Comptes({ comptes, actualiser }) {
  const [form, setForm] = useState({ numero: "", titulaire: "", solde: "" });
  const [message, setMessage] = useState(null);
  const [recherche, setRecherche] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const champ = (nom) => (e) => setForm({ ...form, [nom]: e.target.value });

  async function creer(e) {
    e.preventDefault();
    setEnvoi(true);
    setMessage(null);
    try {
      const numero = form.numero.trim().toUpperCase();
      await api.creerCompte(numero, form.titulaire.trim(), Number(form.solde || 0));
      setMessage({ type: "ok", texte: `Compte ${numero} ouvert pour ${form.titulaire.trim()}.` });
      setForm({ numero: "", titulaire: "", solde: "" });
      actualiser();
    } catch (err) {
      setMessage({ type: "erreur", texte: err.message });
    } finally {
      setEnvoi(false);
    }
  }

  const filtre = recherche.trim().toLowerCase();
  const visibles = comptes.filter(
    (c) => !filtre || c.numero.toLowerCase().includes(filtre) || c.titulaire.toLowerCase().includes(filtre)
  );

  return (
    <div className="grille-2 grille-form">
      <Carte titre="Ouvrir un compte">
        <form onSubmit={creer} className="formulaire">
          <label>
            Numéro de compte
            <input value={form.numero} onChange={champ("numero")} placeholder="CG001" maxLength={20} required />
          </label>
          <label>
            Titulaire
            <input value={form.titulaire} onChange={champ("titulaire")} placeholder="Nom et prénom" maxLength={100} required />
          </label>
          <label>
            Solde initial (FCFA)
            <input type="number" min="0" step="1" value={form.solde} onChange={champ("solde")} placeholder="0" />
          </label>
          <button className="bouton" disabled={envoi}>{envoi ? "Ouverture…" : "Ouvrir le compte"}</button>
          <Message message={message} />
        </form>
      </Carte>

      <Carte
        titre={`Comptes (${comptes.length})`}
        action={
          <input
            className="recherche"
            placeholder="Rechercher…"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
          />
        }
      >
        {visibles.length === 0 ? (
          <Vide texte="Aucun compte." />
        ) : (
          <div className="table-defile">
            <table>
              <thead>
                <tr><th>Numéro</th><th>Titulaire</th><th className="num">Solde</th></tr>
              </thead>
              <tbody>
                {visibles.map((c) => (
                  <tr key={c.numero}>
                    <td><code>{c.numero}</code></td>
                    <td>{c.titulaire}</td>
                    <td className="num"><strong>{fcfa(c.solde)}</strong></td>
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
