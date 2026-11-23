// Logo de la marque Legrand : le nom, puis la carte du Congo à droite.
// La carte est une silhouette simplifiée de la République du Congo,
// avec une étoile à l'emplacement de Brazzaville.
export default function Logo({ taille = 34 }) {
  return (
    <div className="logo" aria-label="Legrand$">
      <span className="logo-nom" style={{ fontSize: taille }}>
        Legrand<span className="logo-dollar">$</span>
      </span>
      <svg
        className="logo-carte"
        viewBox="0 0 100 122"
        height={taille * 1.35}
        role="img"
        aria-label="Carte du Congo"
      >
        <defs>
          <linearGradient id="drapeau" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#009543" />
            <stop offset="0.45" stopColor="#009543" />
            <stop offset="0.45" stopColor="#fbde4a" />
            <stop offset="0.6" stopColor="#fbde4a" />
            <stop offset="0.6" stopColor="#dc241f" />
            <stop offset="1" stopColor="#dc241f" />
          </linearGradient>
        </defs>
        <path
          d="M56 2 L74 4 L86 14 L90 30 L83 44 L80 59 L72 71 L68 84 L61 94 L53 100
             L45 107 L35 112 L25 119 L17 113 L9 104 L15 95 L25 92 L30 84 L28 74
             L35 64 L45 57 L50 44 L47 30 L50 15 Z"
          fill="url(#drapeau)"
          stroke="#f2c14e"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M59 93 l2.2 4.6 5 .6 -3.7 3.4 1 5 -4.5 -2.5 -4.5 2.5 1 -5 -3.7 -3.4 5 -.6 z"
          fill="#ffffff"
          stroke="#0b3d2e"
          strokeWidth="1"
        />
      </svg>
    </div>
  );
}
