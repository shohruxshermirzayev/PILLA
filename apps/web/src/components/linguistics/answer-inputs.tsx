"use client";

import { useTranslations } from "next-intl";
import { inputClass } from "@/components/forms/fields";
import type { ExerciseKind, MatchOptions } from "@/lib/linguistics/shared";

/** Brauzerdagi xom javob: single — indeks, multiple — indekslar, text — matn, matching — har chap band uchun indeks yoki null. */
export type RawAnswer = number | number[] | string | (number | null)[] | null;

interface Props {
  idPrefix: string;
  /** Forma maydoni nomi (bir sahifadagi bir nechta savol uchun har xil). */
  name: string;
  kind: ExerciseKind;
  options: string[];
  match: MatchOptions | null;
  disabled?: boolean;
  /** Berilsa — boshqariladigan rejim (sinov ijrochisi); berilmasa — oddiy forma (bo'lim mashqi). */
  value?: RawAnswer;
  onChange?: (value: RawAnswer) => void;
}

/** Mashq javobi maydonlari: radio, belgilash katakchalari, matn yoki moslashtirish ro'yxatlari. */
export function AnswerInputs({ idPrefix, name, kind, options, match, disabled = false, value, onChange }: Props) {
  const t = useTranslations("Linguistics.exercise");
  const controlled = onChange !== undefined;

  if (kind === "text") {
    return (
      <div>
        <label htmlFor={`${idPrefix}-answer`} className="text-[0.95rem] font-medium">
          {t("textAnswer")}
        </label>
        <input
          id={`${idPrefix}-answer`}
          name={name}
          maxLength={200}
          disabled={disabled}
          autoComplete="off"
          {...(controlled ? { value: typeof value === "string" ? value : "", onChange: (event) => onChange(event.target.value) } : {})}
          className="mt-2 block h-12 w-full rounded-[10px] border border-line bg-surface px-4 text-base text-ink"
        />
      </div>
    );
  }

  if (kind === "matching") {
    const left = match?.left ?? [];
    const right = match?.right ?? [];
    const current = Array.isArray(value) ? value : [];
    return (
      <fieldset disabled={disabled}>
        <legend className="text-sm text-muted">{t("matchHint")}</legend>
        <ul className="mt-2 grid gap-2">
          {left.map((item, index) => {
            const selected = current[index];
            return (
              <li key={index} className="grid gap-2 rounded-xl border border-line px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center">
                <label htmlFor={`${idPrefix}-match-${index}`} className="leading-relaxed font-medium break-words">
                  {item}
                </label>
                <select
                  id={`${idPrefix}-match-${index}`}
                  name={name}
                  {...(controlled
                    ? {
                        value: typeof selected === "number" ? String(selected) : "",
                        onChange: (event) => {
                          const next = left.map((_, position) => (typeof current[position] === "number" ? (current[position] as number) : null));
                          next[index] = event.target.value === "" ? null : Number(event.target.value);
                          onChange(next);
                        },
                      }
                    : { defaultValue: "" })}
                  className={`${inputClass} h-11`}
                >
                  <option value="">{t("matchChoose")}</option>
                  {right.map((option, optionIndex) => (
                    <option key={optionIndex} value={optionIndex}>
                      {option}
                    </option>
                  ))}
                </select>
              </li>
            );
          })}
        </ul>
      </fieldset>
    );
  }

  const picked = kind === "single" ? (typeof value === "number" ? [value] : []) : Array.isArray(value) ? (value.filter((item) => typeof item === "number") as number[]) : [];
  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm text-muted">{kind === "single" ? t("chooseOne") : t("chooseMany")}</legend>
      <ul className="mt-2 grid gap-2">
        {options.map((option, index) => (
          <li key={index}>
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-line px-4 py-2.5 has-[:checked]:border-primary">
              <input
                type={kind === "single" ? "radio" : "checkbox"}
                name={name}
                value={index}
                {...(controlled
                  ? {
                      checked: picked.includes(index),
                      onChange: (event) => {
                        if (kind === "single") onChange(index);
                        else onChange(event.target.checked ? [...picked, index].sort((a, b) => a - b) : picked.filter((item) => item !== index));
                      },
                    }
                  : {})}
                className="mt-1 h-4 w-4 accent-[var(--primary)]"
              />
              <span className="leading-relaxed">{option}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
