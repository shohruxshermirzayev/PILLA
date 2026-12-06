import type { Locale } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { initials, loadHeaderIdentity, type HeaderIdentity } from "@/lib/header-identity";
import { localizePersonName } from "@/lib/person-name";

/**
 * Sarlavhadagi profil belgisi. Bazada foydalanuvchi rasmi maydoni yo'q — avatar ism-familiya bosh harflaridan
 * (rasm qo'shilsa, shu komponentda `<img>` bilan almashtiriladi). Ism va rol 1440 px dan keng ekranda ko'rinadi;
 * torroqda faqat avatar (ism va rol ekran o'quvchi uchun tugma nomida qoladi).
 */
export async function HeaderIdentityTrigger() {
  const [loaded, t, locale] = await Promise.all([loadHeaderIdentity(), getTranslations("Account.home.roles"), getLocale()]);
  if (!loaded) return <IdentityFallback label={(await getTranslations("Nav"))("account")} />;
  const identity = shown(loaded, locale);
  const name = fullName(identity);
  return (
    <>
      <Avatar identity={identity} size="sm" />
      <span className="sr-only min-[90rem]:not-sr-only min-[90rem]:flex min-[90rem]:max-w-[11rem] min-[90rem]:flex-col min-[90rem]:text-left min-[90rem]:leading-tight">
        {/* Vergul faqat ekran o'quvchi uchun («Ism Familiya, Rol»): ::after matni nomga qo'shiladi, ko'rinmaydi. */}
        <span className={`truncate text-sm font-semibold text-ink ${identity.role ? "after:text-transparent after:content-[',_']" : ""}`}>{name}</span>
        {identity.role && <span className="truncate text-xs text-muted">{t(identity.role)}</span>}
      </span>
    </>
  );
}

/** Menyu panelining boshi: katta avatar, to'liq ism, rol va foydalanuvchi nomi. */
export async function HeaderIdentityCard() {
  const [loaded, t, locale] = await Promise.all([loadHeaderIdentity(), getTranslations("Account.home.roles"), getLocale()]);
  if (!loaded) return null;
  const identity = shown(loaded, locale);
  return (
    <div className="mb-3 flex items-center gap-3 border-b border-line px-1 pb-3">
      <Avatar identity={identity} size="lg" />
      <div className="min-w-0">
        <p className="truncate font-semibold text-ink">{fullName(identity)}</p>
        <p className="truncate text-sm text-muted">
          {identity.role ? t(identity.role) : null}
          {identity.role && identity.username ? " · " : null}
          {identity.username ? <span translate="no">@{identity.username}</span> : null}
        </p>
      </div>
    </div>
  );
}

/** Yuklanish vaqtida: betaraf doira, hech qanday ism yo'q (boshqa yoki noto'g'ri ism ko'rsatilmaydi). */
export function IdentityFallback({ label }: { label: string }) {
  return (
    <>
      <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full border border-white/15 bg-white/[0.06] text-muted">
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5 19.5c1.4-3.2 4-4.8 7-4.8s5.6 1.6 7 4.8" />
        </svg>
      </span>
      <span className="sr-only">{label}</span>
    </>
  );
}

function Avatar({ identity, size }: { identity: HeaderIdentity; size: "sm" | "lg" }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full bg-[linear-gradient(135deg,var(--hero-gold),#b8923f)] font-semibold tracking-wide text-hero-on-gold shadow-[inset_0_0_0_1px_rgb(255_255_255/0.25)] ${
        size === "sm" ? "h-8 w-8 text-[0.8125rem]" : "h-11 w-11 text-base"
      }`}
    >
      {initials(identity)}
    </span>
  );
}

/** Ism va familiya interfeys tilida (faqat ko'rinish; foydalanuvchi nomi o'zgarmaydi). */
const shown = (identity: HeaderIdentity, locale: Locale): HeaderIdentity => ({
  ...identity,
  firstName: localizePersonName(identity.firstName, locale),
  lastName: localizePersonName(identity.lastName, locale),
});

const fullName = (identity: HeaderIdentity) => [identity.firstName, identity.lastName].filter(Boolean).join(" ") || identity.username;
