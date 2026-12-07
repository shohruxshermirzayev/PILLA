import type { Metadata } from "next";
import { Hero } from "@/components/home/hero";
import { Modules } from "@/components/home/modules";
import { Research } from "@/components/home/research";
import { pageAlternates } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  return { alternates: pageAlternates(locale, "") };
}

export default function HomePage() {
  return (
    <>
      <Hero />
      <Modules />
      <Research />
    </>
  );
}
