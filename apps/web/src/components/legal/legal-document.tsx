import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { TERMS_VERSION } from "@/lib/legal";
import { pageAlternates } from "@/lib/seo";

export type LegalKind = "privacy" | "terms";

interface Section {
  title: string;
  body: string;
}

const OTHER: Record<LegalKind, LegalKind> = { privacy: "terms", terms: "privacy" };

export async function legalMetadata(kind: LegalKind, locale: string): Promise<Metadata> {
  const t = await getTranslations();
  const title = t(`Legal.${kind}.metaTitle`);
  const description = t(`Legal.${kind}.description`);
  return {
    title: `${title} — ${t("Common.brand")}`,
    description,
    alternates: pageAlternates(locale, `/${kind}`),
    openGraph: { type: "article", title, description, locale, siteName: t("Common.brand") },
  };
}

/**
 * Maxfiylik siyosati yoki Foydalanish shartlari. Matn tarjima faylida (`Legal.*`): bo'limlar tartibi — fayldagi tartib.
 * Bo'lim matnida bo'sh qator — yangi xatboshi, `- ` bilan boshlangan qatorlar — ro'yxat.
 */
export async function LegalDocument({ kind }: { kind: LegalKind }) {
  const t = await getTranslations("Legal");
  // `t.raw` turi faqat barg kalitlarni biladi; bo'limlar esa obyekt (tarjima fayli tuzilmasi testda tekshiriladi).
  const raw = t.raw as unknown as (key: string) => Record<string, Section>;
  const sections = Object.entries(raw(`${kind}.sections`));
  const other = OTHER[kind];
  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-8 sm:py-16">
      <h1 className="font-serif text-[clamp(2rem,5vw,2.75rem)] leading-tight font-medium tracking-[-0.01em] text-balance">{t(`${kind}.title`)}</h1>
      <p className="mt-3 text-sm text-muted">{t("versionLabel", { version: TERMS_VERSION })}</p>
      <p role="note" className="mt-6 rounded-[var(--radius-field)] border border-line bg-surface-2 px-4 py-3 text-[0.95rem] leading-relaxed">
        {t("draftNotice", { version: TERMS_VERSION })}
      </p>
      {sections.map(([id, section]) => (
        <section key={id} aria-labelledby={`legal-${id}`} className="mt-10">
          <h2 id={`legal-${id}`} className="font-serif text-xl font-medium">
            {section.title}
          </h2>
          <Body text={section.body} />
        </section>
      ))}
      <p className="mt-12 border-t border-line pt-6 text-[0.95rem]">
        {t("otherDocument")}{" "}
        <Link href={`/${other}`} className="font-medium text-ink underline decoration-thread decoration-2 underline-offset-4">
          {t(`${other}.title`)}
        </Link>
      </p>
    </article>
  );
}

function Body({ text }: { text: string }) {
  return text.split("\n\n").map((block, index) => {
    const lines = block.split("\n");
    const items = lines.filter((line) => line.startsWith("- "));
    const lead = lines.filter((line) => !line.startsWith("- "));
    return (
      <div key={index} className="mt-3 grid gap-2 leading-relaxed">
        {lead.length > 0 && <p>{lead.join(" ")}</p>}
        {items.length > 0 && (
          <ul className="grid list-disc gap-1.5 pl-6 marker:text-muted">
            {items.map((item) => (
              <li key={item}>{item.slice(2)}</li>
            ))}
          </ul>
        )}
      </div>
    );
  });
}
