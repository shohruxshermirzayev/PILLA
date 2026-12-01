/** Portfolio sahifalaridagi tugma uslublari (server va brauzer komponentlari uchun umumiy). */
const buttonBase =
  "inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[0.95rem] font-medium transition-colors duration-150 disabled:cursor-wait disabled:opacity-70";
export const primaryButton = `${buttonBase} bg-primary text-primary-fg hover:bg-primary-hover`;
export const quietButton = `${buttonBase} border border-line hover:border-muted/60`;
export const dangerButton = `${buttonBase} border border-[color-mix(in_srgb,var(--danger)_55%,transparent)] text-danger hover:bg-[color-mix(in_srgb,var(--danger)_8%,transparent)]`;
