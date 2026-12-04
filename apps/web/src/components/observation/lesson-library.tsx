"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import type { ObservationStatus } from "@/lib/observation/server";
import { formatTimestamp, GRADES, LESSON_TYPES, type LessonType, posterUrl } from "@/lib/observation/shared";
import { Badge, EmptyState, OBSERVATION_TONE, selectClass } from "./ui";

/** Kutubxona kartasi uchun dars ma'lumoti (brauzerga faqat shu maydonlar beriladi). */
export interface LibraryLesson {
  id: string;
  title: string;
  subject: string;
  grade: number;
  topic: string;
  lessonType: LessonType;
  objective: string;
  description: string | null;
  durationSeconds: number | null;
  hasPoster: boolean;
  version: string;
  myStatus: ObservationStatus | null;
}

/** Darslar kutubxonasi: qidiruv (nom, mavzu, maqsad, tavsif) va sinf, dars turi, holat bo'yicha saralash. */
export function LessonLibrary({ lessons }: { lessons: LibraryLesson[] }) {
  const t = useTranslations("Observation.library");
  const tt = useTranslations("Observation.lessonTypes");
  const ts = useTranslations("Observation.observationStatus");
  const id = useId();
  const [query, setQuery] = useState("");
  const [grade, setGrade] = useState("");
  const [type, setType] = useState("");
  const [progress, setProgress] = useState("");

  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return lessons.filter((lesson) => {
      if (grade && String(lesson.grade) !== grade) return false;
      if (type && lesson.lessonType !== type) return false;
      if (progress === "new" && lesson.myStatus !== null) return false;
      if (progress === "active" && !(lesson.myStatus === "in_progress" || lesson.myStatus === "returned")) return false;
      if (progress === "done" && !(lesson.myStatus === "submitted" || lesson.myStatus === "graded")) return false;
      if (!needle) return true;
      return [lesson.title, lesson.topic, lesson.objective, lesson.description ?? "", lesson.subject].some((value) => value.toLocaleLowerCase().includes(needle));
    });
  }, [lessons, query, grade, type, progress]);

  const filtered = Boolean(query || grade || type || progress);

  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="font-serif text-2xl font-medium">
        {t("title")}
      </h2>
      <p className="mt-1.5 text-muted">{t("intro")}</p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
        <div className="sm:col-span-2 lg:col-span-1">
          <label htmlFor={`${id}-q`} className="sr-only">
            {t("search")}
          </label>
          <input
            id={`${id}-q`}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className="block h-11 w-full rounded-[10px] border border-line bg-surface px-4 text-[0.95rem] placeholder:text-muted/70 hover:border-muted/60"
          />
        </div>
        <div>
          <label htmlFor={`${id}-grade`} className="sr-only">
            {t("grade")}
          </label>
          <select id={`${id}-grade`} value={grade} onChange={(event) => setGrade(event.target.value)} className={selectClass}>
            <option value="">{t("allGrades")}</option>
            {GRADES.map((value) => (
              <option key={value} value={value}>
                {t("gradeValue", { grade: value })}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-type`} className="sr-only">
            {t("type")}
          </label>
          <select id={`${id}-type`} value={type} onChange={(event) => setType(event.target.value)} className={selectClass}>
            <option value="">{t("allTypes")}</option>
            {LESSON_TYPES.map((value) => (
              <option key={value} value={value}>
                {tt(value)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-progress`} className="sr-only">
            {t("progress")}
          </label>
          <select id={`${id}-progress`} value={progress} onChange={(event) => setProgress(event.target.value)} className={selectClass}>
            <option value="">{t("allProgress")}</option>
            <option value="new">{t("progressNew")}</option>
            <option value="active">{t("progressActive")}</option>
            <option value="done">{t("progressDone")}</option>
          </select>
        </div>
      </div>

      <p className="mt-3 text-sm text-muted" role="status" aria-live="polite">
        {t("found", { count: visible.length })}
      </p>

      {lessons.length === 0 ? (
        <div className="mt-4">
          <EmptyState>{t("empty")}</EmptyState>
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            action={
              filtered ? (
                <button
                  type="button"
                  className="min-h-11 rounded-full border border-line px-5 text-[0.95rem] hover:border-muted/60"
                  onClick={() => {
                    setQuery("");
                    setGrade("");
                    setType("");
                    setProgress("");
                  }}
                >
                  {t("clear")}
                </button>
              ) : undefined
            }
          >
            {t("noMatch")}
          </EmptyState>
        </div>
      ) : (
        <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((lesson) => (
            <li key={lesson.id} className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-colors duration-150 hover:border-muted/60">
              <div className="relative aspect-video bg-surface-2">
                {lesson.hasPoster ? (
                  <Image src={posterUrl(lesson.id, lesson.version)} alt="" fill sizes="(min-width: 1024px) 22rem, (min-width: 640px) 45vw, 100vw" unoptimized className="object-cover" />
                ) : (
                  <div aria-hidden="true" className="flex h-full items-center justify-center font-serif text-5xl text-muted/40">
                    {lesson.grade}
                  </div>
                )}
                {lesson.durationSeconds !== null && (
                  <span className="absolute right-2 bottom-2 rounded-md bg-black/75 px-1.5 py-0.5 text-sm text-white tabular-nums">{formatTimestamp(lesson.durationSeconds)}</span>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <p className="text-sm text-muted">
                  {t("gradeValue", { grade: lesson.grade })}, {lesson.subject} · {tt(lesson.lessonType)}
                </p>
                <h3 className="font-semibold leading-snug">
                  <Link href={`/observation/lessons/${lesson.id}`} className="after:absolute after:inset-0 focus-visible:outline-none group-has-[:focus-visible]:underline">
                    {lesson.title}
                  </Link>
                </h3>
                <p className="text-sm text-muted">{t("topic", { topic: lesson.topic })}</p>
                <p className="line-clamp-3 text-[0.95rem] leading-relaxed">{lesson.objective}</p>
                <div className="mt-auto pt-2">{lesson.myStatus ? <Badge tone={OBSERVATION_TONE[lesson.myStatus]}>{ts(lesson.myStatus)}</Badge> : <Badge>{t("notStarted")}</Badge>}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
