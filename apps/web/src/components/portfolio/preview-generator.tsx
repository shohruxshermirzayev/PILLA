"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_PAGE_BYTES, MAX_PAGES, PAGE_IMAGE_LONG_SIDE } from "@/lib/portfolio/shared";

type Phase = { kind: "idle" } | { kind: "working"; page: number; total: number | null } | { kind: "done" } | { kind: "error"; message: string };

class RenderError extends Error {}

let worker: Worker | null = null;

/** pdf.js alohida oqimda (Web Worker) ishlaydi; fayl o'z serverimizdan yuklanadi (CSP: `script-src 'self'`). */
async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  if (!worker) {
    worker = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
    pdfjs.GlobalWorkerOptions.workerPort = worker;
  }
  return pdfjs;
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new RenderError("canvas"))), "image/jpeg", quality));
}

/**
 * Asl PDF sahifalaridan rasm yaratish (Admin brauzerida). PDF server orqali olinadi, pdf.js bilan har bir sahifa
 * uzun tomoni ~2000 px bo'lgan JPEG ga chiziladi va serverga yuklanadi. Oxirida server baza funksiyasini chaqiradi:
 * hamma sahifa rasmi bo'lsagina yutuq "tayyor" bo'ladi. Xato bo'lsa u qayd etiladi va Admin qayta urinadi.
 *
 * Asl PDF o'zgartirilmaydi. Sahifa faqat kanvasga chiziladi: hujjat ichidagi skriptlar, formalar va havolalar
 * ishga tushirilmaydi (pdf.js skript qatlami ulanmagan).
 */
export function PreviewGenerator({
  id,
  revision,
  status,
  rotation = 0,
}: {
  id: string;
  revision: string;
  status: "pending" | "ready" | "failed";
  /** Qo'shimcha burish (soat mili bo'yicha), PDF'dagi o'z burchagiga qo'shiladi. */
  rotation?: number;
}) {
  const t = useTranslations("Portfolio.admin.preview");
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const started = useRef<string | null>(null);

  const report = useCallback(
    (body: Record<string, unknown>) =>
      fetch(`/api/admin/portfolio/${id}/previews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision, ...body }),
      }),
    [id, revision],
  );

  const run = useCallback(async () => {
    setPhase({ kind: "working", page: 0, total: null });
    try {
      const response = await fetch(`/api/admin/portfolio/${id}/original`, { cache: "no-store" });
      if (!response.ok) throw new RenderError(t("errors.download"));
      const data = new Uint8Array(await response.arrayBuffer());
      const pdfjs = await loadPdfjs();

      const task = pdfjs.getDocument({ data, enableXfa: false, stopAtErrors: false });
      let pdf;
      try {
        pdf = await task.promise;
      } catch (error) {
        await task.destroy().catch(() => undefined);
        if (error instanceof Error && error.name === "PasswordException") throw new RenderError(t("errors.password"));
        throw new RenderError(t("errors.unreadable"));
      }

      try {
        if (pdf.numPages < 1) throw new RenderError(t("errors.unreadable"));
        if (pdf.numPages > MAX_PAGES) throw new RenderError(t("errors.tooManyPages", { max: MAX_PAGES }));
        for (let number = 1; number <= pdf.numPages; number += 1) {
          setPhase({ kind: "working", page: number, total: pdf.numPages });
          const page = await pdf.getPage(number);
          const angle = (page.rotate + rotation) % 360;
          const base = page.getViewport({ scale: 1, rotation: angle });
          const scale = Math.min(4, PAGE_IMAGE_LONG_SIDE / Math.max(base.width, base.height));
          const viewport = page.getViewport({ scale, rotation: angle });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const context = canvas.getContext("2d");
          if (!context) throw new RenderError(t("errors.unreadable"));
          // Shaffof fon JPEG'da qora bo'lib qolmasligi uchun.
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvas, canvasContext: context, viewport }).promise;
          let blob = await toJpeg(canvas, 0.9);
          if (blob.size > MAX_PAGE_BYTES) blob = await toJpeg(canvas, 0.75);
          if (blob.size > MAX_PAGE_BYTES) throw new RenderError(t("errors.tooLarge"));
          page.cleanup();
          canvas.width = 0;
          canvas.height = 0;

          const form = new FormData();
          form.set("revision", revision);
          form.set("page", String(number));
          form.set("file", blob, `${number}.jpg`);
          const upload = await fetch(`/api/admin/portfolio/${id}/pages`, { method: "POST", body: form });
          if (!upload.ok) throw new RenderError(t("errors.upload"));
        }
        const done = await report({ pageCount: pdf.numPages });
        if (!done.ok) throw new RenderError(t("errors.upload"));
      } finally {
        // Hujjat xotiradan bo'shatiladi; umumiy oqim (worker) keyingi hujjat uchun qoladi.
        await task.destroy();
      }
      setPhase({ kind: "done" });
    } catch (error) {
      const message = error instanceof RenderError ? error.message : t("errors.unreadable");
      setPhase({ kind: "error", message });
      await report({ error: message }).catch(() => undefined);
    }
    router.refresh();
  }, [id, revision, report, rotation, router, t]);

  useEffect(() => {
    // Holat "kutilmoqda" bo'lganda bir marta avtomatik. Holat tayyor yoki xatoga o'tsa belgi tozalanadi: burish va
    // "qayta yaratish" reviziyani o'zgartirmaydi, holatni esa yana "kutilmoqda"ga qaytaradi — shunda chizish sahifani
    // qayta yuklamasdan qayta boshlanadi. Chizish davomida (holat hali "kutilmoqda") ikkinchi marta boshlanmaydi.
    if (status !== "pending") {
      started.current = null;
      return;
    }
    const key = `${revision}:${rotation}`;
    if (started.current === key) return;
    started.current = key;
    void run();
  }, [revision, rotation, run, status]);

  if (status === "ready" && phase.kind !== "working") return null;

  return (
    <div className="rounded-2xl border border-line bg-surface px-5 py-4" aria-live="polite">
      {phase.kind === "working" && (
        <p role="status" className="flex items-center gap-3">
          <svg viewBox="0 0 24 24" className="h-4 w-4 animate-spin motion-reduce:animate-none" fill="none" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
            <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
          {phase.total ? t("working", { page: phase.page, total: phase.total }) : t("starting")}
        </p>
      )}
      {phase.kind === "error" && <p className="text-danger">{phase.message}</p>}
      {phase.kind === "idle" && status === "pending" && <p className="text-muted">{t("needsScript")}</p>}
    </div>
  );
}
