import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@gamebug/shared": fileURLToPath(new URL("../../packages/shared/src/index.ts", import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      // Segunda entrada: o minijogo, servido em /player/index.html e carregado num iframe pela tela do jogo.
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        player: fileURLToPath(new URL("./player/index.html", import.meta.url)),
      },
    },
  },
  server: {
    // A página /docs lê os markdown de docs/produto, na raiz do repositório.
    fs: { allow: [repoRoot] },
    proxy: { "/api": "http://localhost:3000" },
  },
});
