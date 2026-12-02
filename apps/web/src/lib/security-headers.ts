/**
 * Javob sarlavhalari (docs/SECURITY_AND_PRIVACY.md §2; D-54). `next.config.ts` barcha manzillarga qo'shadi.
 *
 * Content-Security-Policy nonce'siz: sahifalar qisman oldindan tayyorlanadi (Partial Prerendering), nonce esa
 * har so'rovda chizishni talab qiladi (Next.js qo'llanmasi). Shuning uchun ichki skriptlarga ruxsat bor
 * (`'unsafe-inline'`), lekin tashqi manbalar to'liq yopiq: skript, uslub, shrift, rasm va ulanishlar faqat
 * o'z serverimizdan. Brauzer Supabase'ga to'g'ridan-to'g'ri murojaat qilmaydi — hammasi server orqali.
 */
export function securityHeaders(mode: "production" | "development"): { key: string; value: string }[] {
  const development = mode === "development";
  const csp = [
    "default-src 'self'",
    // Ishlab chiqish rejimida tez yangilash `eval` ishlatadi.
    `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // TOTP QR kodi `data:` manzil sifatida keladi.
    "img-src 'self' data: blob:",
    // P moduli: video o'z server manzilimizdan; yuklashdan oldin tanlangan faylning davomiyligini o'qish uchun blob:.
    "media-src 'self' blob:",
    "font-src 'self'",
    `connect-src 'self'${development ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    // Faqat HTTPS orqali kelgan javobda amal qiladi (brauzer HTTP javobdagi bu sarlavhani e'tiborsiz qoldiradi).
    ...(development ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
  ];
}
