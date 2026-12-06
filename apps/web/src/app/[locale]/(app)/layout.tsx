import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { ModuleNav } from "@/components/module-nav";
import { SiteHeader } from "@/components/site-header";

// Shaxsiy sahifalar qidiruv tizimlarida ko'rsatilmaydi.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Hisob sahifalari: sarlavhada chiqish tugmasi va modullar qatori (P · I · L · L · A); telefonda modullar ekran pastida —
 * shu panel sahifa oxirini yopmasligi uchun pastki bo'shliq qoldiriladi.
 */
export default function AppLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <>
      <SiteHeader variant="app" />
      {/* Modullar qatori yopishqoq emas: faqat 64 px sarlavha ekranda qoladi (mazmun uchun joy, maydonlar sarlavha ostida qolmaydi). */}
      <ModuleNav placement="top" />
      <main id="main" className="flex-1">
        {children}
      </main>
      <div className="pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <SiteFooter />
      </div>
      <ModuleNav placement="bottom" />
    </>
  );
}
