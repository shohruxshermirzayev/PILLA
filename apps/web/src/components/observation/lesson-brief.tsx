import { getTranslations } from "next-intl/server";
import type { Lesson } from "@/lib/observation/server";

/** Dars ma'lumoti: mavzu, dars rejasidagi maqsad, tavsif, kuzatuv topshirig'i (talaba va baholovchi sahifalari). */
export async function LessonBrief({ lesson, compact = false }: { lesson: Lesson; compact?: boolean }) {
  const t = await getTranslations("Observation.lesson");
  const rows: [string, string | null][] = [
    [t("topic"), lesson.topic],
    [t("objective"), lesson.objective],
    [t("description"), lesson.description],
    [t("instructions"), lesson.instructions],
  ];
  return (
    <dl className={`grid ${compact ? "gap-3" : "gap-5"}`}>
      {rows
        .filter((row): row is [string, string] => Boolean(row[1]))
        .map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm font-medium text-muted">{label}</dt>
            <dd className="mt-1 max-w-[70ch] text-[1.02rem] leading-relaxed whitespace-pre-line">{value}</dd>
          </div>
        ))}
    </dl>
  );
}
