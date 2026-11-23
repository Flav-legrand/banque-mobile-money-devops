import { useState } from "react";
import { Carte, Message, Operateur, Statut, Vide } from "../components/Ui.jsx";
import { api, dateCourte, fcfa, nouvelleReference, operateurDe } from "../api.js";

const FRAIS = 0.01; // identique au service mobile-money (1 % sur les retraits)

export default function MobileMoney({ comptes, operations, actualiser }) {
  const [type, setType] = useState("DEPOT");
  const [form, setForm] = useState({ telephone: "", compte: "", montant: "" });
  const [message, setMessage] = useState(null);
  const [envoi, setEnvoi] = useState(false);

  const champ = (nom) => (e) => setForm({ ...form, [nom]: e.target.value });
  const operateur = operateurDe(form.telephone);
  const montant = Number(form.montant || 0);
  const frais = type === "RETRAIT" ? Math.round(montant * FRAIS * 100) / 100 : 0;

  async function valider(e) {
    e.preventDefault();
    setEnvoi(true);
    setMessage(null);
    const op = {
      reference: nouvelleReference(operateur),
      telephone: form.telephone,
      compte: form.compte,
      montant,
    };
    try {
      const r = type === "DEPOT" ? await api.deposer(op) : await api.retirer(op);
      setMessage({ type: "ok", texte: `${r.message} — réf. ${r.reference}` });
      setForm({ ...form, montant: "" });
    } catch (err) {
      setMessage({ type: "erreur", texte: err.message });
    } finally {
      setEnvoi(false);
      actualiser();
    }
  }

  return (
    <div className="grille-2 grille-form">
      <Carte titre="Opération Mobile Money">
        <div className="bascule">
          <button className={type === "DEPOT" ? "actif" : ""} onClick={() => setType("DEPOT")}>
            Dépôt (téléphone → compte)
          </button>
          <button className={type === "RETRAIT" ? "actif" : ""} onClick={() => setType("RETRAIT")}>
            Retrait (compte → téléphone)
          </button>
        </div>
        <form onSubmit={valider} className="formulaire">
          <label>
            Numéro de téléphone
            <input
              value={form.telephone}
              onChange={champ("telephone")}
              placeholder="06XXXXXXX ou 05XXXXXXX"
              inputMode="numeric"
              maxLength={9}
              required
            />
          </label>
          <p className="aide">
            Opérateur : {operateur ? <Operateur nom={operateur} /> : "MTN (06…) ou Airtel (05…)"}
          </p>
          <label>
            Compte bancaire
            <select value={form.compte} onChange={champ("compte")} required>
              <option value="">Choisir…</option>
              {comptes.map((c) => (
                <option key={c.numero} value={c.numero}>{c.numero} — {c.titulaire} ({fcfa(c.solde)})</option>
              ))}
            </select>
          </label>
          <label>
            Montant (FCFA)
            <input type="number" min="1" step="1" value={form.montant} onChange={champ("montant")} required />
          </label>
          {type === "RETRAIT" && montant > 0 && (
            <p className="aide">
              Frais (1 %) : <strong>{fcfa(frais)}</strong> · Total débité : <strong>{fcfa(montant + frais)}</strong>
            </p>
          )}
          <button className="bouton" disabled={envoi || !operateur}>
            {envoi ? "Traitement…" : type === "DEPOT" ? "Créditer le compte" : "Envoyer vers le téléphone"}
          </button>
          <Message message={message} />
        </form>
      </Carte>

      <Carte titre={`Opérations (${operations.length})`}>
        {operations.length === 0 ? (
          <Vide texte="Aucune opération." />
        ) : (
          <div className="table-defile">
            <table>
              <thead>
                <tr><th>Date</th><th>Type</th><th>Opérateur</th><th>Compte</th><th className="num">Montant</th><th>Statut</th></tr>
              </thead>
              <tbody>
                {operations.map((o) => (
                  <tr key={o.reference} title={`Réf. ${o.reference}`}>
                    <td className="sous">{dateCourte(o.date)}</td>
                    <td>{o.type === "DEPOT" ? "Dépôt" : "Retrait"}</td>
                    <td><Operateur nom={o.operateur} /> <span className="sous">{o.telephone}</span></td>
                    <td><code>{o.compte}</code></td>
                    <td className="num">
                      {fcfa(o.montant)}
                      {o.frais > 0 && <span className="motif">+ {fcfa(o.frais)} frais</span>}
                    </td>
                    <td><Statut valeur={o.statut} /></td>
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
