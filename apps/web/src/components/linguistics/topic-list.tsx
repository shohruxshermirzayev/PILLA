import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Topic } from "@/lib/linguistics/server";

/** Mavzular ro'yxati: tartib raqami, holat (o'rganildi / yo'q), mashqlar bo'yicha o'zlashtirish va testlar soni. */
export async function TopicList({ topics }: { topics: Topic[] }) {
  const t = await getTranslations("Linguistics");
  return (
    <ol className="mt-4 grid gap-3">
      {topics.map((topic, index) => (
        <li key={topic.lectureId} className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <div className="flex items-start gap-4">
            <span
              aria-hidden="true"
              className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm tabular-nums ${topic.done ? "border-success bg-success/15 text-ink" : "border-line text-muted"}`}
            >
              {topic.done ? "✓" : index + 1}
            </span>
            <div className="min-w-0">
              <Link href={`/linguistics/lectures/${topic.lectureId}`} className="text-[1.05rem] font-medium break-words underline-offset-4 hover:underline">
                {topic.title}
              </Link>
              <p className="mt-1 text-sm text-muted">
                <span className={topic.done ? "text-ink" : undefined}>{topic.done ? t("topic.statusDone") : t("topic.statusTodo")}</span>
                {topic.exercises > 0 && <> · {t("topic.exercisesProgress", { mastered: topic.mastered, total: topic.exercises })}</>}
                {topic.tests > 0 && <> · {t("topic.testsCount", { count: topic.tests })}</>}
              </p>
              {topic.objective && <p className="mt-2 max-w-[70ch] text-[0.95rem] leading-relaxed">{topic.objective}</p>}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
