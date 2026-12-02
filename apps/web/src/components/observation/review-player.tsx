"use client";

import { useTranslations } from "next-intl";
import { createContext, type ReactNode, useContext, useRef } from "react";
import { formatTimestamp } from "@/lib/observation/shared";
import { type Marker, type PlayerHandle, VideoPlayer } from "./video-player";

/**
 * Baholovchi sahifasi: video va uning ostidagi ish (server komponenti). Ishdagi vaqt belgilari (`SeekTime`) videoni
 * shu lahzaga olib boradi — talabaning har bir dalilini videoda tekshirish uchun. Provayder bo'lmasa — oddiy matn.
 */
const SeekContext = createContext<((seconds: number) => void) | null>(null);

export function ReviewPlayer({ src, title, markers, children }: { src: string | null; title: string; markers: Marker[]; children: ReactNode }) {
  const player = useRef<PlayerHandle | null>(null);
  const seek = (seconds: number) => {
    player.current?.seek(seconds);
    player.current?.focus();
  };
  return (
    <SeekContext.Provider value={src ? seek : null}>
      {src && (
        <div className="lg:sticky lg:top-4 lg:z-10">
          <VideoPlayer src={src} title={title} markers={markers} handle={player} />
        </div>
      )}
      {children}
    </SeekContext.Provider>
  );
}

export function SeekTime({ at }: { at: number }) {
  const seek = useContext(SeekContext);
  const t = useTranslations("Observation.notes");
  const label = formatTimestamp(at);
  const className = "inline-flex shrink-0 items-center justify-center rounded-full bg-surface-2 px-2.5 text-sm font-medium tabular-nums";
  if (!seek) return <span className={`${className} min-h-7`}>{label}</span>;
  return (
    <button type="button" onClick={() => seek(at)} aria-label={t("jump", { time: label })} className={`${className} min-h-11 min-w-11 hover:underline`}>
      {label}
    </button>
  );
}
