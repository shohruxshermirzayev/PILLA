import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { TestCard } from "@/lib/linguistics/server";
import { ONCE_PURPOSES } from "@/lib/linguistics/shared";
import { StartTestButton } from "./tests";
import { primaryButton } from "./ui";

/** Sinov kartasi: maqsad, savollar soni, vaqt, oxirgi natija va boshlash / davom ettirish / qayta topshirish. */
export async function TestCardView({
  test,
  locale,
  headingLevel = 2,
  showScope = false,
  sectionLabel,
}: {
  test: TestCard;
  locale: string;
  headingLevel?: 2 | 3;
  showScope?: boolean;
  /** Bo'lim nomi (katalogdan) — doira ko'rsatilganda. */
  sectionLabel?: string;
}) {
  const t = await getTranslations("Linguistics");
  const once = ONCE_PURPOSES.includes(test.purpose);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <li className="card p-5 sm:p-6">
      <Heading className="text-lg font-semibold break-words">{test.title}</Heading>
      <p className="mt-1 text-sm text-muted">
        {showScope && (
          <>
            {test.lectureTitle ? t("tests.scopeTopic", { title: test.lectureTitle }) : test.section ? t("tests.scopeSection", { section: sectionLabel ?? test.section }) : t("tests.scopes.general")}
            {" · "}
          </>
        )}
        {t(`tests.purposes.${test.purpose}`)} · {t("tests.items", { count: test.items })} · {test.timeLimit ? t("tests.limit", { minutes: test.timeLimit }) : t("tests.noLimit")}
      </p>
      {test.description && <p className="mt-3 max-w-[70ch] leading-relaxed whitespace-pre-line">{test.description}</p>}
      {test.lastScore !== null && test.lastTotal !== null ? (
        <p className="mt-3 text-ink">{t("tests.lastResult", { score: test.lastScore, total: test.lastTotal })}</p>
      ) : (
        test.submitted > 0 && <p className="mt-3 text-ink">{t("tests.resultPending")}</p>
      )}
      <div className="mt-4">
        {test.activeAttempt ? (
          <Link href={`/linguistics/tests/attempts/${test.activeAttempt}`} className={primaryButton}>
            {t("tests.continue")}
          </Link>
        ) : test.canStart ? (
          <StartTestButton
            locale={locale}
            testId={test.id}
            label={test.submitted > 0 ? t("tests.retake") : t("tests.start")}
            confirmText={
              once
                ? test.timeLimit
                  ? t("tests.startConfirmOnceTimed", { minutes: test.timeLimit })
                  : t("tests.startConfirmOnce")
                : test.timeLimit
                  ? t("tests.startConfirm", { minutes: test.timeLimit })
                  : undefined
            }
          />
        ) : (
          <p className="text-muted">{t("tests.onceDone")}</p>
        )}
      </div>
    </li>
  );
}
