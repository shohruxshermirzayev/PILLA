import { getTranslations } from "next-intl/server";
import { OpenLink } from "@/components/linguistics/ui";
import type { Topic } from "@/lib/linguistics/server";
import { nestTopics } from "@/lib/linguistics/shared";

/**
 * Mavzular ro'yxati: tartib raqami, holat (o'rganildi / yo'q), mashqlar bo'yicha o'zlashtirish va testlar soni.
 * Mavzu nomi oddiy sarlavha — mavzu faqat «Mavzuni ochish» tugmasi bilan ochiladi.
 * Kichik mavzular ota mavzu kartasi ichida, ichma-ich tartibli ro'yxat sifatida (ekran o'quvchisi darajani aytadi).
 */
export async function TopicList({ topics }: { topics: Topic[] }) {
  const t = await getTranslations("Linguistics");
  const tree = nestTopics(topics.map((topic) => ({ ...topic, id: topic.lectureId })));
  const row = (topic: Topic, number: string, child: boolean) => {
    const Heading = child ? "h4" : "h3";
    return (
      <div className="flex flex-wrap items-start gap-x-4 gap-y-3 sm:flex-nowrap">
        <span
          aria-hidden="true"
          className={`mt-0.5 inline-flex h-8 shrink-0 items-center justify-center rounded-full border px-2 text-sm tabular-nums ${child ? "min-w-10" : "min-w-8"} ${topic.done ? "border-success bg-success/15 text-ink" : "border-line text-muted"}`}
        >
          {topic.done ? "✓" : number}
        </span>
        <div className="min-w-0 flex-1 basis-[calc(100%-3rem)] sm:basis-auto">
          <Heading className={`${child ? "text-base" : "text-[1.05rem]"} font-medium break-words`}>{topic.title}</Heading>
          <p className="mt-1 text-sm text-muted">
            <span className={topic.done ? "text-ink" : undefined}>{topic.done ? t("topic.statusDone") : t("topic.statusTodo")}</span>
            {topic.exercises > 0 && <> · {t("topic.exercisesProgress", { mastered: topic.mastered, total: topic.exercises })}</>}
            {topic.tests > 0 && <> · {t("topic.testsCount", { count: topic.tests })}</>}
          </p>
          {topic.objective && <p className="mt-2 max-w-[70ch] text-[0.95rem] leading-relaxed">{topic.objective}</p>}
        </div>
        <OpenLink
          href={`/linguistics/lectures/${topic.lectureId}`}
          label={t("open.topic")}
          name={t("open.topicNamed", { title: topic.title })}
          className="ml-12 sm:ml-0"
        />
      </div>
    );
  };
  return (
    <ol className="mt-4 grid gap-3">
      {tree.map(({ item, children }, index) => (
        <li key={item.lectureId} className="card p-4 sm:p-5">
          {row(item, String(index + 1), false)}
          {children.length > 0 && (
            <ol aria-label={t("topic.subtopics", { title: item.title })} className="mt-4 grid gap-3 border-l-2 border-line pl-4 sm:ml-12">
              {children.map((child, childIndex) => (
                <li key={child.lectureId}>{row(child, `${index + 1}.${childIndex + 1}`, true)}</li>
              ))}
            </ol>
          )}
        </li>
      ))}
    </ol>
  );
}
