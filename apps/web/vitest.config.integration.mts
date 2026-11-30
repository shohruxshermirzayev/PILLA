import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Server kodi haqiqiy Supabase bilan (Auth, REST API, baza): ro'yxatdan o'tish, kirish, chiqish, seansni
// yangilash. Ishlab turgan Supabase va `SUPABASE_API_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`,
// `SUPABASE_DB_URL` kerak (supabase/README.md); berilmagan bo'lsa testlar o'tkazib yuboriladi.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
