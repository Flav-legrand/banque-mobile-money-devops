import { Carte, Operateur, Statut, Vide } from "../components/Ui.jsx";
import { dateCourte, fcfa } from "../api.js";

function Indicateur({ libelle, valeur, detail, accent }) {
  return (
    <div className={`indicateur ${accent || ""}`}>
      <span className="indicateur-libelle">{libelle}</span>
      <strong className="indicateur-valeur">{valeur}</strong>
      {detail && <span className="indicateur-detail">{detail}</span>}
    </div>
  );
}

export default function TableauDeBord({ donnees, chargement, aller }) {
  const { comptes, virements, operations } = donnees;
  const totalDepots = comptes.reduce((s, c) => s + c.solde, 0);
  const virementsReussis = virements.filter((v) => v.statut === "REUSSI");
  const volumeVirements = virementsReussis.reduce((s, v) => s + v.montant, 0);
  const momoReussies = operations.filter((o) => o.statut === "REUSSI");
  const frais = momoReussies.reduce((s, o) => s + o.frais, 0);
  const mtn = momoReussies.filter((o) => o.operateur === "MTN").length;

  return (
    <>
      <div className="grille-indicateurs">
        <Indicateur libelle="Comptes ouverts" valeur={comptes.length} detail="clients Legrand$" />
        <Indicateur libelle="Dépôts totaux" valeur={fcfa(totalDepots)} detail="somme des soldes" accent="or" />
        <Indicateur
          libelle="Virements réussis"
          valeur={virementsReussis.length}
          detail={`${fcfa(volumeVirements)} transférés`}
        />
        <Indicateur
          libelle="Opérations Mobile Money"
          valeur={momoReussies.length}
          detail={`${mtn} MTN · ${momoReussies.length - mtn} Airtel · ${fcfa(frais)} de frais`}
          accent="vert"
        />
      </div>

      <div className="grille-2">
        <Carte
          titre="Derniers virements"
          action={<button className="lien" onClick={() => aller("virements")}>Tout voir →</button>}
        >
          {virements.length === 0 ? (
            <Vide texte={chargement ? "Chargement…" : "Aucun virement pour l'instant."} />
          ) : (
            <ul className="liste">
              {virements.slice(0, 5).map((v) => (
                <li key={v.id}>
                  <div>
                    <strong>{v.source} → {v.destination}</strong>
                    <span className="sous">{dateCourte(v.date)}</span>
                  </div>
                  <div className="droite">
                    <strong>{fcfa(v.montant)}</strong>
                    <Statut valeur={v.statut} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Carte>

        <Carte
          titre="Dernières opérations Mobile Money"
          action={<button className="lien" onClick={() => aller("momo")}>Tout voir →</button>}
        >
          {operations.length === 0 ? (
            <Vide texte={chargement ? "Chargement…" : "Aucune opération pour l'instant."} />
          ) : (
            <ul className="liste">
              {operations.slice(0, 5).map((o) => (
                <li key={o.reference}>
                  <div>
                    <strong>{o.type === "DEPOT" ? "Dépôt" : "Retrait"} · {o.compte}</strong>
                    <span className="sous"><Operateur nom={o.operateur} /> {o.telephone}</span>
                  </div>
                  <div className="droite">
                    <strong className={o.type === "DEPOT" ? "positif" : "negatif"}>
                      {o.type === "DEPOT" ? "+" : "−"}{fcfa(o.montant)}
                    </strong>
                    <Statut valeur={o.statut} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Carte>
      </div>
    </>
  );
}
