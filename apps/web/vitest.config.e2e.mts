import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Yig'ilgan ilovani (`next build` natijasi) haqiqiy server sifatida ishga tushirib tekshiradi.
// Avval `pnpm build` bajarilgan bo'lishi kerak.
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
    include: ["tests/e2e/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 90_000,
  },
});
