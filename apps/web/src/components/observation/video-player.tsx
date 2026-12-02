"use client";

import { useTranslations } from "next-intl";
import { type RefObject, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { formatTimestamp } from "@/lib/observation/shared";

/**
 * Namuna dars videosi pleyeri. Brauzerning o'z boshqaruvi o'rniga bir xil ko'rinishdagi boshqaruv: ijro/pauza,
 * vaqt chizig'i (qaydlar belgilari bilan), ±5 va ±10 soniya, ovoz, tezlik, to'liq ekran. Klaviatura: Probel yoki K —
 * ijro/pauza, ← → — 5 soniya, J L — 10 soniya, M — ovoz, F — to'liq ekran (fokus pleyer ichida bo'lganda).
 * Video server orqali (Range bilan) beriladi; yuklab olish tugmasi berilmaydi.
 */

export interface PlayerHandle {
  time: () => number;
  seek: (seconds: number) => void;
  pause: () => void;
  play: () => void;
  playing: () => boolean;
  focus: () => void;
}

export interface Marker {
  id: string;
  at: number;
  label: string;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

export function VideoPlayer({
  src,
  poster,
  title,
  initialTime = 0,
  markers = [],
  handle,
  onPause,
  onProgress,
}: {
  src: string;
  poster?: string;
  title: string;
  initialTime?: number;
  markers?: Marker[];
  handle?: RefObject<PlayerHandle | null>;
  /** Pauza yoki tugash: joyni saqlash uchun. */
  onPause?: (seconds: number) => void;
  /** Ijro davomida taxminan har 15 soniyada. */
  onProgress?: (seconds: number) => void;
}) {
  const t = useTranslations("Observation.player");
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const restored = useRef(false);
  const lastProgress = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(initialTime);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [announcement, setAnnouncement] = useState("");

  const seek = useCallback((seconds: number) => {
    const element = video.current;
    if (!element) return;
    const limit = Number.isFinite(element.duration) ? element.duration : seconds;
    element.currentTime = Math.min(Math.max(0, seconds), limit);
    setCurrent(element.currentTime);
  }, []);

  useImperativeHandle(
    handle,
    () => ({
      time: () => Math.floor(video.current?.currentTime ?? 0),
      seek,
      pause: () => video.current?.pause(),
      play: () => void video.current?.play().catch(() => undefined),
      playing: () => Boolean(video.current && !video.current.paused && !video.current.ended),
      focus: () => frame.current?.focus(),
    }),
    [seek],
  );

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggle = useCallback(() => {
    const element = video.current;
    if (!element) return;
    if (element.paused) void element.play().catch(() => setState("error"));
    else element.pause();
  }, []);

  const toggleFullscreen = useCallback(() => {
    const element = frame.current;
    const media = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!element) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (element.requestFullscreen) void element.requestFullscreen().catch(() => media?.webkitEnterFullscreen?.());
    else media?.webkitEnterFullscreen?.();
  }, []);

  const skip = useCallback(
    (delta: number) => {
      const element = video.current;
      if (!element) return;
      seek(element.currentTime + delta);
      setAnnouncement(t(delta > 0 ? "skippedForward" : "skippedBack", { seconds: Math.abs(delta) }));
    },
    [seek, t],
  );

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.tagName === "INPUT" && (target as HTMLInputElement).type === "range" && ["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    if (target.tagName === "SELECT" || target.tagName === "TEXTAREA") return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key.toLowerCase();
    if (key === " " || key === "k") {
      if (target.tagName === "BUTTON" && key === " ") return;
      event.preventDefault();
      toggle();
    } else if (key === "arrowleft") {
      event.preventDefault();
      skip(-5);
    } else if (key === "arrowright") {
      event.preventDefault();
      skip(5);
    } else if (key === "j") skip(-10);
    else if (key === "l") skip(10);
    else if (key === "m") {
      const element = video.current;
      if (element) element.muted = !element.muted;
    } else if (key === "f") toggleFullscreen();
  };

  const percent = duration > 0 ? (current / duration) * 100 : 0;
  const iconClass = "h-5 w-5";
  const control =
    "inline-flex h-11 min-w-11 items-center justify-center rounded-full px-2 text-white transition-colors duration-150 hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-white";

  return (
    <div
      ref={frame}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      role="region"
      aria-label={t("region", { title })}
      aria-roledescription={t("roleDescription")}
      className={`group relative overflow-hidden bg-black text-white ${fullscreen ? "flex h-full w-full flex-col justify-center" : "rounded-2xl"}`}
    >
      <video
        ref={video}
        src={src}
        poster={poster}
        preload="metadata"
        playsInline
        controlsList="nodownload noplaybackrate"
        disablePictureInPicture={false}
        onContextMenu={(event) => event.preventDefault()}
        onClick={toggle}
        className={`block w-full bg-black ${fullscreen ? "max-h-[calc(100vh-6rem)]" : "aspect-video"}`}
        onLoadedMetadata={(event) => {
          const element = event.currentTarget;
          setDuration(Number.isFinite(element.duration) ? element.duration : 0);
          setState("ready");
          if (!restored.current) {
            restored.current = true;
            if (initialTime > 0 && initialTime < element.duration - 2) element.currentTime = initialTime;
          }
        }}
        onTimeUpdate={(event) => {
          const now = event.currentTarget.currentTime;
          setCurrent(now);
          // Ijro davomida ~15 soniyada bir marta (devor soati bo'yicha): oldinga-orqaga o'tish so'rovlar navbatini to'ldirmasin.
          if (onProgress && !event.currentTarget.seeking && !event.currentTarget.paused && Date.now() - lastProgress.current >= 15_000) {
            lastProgress.current = Date.now();
            onProgress(Math.floor(now));
          }
        }}
        onPlay={() => setPlaying(true)}
        onPause={(event) => {
          setPlaying(false);
          onPause?.(Math.floor(event.currentTarget.currentTime));
        }}
        onEnded={(event) => {
          setPlaying(false);
          onPause?.(Math.floor(event.currentTarget.currentTime));
        }}
        onVolumeChange={(event) => {
          setVolume(event.currentTarget.volume);
          setMuted(event.currentTarget.muted);
        }}
        onRateChange={(event) => setSpeed(event.currentTarget.playbackRate)}
        onError={() => setState("error")}
      />

      {state === "error" && (
        <div role="alert" className="absolute inset-0 flex items-center justify-center bg-black/80 p-6 text-center">
          <p className="max-w-[40ch]">{t("error")}</p>
        </div>
      )}
      {state === "loading" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="h-10 w-10 animate-spin rounded-full border-4 border-white/30 border-t-white motion-reduce:animate-none" />
        </div>
      )}

      <div className="bg-gradient-to-t from-black/95 to-black/70 px-2 pt-2 pb-1 sm:px-3">
        {/* Vaqt chizig'i: qaydlar oltin belgilar bilan; belgini bosish — o'sha lahzaga o'tish. */}
        <div className="relative h-7">
          <div className="absolute top-1/2 right-2 left-2 h-1.5 -translate-y-1/2 rounded-full bg-white/25">
            <div className="h-full rounded-full bg-white" style={{ width: `${percent}%` }} />
          </div>
          {duration > 0 &&
            markers.map((marker) => (
              <button
                key={marker.id}
                type="button"
                onClick={() => seek(marker.at)}
                // Klaviatura bilan qaydlar ro'yxatidan o'tiladi: belgilar tugmalar oldida tab tartibini to'ldirmaydi.
                tabIndex={-1}
                title={`${formatTimestamp(marker.at)} — ${marker.label}`}
                aria-label={t("jumpToNote", { time: formatTimestamp(marker.at) })}
                className="absolute top-0 z-10 h-7 w-3 -translate-x-1/2 focus-visible:outline-2 focus-visible:outline-white"
                style={{ left: `calc(0.5rem + (100% - 1rem) * ${Math.min(1, marker.at / duration)})` }}
              >
                <span aria-hidden="true" className="mx-auto block h-3.5 w-1.5 rounded-full bg-thread shadow-[0_0_0_1px_rgba(0,0,0,0.6)]" />
              </button>
            ))}
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={1}
            value={Math.floor(current)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label={t("timeline")}
            aria-valuetext={t("timeOf", { current: formatTimestamp(current), total: formatTimestamp(duration) })}
            disabled={state !== "ready"}
            className="absolute inset-0 h-7 w-full cursor-pointer appearance-none bg-transparent opacity-0 focus-visible:opacity-100 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
          <button type="button" className={control} onClick={toggle} aria-label={playing ? t("pause") : t("play")} disabled={state === "error"}>
            {playing ? (
              <svg viewBox="0 0 24 24" className={iconClass} fill="currentColor" aria-hidden="true" focusable="false">
                <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className={iconClass} fill="currentColor" aria-hidden="true" focusable="false">
                <path d="M8 5.14v13.72a.5.5 0 0 0 .76.43l10.8-6.86a.5.5 0 0 0 0-.86L8.76 4.71A.5.5 0 0 0 8 5.14Z" />
              </svg>
            )}
          </button>
          <button type="button" className={control} onClick={() => skip(-10)} aria-label={t("back", { seconds: 10 })}>
            <span aria-hidden="true" className="text-sm tabular-nums">−10</span>
          </button>
          <button type="button" className={control} onClick={() => skip(10)} aria-label={t("forward", { seconds: 10 })}>
            <span aria-hidden="true" className="text-sm tabular-nums">+10</span>
          </button>
          <span className="px-2 text-sm tabular-nums" aria-hidden="true">
            {formatTimestamp(current)} / {duration > 0 ? formatTimestamp(duration) : "–:––"}
          </span>

          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              className={control}
              onClick={() => {
                const element = video.current;
                if (element) element.muted = !element.muted;
              }}
              aria-label={muted || volume === 0 ? t("unmute") : t("mute")}
            >
              <svg viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" focusable="false">
                <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="none" />
                {muted || volume === 0 ? <path d="m16 9.5 5 5m0-5-5 5" strokeLinecap="round" /> : <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" strokeLinecap="round" />}
              </svg>
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(event) => {
                const element = video.current;
                if (!element) return;
                element.volume = Number(event.target.value);
                element.muted = Number(event.target.value) === 0;
              }}
              aria-label={t("volume")}
              aria-valuetext={`${Math.round((muted ? 0 : volume) * 100)}%`}
              className="hidden h-11 w-20 cursor-pointer accent-white sm:block"
            />
            <label className="sr-only" htmlFor="po-speed">
              {t("speed")}
            </label>
            <select
              id="po-speed"
              value={speed}
              onChange={(event) => {
                const element = video.current;
                if (element) element.playbackRate = Number(event.target.value);
              }}
              className="h-11 rounded-full border border-white/30 bg-black/60 px-2 text-sm text-white"
            >
              {SPEEDS.map((value) => (
                <option key={value} value={value}>
                  {value}×
                </option>
              ))}
            </select>
            <button type="button" className={control} onClick={toggleFullscreen} aria-label={fullscreen ? t("exitFullscreen") : t("fullscreen")}>
              <svg viewBox="0 0 24 24" className={iconClass} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" focusable="false">
                {fullscreen ? (
                  <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" strokeLinecap="round" strokeLinejoin="round" />
                ) : (
                  <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" strokeLinecap="round" strokeLinejoin="round" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
