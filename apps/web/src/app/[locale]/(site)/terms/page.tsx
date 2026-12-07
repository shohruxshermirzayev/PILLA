import type { Metadata } from "next";
import { LegalDocument, legalMetadata } from "@/components/legal/legal-document";

export async function generateMetadata({ params }: PageProps<"/[locale]/terms">): Promise<Metadata> {
  const { locale } = await params;
  return legalMetadata("terms", locale);
}

export default function Page() {
  return <LegalDocument kind="terms" />;
}
