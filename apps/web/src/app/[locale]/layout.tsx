import type { Metadata } from "next";
import { NextIntlClientProvider, hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Literata, Onest } from "next/font/google";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { themeScript } from "@/lib/theme";
import "../globals.css";

// Shriftlar yig'ish paytida yuklab olinadi va o'z serverimizdan beriladi:
// brauzer tashqi xizmatga murojaat qilmaydi (docs/UX_UI_DESIGN_SYSTEM.md §4).
// "latin" to'plami oʻ/gʻ belgisini (U+02BB) o'z ichiga oladi; o'zbek kirillidagi
// қ, ғ, ҳ harflari "cyrillic" ga emas, "cyrillic-ext" ga kiradi.
const sans = Onest({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  variable: "--font-onest",
  display: "swap",
});

const serif = Literata({
  subsets: ["latin", "cyrillic", "cyrillic-ext"],
  style: ["normal", "italic"],
  variable: "--font-literata",
  display: "swap",
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Metadata");
  return {
    title: t("title"),
    description: t("description"),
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
    <html lang={locale} className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
