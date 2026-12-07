import type { Metadata } from "next";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { indexingAllowed, siteUrl } from "@/lib/seo";
import { themeScript } from "@/lib/theme";
import "../globals.css";

// Shriftlar o'z serverimizdan beriladi: brauzer tashqi xizmatga murojaat qilmaydi (docs/UX_UI_DESIGN_SYSTEM.md §4).
//
// Onest loyihaning o'zida (src/app/fonts/onest, SIL OFL 1.1): yig'ish Google Fonts'ga bog'liq emas.
// Bitta variable fayl (100–900) o'zbek lotin va kirill belgilarini to'liq qamraydi.
const sans = localFont({
  src: "../fonts/onest/Onest-Variable.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-onest",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

// Literata ham loyihaning o'zida (src/app/fonts/literata, SIL OFL 1.1): oddiy va kursiv, wght 200–900.
// Belgilar avvalgi Google to'plamlari bilan bir xil (lotin, kirill, kengaytirilgan kirill); README.md ga qarang.
const serif = localFont({
  src: [
    { path: "../fonts/literata/Literata-Variable.woff2", weight: "200 900", style: "normal" },
    { path: "../fonts/literata/Literata-Italic-Variable.woff2", weight: "200 900", style: "italic" },
  ],
  variable: "--font-literata",
  display: "swap",
  fallback: ["ui-serif", "Georgia", "serif"],
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: LayoutProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations("Metadata");
  const brand = (await getTranslations("Common"))("brand");
  return {
    // Nisbiy manzillar (kanonik, hreflang, OG) shu asosga qo'shiladi. SITE_URL yig'ish vaqtida beriladi (src/lib/seo.ts).
    metadataBase: siteUrl(),
    title: t("title"),
    description: t("description"),
    openGraph: { type: "website", siteName: brand, title: t("title"), description: t("description"), locale },
    // Staging va lokal nusxa qidiruv tizimiga kirmaydi (robots.txt ham yopadi).
    robots: indexingAllowed() ? undefined : { index: false, follow: false },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }

  return (
    // Mavzu atributini skript sahifa chizilishidan oldin qo'yadi, shuning uchun
    // server va brauzer <html> atributlari farq qilishi mumkin.
    // data-scroll-behavior: globals.css da `scroll-behavior: smooth` (sahifa ichidagi havolalar uchun); Next.js 16
    // sahifalar orasidagi o'tishda uni o'zi `auto` ga almashtirishi uchun shu atribut kerak — o'tish tez bo'ladi.
    <html lang={locale} className={`${sans.variable} ${serif.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
