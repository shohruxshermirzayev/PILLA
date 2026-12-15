import { useTranslations } from "next-intl";
import { formatBytes, isAudioMime, isImageMime, isVideoMime, type MediaItem, mediaUrl } from "@/lib/linguistics/media-shared";
import { sectionTitleClass } from "./ui";

const TYPE_LABEL: Record<string, string> = {
  "application/pdf": "PDF",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PPTX",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
  "image/png": "PNG",
  "image/jpeg": "JPEG",
  "audio/mpeg": "MP3",
  "audio/mp4": "M4A",
  "audio/wav": "WAV",
  "video/mp4": "MP4",
};
export const mediaTypeLabel = (mime: string) => TYPE_LABEL[mime] ?? "";

/**
 * Mavzu materiallari talaba uchun: rasmlar (tavsifi bilan, kattalashtirish uchun havola), sahifada ijro etiladigan audio va
 * video (masalan, Fonetika talaffuz namunalari) va yuklab olinadigan fayllar.
 * Fayl manzili server orqali (ruxsat bazada tekshiriladi); material bo'lmasa hech narsa chiqmaydi.
 */
export function LectureMedia({ items, locale }: { items: MediaItem[]; locale: string }) {
  const t = useTranslations("Linguistics.media");
  if (items.length === 0) return null;
  const images = items.filter((item) => isImageMime(item.mime));
  const players = items.filter((item) => isAudioMime(item.mime) || isVideoMime(item.mime));
  const files = items.filter((item) => !isImageMime(item.mime) && !isAudioMime(item.mime) && !isVideoMime(item.mime));
  return (
    <section aria-labelledby="lg-topic-media" className="mt-10">
      <h2 id="lg-topic-media" className={sectionTitleClass}>
        {t("title")}
      </h2>
      {images.length > 0 && (
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          {images.map((image) => (
            <figure key={image.id} className="overflow-hidden rounded-2xl border border-line bg-surface-2">
              <a href={mediaUrl(image.id)} target="_blank" rel="noopener" className="block focus-visible:outline-offset-[-4px]">
                {/* Server orqali, ruxsat bilan uzatiladi — Next optimizatori bu yerda ishlatilmaydi. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mediaUrl(image.id)} alt={image.alt} loading="lazy" decoding="async" className="aspect-[4/3] h-auto w-full bg-surface object-contain" />
                <span className="sr-only">{t("openFull")}</span>
              </a>
              {/* Tavsif rasmning alt matni bilan bir xil — ekran o'quvchisi uni havola ichida allaqachon o'qiydi. */}
              {image.alt && (
                <figcaption aria-hidden="true" className="border-t border-line px-4 py-3 text-[0.95rem] leading-snug text-muted">
                  {image.alt}
                </figcaption>
              )}
            </figure>
          ))}
        </div>
      )}
      {players.length > 0 && (
        <ul className="mt-4 grid gap-4" aria-label={t("playersLabel")}>
          {players.map((item) => (
            <li key={item.id} className="rounded-2xl border border-line px-4 py-3">
              <p className="font-medium break-words">{item.fileName}</p>
              {item.alt && <p className="mt-0.5 text-[0.95rem] leading-snug text-muted">{item.alt}</p>}
              {/* Faqat metadata oldindan yuklanadi; fayl server orqali, oraliq so'rovlar bilan (iPhone Safari) uzatiladi. */}
              {isVideoMime(item.mime) ? (
                <video controls playsInline preload="metadata" src={mediaUrl(item.id)} className="mt-3 aspect-video w-full rounded-xl bg-black" aria-label={item.alt || item.fileName} />
              ) : (
                <audio controls preload="metadata" src={mediaUrl(item.id)} className="mt-3 w-full" aria-label={item.alt || item.fileName} />
              )}
              <p className="mt-2 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
                <span>
                  {mediaTypeLabel(item.mime)} · {formatBytes(item.size, locale)}
                </span>
                <a href={mediaUrl(item.id, true)} className="btn btn-quiet" download>
                  {t("download")}
                  <span className="sr-only">: {item.fileName}</span>
                </a>
              </p>
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <ul className="mt-4 grid gap-3" aria-label={t("filesLabel")}>
          {files.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3">
              <span className="min-w-0">
                <span className="block font-medium break-words">{file.fileName}</span>
                <span className="mt-0.5 block text-sm text-muted">
                  {mediaTypeLabel(file.mime)} · {formatBytes(file.size, locale)}
                </span>
              </span>
              <a href={mediaUrl(file.id, true)} className="btn btn-quiet" download>
                {t("download")}
                <span className="sr-only">: {file.fileName}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
