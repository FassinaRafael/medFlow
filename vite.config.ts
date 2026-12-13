import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      // Custom worker (src/sw.ts) for push + notification clicks; keeps precache and SPA fallback.
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      includeAssets: ["icons/icon.svg"],
      manifest: {
        name: "MedFlow — Assistente de Estudos & Rotina",
        short_name: "MedFlow",
        description:
          "Organização acadêmica multi-período, grade quinzenal, checklists de prática e revisão espaçada para Medicina.",
        theme_color: "#0F766E",
        background_color: "#F8FAFC",
        display: "standalone",
        orientation: "portrait",
        lang: "pt-BR",
        start_url: "/",
        icons: [
          {
            src: "/icons/icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable",
          },
        ],
      },
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
      },
    }),
  ],
});
