import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { ModuleNav } from "@/components/module-nav";
import { SiteHeader } from "@/components/site-header";

// Shaxsiy sahifalar qidiruv tizimlarida ko'rsatilmaydi.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Hisob sahifalari: shisha sarlavhada asosiy navigatsiya (Bosh sahifa, P · I · L · L · A), AI mentor va profil menyusi;
 * 1024 px dan tor ekranda modullar ekran pastida ham — shu panel sahifa oxirini yopmasligi uchun pastki bo'shliq qoldiriladi.
 */
export default function AppLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <>
      <SiteHeader variant="app" />
      <main id="main" className="flex-1">
        {children}
      </main>
      <div className="pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <SiteFooter />
      </div>
      <ModuleNav placement="bottom" />
    </>
  );
}
