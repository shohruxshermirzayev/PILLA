/**
 * Vaqtinchalik belgi: tola o'ralgan pilla. Yakuniy logotip mijoz tasdig'idan
 * keyin almashtiriladi (docs/19-korib-chiqish-va-tekshiruv.md §2).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <g fill="none" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round">
        <ellipse cx="16" cy="16" rx="13" ry="8" />
        <path d="M3 16c4.3-4.2 21.7-4.2 26 0" />
        <path d="M3 16c4.3 4.2 21.7 4.2 26 0" />
        <path d="M3 16h26" />
      </g>
    </svg>
  );
}

export function Logo({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className="h-7 w-7" />
      <span className="font-serif text-xl font-semibold tracking-[0.08em]">{name}</span>
    </span>
  );
}
