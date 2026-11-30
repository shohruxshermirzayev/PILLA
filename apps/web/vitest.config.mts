import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Birlik testlari: server kodining Next.js'siz ishlaydigan qismi (muhit, salomatlik, Supabase mijozi).
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` brauzer kodiga import qilinganda yig'ishni to'xtatadi; testlar server muhitida yuradi.
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
  },
});
