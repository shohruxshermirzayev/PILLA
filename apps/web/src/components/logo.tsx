/**
 * Belgi: tanasi tola o'ralgan pilla bo'lgan kapalak — «o'quvchidan pedagogga» yo'lining ramzi (pilla → kapalak).
 * Pilla oltin (ipak tolasi), qanotlar firuza (Samarqand koshinlari). Vaqtinchalik: yakuniy logotip mijoz
 * tasdig'idan keyin almashtiriladi (docs/19-korib-chiqish-va-tekshiruv.md §2, docs/UX_UI_DESIGN_SYSTEM.md §1).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M14 13.6C11 6.6 4.6 4.4 3.4 8.2 2.4 11.8 6.6 15.6 13.6 16.4M18 13.6C21 6.6 27.4 4.4 28.6 8.2 29.6 11.8 25.4 15.6 18.4 16.4M13.6 18.6C9.4 18.8 6 21.6 7.2 24.6 8.6 27.2 12.2 25 14 21.4M18.4 18.6C22.6 18.8 26 21.6 24.8 24.6 23.4 27.2 19.8 25 18 21.4"
          stroke="var(--firuza)"
          strokeWidth="1.5"
        />
        <ellipse cx="16" cy="17.2" rx="3" ry="8.4" stroke="var(--accent)" strokeWidth="1.7" />
        <path d="M13.2 14.2c1.8.9 3.8.9 5.6 0M13 17.6c1.9.9 4.1.9 6 0M13.3 21c1.7.8 3.7.8 5.4 0" stroke="var(--accent)" strokeWidth="1.1" />
      </g>
    </svg>
  );
}

export function Logo({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className="h-8 w-8" />
      <span className="font-serif text-xl font-semibold tracking-[0.08em]">{name}</span>
    </span>
  );
}
