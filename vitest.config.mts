import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // "server-only" blocca l'import fuori dal server di Next: nei test lo neutralizziamo.
      "server-only": fileURLToPath(new URL("./tests/vuoto.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
