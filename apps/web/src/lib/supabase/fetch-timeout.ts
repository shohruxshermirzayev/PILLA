/**
 * Supabase mijozlari (REST, RPC, Auth) uchun so'rov vaqti chegarasi (audit M1, docs/deploy/PRE-PRODUCTION-AUDIT-2026-12-08.md §13).
 *
 * Baza yoki shlyuz javob bermasa (masalan, `docker pause`), supabase-js so'rovi cheksiz kutadi va kirishli sahifa osilib
 * qoladi. Chegara o'tgach so'rov `AbortError`/`TimeoutError` bilan tugaydi: sahifa xato chegarasini (`error.tsx`) ko'rsatadi,
 * server amallari esa odatdagi «failed» javobini qaytaradi.
 *
 * 10 s: PostgREST'da `authenticated` rolining `statement_timeout` (8 s) dan biroz ko'p — sekin, lekin ishlayotgan so'rov
 * bazaning o'zida to'xtaydi, bu chegara faqat «umuman javob yo'q» holatini yopadi. Katta fayllar supabase-js orqali emas,
 * to'g'ridan-to'g'ri `fetch` bilan yuklanadi (lib/projects/storage.ts va boshqalar) — ularga ta'sir qilmaydi.
 */
export const SUPABASE_FETCH_TIMEOUT_MS = 10_000;

/** `fetch` ustiga vaqt chegarasi; chaqiruvchining o'z `signal`i ham saqlanadi (qaysi biri avval bo'lsa). */
export function fetchWithTimeout(base: typeof fetch = fetch, timeoutMs: number = SUPABASE_FETCH_TIMEOUT_MS): typeof fetch {
  return (input, init) => {
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    return base(input, { ...init, signal });
  };
}
