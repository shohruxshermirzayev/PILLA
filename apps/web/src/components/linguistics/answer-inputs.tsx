"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { inputClass } from "@/components/forms/fields";
import { LIMITS, type ExerciseKind, type MatchOptions } from "@/lib/linguistics/shared";

/**
 * Brauzerdagi xom javob: single — indeks, multiple/words — indekslar, text — matn, matching — har chap band uchun indeks yoki
 * null, ordering — bo'laklar indekslari talaba tartibida, fill — har bo'sh joy uchun matn.
 */
export type RawAnswer = number | number[] | string | string[] | (number | null)[] | null;

interface Props {
  idPrefix: string;
  /** Forma maydoni nomi (bir sahifadagi bir nechta savol uchun har xil). */
  name: string;
  kind: ExerciseKind;
  options: string[];
  match: MatchOptions | null;
  /** Bo'sh joy mashqida — bo'sh joylar soni. */
  blanks?: number;
  disabled?: boolean;
  /** Berilsa — boshqariladigan rejim (sinov ijrochisi); berilmasa — oddiy forma (bo'lim mashqi). */
  value?: RawAnswer;
  onChange?: (value: RawAnswer) => void;
}

/** Mashq javobi maydonlari: radio, belgilash katakchalari, matn yoki moslashtirish ro'yxatlari. */
export function AnswerInputs({ idPrefix, name, kind, options, match, blanks = 0, disabled = false, value, onChange }: Props) {
  const t = useTranslations("Linguistics.exercise");
  const controlled = onChange !== undefined;

  if (kind === "ordering") return <OrderingInput idPrefix={idPrefix} name={name} options={options} disabled={disabled} value={value} onChange={onChange} />;
  if (kind === "words") return <WordsInput idPrefix={idPrefix} name={name} options={options} disabled={disabled} value={value} onChange={onChange} />;
  if (kind === "fill") {
    const current = Array.isArray(value) ? value : [];
    return (
      <fieldset disabled={disabled}>
        <legend className="text-sm text-muted">{t("fillHint")}</legend>
        <ul className="mt-2 grid gap-3 sm:grid-cols-2">
          {Array.from({ length: blanks }, (_, index) => (
            <li key={index}>
              <label htmlFor={`${idPrefix}-blank-${index}`} className="text-[0.95rem] font-medium">
                {t("blank", { number: index + 1 })}
              </label>
              <input
                id={`${idPrefix}-blank-${index}`}
                name={name}
                maxLength={LIMITS.blankAnswer}
                autoComplete="off"
                {...(controlled
                  ? {
                      value: typeof current[index] === "string" ? (current[index] as string) : "",
                      onChange: (event) => {
                        const next = Array.from({ length: blanks }, (_, position) => (typeof current[position] === "string" ? (current[position] as string) : ""));
                        next[index] = event.target.value;
                        onChange(next);
                      },
                    }
                  : {})}
                className="mt-2 block h-12 w-full rounded-[10px] border border-line bg-surface px-4 text-base text-ink"
              />
            </li>
          ))}
        </ul>
      </fieldset>
    );
  }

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

interface ListProps {
  idPrefix: string;
  name: string;
  options: string[];
  disabled: boolean;
  value?: RawAnswer;
  onChange?: (value: RawAnswer) => void;
}

/**
 * Tartiblash: bo'laklar ro'yxati, har birida «yuqoriga» va «pastga» tugmalari (sichqoncha, sensor va klaviatura uchun bir xil).
 * Ko'chirilgan bo'lak tugmasida fokus qoladi, yangi o'rni ekran o'quvchisiga aytiladi. Formada — joriy tartib yashirin maydonlarda.
 */
function OrderingInput({ idPrefix, name, options, disabled, value, onChange }: ListProps) {
  const t = useTranslations("Linguistics.exercise");
  const identity = options.map((_, index) => index);
  const valid = (candidate: unknown): candidate is number[] =>
    Array.isArray(candidate) && candidate.length === options.length && new Set(candidate).size === options.length && candidate.every((item) => typeof item === "number" && item >= 0 && item < options.length);
  const [local, setLocal] = useState<number[]>(identity);
  const order = onChange ? (valid(value) ? value : identity) : local;
  const [announcement, setAnnouncement] = useState("");
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  const move = (position: number, delta: -1 | 1) => {
    const target = position + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[position], next[target]] = [next[target]!, next[position]!];
    if (onChange) onChange(next);
    else setLocal(next);
    setAnnouncement(t("orderMoved", { item: options[next[target]!] ?? "", position: target + 1 }));
    // Fokus ko'chirilgan bo'lak bilan birga yuradi (chegaraga yetsa — qarama-qarshi tugmaga).
    const edge = (delta === -1 && target === 0) || (delta === 1 && target === order.length - 1);
    const key = `${next[target]}-${edge ? (delta === -1 ? "down" : "up") : delta === -1 ? "up" : "down"}`;
    requestAnimationFrame(() => buttons.current.get(key)?.focus());
  };

  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm text-muted">{t("orderHint")}</legend>
      {!onChange && order.map((index) => <input key={index} type="hidden" name={name} value={index} />)}
      <ol className="mt-2 grid gap-2">
        {order.map((index, position) => (
          <li key={index} className="flex min-h-12 items-center gap-3 rounded-xl border border-line px-3 py-2">
            <span className="w-6 shrink-0 text-right text-sm text-muted tabular-nums">{position + 1}.</span>
            <span id={`${idPrefix}-item-${index}`} className="min-w-0 flex-1 leading-relaxed break-words">
              {options[index]}
            </span>
            <span className="flex shrink-0 gap-1">
              <button
                type="button"
                ref={(node) => {
                  if (node) buttons.current.set(`${index}-up`, node);
                  else buttons.current.delete(`${index}-up`);
                }}
                onClick={() => move(position, -1)}
                disabled={position === 0}
                aria-label={t("moveUp", { item: options[index] ?? "" })}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line text-lg disabled:opacity-40"
              >
                ↑
              </button>
              <button
                type="button"
                ref={(node) => {
                  if (node) buttons.current.set(`${index}-down`, node);
                  else buttons.current.delete(`${index}-down`);
                }}
                onClick={() => move(position, 1)}
                disabled={position === order.length - 1}
                aria-label={t("moveDown", { item: options[index] ?? "" })}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line text-lg disabled:opacity-40"
              >
                ↓
              </button>
            </span>
          </li>
        ))}
      </ol>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </fieldset>
  );
}

/** So'zni belgilash: matn so'zlari tugma sifatida (`aria-pressed`); kerakli so'zlarni bosib belgilang. */
function WordsInput({ idPrefix, name, options, disabled, value, onChange }: ListProps) {
  const t = useTranslations("Linguistics.exercise");
  const [local, setLocal] = useState<number[]>([]);
  const picked = onChange ? (Array.isArray(value) ? (value.filter((item) => typeof item === "number") as number[]) : []) : local;
  const toggle = (index: number) => {
    const next = picked.includes(index) ? picked.filter((item) => item !== index) : [...picked, index].sort((a, b) => a - b);
    if (onChange) onChange(next);
    else setLocal(next);
  };
  return (
    <fieldset disabled={disabled}>
      <legend id={`${idPrefix}-words-hint`} className="text-sm text-muted">
        {t("wordsHint")}
      </legend>
      {!onChange && picked.map((index) => <input key={index} type="hidden" name={name} value={index} />)}
      <div role="group" aria-labelledby={`${idPrefix}-words-hint`} className="mt-2 flex flex-wrap gap-2 rounded-xl border border-line p-3 leading-relaxed">
        {options.map((token, index) => {
          const on = picked.includes(index);
          return (
            <button
              key={index}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(index)}
              className={`min-h-11 rounded-lg border px-3 py-1.5 text-base break-words ${on ? "border-primary bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] font-semibold underline decoration-2 underline-offset-4" : "border-transparent hover:border-line"}`}
            >
              {token}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-muted" aria-live="polite">
        {t("wordsPicked", { count: picked.length })}
      </p>
    </fieldset>
  );
}
