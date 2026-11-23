import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// En développement (npm run dev), les appels d'API sont envoyés
// à la passerelle Nginx lancée par docker compose (port 8090).
const passerelle = "http://localhost:8090";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/comptes": passerelle,
      "/virements": passerelle,
      "/depots": passerelle,
      "/retraits": passerelle,
      "/operations": passerelle,
      "/statut": passerelle,
    },
  },
});
