import { defineConfig } from 'drizzle-kit';

// `db:migrate` bazaga ulanadi, shuning uchun repozitoriy ildizidagi .env o'qiladi.
// `db:generate` bazasiz ishlaydi: faqat sxema fayllarini oldingi holat bilan solishtiradi.
try {
  process.loadEnvFile('../../.env');
} catch {
  // .env yo'q bo'lsa muhit o'zgaruvchilari tashqaridan berilgan deb hisoblanadi.
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/database/schema/index.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
  strict: true,
  verbose: true,
});
