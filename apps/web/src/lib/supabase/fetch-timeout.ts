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

/**
 * Qisqa tanaffus: bir so'rov vaqti o'tgach, keyingi 5 s davomida Supabase'ga so'rovlar darhol `TimeoutError` bilan
 * tugaydi. Sahifa bir nechta so'rovni ketma-ket yuboradi (proxy, layout, sahifa) — tanaffussiz har biri 10 s kutadi
 * (lokal o'lchov: 4 sahifada ~47 s). Vaqt chegarasi yoki shlyuz xatosi (502/503/504) ishga tushiradi; boshqa HTTP xatolari va chaqiruvchi
 * bekor qilishi emas.
 * Holat jarayon ichida `globalThis`da: proxy (src/proxy.ts) va sahifalar alohida to'plamlarda (bundle) yig'iladi, lekin
 * bitta Node jarayonida ishlaydi — modul o'zgaruvchisi har to'plamda alohida bo'lardi. Boshqa web nusxalari o'zi aniqlaydi.
 */
export const SUPABASE_CIRCUIT_MS = 5_000;
const circuit = ((globalThis as { [key: symbol]: { openUntil: number } | undefined })[Symbol.for("pilla.supabase.circuit")] ??= { openUntil: 0 });

/** Testlar uchun: tanaffusni bekor qiladi. */
export function resetSupabaseCircuit(): void {
  circuit.openUntil = 0;
}

/** `fetch` ustiga vaqt chegarasi va qisqa tanaffus; chaqiruvchining o'z `signal`i ham saqlanadi (qaysi biri avval bo'lsa). */
export function fetchWithTimeout(base: typeof fetch = fetch, timeoutMs: number = SUPABASE_FETCH_TIMEOUT_MS, now: () => number = Date.now): typeof fetch {
  return async (input, init) => {
    if (now() < circuit.openUntil) throw new DOMException("supabase unavailable", "TimeoutError");
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    try {
      const response = await base(input, { ...init, signal });
      // Shlyuz xatosi: PostgREST/Auth bazaga ulana olmadi (masalan, ulanish hovuzi kutish vaqti) — xuddi javobsizlikdek.
      if (response.status === 502 || response.status === 503 || response.status === 504) circuit.openUntil = now() + SUPABASE_CIRCUIT_MS;
      return response;
    } catch (error) {
      if (timeout.aborted && !init?.signal?.aborted) circuit.openUntil = now() + SUPABASE_CIRCUIT_MS;
      throw error;
    }
  };
}
