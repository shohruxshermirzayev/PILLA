import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // Haqiqiy Supabase ustida barcha fayllar bitta bazadan foydalanadi. Har bir test o'z
    // tranzaksiyasida ishlaydi va oxirida bekor qilinadi; fayllar navbat bilan yuradi.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
