"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, type ReactNode, startTransition, useActionState, useEffect, useId, useRef, useState } from "react";
import type { ChatActionState } from "@/app/[locale]/(app)/messages/actions";
import { FormMessage, inputClass } from "@/components/forms/fields";
import { Textarea, useHydrated } from "@/components/forms/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import { CHAT_LIMITS, THREAD_POLL_MS, UNREAD_CACHE_MS, UNREAD_POLL_MS } from "@/lib/chat/shared";
import { ACCEPT_DOCUMENTS, mimeForFileName } from "@/lib/practice/shared";

type Action = (previous: ChatActionState, formData: FormData) => Promise<ChatActionState>;
const initial: ChatActionState = { attempt: 0 };

export const primaryClass =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 font-medium text-primary-fg transition-colors duration-150 hover:bg-primary-hover disabled:cursor-wait disabled:opacity-75";
export const quietClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line px-5 font-medium transition-colors duration-150 hover:border-muted/60 disabled:opacity-60";
const textareaClass = "block w-full rounded-[10px] border border-line bg-surface px-4 py-3 text-base text-ink hover:border-muted/60 aria-[invalid=true]:border-danger";

const newClientId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "");

function useErrorText(state: ChatActionState) {
  const t = useTranslations("Chat");
  if (!state.error) return null;
  if (state.error === "invalid" && state.field && t.has(`fields.${state.field}` as never)) {
    return t("errors.invalidField", { field: t(`fields.${state.field}` as never) }); // kalit t.has bilan tekshirilgan
  }
  return t(`errors.${state.error}`);
}

/** Yangi suhbat formasi. `owner` — Admin tanlagan foydalanuvchi (talaba uchun bo'sh: suhbat Admin jamoasi bilan). */
export function NewThreadForm({ action, locale, owner }: { action: Action; locale: string; owner?: string }) {
  const t = useTranslations("Chat");
  const [state, run, pending] = useActionState(action, initial);
  // Bir xil identifikator qayta urinishda ham yuboriladi: birinchi so'rov aslida o'tgan bo'lsa, suhbat ikki marta ochilmaydi.
  const client = useRef<string | null>(null);
  const message = useRef<HTMLDivElement>(null);
  const hydrated = useHydrated();
  const id = useId();
  useEffect(() => {
    if (state.error) message.current?.focus();
  }, [state]);
  const errorText = useErrorText(state);
  const invalid = (name: string) => (state.error === "invalid" && state.field === name ? true : undefined);
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        client.current ??= newClientId();
        data.set("client", client.current);
        startTransition(() => run(data));
      }}
      className="grid gap-4"
    >
      <input type="hidden" name="locale" value={locale} />
      {owner && <input type="hidden" name="owner" value={owner} />}
      {errorText && (
        <FormMessage tone="error" focusRef={message}>
          {errorText}
        </FormMessage>
      )}
      <div>
        <label htmlFor={`${id}-subject`} className="mb-2 block font-medium">
          {t("fields.subject")}
        </label>
        <input
          id={`${id}-subject`}
          name="subject"
          required
          minLength={CHAT_LIMITS.subjectMin}
          maxLength={CHAT_LIMITS.subjectMax}
          aria-invalid={invalid("subject")}
          className={inputClass}
          autoComplete="off"
        />
      </div>
      <div>
        <label htmlFor={`${id}-body`} className="mb-2 block font-medium">
          {t("fields.body")}
        </label>
        <Textarea id={`${id}-body`} name="body" required rows={5} maxLength={CHAT_LIMITS.bodyMax} aria-invalid={invalid("body")} className={textareaClass} />
      </div>
      <div>
        <button type="submit" disabled={pending || !hydrated} className={primaryClass}>
          {pending ? t("sending") : t("start")}
        </button>
      </div>
    </form>
  );
}

type UploadError = "type" | "tooLarge" | "denied" | "fileName" | "rateLimited" | "failed" | "closed";

/**
 * Xabar yozish: matn va ixtiyoriy fayl. Matn server amali bilan, fayl — `/api/chat/{id}/files` orqali (server tekshiradi).
 * Enter — yangi qator; yuborish tugma bilan yoki Ctrl/Cmd+Enter (ekran o'quvchi va telefon uchun oddiy tugma bor).
 */
export function Composer({ action, threadId, disabled }: { action: Action; threadId: string; disabled?: boolean }) {
  const t = useTranslations("Chat");
  const router = useRouter();
  const [state, run, pending] = useActionState(action, initial);
  const client = useRef<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<UploadError | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const hydrated = useHydrated();
  const id = useId();
  const [submitted, setSubmitted] = useState(0);
  useEffect(() => {
    if (state.error) message.current?.focus();
    if (state.done && state.attempt === submitted) {
      form.current?.reset();
      client.current = null;
    }
  }, [state, submitted]);
  const errorText = useErrorText(state);

  async function upload(chosen: File) {
    setUploadError(null);
    const mime = mimeForFileName(chosen.name);
    if (!mime || mime === "video/mp4" || chosen.size <= 0) return setUploadError("type");
    if (chosen.size > CHAT_LIMITS.fileBytes) return setUploadError("tooLarge");
    const body = String(new FormData(form.current ?? undefined).get("body") ?? "").trim();
    if (body.length > CHAT_LIMITS.bodyMax) return setUploadError("failed");
    setUploading(chosen.name);
    try {
      const response = await fetch(`/api/chat/${threadId}/files`, {
        method: "POST",
        headers: {
          "Content-Type": mime,
          "x-file-name": encodeURIComponent(chosen.name),
          "x-client-id": newClientId(),
          "x-body": encodeURIComponent(body),
        },
        body: chosen,
      });
      if (response.ok) {
        form.current?.reset();
        router.refresh();
        return;
      }
      const code = ((await response.json().catch(() => ({}))) as { error?: string }).error;
      setUploadError(code === "type" || code === "tooLarge" || code === "denied" || code === "fileName" || code === "rateLimited" || code === "closed" ? code : "failed");
    } catch {
      setUploadError("failed");
    } finally {
      setUploading(null);
    }
  }

  if (disabled) return null;
  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (!String(data.get("body") ?? "").trim()) return;
        client.current ??= newClientId();
        data.set("client", client.current);
        setSubmitted(state.attempt + 1);
        startTransition(() => run(data));
      }}
      className="grid gap-3"
      aria-label={t("composer")}
    >
      <input type="hidden" name="thread" value={threadId} />
      {errorText && (
        <FormMessage tone="error" focusRef={message}>
          {errorText}
        </FormMessage>
      )}
      {uploadError && <FormMessage tone="error">{t(`uploadErrors.${uploadError}`)}</FormMessage>}
      {uploading && (
        <p role="status" className="text-[0.95rem]">
          {t("uploading", { name: uploading })}
        </p>
      )}
      <label htmlFor={`${id}-body`} className="sr-only">
        {t("fields.body")}
      </label>
      <Textarea
        id={`${id}-body`}
        name="body"
        rows={3}
        maxLength={CHAT_LIMITS.bodyMax}
        placeholder={t("placeholder")}
        aria-describedby={`${id}-hint`}
        aria-invalid={state.error === "invalid" ? true : undefined}
        className={textareaClass}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            form.current?.requestSubmit();
          }
        }}
      />
      <p id={`${id}-hint`} className="text-sm text-muted">
        {t("composerHint", { size: Math.round(CHAT_LIMITS.fileBytes / 1_048_576) })}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending || !hydrated || Boolean(uploading)} className={primaryClass}>
          {pending ? t("sending") : t("send")}
        </button>
        <input
          ref={file}
          type="file"
          accept={ACCEPT_DOCUMENTS}
          tabIndex={-1}
          aria-hidden="true"
          className="hidden"
          disabled={!hydrated}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            event.target.value = "";
            if (chosen) void upload(chosen);
          }}
        />
        <button type="button" onClick={() => file.current?.click()} disabled={!hydrated || Boolean(uploading) || pending} className={quietClass}>
          {t("attach")}
        </button>
      </div>
    </form>
  );
}

/** Kichik forma: bitta tugma (yopish/qayta ochish) yoki sabab bilan yashirish. */
export function ChatButtonForm({
  action,
  hidden,
  label,
  confirm,
  reason,
  tone = "quiet",
}: {
  action: Action;
  hidden: Record<string, string>;
  label: string;
  confirm?: string;
  /** Sabab maydoni yorlig'i (berilsa, forma sabab so'raydi). */
  reason?: string;
  tone?: "quiet" | "danger";
}) {
  const t = useTranslations("Chat");
  const [state, run, pending] = useActionState(action, initial);
  const hydrated = useHydrated();
  const errorText = useErrorText(state);
  const id = useId();
  return (
    <form
      noValidate
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (confirm && !window.confirm(confirm)) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => run(data));
      }}
      className="flex flex-wrap items-end gap-2"
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {errorText && <FormMessage tone="error">{errorText}</FormMessage>}
      {reason && (
        <div className="min-w-48 flex-1">
          <label htmlFor={`${id}-reason`} className="mb-1 block text-sm">
            {reason}
          </label>
          <input id={`${id}-reason`} name="reason" required minLength={3} maxLength={500} className={`${inputClass} h-11`} />
        </div>
      )}
      <button type="submit" disabled={pending || !hydrated} className={tone === "danger" ? `${quietClass} text-danger` : quietClass}>
        {pending ? t("working") : label}
      </button>
    </form>
  );
}

/**
 * Ochiq suhbatni kuzatadi: sahifa ko'rinib turganda har 5 s da holatni so'raydi; yangi xabar yoki qarshi tomon o'qigani
 * bo'lsa sahifani server'dan yangilaydi va suhbatni o'qilgan deb belgilaydi. Yangi xabar ekran o'quvchiga e'lon qilinadi.
 *
 * Aloqa uzilsa (brauzer «offline» yoki ketma-ket 2 ta so'rov muvaffaqiyatsiz) — ko'rinadigan «aloqa yo'q» holati; aloqa
 * qaytishi bilan darhol so'raladi, sahifa yangilanadi va «aloqa tiklandi» deyiladi. Yozilgan, lekin yuborilmagan matn
 * formada qoladi (qayta yuborish — o'sha mijoz identifikatori bilan, takror xabar yozilmaydi).
 */
export function ThreadWatcher({ threadId, lastMessageAt, readUpTo }: { threadId: string; lastMessageAt: string; readUpTo: string | null }) {
  const t = useTranslations("Chat");
  const router = useRouter();
  const last = useRef(lastMessageAt);
  const read = useRef(readUpTo);
  const [announce, setAnnounce] = useState("");
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (last.current !== lastMessageAt) setAnnounce(t("newMessage"));
    last.current = lastMessageAt;
    // O'qildi belgisi qo'yilgach sarlavhadagi son darhol yangilanadi (keshlangan qiymat eskirgan).
    void fetch(`/api/chat/${threadId}/state`, { method: "POST" })
      .then(() => window.dispatchEvent(new Event(UNREAD_REFRESH_EVENT)))
      .catch(() => undefined);
  }, [threadId, lastMessageAt, t]);
  useEffect(() => {
    read.current = readUpTo;
  }, [readUpTo]);
  useEffect(() => {
    let stopped = false;
    let failures = 0;
    let wasOffline = false;
    const markOffline = () => {
      wasOffline = true;
      setOffline(true);
    };
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      if (!navigator.onLine) return markOffline();
      try {
        const response = await fetch(`/api/chat/${threadId}/state`, { cache: "no-store" });
        if (stopped) return;
        if (!response.ok) {
          // 429 — server sekinlashtirishni so'radi: aloqa bor.
          if (response.status !== 429 && ++failures >= 2) markOffline();
          return;
        }
        failures = 0;
        const body = (await response.json()) as { lastMessageAt?: string; readUpTo?: string | null };
        const changed = (body.lastMessageAt && body.lastMessageAt !== last.current) || (body.readUpTo !== undefined && body.readUpTo !== read.current);
        if (wasOffline) {
          wasOffline = false;
          setOffline(false);
          setAnnounce(t("reconnected"));
          router.refresh();
        } else if (changed) router.refresh();
      } catch {
        if (!stopped && ++failures >= 2) markOffline();
      }
    };
    const onOnline = () => void tick();
    const onOffline = () => markOffline();
    const onVisible = () => {
      if (document.visibilityState === "visible") void tick();
    };
    const timer = window.setInterval(tick, THREAD_POLL_MS);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [threadId, router, t]);
  return (
    <>
      {offline && (
        <p role="status" className="fixed inset-x-4 bottom-[calc(var(--bottom-nav-h)+1rem)] z-50 mx-auto max-w-md rounded-xl border border-line bg-surface px-4 py-3 text-center text-[0.95rem] shadow-lg">
          {t("offline")}
        </p>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>
    </>
  );
}

const UNREAD_REFRESH_EVENT = "pilla:chat-unread-refresh";
const UNREAD_CACHE_KEY = "pilla.chat.unread";

function readUnreadCache(): number | null {
  try {
    const raw = window.sessionStorage.getItem(UNREAD_CACHE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { count?: unknown; at?: unknown };
    if (typeof value.count !== "number" || typeof value.at !== "number" || Date.now() - value.at > UNREAD_CACHE_MS || value.at > Date.now()) return null;
    return value.count;
  } catch {
    return null;
  }
}

function writeUnreadCache(count: number) {
  try {
    window.sessionStorage.setItem(UNREAD_CACHE_KEY, JSON.stringify({ count, at: Date.now() }));
  } catch {
    // Saqlash taqiqlangan (maxfiy rejim) — kesh ixtiyoriy.
  }
}

/** Sarlavhadagi «Xabarlar» havolasi va o'qilmaganlar soni (sarlavha seansni o'qimaydi — son mijozda so'raladi). */
export function ChatNavLink({ className = "" }: { className?: string }) {
  const t = useTranslations("Chat");
  const [count, setCount] = useState(0);
  useEffect(() => {
    let stopped = false;
    // Har sahifa ochilishida so'ralmaydi: so'nggi qiymat tab ichida qisqa muddat saqlanadi (tez yurganda server
    // chegarasiga urilmaslik va ortiqcha yuklama bo'lmasligi uchun). O'qildi belgisi yoki vaqt o'tsa — qayta so'raladi.
    const load = async (force = false) => {
      if (document.visibilityState !== "visible") return;
      const cached = force ? null : readUnreadCache();
      if (cached !== null) {
        await Promise.resolve();
        if (!stopped) setCount(cached);
        return;
      }
      try {
        const response = await fetch("/api/chat/unread", { cache: "no-store" });
        if (!response.ok || stopped) return;
        const body = (await response.json()) as { count?: number };
        if (typeof body.count === "number") {
          writeUnreadCache(body.count);
          setCount(body.count);
        }
      } catch {
        // E'tiborsiz: belgi ixtiyoriy.
      }
    };
    void load();
    const timer = window.setInterval(() => void load(true), UNREAD_POLL_MS);
    const onVisible = () => void load();
    const onRefresh = () => void load(true);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(UNREAD_REFRESH_EVENT, onRefresh);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(UNREAD_REFRESH_EVENT, onRefresh);
    };
  }, []);
  // Nom ko'rinadigan matndan yig'iladi (WCAG 2.5.3): «Xabarlar», son va ekran o'quvchi uchun «o'qilmagan» so'zi.
  // Shisha sarlavhada belgi va burchakdagi son (bildirishnomalar bilan bir xil); nom ekran o'quvchi uchun.
  return (
    <Link
      href="/messages"
      className={`relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-ink transition-[background-color,border-color,box-shadow] duration-200 hover:border-white/25 hover:bg-white/[0.08] hover:shadow-[0_0_16px_-4px_rgb(154_166_255/0.45)] ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M4 6h16v12H4z" />
        <path d="m4 7 8 6 8-6" />
      </svg>
      <span className="sr-only">{t("nav")}</span>
      {count > 0 && (
        <>
          <span className="absolute -top-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-hero-gold px-1 text-[0.6875rem] leading-none font-bold text-hero-on-gold ring-2 ring-[#0d163c]">{count > 99 ? "99+" : count}</span>
          <span className="sr-only">{t("unreadSr")}</span>
        </>
      )}
    </Link>
  );
}

export function ChatEmpty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">{children}</p>;
}
