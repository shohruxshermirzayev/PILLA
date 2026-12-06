"use client";

import { type ReactNode, useRef, useState } from "react";

/**
 * Grafik ustidagi hover qatlami: `data-tip` atributli belgi (ustun, nuqta ustuni) ustiga kursor yoki fokus kelganda
 * maslahat oynasi. Matn `textContent` orqali (guruh nomlari foydalanuvchi kiritgan bo'lishi mumkin). Maslahat
 * qiymatni yashirmaydi — har grafik ostida jadval ko'rinishi bor.
 */
export function ChartHover({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ lines: string[]; x: number; y: number; width: number } | null>(null);

  const show = (target: EventTarget | null, clientX?: number, clientY?: number) => {
    const element = target instanceof Element ? target.closest("[data-tip]") : null;
    const frame = box.current;
    if (!element || !frame) return setTip(null);
    const area = frame.getBoundingClientRect();
    const mark = element.getBoundingClientRect();
    const x = (clientX ?? mark.left + mark.width / 2) - area.left;
    const y = (clientY ?? mark.top) - area.top;
    setTip({ lines: (element.getAttribute("data-tip") ?? "").split("\n"), x, y, width: frame.clientWidth });
  };

  return (
    <div
      ref={box}
      className="relative"
      onPointerMove={(event) => show(event.target, event.clientX, event.clientY)}
      onPointerLeave={() => setTip(null)}
      onFocus={(event) => show(event.target)}
      onBlur={() => setTip(null)}
    >
      {children}
      {tip && (
        <div
          role="status"
          className="pointer-events-none absolute z-10 min-w-36 -translate-x-1/2 -translate-y-[calc(100%+12px)] rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg"
          style={{ left: Math.max(72, Math.min(tip.x, tip.width - 72)), top: tip.y }}
        >
          <p className="text-muted">{tip.lines[0]}</p>
          {tip.lines.slice(1).map((line, index) => {
            const [color, label, value] = line.split("\t");
            return (
              <p key={index} className="mt-0.5 flex items-center gap-2">
                {color && <span aria-hidden="true" className="inline-block h-0.5 w-3 rounded-full" style={{ background: color }} />}
                <span className="font-semibold tabular-nums text-ink">{value}</span>
                <span className="text-muted">{label}</span>
              </p>
            );
          })}
        </div>
      )}
    </div>
  );
}
