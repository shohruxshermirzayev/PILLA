// Testlar uchun muhit. Bu manzilga hech qachon ulanilmaydi: baza bilan ishlaydigan
// testlar jarayon ichidagi PostgreSQL dan foydalanadi (test-database.ts).
// Qiymat faqat muhit tekshiruvidan (src/config/env.ts) o'tish uchun kerak.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:1/pilla_test';
