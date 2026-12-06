import { useTranslations } from "next-intl";
import { parseLectureBody } from "@/lib/linguistics/shared";

/**
 * Ma'ruza matni: sarlavhalar, xatboshilar, ro'yxatlar, tahlil algoritmi (tartibli qadamlar), jadval va ishlangan misol.
 * Matn HTML sifatida emas, React elementlari ichida oddiy matn holida chiqariladi (XSS yo'q).
 */
/**
 * `exampleLabel` — «Ishlangan misol» belgisi kontent yozuvida (o'zbekcha interfeysda kirill yoki yangi lotin ma'ruza ichida
 * lotin yorlig'i aralashmasligi uchun); berilmasa — interfeys tilida.
 */
export function LectureBody({ body, exampleLabel }: { body: string; exampleLabel?: string }) {
  const t = useTranslations("Linguistics.lecture");
  return (
    <div className="grid gap-5 text-[1.05rem] leading-relaxed">
      {parseLectureBody(body).map((block, index) => {
        switch (block.type) {
          case "heading":
            return (
              <h2 key={index} className="mt-4 font-serif text-xl font-medium sm:text-2xl">
                {block.text}
              </h2>
            );
          case "list":
            return block.ordered ? (
              <ol key={index} className="grid list-decimal gap-2 ps-6 marker:font-medium marker:text-muted">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex} className="ps-1">
                    {item}
                  </li>
                ))}
              </ol>
            ) : (
              <ul key={index} className="grid list-disc gap-2 ps-6 marker:text-muted">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex} className="ps-1">
                    {item}
                  </li>
                ))}
              </ul>
            );
          case "table":
            return (
              // Keng jadval telefonda o'z ichida suriladi (sahifa emas); klaviatura bilan ham.
              <div key={index} role="region" aria-label={t("table")} tabIndex={0} className="max-w-full overflow-x-auto rounded-xl border border-line">
                <table className="w-full border-collapse text-left text-[0.98rem]">
                  <thead className="bg-surface-2">
                    <tr>
                      {block.header.map((cell, cellIndex) => (
                        <th key={cellIndex} scope="col" className="border-b border-line px-4 py-2.5 font-semibold">
                          {cell}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex} className="border-b border-line last:border-b-0">
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex} className="px-4 py-2.5 align-top">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "example":
            return (
              <aside key={index} aria-label={exampleLabel ?? t("example")} className="rounded-xl border-s-4 border-thread bg-surface-2 px-5 py-4">
                <p className="text-sm font-semibold text-muted">{exampleLabel ?? t("example")}</p>
                <p className="mt-2 whitespace-pre-line">{block.text}</p>
              </aside>
            );
          default:
            return (
              <p key={index} className="whitespace-pre-line">
                {block.text}
              </p>
            );
        }
      })}
    </div>
  );
}
