import { useState } from "react";
import { Carte, Message, Statut, Vide } from "../components/Ui.jsx";
import { api, dateCourte, fcfa } from "../api.js";

export default function Virements({ comptes, virements, actualiser }) {
  const [form, setForm] = useState({ source: "", destination: "", montant: "" });
  const [message, setMessage] = useState(null);
  const [envoi, setEnvoi] = useState(false);

  const champ = (nom) => (e) => setForm({ ...form, [nom]: e.target.value });
  const compteSource = comptes.find((c) => c.numero === form.source);

  async function virer(e) {
    e.preventDefault();
    setEnvoi(true);
    setMessage(null);
    try {
      await api.virer(form.source, form.destination, Number(form.montant));
      setMessage({ type: "ok", texte: `Virement de ${fcfa(Number(form.montant))} effectué.` });
      setForm({ ...form, montant: "" });
      actualiser();
    } catch (err) {
      setMessage({ type: "erreur", texte: err.message });
      actualiser(); // l'échec est aussi historisé
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="grille-2 grille-form">
      <Carte titre="Nouveau virement">
        <form onSubmit={virer} className="formulaire">
          <label>
            Compte à débiter
            <select value={form.source} onChange={champ("source")} required>
              <option value="">Choisir…</option>
              {comptes.map((c) => (
                <option key={c.numero} value={c.numero}>{c.numero} — {c.titulaire}</option>
              ))}
            </select>
          </label>
          {compteSource && <p className="aide">Solde disponible : <strong>{fcfa(compteSource.solde)}</strong></p>}
          <label>
            Compte à créditer
            <select value={form.destination} onChange={champ("destination")} required>
              <option value="">Choisir…</option>
              {comptes
                .filter((c) => c.numero !== form.source)
                .map((c) => (
                  <option key={c.numero} value={c.numero}>{c.numero} — {c.titulaire}</option>
                ))}
            </select>
          </label>
          <label>
            Montant (FCFA)
            <input type="number" min="1" step="1" value={form.montant} onChange={champ("montant")} required />
          </label>
          <button className="bouton" disabled={envoi}>{envoi ? "Envoi…" : "Effectuer le virement"}</button>
          <Message message={message} />
          <p className="aide">
            Le débit et le crédit se font dans une seule transaction PostgreSQL : soit les deux réussissent, soit rien ne bouge.
          </p>
        </form>
      </Carte>

      <Carte titre={`Historique (${virements.length})`}>
        {virements.length === 0 ? (
          <Vide texte="Aucun virement." />
        ) : (
          <div className="table-defile">
            <table>
              <thead>
                <tr><th>Date</th><th>De → Vers</th><th className="num">Montant</th><th>Statut</th></tr>
              </thead>
              <tbody>
                {virements.map((v) => (
                  <tr key={v.id} title={v.motif || ""}>
                    <td className="sous">{dateCourte(v.date)}</td>
                    <td><code>{v.source}</code> → <code>{v.destination}</code></td>
                    <td className="num">{fcfa(v.montant)}</td>
                    <td>
                      <Statut valeur={v.statut} />
                      {v.motif && <span className="motif">{v.motif}</span>}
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
