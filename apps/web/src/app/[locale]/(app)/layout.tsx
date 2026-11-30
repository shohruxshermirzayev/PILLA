import type { Metadata } from "next";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

// Shaxsiy sahifalar qidiruv tizimlarida ko'rsatilmaydi.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Hisob sahifalari: sarlavhada chiqish tugmasi. */
export default function AppLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <>
      <SiteHeader variant="app" />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
