// Yuklama sinovi skriptlarining umumiy yordamchilari. Faqat lokal (127.0.0.1 / localhost) Supabase bilan ishlaydi.

/** Muhit o'zgaruvchilari va himoya: masofaviy bazaga hech qachon ulanmaydi. */
export function assertLocal() {
  const url = process.env.SUPABASE_API_URL || process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  const publishable = process.env.SUPABASE_PUBLISHABLE_KEY;
  const dbUrl = process.env.SUPABASE_DB_URL;
  if (!url || !secret || !dbUrl || !publishable) {
    throw new Error("SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, SUPABASE_DB_URL kerak (sinov steki)");
  }
  for (const value of [url, dbUrl]) {
    const host = new URL(value.replace(/^postgres(ql)?:/, "http:")).hostname;
    if (host !== "127.0.0.1" && host !== "localhost") throw new Error(`faqat lokal stek: ${host}`);
  }
  if (process.env.LOAD_ALLOW_MAIN !== "1" && /:54322\//.test(dbUrl)) {
    throw new Error("54322 — asosiy lokal baza; yuklama sinovi sinov stekida o'tkaziladi");
  }
  return { url, secret, publishable, dbUrl };
}

export async function adminRequest(url, secret, path, body) {
  const response = await fetch(`${url}${path}`, {
    method: "POST",
    headers: { apikey: secret, Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return response.json();
}

/** `items` ni `limit` ta parallel ish bilan qayta ishlash. */
export async function mapLimit(items, limit, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      await fn(items[index], index);
    }
  });
  await Promise.all(workers);
}
