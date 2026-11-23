// Petits composants réutilisés sur toutes les pages
export function Carte({ titre, action, children, className = "" }) {
  return (
    <section className={`carte ${className}`}>
      {(titre || action) && (
        <header className="carte-entete">
          {titre && <h2>{titre}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Message({ message }) {
  if (!message) return null;
  return (
    <div className={`message message-${message.type}`} role="status">
      {message.texte}
    </div>
  );
}

export function Statut({ valeur }) {
  const ok = valeur === "REUSSI";
  return <span className={`badge ${ok ? "badge-ok" : "badge-ko"}`}>{ok ? "Réussi" : "Échoué"}</span>;
}

export function Operateur({ nom }) {
  return <span className={`badge badge-${nom === "MTN" ? "mtn" : "airtel"}`}>{nom === "MTN" ? "MTN MoMo" : "Airtel Money"}</span>;
}

export function Vide({ texte }) {
  return <p className="vide">{texte}</p>;
}
