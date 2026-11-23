import { useCallback, useEffect, useState } from "react";
import Logo from "./components/Logo.jsx";
import { api, auth } from "./api.js";
import Connexion from "./pages/Connexion.jsx";
import Agents from "./pages/Agents.jsx";
import TableauDeBord from "./pages/TableauDeBord.jsx";
import Comptes from "./pages/Comptes.jsx";
import Virements from "./pages/Virements.jsx";
import MobileMoney from "./pages/MobileMoney.jsx";

const ONGLETS = [
  { id: "accueil", libelle: "Tableau de bord", icone: "◧" },
  { id: "comptes", libelle: "Comptes", icone: "◉" },
  { id: "virements", libelle: "Virements", icone: "⇄" },
  { id: "momo", libelle: "Mobile Money", icone: "▣" },
  { id: "agents", libelle: "Agents", icone: "☰", admin: true },
];

export default function App() {
  const [utilisateur, setUtilisateur] = useState(auth.session());

  useEffect(() => {
    auth.quandDeconnecte(() => setUtilisateur(null));
  }, []);

  if (!utilisateur) {
    return (
      <Connexion
        connecte={(s) => {
          auth.ouvrir(s);
          setUtilisateur(s);
        }}
      />
    );
  }
  return (
    <Espace
      utilisateur={utilisateur}
      deconnecter={() => {
        auth.fermer();
        setUtilisateur(null);
      }}
    />
  );
}

function Espace({ utilisateur, deconnecter }) {
  const [onglet, setOnglet] = useState("accueil");
  const [donnees, setDonnees] = useState({ comptes: [], virements: [], operations: [] });
  const [enLigne, setEnLigne] = useState(null);
  const [chargement, setChargement] = useState(true);

  // Recharge toutes les données depuis les 3 microservices
  const actualiser = useCallback(async () => {
    setChargement(true);
    const [statut, comptes, virements, operations] = await Promise.allSettled([
      api.statut(),
      api.listerComptes(),
      api.historiqueVirements(),
      api.operations(),
    ]);
    setEnLigne(statut.status === "fulfilled");
    setDonnees({
      comptes: comptes.status === "fulfilled" ? comptes.value : [],
      virements: virements.status === "fulfilled" ? virements.value : [],
      operations: operations.status === "fulfilled" ? operations.value : [],
    });
    setChargement(false);
  }, []);

  useEffect(() => {
    actualiser();
  }, [actualiser]);

  const pages = {
    accueil: <TableauDeBord donnees={donnees} chargement={chargement} aller={setOnglet} />,
    comptes: <Comptes comptes={donnees.comptes} actualiser={actualiser} />,
    virements: <Virements comptes={donnees.comptes} virements={donnees.virements} actualiser={actualiser} />,
    momo: <MobileMoney comptes={donnees.comptes} operations={donnees.operations} actualiser={actualiser} />,
    agents: <Agents />,
  };
  const onglets = ONGLETS.filter((o) => !o.admin || utilisateur.role === "admin");

  return (
    <div className="appli">
      <aside className="barre">
        <Logo />
        <p className="slogan">Banque &amp; Mobile Money</p>
        <nav>
          {onglets.map((o) => (
            <button
              key={o.id}
              className={`nav-lien ${onglet === o.id ? "actif" : ""}`}
              onClick={() => setOnglet(o.id)}
            >
              <span className="nav-icone" aria-hidden>{o.icone}</span>
              {o.libelle}
            </button>
          ))}
        </nav>
        <div className="utilisateur">
          <div>
            <strong>{utilisateur.nom}</strong>
            <span>{utilisateur.role === "admin" ? "Administrateur" : "Agent"} · {utilisateur.identifiant}</span>
          </div>
          <button className="bouton-sortie" onClick={deconnecter} title="Se déconnecter">⏻</button>
        </div>
        <div className="barre-pied">
          <span className={`pastille ${enLigne ? "verte" : enLigne === false ? "rouge" : ""}`} />
          {enLigne === null ? "Connexion…" : enLigne ? "Plateforme en ligne" : "Plateforme injoignable"}
        </div>
      </aside>

      <main className="contenu">
        <header className="entete">
          <h1>{ONGLETS.find((o) => o.id === onglet).libelle}</h1>
          <button className="bouton secondaire" onClick={actualiser} disabled={chargement}>
            {chargement ? "Chargement…" : "↻ Actualiser"}
          </button>
        </header>
        {pages[onglet]}
        <footer className="pied">
          Legrand$ · Projet DevOps — Docker, Nginx, FastAPI, PostgreSQL, GitHub Actions, AWS EC2
        </footer>
      </main>
    </div>
  );
}
