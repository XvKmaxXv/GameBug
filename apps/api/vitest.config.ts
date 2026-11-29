import { fileURLToPath } from "node:url";
import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [swc.vite({ module: { type: "es6" } })],
  resolve: {
    alias: {
      // Nos testes, usa o código-fonte do pacote compartilhado, sem precisar de build.
      "@gamebug/shared": fileURLToPath(new URL("../../packages/shared/src/index.ts", import.meta.url)),
    },
  },
  test: {
    include: ["test/**/*.spec.ts"],
    environment: "node",
    globalSetup: ["test/setup.ts"],
    // Os testes e2e compartilham o banco de teste: um arquivo de cada vez.
    fileParallelism: false,
    hookTimeout: 30_000,
  },
});
