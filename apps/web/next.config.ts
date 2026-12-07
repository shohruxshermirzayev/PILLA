import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { securityHeaders } from "./src/lib/security-headers";

/**
 * Server konteyneri uchun yig'ish (`apps/web/Dockerfile`, `NEXT_OUTPUT_STANDALONE=1`): `.next/standalone` papkasida faqat
 * ishga tushirish uchun kerakli fayllar va paketlar bo'ladi (to'liq `node_modules` siz). Monorepo bo'lgani uchun
 * kuzatish ildizi — repozitoriy ildizi (`@pilla/shared` kabi ichki paketlar ham kiradi). Lokal ishlab chiqish, CI va
 * brauzer testlari odatdagi `next start` bilan ishlaydi — ular uchun bu yoqilmaydi.
 */
const standalone: Pick<NextConfig, "output" | "outputFileTracingRoot"> =
  process.env.NEXT_OUTPUT_STANDALONE === "1" ? { output: "standalone", outputFileTracingRoot: path.resolve(process.cwd(), "../..") } : {};

const nextConfig: NextConfig = {
  ...standalone,
  cacheComponents: true,
  partialPrefetching: true,
  // Server qaysi dasturda ishlayotganini sarlavhada oshkor qilmaydi.
  poweredByHeader: false,
  // Ishlab chiqish rejimidagi Next.js belgisi (pastki chap burchakdagi «N») ko'rsatilmaydi: dizayn tekshiruvida
  // sahifa elementlarini yopadi. Xato oynasi (overlay) o'z holicha ishlaydi; production yig'ishida belgi umuman yo'q.
  devIndicators: false,
  // Rasm optimallashtirish faqat ochiq portfolio sahifa rasmlari uchun (`/api/portfolio/{id}/{reviziya}/{sahifa}`,
  // so'rov parametrlarisiz). Ichki so'rov cookie'siz ketadi, shuning uchun faqat e'lon qilingan hujjat rasmi
  // optimallashtiriladi. Kesh muddati rasm manzilining o'zi bilan bir xil (5 daqiqa): e'lon bekor qilinsa,
  // optimallashtirilgan nusxa uzog'i bilan 5 daqiqada eskiradi.
  images: {
    localPatterns: [{ pathname: "/api/portfolio/*/*/*", search: "" }],
    minimumCacheTTL: 300,
    formats: ["image/avif", "image/webp"],
  },
  // Xavfsizlik sarlavhalari barcha javoblarda (src/lib/security-headers.ts).
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders(process.env.NODE_ENV === "development" ? "development" : "production") }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Tarjima sozlamasi: src/i18n/request.ts
const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
